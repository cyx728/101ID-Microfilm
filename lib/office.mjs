import {filmName,TRACKS,MAX_MATERIALS} from './rules.mjs';
import {bilingualReceipt,receiptEmail} from './receipt-copy.mjs';
import {coverField} from './alpaca.mjs';
import {child,ensure,guid,validId,now,uuid,safeUrl,readJSON,matchItem,pointer,SCOPE,PUBLIC_URL,archiveCopy,
  fileHash,memberMail,publicError,schoolFolder,driveCapacity,requireSpace,checkHeader,rangedFile} from './graph.mjs';
import {TEAM_ROOT,TEAM_OFFICE,TEAM_ARCHIVE,TEAM_SITE} from './team-site.mjs';
import {OFFICE_DRIVE,OFFICE_ID} from './school.mjs';
import {portion,materialParts,batchPart} from './operation-progress.mjs';
import {receiptPdf} from './receipt-pdf.mjs';
import {Committee,confirmSeat,authorizedSeat,roleAllowed,readCatalog,canonicalPath} from './committee.mjs';
import {DATABASE,deliveryName,storedName,parseTicket,readEnvelope,fingerprint,validRef,sameRef,
  cleanDetails,reviewLabel,receiptFeedback,field,stageLabel,ISO,ticket} from './envelope.mjs';
const DB_NAME='database.json';
const archiveName=f=>storedName(f)+(f.originalBytes&&/\.docx?$/i.test(f.name)?'.original':'');
const sourceKey=ref=>ref.drive+'.'+ref.id;
function ownedBy(item,id){
  ensure(item?.createdBy?.user?.id===id&&(!item.lastModifiedBy?.user||item.lastModifiedBy.user.id===id),'文件创建人与修改人的校内身份不一致。');
}
function validateDB(data){
  ensure(data?.schema===DATABASE&&Array.isArray(data.entries),'组委会数据库格式有误，已停止写入。');
  data.sources??=[];data.accounts??=[];data.pending??=[];
  ensure([data.sources,data.accounts,data.pending].every(Array.isArray));
  const ids=new Set(data.entries.map(e=>e.id));
  for(const row of data.pending){
    ensure(guid(row?.id)&&!ids.has(row.id)&&guid(row.project)&&ISO(row.queuedAt)&&ISO(row.submittedAt)&&
      guid(row.author?.id)&&memberMail(row.author?.mail)&&Object.hasOwn(stageLabel,row.stage)&&
      Array.isArray(row.files)&&row.files.length<=MAX_MATERIALS&&parseTicket(row.code).hash===row.fingerprint);
    ids.add(row.id);
    cleanDetails(row.snapshot);
    for(const f of row.files)ensure(guid(f.id)&&validId(f.item)&&Number.isSafeInteger(f.size)&&typeof f.name==='string'&&
      typeof f.sourceVersion==='string'&&f.sourceVersion.length<512);
  }
  for(const entry of data.entries){
    ensure(guid(entry?.id)&&guid(entry.project)&&ISO(entry.receivedAt)&&ISO(entry.submittedAt)&&
      guid(entry.author?.id)&&memberMail(entry.author?.mail)&&Object.hasOwn(stageLabel,entry.stage)&&Object.hasOwn(reviewLabel,entry.review)&&
      Array.isArray(entry.files)&&entry.files.length<=MAX_MATERIALS);
    cleanDetails(entry.snapshot);field(entry.memo,1200);
    for(const f of entry.files)ensure(guid(f.id)&&validId(f.archiveId)&&Number.isSafeInteger(f.size)&&typeof f.name==='string');
  }
  for(const a of data.accounts)ensure(guid(a.id)&&memberMail(a.mail)&&typeof a.paused==='boolean');
  for(const s of data.sources)ensure(validRef(s)&&guid(s.author));
  return data;
}
function connectSource(data,record,parent,time){
  const account=data.accounts.find(a=>a.id===record.author.id);
  ensure(!account?.paused,'该账号已暂停收件。');
  if(!account)data.accounts.push({...record.author,paused:false,joinedAt:time});
  const prior=data.sources.find(s=>sameRef(s,parent));
  if(prior)ensure(prior.author===record.author.id,'来源目录已绑定其他投稿账号。');
  else data.sources.push({...parent,author:record.author.id});
}

