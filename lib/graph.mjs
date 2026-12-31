// Delegated Graph only. A bearer token is never sent to a file transfer URL.
import { esc } from './ui.mjs';
import {MAIN_INBOX,MAIL_PREFIX,address as mailAddress,cleanAddresses,isSchoolMail} from './mail-policy.mjs';
export const TENANT='ae3f258f-e152-495d-b4ad-8026a1cf458d';
export const CLIENT='bdbb191e-f316-41e7-8524-5336412c79d4';
export const PUBLIC_URL='https://cyx728.github.io/101ID-Microfilm/';
// No remote images or fonts in Outlook. Mark up only links to the two known
// festival destinations. Titles, notes and receipt data are always plain text.
function mailBody(text){
  const latin="font-family:'Noto Sans',sans-serif";
  const family="font-family:'Noto Sans','Noto Sans SC',sans-serif;mso-ascii-font-family:'Noto Sans';mso-fareast-font-family:'Noto Sans SC'";
  const lines=String(text).split(/\r\n?|\n/).map(line=>{
    if(line===PUBLIC_URL+'#/works'||(line.startsWith(PUBLIC_URL+'#/admin/submissions?take=')&&/^[\w%:/.?=#-]+$/.test(line))){
      const link=esc(line);
      return `<a style="${latin}" href="${link}">${link}</a>`;
    }
    return line.split(/([\p{Script=Latin}\p{Mark}\u0020-\u007e]+)/gu).map((part,index)=>
      index%2?`<span style="${latin}">${esc(part)}</span>`:esc(part)).join('');
  });
  return `<div style="${family};line-height:1.6;white-space:pre-wrap;overflow-wrap:anywhere">${lines.join('<br>')}</div>`;
}
export const SITE='beijing101-my.sharepoint.com';
export const ROOT='Festival-2027';
export const GRAPH='https://graph.microsoft.com/v1.0';
export const SCOPE={identity:'User.Read',own:'Files.ReadWrite.AppFolder',share:'Files.ReadWrite',mail:'Mail.Send'};
export const memberMail=v=>typeof v==='string' && v.length<=254 && /^[a-z0-9_+.-]+@beijing101id\.com$/i.test(v);
export const guid=v=>typeof v==='string' && /^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i.test(v);
export const validId=v=>typeof v==='string' && /^[A-Za-z0-9!_-]{6,165}$/.test(v);
export const now=()=>new Date().toISOString();
export const uuid=()=>crypto.randomUUID();
export const textBytes=v=>new TextEncoder().encode(v);
export const digest=async v=>[...new Uint8Array(await crypto.subtle.digest('SHA-256',typeof v==='string'?textBytes(v):v))].map(b=>b.toString(16).padStart(2,'0')).join('');
export class GraphError extends Error {
  constructor(message,status=0,code='') {super(message); this.status=status; this.code=code;}
}
export function ensure(ok,message='云端资料与预期不符，已停止操作。'){
  if(!ok) throw new GraphError(message,422);
}
const statusText={
  400:'微软未能识别本次请求，请检查文件和账号。',
  401:'微软会话已过期，请重新验证学校账号。',
  403:'当前学校账号没有这项权限。请检查授权或共享文件夹的访问权限。',
  404:'没有找到对应的 OneDrive 文件或文件夹。',
  409:'云端已有同名记录。请刷新并核对版本。',
  412:'另一窗口已更新云端资料，本次未覆盖。请刷新后核对。',
  413:'文件超过微软服务允许的大小。',
  423:'文件正在编辑中。请关闭编辑窗口后重试。',
  429:'微软服务暂时限制请求频率，请稍后重试。',
  507:'OneDrive 剩余空间不足，请清理后再试。'
};
const quotaErrors=/^(?:quotaLimitReached|notEnoughSpace|storageQuotaExceeded|insufficientStorage|quotaExceeded|storageLimitReached)$/i;
const failure=(status,code)=>{
  if(quotaErrors.test(code))status=507;
  return new GraphError(statusText[status]||'微软服务暂时不可用，请稍后重试。',status,code);
};
export function publicError(err) {
  if(err instanceof GraphError)return err.message;
  if(err?.name==='AbortError')return '本次上传已取消。';
  return '连接微软服务时遇到问题，请恢复网络后重试。';
}
export const sleep=ms=>new Promise(r=>setTimeout(r,ms));
export function itemPath(drive,id) {
  ensure((!drive||validId(drive))&&validId(id));
  return (drive?'/drives/'+encodeURIComponent(drive):'/me/drive')+'/items/'+encodeURIComponent(id);
}
export function pointer(item) {
  const d=item?.parentReference?.driveId;
  ensure(validId(d)&&validId(item?.id)&&!item.remoteItem);
  return {drive:d,id:item.id};
}
export const address=({drive,id})=>itemPath(drive,id);
export function child(ref,name) {
  ensure(typeof name==='string'&&/^[a-z0-9][a-z0-9._-]{0,149}$/i.test(name)&&!name.includes('..'));
  return address(ref)+':/'+encodeURIComponent(name);
}
export function safeUrl(input,transfer=false) {
  let target;
  try {target=new URL(input)} catch {throw new GraphError('云盘链接无效。',400)}
  ensure(target.protocol==='https:'&&!target.username&&!target.password&&!target.port&&
    ([SITE,'beijing101.sharepoint.com'].includes(target.hostname)||(transfer&&target.hostname.endsWith('.up.1drv.com'))),
    '文件地址不属于学校 OneDrive，已停止访问。');
  return target.href;
}
export function matchItem(item,ref,name,dir=false){
  ensure(item&&!item.remoteItem&&validId(item.id)&&item.parentReference?.id===ref.id&&item.parentReference.driveId===ref.drive&&
    item.name===name&&(dir?!!item.folder:!!item.file),'文件位置或类型有变化，请核对 OneDrive 工作区。');
  return item;
}
const transient=status=>[408,429,500,502,503,504].includes(status);
function retryTime(res,attempt){
  const server=Number(res?.headers?.get('Retry-After'));
  return server>0?Math.min(90000,server*1000):Math.min(15000,750*(2**attempt));
}
async function fetchTimed(url,init={},timeout=45000) {
  const controller=new AbortController();
  const stop=()=>controller.abort();
  const timer=setTimeout(stop,timeout);
  const {signal,...rest}=init;
  if(signal?.aborted)stop();
  signal?.addEventListener('abort',stop,{once:true});
  try {
    return await fetch(url,{...rest,mode:'cors',cache:'no-store',credentials:'omit',redirect:'error',referrerPolicy:'no-referrer',signal:controller.signal});
  } catch {
    if(signal?.aborted)throw new DOMException('已取消','AbortError');
    throw new GraphError('网络中断，尚未确认云端结果。请恢复连接后核对。');
  } finally {clearTimeout(timer);signal?.removeEventListener('abort',stop)}
}
export async function direct(url,init,timeout){return fetchTimed(safeUrl(url,true),init,timeout)}
export async function readJSON(item,limit=16*1024*1024) {
  ensure(item.file&&Number.isSafeInteger(item.size)&&item.size>0&&item.size<=limit,'云端记录大小异常，请核对文件。');
  const res=await direct(item['@microsoft.graph.downloadUrl']);
  if(!res.ok)throw failure(res.status);
  const length=Number(res.headers.get('content-length'));
  ensure(!length||length<=limit);
  const buf=new Uint8Array(await res.arrayBuffer());
  ensure(buf.length===item.size&&buf.length<=limit,'云端记录不完整，请重试。');
  try {return JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(buf))}
  catch {throw new GraphError('OneDrive 中的文件不是有效 JSON，已保留原文件。',422)}
}
export class Graph {
  constructor(getToken,scope=SCOPE.own){
    this.getToken=getToken;this.scope=scope;
  }
  as(scope){return new Graph(this.getToken,scope)}
  clock(){return this.syncedAt?this.syncedAt.ms+performance.now()-this.syncedAt.t:Date.now()}
  async syncClock(){
    // If Graph hides Date from the browser, the public site can supply a
    // same-origin clock without receiving any school credentials or user data.
    if(this.syncedAt)return;
    try{
      const res=await fetchTimed(PUBLIC_URL+'index.html',{method:'HEAD'},2500);
      const ms=Date.parse(res.headers.get('date'));
      if(res.ok&&Number.isFinite(ms)&&!this.syncedAt)this.syncedAt={ms,t:performance.now()};
    }catch{} // An optional clock check must not prevent access to a portfolio.
  }
  async call(path,{method='GET',body,headers={},missing=false,signal,raw=false,scope=this.scope}={}){
    ensure(typeof path==='string'&&path.startsWith('/')&&!path.includes('..')&&!path.includes('\\')&&!path.includes('#'));
    const token=await this.getToken(scope);
    const binary=body instanceof Blob||body instanceof Uint8Array;
    const req={method,signal,headers:{...(body===undefined?{}:{'Content-Type':binary?'application/octet-stream':'application/json'}),
      ...headers,Authorization:'Bearer '+token},body:body===undefined?undefined:binary?body:JSON.stringify(body)};
    for(let i=0;;i++){
      let response;
      try{response=await fetchTimed(GRAPH+path,req)}
      catch(e){if(method==='GET'&&!signal?.aborted&&i<2){await sleep(retryTime(null,i));continue}throw e}
      if(missing&&response.status===404)return null;
      if(!response.ok){
        if(method==='GET'&&transient(response.status)&&i<3){await sleep(retryTime(response,i));continue}
        const info=await response.json().catch(()=>null);
        throw failure(response.status,info?.error?.code);
      }
      // Use the service clock when the browser exposes the response date.
      const date=Date.parse(response.headers.get('date'));
      if(Number.isFinite(date))this.syncedAt={ms:date,t:performance.now()};
      if(raw)return response;
      if([204,202].includes(response.status))return null;
      return response.json();
    }
  }
  get(ref){return this.call(address(ref))}
  find(parent,name){return this.call(child(parent,name),{missing:true})}
  async folder(parent,name){
    let item=await this.find(parent,name);
    if(!item){
      try {item=await this.call(address(parent)+'/children',{method:'POST',body:{name,folder:{},'@microsoft.graph.conflictBehavior':'fail'}})}
      catch(err){if(err.status!==409)throw err;item=await this.find(parent,name)}
    }
    return matchItem(item,parent,name,true);
  }
  async list(parent){
    const path=address(parent)+'/children';
    let next=path+'?$top=200&$select=id,name,file,folder,size,createdBy,parentReference,eTag,lastModifiedDateTime';
    const items=[];
    for(let count=0;next;count++){
      ensure(count<250,'收件记录过多，请分批整理。');
      const data=await this.call(next);
      items.push(...data.value);
      const link=data['@odata.nextLink'];
      ensure(!link||link.startsWith(GRAPH+path+'?'),'OneDrive 分页链接异常。');
      next=link?.slice(GRAPH.length);
    }
    return items;
  }
  async root(){
    const root=await this.call('/me/drive/special/approot');
    ensure(root.folder&&!root.remoteItem&&new URL(safeUrl(root.webUrl)).hostname===SITE,'请选择本校的 OneDrive。');
    return this.folder(pointer(root),ROOT);
  }
  async write(parent,name,value,existing=null,limit=16*1024*1024,indent=2){
    const bytes=textBytes(JSON.stringify(value,null,indent)+'\n');
    ensure(bytes.length<=limit,'记录已达到容量限制，请联系组委会分卷。');
    if(existing){matchItem(existing,parent,name);ensure(existing.eTag)}
    const url=existing?address(pointer(existing))+'/content':child(parent,name)+':/content?@microsoft.graph.conflictBehavior=fail';
    const saved=await this.call(url,{method:'PUT',headers:existing?{'If-Match':existing.eTag}:{},body:bytes});
    ensure(saved.size===bytes.length&&saved.eTag&&(!existing||saved.id===existing.id),'写入结果未能核对，请刷新页面。');
    return matchItem(saved,parent,name);
  }
  async readGrant(ref,owner,recipient){
    ensure(guid(owner)&&guid(recipient)&&owner!==recipient);
    let result;
    try{result=await this.call(address(ref)+'/permissions')}
    catch(e){
      // Some tenants allow an explicit invite but not listing permissions.
      if([403,405,501].includes(e.status))return null;
      throw e;
    }
    const unsafe='投稿目录另有共享权限。请在学校 OneDrive 的「管理访问权限」中检查。';
    ensure(Array.isArray(result?.value)&&!result['@odata.nextLink'],unsafe);
    let verified=null;
    for(const p of result.value){
      const who=p.grantedToV2?.user||p.grantedTo?.user;
      if(!p.roles?.some(r=>['read','write','owner'].includes(r)))continue;
      ensure(!p.link&&!p.grantedToV2?.group&&!p.grantedTo?.group,unsafe);
      if(who?.id===owner||p.roles.includes('owner')&&!who?.id)continue;
      if(who?.id===recipient){
        ensure(p.roles.length===1&&p.roles[0]==='read',unsafe);
        verified={permission:p.id,user:who,mail:who.email||p.grantedToV2?.siteUser?.email||p.invitation?.email};
      }else ensure(!who?.id&&!p.grantedToV2?.siteGroup&&!p.grantedTo?.siteGroup&&!p.invitation,unsafe);
    }
    return verified;
  }
  async invite(ref,recipient,role='read') {
    ensure(['read','write'].includes(role));
    const target=guid(recipient)?{objectId:recipient}:{email:recipient};
    ensure(target.objectId||memberMail(target.email),'仅可授权给校内成员。');
    const result=await this.call(address(ref)+'/invite',{method:'POST',body:{
      recipients:[target],requireSignIn:true,sendInvitation:false,roles:[role]
    }});
    ensure(result?.value?.length===1,'尚未确认 OneDrive 的定向共享。');
    const p=result.value[0],user=p.grantedToV2?.user||p.grantedTo?.user;
    ensure(!p.error&&!p.link&&p.roles?.includes(role)&&!p.roles.includes('owner')&&
      (role==='write'||!p.roles.includes('write')),'OneDrive 未授予指定权限。');
    if(target.objectId)ensure(user?.id===target.objectId,'未能核对收件人。');
    if(target.email&&user?.email)ensure(user.email.toLowerCase()===target.email.toLowerCase(),'共享账号与收件人不一致。');
    return {permission:p.id,user,mail:user?.email||p.grantedToV2?.siteUser?.email||p.invitation?.email||target.email};
  }
  async mail(to,subject,text,attachment,pdf,routing){
    ensure(memberMail(to)&&/^(\[101ID-MF2\]|\[101ID-MF2-QA\]) [^\r\n]{1,150}$/.test(subject));
    const message={subject,body:{contentType:'HTML',content:mailBody(text)},toRecipients:[{emailAddress:{address:to}}]};
    if(routing){
      ensure(routing.to===to&&isSchoolMail(to)&&subject.startsWith(MAIL_PREFIX)&&Array.isArray(routing.bcc)&&
        ['101id-microfilm/registration/v1','101id-microfilm/receipt/v1'].includes(attachment?.schema)&&pdf instanceof Uint8Array);
      const bcc=cleanAddresses(routing.bcc);
      ensure(bcc.length===routing.bcc.length&&!bcc.includes(to.toLowerCase()),'请核对当前回执备份名单。');
      if(bcc.length)message.bccRecipients=bcc.map(mailAddress);
    }
    if(routing||attachment?.schema==='101id-microfilm/ack/v1')message.replyTo=[mailAddress(MAIN_INBOX)];
    if(attachment){
      const bytes=textBytes(JSON.stringify(attachment,null,2));
      ensure(bytes.length<=128*1024);
      const part=(name,contentType,data)=>{
        let binary='';
        for(let i=0;i<data.length;i+=16384)binary+=String.fromCharCode(...data.subarray(i,i+16384));
        return {'@odata.type':'#microsoft.graph.fileAttachment',name,contentType,contentBytes:btoa(binary)};
      };
      message.attachments=[part('receipt.json','application/json',bytes)];
      if(pdf||attachment.schema==='101id-microfilm/ack/v1'){
        ensure(pdf instanceof Uint8Array&&pdf.length<=2500000&&String.fromCharCode(...pdf.subarray(0,5))==='%PDF-',
          'PDF 回执不完整或太大，已暂停发送。');
        message.attachments.push(part('receipt.pdf','application/pdf',pdf));
      }
    }
    const response=await this.call('/me/sendMail',{method:'POST',scope:SCOPE.mail,body:{message,saveToSentItems:true},raw:true});
    ensure(response.status===202,'未收到微软的发信确认。');
  }
}

// A session URL is a short-lived capability. Keep it in the upload call only.
const SLICE=32*320*1024;
export function nextByte(ranges,total) {
  const pos=Number(/^(\d+)-\d*$/.exec(ranges?.[0]||'')?.[1]);
  ensure(Number.isSafeInteger(pos)&&pos>=0&&pos<total,'微软返回了无效的续传位置，请重新选择文件。');
  return pos;
}
export async function upload(graph,dir,name,file,progress=()=>{},signal) {
  if(signal?.aborted)throw new DOMException('已取消','AbortError');
  const path=child(dir,name);
  const finish=it=>{
    matchItem(it,dir,name);
    ensure(it.size===file.size,'上传的文件大小未能核对。');
    progress(99);
    return it;
  };
  if(file.size<=320*1024 && file instanceof Blob){
    return finish(await graph.call(path+':/content?@microsoft.graph.conflictBehavior=fail',{method:'PUT',body:file,signal}));
  }
  const session=await graph.call(path+':/createUploadSession',{method:'POST',
    body:{item:{'@microsoft.graph.conflictBehavior':'fail',name}},signal});
  const url=safeUrl(session.uploadUrl,true);
  let pos=0,attempts=0;
  try {
    while(pos<file.size){
      if(signal?.aborted)throw new DOMException('已取消','AbortError');
      const end=Math.min(pos+SLICE,file.size);
      let result;
      try{
        result=await direct(url,{method:'PUT',headers:{'Content-Range':'bytes '+pos+'-'+(end-1)+'/'+file.size},
          body:await file.slice(pos,end),signal},240000);
        if([200,201].includes(result.status))return finish(await result.json());
        if(result.status===202){
          const next=nextByte((await result.json()).nextExpectedRanges,file.size);
          if(next>pos){pos=next;attempts=0;progress(Math.min(99,Math.floor(pos/file.size*100)));continue}
        } else if(!transient(result.status)&&![404,416].includes(result.status))throw failure(result.status);
      } catch(e){if(signal?.aborted||e.status)throw e}
      // The PUT response can be lost after OneDrive has already committed it.
      if(++attempts>5)throw new GraphError('上传多次中断，请检查连接后重新选择文件。');
      await sleep(retryTime(result,attempts-1));
      let status;
      try{status=await direct(url,{signal})}catch(e){if(signal?.aborted)throw e;continue}
      if(status.status===404){
        const saved=await graph.find(dir,name);
        if(saved&&end===file.size)return finish(saved);
        throw new GraphError('上传会话已过期，请重新选择文件。',410);
      }
      if(status.ok)pos=nextByte((await status.json()).nextExpectedRanges,file.size);
      else if(!transient(status.status))throw failure(status.status);
    }
    throw new GraphError('没有收到文件完成确认。');
  } catch(e) {
    await direct(url,{method:'DELETE'},5000).catch(()=>{});
    if(signal?.aborted)throw new DOMException('已取消','AbortError');
    throw e;
  }
}

export function fileHash(item) {return item.file?.hashes?.quickXorHash||''}
export async function checkHeader(file,name=file.name){
  const suffix=name.split('.').pop().toLowerCase();
  const bytes=new Uint8Array(await (await file.slice(0,Math.min(2048,file.size))).arrayBuffer());
  const ascii=String.fromCharCode(...bytes);
  const is=(...signature)=>signature.every((b,i)=>bytes[i]===b);
  const rules={
    pdf:()=>ascii.slice(0,1024).includes('%PDF-'),
    docx:()=>is(80,75,3,4),doc:()=>is(208,207,17,224,161,177,26,225),
    mp4:()=>ascii.slice(4,8)==='ftyp',
    mov:()=>['ftyp','moov','mdat','wide','free','skip'].includes(ascii.slice(4,8)),
    png:()=>is(137,80,78,71,13,10,26,10),jpg:()=>is(255,216,255),jpeg:()=>is(255,216,255),
    webp:()=>ascii.startsWith('RIFF')&&ascii.slice(8,12)==='WEBP',
    txt:()=>!bytes.includes(0)||is(255,254)||is(254,255)
  };
  ensure(bytes.length>0&&Object.hasOwn(rules,suffix)&&rules[suffix](),'文件内容与扩展名不符，请重新导出后上传。');
}
export function rangedFile(graph,item){
  return {size:item.size,async slice(start,end){
    let url=item['@microsoft.graph.downloadUrl'];
    if(!url)url=(await graph.get(pointer(item)))['@microsoft.graph.downloadUrl'];
    const res=await direct(url,{headers:{Range:'bytes='+start+'-'+(end-1)}},120000);
    if(!res.ok)throw failure(res.status);
    ensure(res.status===206||(start===0&&end===item.size),'云盘未支持分段读取，已停止传输。');
    const blob=await res.blob();
    ensure(blob.size===end-start,'分段读取不完整。');
    return blob;
  }};
}
// Keep large videos on the Microsoft network. A bounded ranged transfer is
// used only if the provider rejects a cross-drive copy before it starts.
export async function copyTo(graph,item,dest,name,notify=()=>{},destination=graph){
  const same=it=>{
    matchItem(it,dest,name);
    ensure(it.size===item.size&&(!fileHash(item)||fileHash(it)===fileHash(item)),'归档副本与上传版本不一致，请联系组委会。');
    notify('副本已核验',1);
    return it;
  };
  const known=await destination.find(dest,name);
  if(known)return same(known);
  let monitor;
  try {
    const result=await graph.call(address(pointer(item))+'/copy',{method:'POST',raw:true,body:{
      parentReference:{driveId:dest.drive,id:dest.id},name}});
    // This optional capability stays local. Never send a bearer token or
    // follow redirects, and keep the destination size/hash check authoritative.
    const location=result?.headers?.get('Location');
    if(location)try{
      const url=new URL(safeUrl(location));
      if(/\/_api\/v2\.[01]\/monitor\//i.test(url.pathname))monitor=url.href;
    }catch{}
  } catch(e){
    if([400,403,405,501].includes(e.status)&&pointer(item).drive!==dest.drive){
      notify('正在分段传输归档副本');
      return same(await upload(destination,dest,name,rangedFile(graph,item),p=>notify('正在分段传输归档副本',p/100,p+'%')));
    }
    if(e.status!==409)throw e;
  }
  notify('等待 Microsoft 确认云端副本',0);
  for(let i=0;i<70;i++){
    await sleep(Math.min(10000,900+500*i));
    const value=await destination.find(dest,name);
    if(value?.size===item.size&&(!fileHash(item)||fileHash(value)))return same(value);
    if(i>=3&&value?.size&&fileHash(value)&&/\.docx?$/i.test(name)&&dest.drive!==pointer(item).drive)return same(value);
    if(monitor){
      try{
        const response=await direct(monitor,{},4000);
        if(!response.ok){monitor=null;continue}
        const data=await response.json(),pct=data.percentageComplete??data.percentComplete;
        if(!Number.isFinite(pct)||pct<0||pct>100){monitor=null;continue}
        if(pct===100){monitor=null;notify('云端复制完成，等待核验文件',.99)}
        else notify('Microsoft 正在复制文件',pct/100,Math.floor(pct)+'%');
      }catch{monitor=null}
    }
  }
  throw new GraphError('OneDrive 仍在后台复制，请稍后从原回执重试。');
}

// A library may change Office document properties when importing a Word file.
// If that happens, retain a verified byte-for-byte version alongside the preview.
export async function archiveCopy(graph,source,destination,folder,name,notify=()=>{}){
  try{return await copyTo(graph,source,folder,name,notify,destination)}
  catch(err){
    if(err.status!==422||!/\.docx?$/i.test(name)||pointer(source).drive===folder.drive||
      !fileHash(source)||source.size>50*1024*1024)throw err;
    const preview=await destination.find(folder,name);
    if(!preview?.file||preview.remoteItem||preview.size===source.size&&fileHash(preview)===fileHash(source))throw err;
    matchItem(preview,folder,name);
    notify('Word 副本内容有变化，正在单独保存原件');
    const rawName=name+'.original';
    const stored=await destination.find(folder,rawName)||
      await upload(destination,folder,rawName,await rangedFile(graph,source).slice(0,source.size),
        p=>notify('正在保存 Word 原件',p/100,p+'%'));
    const fresh=matchItem(await destination.get(pointer(stored)),folder,rawName);
    ensure(fresh.size===source.size&&fileHash(fresh)===fileHash(source),'Word 原件核验失败。');
    notify('Word 原件已核验',1);
    return fresh;
  }
}

// SharePoint may return only the application identity for a folder by ID.
// Re-read that exact child by path, never enumerate a participant's parent.
export async function schoolFolder(graph,ref,owner,pattern,{verifiedFile=false}={}){
  const folder=await graph.get(ref);
  ensure(folder.folder&&!folder.remoteItem&&folder.parentReference?.driveId===ref.drive&&folder.id===ref.id&&pattern.test(folder.name),
    '请核对收件目录的来源和名称。');
  if(folder.createdBy?.user?.id){
    ensure(folder.createdBy.user.id===owner,'目录所有者不匹配。');
    return folder;
  }
  const parent={drive:ref.drive,id:folder.parentReference.id};
  let childItem;
  if(validId(parent.id)){
    try{childItem=await graph.find(parent,folder.name)}
    catch(e){if(![403,404].includes(e.status))throw e}
  }
  if(childItem){
    matchItem(childItem,parent,folder.name,true);
    ensure(childItem.id===ref.id&&childItem.createdBy?.user?.id===owner,'目录所有者不匹配。');
    return childItem;
  }
  // Recipients may be able to access only this shared folder. The calling
  // code also validates the file author and every contained file individually.
  ensure(verifiedFile&&folder.createdBy?.application?.id===CLIENT,'请核对目录所有者和文件共享权限。');
  return folder;
}

export async function driveCapacity(graph,drive=''){
  try{
    ensure(!drive||validId(drive));
    const data=drive?await graph.call('/drives/'+encodeURIComponent(drive)+'?$select=id,quota'):
      await graph.call('/me/drive?$select=id,quota',{scope:SCOPE.identity});
    if(drive&&data.id!==drive)return null;
    const {total,used,remaining}=data.quota||{};
    if(!validId(data.id)||!Number.isSafeInteger(total)||total<=0||![remaining,used].every(x=>Number.isSafeInteger(x)&&x>=0))return null;
    const state=['normal','nearing','critical','exceeded'].includes(data.quota.state)?data.quota.state:'';
    return {drive:data.id,total,used,remaining,state,percent:Math.min(100,Math.round(used*100/total))};
  }catch{return null}
}
export const capacityMessage=n=>n>=1024**3?(n/1024**3).toFixed(2)+' GiB':n>=1024**2?(n/1024**2).toFixed(1)+' MiB':n>=1024?(n/1024).toFixed(1)+' KiB':n+' B';
export function requireSpace(quota,drive,bytes){
  if(quota?.drive===drive&&bytes>quota.remaining)
    throw new GraphError('本次还需存入 '+capacityMessage(bytes)+'，文档库当前仅剩 '+capacityMessage(quota.remaining)+'。可先加入待归档，或核对容量后再试。',507);
}