export class Office {
  constructor(studio,seat=null){
    ensure(seat?authorizedSeat(seat,studio):studio.identity?.organizer&&studio.identity.id===OFFICE_ID&&studio.root?.drive===OFFICE_DRIVE,'请使用组委会学校账号。');
    this.studio=studio;this.seat=seat;this.local=studio.graph;this.share=studio.shared;
    this.journal=[];this.writes=Promise.resolve();this.team=new Committee(this);
  }
  log(text){this.journal.unshift({at:now(),text});this.journal.length=Math.min(80,this.journal.length);this.onLog?.()}
  can(access='admin'){
    if(this.revoked||this.studio.closed)return false;
    if(this.seat)return authorizedSeat(this.seat,this.studio)&&roleAllowed(this.seat.role,access);
    return this.studio.identity?.id===OFFICE_ID&&this.studio.root.drive===OFFICE_DRIVE;
  }
  guard(access='admin'){
    ensure(this.can(access),'当前账号无此组委会权限。请联系组委会负责人核对。');
  }
  async open(){
    this.guard('board');
    if(this.seat)await confirmSeat(this);
    this.folder=TEAM_OFFICE;
    if(this.seat?.role==='progress'){
      this.data=await readCatalog(this.local,this.seat);return this;
    }
    this.archive=TEAM_ARCHIVE;
    if(!this.links){
      const links={};
      if(this.can()){
        const [folder,archive]=await Promise.all([this.folder,this.archive].map(r=>this.local.get(r)));
        for(const [dir,name] of [[folder,'Office'],[archive,'Archive']]){
          matchItem(dir,TEAM_ROOT,name,true);
          ensure(canonicalPath(dir,[name]),'组委会共享目录不属于本届活动。');
          links[name.toLowerCase()]=safeUrl(dir.webUrl);
        }
      }
      this.links=links;
    }
    const meta=this.seat?await this.local.get(this.seat.db):await this.local.find(this.folder,DB_NAME);
    ensure(meta,'总表不存在。请检查团队 SharePoint 版本历史或回收站，系统不会自动覆盖。');
    matchItem(meta,this.folder,DB_NAME);
    ensure(canonicalPath(meta,['Office',DB_NAME])&&meta.createdBy?.user?.id===OFFICE_ID,'组委会总表的来源已变化，暂停读取。');
    const data=validateDB(await readJSON(meta,48*1024*1024));
    const raw=new URL(safeUrl(meta.webUrl));
    const preview=new URL(TEAM_SITE+'/Shared%20Documents/Forms/AllItems.aspx');
    preview.searchParams.set('id',decodeURIComponent(raw.pathname));
    preview.searchParams.set('parent',decodeURIComponent(raw.pathname.slice(0,raw.pathname.lastIndexOf('/'))));
    this.links.database=preview.href;
    this.meta=meta;this.data=data;
    return this;
  }
  async checkWrite(notify=()=>{}){
    notify('连接组委会文档库',0);
    this.guard();ensure(!this.seat,'仅归档账号可以检测组委会文档库。');
    if(!this.folder)await this.open();
    const name='write-check.json',schema='101id-write-check/v1';
    notify('正在核对检测文件',.15);
    const prior=await this.local.find(this.folder,name);
    if(prior){
      matchItem(prior,this.folder,name);ownedBy(prior,OFFICE_ID);
      const old=await readJSON(prior,1024);
      ensure(old.schema===schema&&ISO(old.at)&&guid(old.check)&&Object.keys(old).length===3,
        '读写检测文件已有其他内容，未覆盖。');
    }
    const payload={schema,at:now(),check:uuid()};
    try{
      notify('正在写入检测文件',.4);
      const file=await this.local.write(this.folder,name,payload,prior,1024);
      notify('正在回读并核验检测结果',.7);
      const result=await this.local.get(pointer(file));
      matchItem(result,this.folder,name);ownedBy(result,OFFICE_ID);
      const value=await readJSON(result,1024);
      ensure(value.schema===schema&&value.at===payload.at&&value.check===payload.check,'未能回读本次检测文件。');
      const message='小文件写入和回读成功（'+result.size+' B）。大文件仍受学校配额限制。';
      notify('读写核验通过',1);this.log(message);return message;
    }catch(e){
      this.log('小文件检测未通过 – '+publicError(e));throw e;
    }
  }
  mutate(fn,access='admin'){
    const work=this.writes.then(async()=>{
      this.guard(access);await confirmSeat(this);
      if(!this.data)await this.open();
      const previous=this.meta;
      const next=structuredClone(this.data);
      const result=fn(next);
      next.updatedAt=now();
      validateDB(next);
      this.meta=await this.local.write(this.folder,DB_NAME,next,previous,48*1024*1024);
      const changed=(next.entries.length!==this.data.entries.length||next.pending.length!==this.data.pending.length);
      this.data=next;
      if(changed&&this.can()){
        try{
          if(await this.local.find(this.folder,'film-index.json'))await this.team.publish();
        }catch{this.log('总表已保存。进度摘要未更新，请在组委会成员页手动同步。')}
      }
      return result;
    });
    this.writes=work.catch(()=>{});return work;
  }
  graphFor(ref){return ref.drive===OFFICE_DRIVE&&!this.seat?this.studio.graph:this.share}
  async inspect(code,notify=()=>{}){
    notify('核对组委会权限',0);
    this.guard();await confirmSeat(this);
    if(!this.data)await this.open();
    const {ref,hash}=parseTicket(code);
    notify('读取投稿记录与创建人',.2);
    const graph=this.graphFor(ref),meta=await graph.get(ref);
    ensure(!meta.remoteItem&&sameRef(pointer(meta),ref)&&/^entry-[0-9a-f-]{36}\.json$/.test(meta.name),'该编号没有指向合法投稿。');
    const principal=meta.createdBy?.user;
    ensure(guid(principal?.id)&&memberMail(principal.email),'未能验证文件创建人的学校账号。');
    ownedBy(meta,principal.id);
    ensure(!this.data.accounts.some(a=>a.id===principal.id&&a.paused),'该投稿账号已暂停收件。');
    const parent={drive:ref.drive,id:meta.parentReference.id};
    ensure(parent.drive!==OFFICE_DRIVE||principal.id===OFFICE_ID,'该投稿目录不属于当前投稿人。');
    notify('核对原件目录与校内身份',.45);
    await schoolFolder(graph,parent,principal.id,/^Submitted-[a-f0-9-]{36}$/,{verifiedFile:true});
    notify('比对投稿清单与历史记录',.75);
    const raw=await readJSON(meta,128*1024);
    ensure(await fingerprint(raw)===hash,'投递后记录已变化，未自动覆盖，需重新提交。');
    const record=readEnvelope(raw,principal);
    ensure(meta.name===deliveryName(record.id));
    const archived=this.data.entries.find(r=>r.id===record.id);
    if(archived)ensure(archived.fingerprint===hash&&archived.author.id===record.author.id,'回执号与另一条记录冲突。');
    const pending=this.data.pending.find(r=>r.id===record.id);
    if(pending)ensure(pending.code===code&&pending.author.id===record.author.id,'待归档编号与来源不一致。');
    notify('投稿来源已核验',1);
    return {record,parent,hash,archived,pending,code,createdAt:meta.createdDateTime};
  }
  async reusable(record,file,source){
    if(!source.eTag||!file.hash)return null;
    for(const prior of this.data.entries){
      if(prior.project!==record.project||prior.author.id!==record.author.id)continue;
      const old=prior.files.find(f=>f.id===file.id&&f.item===file.item&&f.kind===file.kind&&f.size===file.size&&
        f.hash===file.hash&&f.sourceVersion===source.eTag);
      if(!old)continue;
      const origin=this.data.entries.find(e=>e.id===(old.archiveReceipt||prior.id)&&
        e.author.id===record.author.id&&e.project===record.project&&e.files.some(f=>f.archiveId===old.archiveId&&f.id===file.id));
      if(!origin)continue;
      try{
        const dir=await this.local.get({drive:this.archive.drive,id:origin.folderId});
        matchItem(dir,this.archive,origin.id,true);
        const item=await this.local.get({drive:this.archive.drive,id:old.archiveId});
        matchItem(item,pointer(dir),archiveName(old));
        if(item.size===file.size&&fileHash(item)===file.hash)return {item,receipt:origin.id};
      }catch(e){if(e.status!==404)throw e}
    }
    return null;
  }
  async sourceFile(checked,file){
    const {parent,record,pending}=checked,graph=this.graphFor(parent);
    const source=await graph.get({drive:parent.drive,id:file.item});
    matchItem(source,parent,storedName(file));ownedBy(source,record.author.id);
    ensure(source.size===file.size&&(!file.hash||fileHash(source)===file.hash),'材料内容或大小与投递记录有出入。');
    if(pending){
      const old=pending.files.find(f=>f.item===file.item&&f.id===file.id);
      ensure(old&&old.sourceVersion===(source.eTag||''),'待归档原件已变更，需投稿人提交新版本。');
    }
    await checkHeader(rangedFile(graph,source),file.name);
    return source;
  }
  async original(code,id){
    const checked=await this.inspect(code);
    const file=checked.record.files.find(f=>f.id===id);
    ensure(file,'原件不属于这份投稿。');
    const item=await this.sourceFile(checked,file);
    return {url:safeUrl(item['@microsoft.graph.downloadUrl'],true),name:file.name};
  }
  async holdEntry(code,notify=()=>{}){
    const checked=await this.inspect(code,portion(notify,0,.35));
    const {record,parent,hash,createdAt,archived,pending}=checked;
    if(archived||pending){notify('该记录已登记',1);return archived||pending}
    const files=[];
    for(const [i,file] of record.files.entries()){
      batchPart(portion(notify,.35,.8),i,record.files.length,'原件')('核验 '+file.name,0);
      const source=await this.sourceFile(checked,file);
      ensure(source.eTag||file.hash,'无法核对原件版本。');
      files.push({...file,sourceVersion:source.eTag||''});
    }
    const queuedAt=now();
    const row={...record,files,code,fingerprint:hash,queuedAt,uploadedAt:ISO(createdAt)?createdAt:null};
    notify('保存待归档记录',.8);
    const result=await this.mutate(data=>{
      const known=[...data.entries,...data.pending].find(e=>e.id===record.id);
      if(known){ensure(known.fingerprint===hash);return known}
      connectSource(data,record,parent,queuedAt);
      data.pending.unshift(row);
      return row;
    });
    this.log('已登记，原件待归档 – '+record.id.slice(0,8));
    notify('已登记，原件待归档',1);
    return result;
  }
  async receive(code,notify=()=>{},{tryCopy=false}={}){
    this.guard();
    const checked=await this.inspect(code,portion(notify,0,.12));
    const {record,parent,hash,archived,createdAt}=checked;
    if(archived){notify('该投稿已归档',1);return archived}
    const graph=this.graphFor(parent),id=record.id;
    const files=[];
    for(const [i,file] of record.files.entries()){
      batchPart(portion(notify,.12,.25),i,record.files.length,'原件')('核验 '+file.name,0);
      const source=await this.sourceFile(checked,file);
      files.push({file,source,reuse:await this.reusable(record,file,source)});
    }
    notify('准备归档目录并核对可用空间',.25);
    const folder=pointer(await this.local.folder(this.archive,id));
    ensure(folder.drive===this.archive.drive);
    const copies=[];
    let toCopy=0;
    for(const part of files){
      if(part.reuse)continue;
      const partial=await this.local.find(folder,storedName(part.file));
      if(!partial)toCopy+=part.file.size;
    }
    if(toCopy>0&&!tryCopy){
      this.quota=await driveCapacity(this.local,folder.drive);
      requireSpace(this.quota,folder.drive,toCopy);
    }
    const parts=materialParts(portion(notify,.30,.79),record.files);
    for(const [i,{file,source,reuse}] of files.entries()){
      const update=parts[i];
      update((reuse?'沿用已核验版本 ':'正在归档 ')+file.name,0);
      const item=reuse?.item??await archiveCopy(graph,source,this.local,folder,storedName(file),portion(update,0,1,file.name));
      if(reuse)update('已核验并沿用 '+file.name,1);
      const archiveReceipt=reuse?.receipt||id;
      copies.push({...file,sourceVersion:source.eTag||null,archiveId:item.id,archiveReceipt,
        ...(item.name===storedName(file)+'.original'?{originalBytes:true}:{}),archivePath:'Archive/'+archiveReceipt+'/'+item.name});
    }
    const receivedAt=now();
    const entry={...record,files:copies,folderId:folder.id,fingerprint:hash,receivedAt,
      uploadedAt:ISO(createdAt)?createdAt:null,review:'new',memo:''};
    notify('正在保存归档回执',files.length ? .79 : .4);
    const name='receipt.json';
    const existing=await this.local.find(folder,name);
    if(existing){
      const data=await readJSON(existing,128*1024);
      ensure(data.fingerprint===hash&&data.id===id&&(!data.illustration||data.illustration===entry.illustration),'归档目录存在不相符的历史版本。');
      entry.receivedAt=data.receivedAt;
    }else await this.local.write(folder,name,bilingualReceipt({schema:'101id-archive/v1',...entry}),null,128*1024);
    notify('正在生成 PDF 归档回执',files.length ? .84 : .6);
    try{
      const pdfName='receipt.pdf';
      if(!await this.local.find(folder,pdfName)){
        const pdf=await receiptPdf(entry);
        const copy=await this.local.call(child(folder,pdfName)+':/content?@microsoft.graph.conflictBehavior=fail',
          {method:'PUT',body:new Blob([pdf],{type:'application/pdf'})});
        ensure(matchItem(copy,folder,pdfName).size===pdf.length);
      }
    }catch{
      this.log('PDF 副本未能保存，仍可在归档详情下载 – '+id.slice(0,8));
    }
    notify('正在更新报名与投稿总表',.92);
    const saved=await this.mutate(data=>{
      const known=data.entries.find(e=>e.id===id);
      if(known){ensure(known.fingerprint===hash);return known}
      connectSource(data,record,parent,receivedAt);
      const waiting=data.pending.find(q=>q.id===id);
      if(waiting){
        ensure(waiting.code===code,'待归档来源已变化，请刷新后核对。');
        data.pending=data.pending.filter(q=>q.id!==id);
      }
      data.entries.unshift(entry);
      return entry;
    });
    this.log(stageLabel[entry.stage]+'已归档 – '+entry.id.slice(0,8));
    notify('材料和总表已归档',1);
    return saved;
  }
  async review(id,review,memo){
    this.guard('edit');ensure(Object.hasOwn(reviewLabel,review),'请选择核对状态。');
    const result=await this.mutate(data=>{
      const r=data.entries.find(r=>r.id===id);ensure(r,'没有找到这条记录。');
      r.review=review;r.memo=field(memo,1200);r.reviewedAt=now();return r;
    },'edit');
    this.log('更新收件记录 – '+id.slice(0,8));
    return result;
  }
  async pause(id,paused){
    ensure(guid(id)&&id!==OFFICE_ID&&typeof paused==='boolean','不能停用组委会账号。');
    await this.mutate(data=>{
      const a=data.accounts.find(a=>a.id===id);ensure(a);a.paused=paused;a.modifiedAt=now();
    });
    this.log((paused?'暂停':'恢复')+'收件 – '+id.slice(0,8));
  }
  async scan(notify=()=>{},{mail=false,review='accepted',comment='',commentEn=''}={}){
    this.guard();
    const feedback=mail?receiptFeedback(review,comment,commentEn):null;
    notify('正在读取组委会总表',0);
    await this.open();
    const candidates=new Map();
    for(const source of this.data.sources)candidates.set(sourceKey(source),source);
    let imported=0,queued=0,failed=0,seen=0,notified=0,mailFailed=0;
    if(mail)await this.share.getToken(SCOPE.mail);
    const report=e=>{failed++;this.log(publicError(e))};
    for(const source of candidates.values()){
      const directory=batchPart(portion(notify,.04,.99),seen++,candidates.size,'目录');
      directory('正在读取投稿目录',0);
      if(this.data.accounts.some(a=>a.paused&&[source.owner,source.author].includes(a.id)))continue;
      const graph=this.graphFor(source);
      let items;
      try{items=await graph.list(source)}catch(e){report(e);continue}
      const known=new Set([...this.data.entries,...this.data.pending].map(e=>e.id));
      const todo=items.filter(meta=>{
        const id=/^entry-([a-f0-9-]{36})\.json$/.exec(meta.name)?.[1];
        return guid(id)&&meta.file&&!known.has(id);
      });
      for(const [i,meta] of todo.entries()){
        const update=batchPart(portion(directory,.1,1),i,todo.length,'记录');
        update('正在读取新投稿',0);
        try {
          ensure(meta.size<=128*1024&&meta.parentReference?.id===source.id);
          const ref=pointer(meta);
          const raw=await readJSON(await graph.get(ref),128*1024);
          const code=ticket(ref,await fingerprint(raw));
          try{
            const accepted=await this.receive(code,portion(update,.05,mail ? .72 : 1));imported++;
            if(mail&&!accepted.ack){
              try{await this.emailReceipt(accepted.id,feedback,portion(update,.72,1));notified++}
              catch(e){
                mailFailed++;this.log('已归档，邮件需核对 – '+accepted.id.slice(0,8)+' – '+publicError(e));
                if(e.status===412)throw e;
              }
            }
          }
          catch(e){
            if(e.status!==507)throw e;
            await this.holdEntry(code,portion(update,.72,1));queued++;
          }
        }catch(e){if(e.status===412)throw e;report(e)}
      }
    }
    const summary='同步完成，新增 '+imported+' 条，转入待归档 '+queued+' 条，未完成 '+failed+' 项'+
      (mail?'。邮件已受理 '+notified+' 封，需核对 '+mailFailed+' 封':'');
    notify(summary,failed||mailFailed ? .99 : 1);this.log(summary);return summary;
  }

  async archiveUrl(id,fileId){
    this.guard('read');await confirmSeat(this);
    const r=this.data.entries.find(r=>r.id===id);ensure(r);
    const f=fileId?r.files.find(f=>f.id===fileId):null;
    ensure(!fileId||f);
    const origin=f?.archiveReceipt?this.data.entries.find(e=>e.id===f.archiveReceipt&&e.author.id===r.author.id&&e.project===r.project&&e.files.some(v=>v.id===f.id&&v.archiveId===f.archiveId)):r;
    ensure(origin,'原始归档版本缺失，请核对总表。');
    const folder=await this.local.get({drive:this.archive.drive,id:origin.folderId});
    matchItem(folder,this.archive,origin.id,true);
    if(!fileId)return safeUrl(folder.webUrl);
    const meta=await this.local.get({drive:this.archive.drive,id:f.archiveId});
    matchItem(meta,pointer(folder),archiveName(f));
    ensure(meta.size===f.size&&(!f.hash||fileHash(meta)===f.hash));
    return safeUrl(meta['@microsoft.graph.downloadUrl'],true);
  }
  async emailReceipts(ids,{review,comment='',commentEn='',resend=false}={},notify=()=>{}){
    this.guard();
    const feedback=receiptFeedback(review,comment,commentEn);
    const selected=[...new Set(ids)];
    ensure(selected.length&&selected.every(id=>this.data.entries.some(e=>e.id===id)),'请重新选择已归档的记录。');
    notify('正在核对发信权限',0);
    await this.share.getToken(SCOPE.mail);
    const sent=[],issues=[];
    for(const [i,id] of selected.entries()){
      const update=batchPart(portion(notify,.03,.99),i,selected.length,'回执');
      try{
        await this.emailReceipt(id,{...feedback,resend},update);
        sent.push(id);
      }catch(e){
        issues.push({id,message:publicError(e)});
        if(this.revoked||[401,412,429,507].includes(e.status)){
          if(!i&&e.status===401)throw e;
          for(const rest of selected.slice(i+1))issues.push({id:rest,message:'尚未发送，请在恢复连接或刷新总表后处理。'});
          break;
        }
      }
    }
    if(!issues.length)notify('Outlook 已受理全部回执',1,'共 '+sent.length+' 封');
    return {sent,issues};
  }
  async emailReceipt(id,{resend=false,review,comment='',commentEn=''}={},notify=()=>{}){
    notify('正在核验收件人和归档记录',0);
    this.guard();await confirmSeat(this);
    const r=this.data.entries.find(e=>e.id===id);
    ensure(r&&memberMail(r.author.mail)&&guid(r.author.id),'没有找到已核验的收件人。');
    const feedback=receiptFeedback(review===undefined?(r.review==='revise'?'revise':'accepted'):review,comment,commentEn);
    await this.share.getToken(SCOPE.mail);
    const folder=pointer(matchItem(await this.local.get({drive:this.archive.drive,id:r.folderId}),this.archive,r.id,true));
    const original=await readJSON(await this.local.find(folder,'receipt.json'),128*1024);
    ensure(original.id===r.id&&original.author.id===r.author.id&&original.author.mail===r.author.mail&&original.fingerprint===r.fingerprint&&
      (!original.illustration||!r.illustration||original.illustration===r.illustration),
      '原始投稿人与当前记录不匹配，已暂停发送。');
    const notice=bilingualReceipt({schema:'101id-microfilm/ack/v1',receipt:r.id,project:r.project,stage:r.stage,title:filmName(original.snapshot),
      trackTitle:TRACKS[original.snapshot.track]?.title,submittedAt:r.submittedAt,receivedAt:r.receivedAt,...feedback,verifiedAt:now(),fingerprint:r.fingerprint,
      ...coverField(original.illustration?original:r),
      files:original.files.map(({kind,name,size})=>({kind,name,size})),
      notice:'组委会归档确认。核对状态不代表评审结果。'});
    // Render and validate both attachments before reserving an Outlook send.
    notify('正在生成 PDF 和 JSON 回执',.26);
    let pdf;
    try{pdf=await receiptPdf(notice)}
    catch{ensure(false,'未能生成 PDF 回执，未发信。请检查排版资源后重试。')}
    ensure(pdf.length<=2500000,'PDF 回执过大，未发信。请精简注释后重试。');
    const attempt=uuid(),actor=this.studio.identity.id;
    // Reserve exactly this message before asking Outlook. Never retry an ambiguous send.
    const stamp=async state=>this.mutate(data=>{
      const row=data.entries.find(v=>v.id===id);
      ensure(row&&row.fingerprint===r.fingerprint&&row.review===(state==='sending'?r.review:feedback.review),'收件状态已改变，请重新核对。');
      if(state==='sending'){
        const busy=row.ack?.state==='sending'&&Date.now()-Date.parse(row.ack.at)<300000;
        ensure(!busy,'这份回执正在发送，请稍后在已发送邮件中核对。');
        ensure(!row.ack||row.ack.state==='failed'||resend,'已发信或结果待确认，请先核对已发送邮件。');
        row.review=feedback.review;row.reviewedAt=now();
      }else ensure(row.ack?.attempt===attempt,'发信记录已更新，请查阅已发送邮件。');
      row.ack={state,attempt,actor,at:now(),verifiedAt:notice.verifiedAt,...feedback,count:(row.ack?.count||0)+(state==='sent'?1:0)};
    });
    notify('正在登记本次发信',.45);
    await stamp('sending');
    try{
      notify('等待 Outlook 确认发送',.62);
      const {subject,text}=receiptEmail(notice,PUBLIC_URL+'#/works');
      await this.share.mail(original.author.mail,subject,text,notice,pdf);
    }catch(e){
      const definitive=e.status>=400&&e.status<500&&e.status!==408;
      await stamp(definitive?'failed':'unknown').catch(()=>{});
      this.log((definitive?'发信未完成':'发信结果待核对')+' – '+id.slice(0,8));
      throw e;
    }
    notify('正在更新发信状态',.86);
    try{await stamp('sent')}
    catch{ensure(false,'微软已接受邮件，但总表未能确认发信状态。请核对已发送邮件，避免重复发送。')}
    this.log('Outlook 已接受归档通知 – '+id.slice(0,8));
    notify('邮件已受理，发信记录已保存',1);
  }
}
