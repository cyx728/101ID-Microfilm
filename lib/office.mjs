import {ensure,guid,validId,now,uuid,safeUrl,readJSON,matchItem,pointer,address,SCOPE,copyTo,
  fileHash,memberMail,publicError,schoolFolder,PUBLIC_URL,driveCapacity,requireSpace,checkHeader,rangedFile} from './graph.mjs';
import {OFFICE_DRIVE,OFFICE_ID} from './school.mjs';
import {Committee,confirmSeat,authorizedSeat,roleAllowed,readCatalog,canonicalPath} from './committee.mjs';
import {DATABASE,deliveryName,storedName,parseTicket,readEnvelope,fingerprint,validRef,sameRef,
  cleanDetails,reviewLabel,receiptFeedback,field,stageLabel,ISO,ticket} from './envelope.mjs';
const DB_NAME='database.json';
const sourceKey=ref=>ref.drive+'.'+ref.id;
export const boxLink=ref=>PUBLIC_URL+'#/inbox?box='+sourceKey(ref);
export function parseBox(text){
  const [drive,id,...more]=String(text||'').split('.');
  ensure(!more.length&&drive===OFFICE_DRIVE&&validId(id),'请使用组委会发给本人的专属目录链接。');
  return {drive,id};
}
function ownedBy(item,id){
  ensure(item?.createdBy?.user?.id===id&&(!item.lastModifiedBy?.user||item.lastModifiedBy.user.id===id),'文件创建人与修改人的校内身份不一致。');
}
function validateDB(data){
  ensure(data?.schema===DATABASE&&Array.isArray(data.entries),'组委会数据库格式有误，已停止写入。');
  data.sources??=[];data.accounts??=[];data.boxes??=[];data.pending??=[];
  ensure([data.sources,data.accounts,data.boxes,data.pending].every(Array.isArray));
  const ids=new Set(data.entries.map(e=>e.id));
  for(const row of data.pending){
    ensure(guid(row?.id)&&!ids.has(row.id)&&guid(row.project)&&ISO(row.queuedAt)&&ISO(row.submittedAt)&&
      guid(row.author?.id)&&memberMail(row.author?.mail)&&Object.hasOwn(stageLabel,row.stage)&&
      Array.isArray(row.files)&&row.files.length<=3&&parseTicket(row.code).hash===row.fingerprint);
    ids.add(row.id);
    cleanDetails(row.snapshot);
    for(const f of row.files)ensure(guid(f.id)&&validId(f.item)&&Number.isSafeInteger(f.size)&&typeof f.name==='string'&&
      typeof f.sourceVersion==='string'&&f.sourceVersion.length<512);
  }
  for(const entry of data.entries){
    ensure(guid(entry?.id)&&guid(entry.project)&&ISO(entry.receivedAt)&&ISO(entry.submittedAt)&&
      guid(entry.author?.id)&&memberMail(entry.author?.mail)&&Object.hasOwn(stageLabel,entry.stage)&&Object.hasOwn(reviewLabel,entry.review)&&
      Array.isArray(entry.files)&&entry.files.length<=3);
    cleanDetails(entry.snapshot);field(entry.memo,1200);
    for(const f of entry.files)ensure(guid(f.id)&&validId(f.archiveId)&&Number.isSafeInteger(f.size)&&typeof f.name==='string');
  }
  for(const a of data.accounts)ensure(guid(a.id)&&memberMail(a.mail)&&typeof a.paused==='boolean');
  for(const s of data.sources)ensure(validRef(s)&&guid(s.author));
  for(const box of data.boxes)ensure(validRef(box)&&box.drive===OFFICE_DRIVE&&memberMail(box.mail)&&(!box.owner||guid(box.owner)));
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
    this.studio=studio;this.seat=seat;this.local=seat?studio.shared:studio.graph;this.share=studio.shared;
    this.journal=[];this.writes=Promise.resolve();this.team=new Committee(this);
  }
  log(text){this.journal.unshift({at:now(),text});this.journal.length=Math.min(80,this.journal.length);this.onLog?.()}
  can(access='admin'){
    if(this.revoked||this.studio.closed)return false;
    if(this.seat)return authorizedSeat(this.seat,this.studio)&&roleAllowed(this.seat.role,access);
    return this.studio.identity?.id===OFFICE_ID&&this.studio.root.drive===OFFICE_DRIVE;
  }
  guard(access='admin'){
    ensure(this.can(access),'当前账号无此组委会权限。请联系收件账号核对。');
  }
  async open(){
    this.guard('board');
    if(this.seat){
      await confirmSeat(this);
      this.folder=this.seat.folder;
      if(this.seat.role==='progress'){
        this.data=await readCatalog(this.local,this.seat);return this;
      }
      this.archive=this.seat.archive;this.intake=this.seat.intake;
      this.links={};
      if(this.can()){
        const [folder,archive,intake]=await Promise.all([this.folder,this.archive,this.intake].map(r=>this.local.get(r)));
        for(const [dir,name] of [[folder,'Office'],[archive,'Archive'],[intake,'Intake']]){
          ensure(dir.folder&&dir.name===name&&canonicalPath(dir,[name]),'组委会共享目录不属于本届活动。');
          this.links[name.toLowerCase()]=safeUrl(dir.webUrl);
        }
      }
    }else if(!this.folder) {
      const [folder,archive,intake]=await Promise.all(['Office','Archive','Intake'].map(name=>this.local.folder(this.studio.root,name)));
      this.folder=pointer(folder);this.archive=pointer(archive);this.intake=pointer(intake);
      this.links={office:safeUrl(folder.webUrl),archive:safeUrl(archive.webUrl),intake:safeUrl(intake.webUrl)};
    }
    const [meta,quota]=this.seat?[await this.local.get(this.seat.db),null]:
      await Promise.all([this.local.find(this.folder,DB_NAME),driveCapacity(this.local)]);
    if(!this.seat)this.studio.quota=quota;
    ensure(meta,'总表不存在。请检查 OneDrive 版本历史或回收站，系统不会自动覆盖。');
    matchItem(meta,this.folder,DB_NAME);
    ensure(meta.createdBy?.user?.id===OFFICE_ID,'组委会总表的创建人已变化，暂停读取。');
    const data=validateDB(await readJSON(meta,48*1024*1024));
    const raw=new URL(safeUrl(meta.webUrl));
    const preview=new URL('/my',raw.origin);
    preview.searchParams.set('id',decodeURIComponent(raw.pathname));
    preview.searchParams.set('parent',decodeURIComponent(raw.pathname.slice(0,raw.pathname.lastIndexOf('/'))));
    this.links.database=preview.href;
    this.meta=meta;this.data=data;
    return this;
  }
  async checkWrite(){
    this.guard();ensure(!this.seat,'仅收件账号可以检测其个人云盘。');
    if(!this.folder)await this.open();
    const name='write-check.json',schema='101id-write-check/v1';
    const prior=await this.local.find(this.folder,name);
    if(prior){
      matchItem(prior,this.folder,name);ownedBy(prior,OFFICE_ID);
      const old=await readJSON(prior,1024);
      ensure(old.schema===schema&&ISO(old.at)&&guid(old.check)&&Object.keys(old).length===3,
        '读写检测文件已有其他内容，未覆盖。');
    }
    const payload={schema,at:now(),check:uuid()};
    try{
      const file=await this.local.write(this.folder,name,payload,prior,1024);
      const result=await this.local.get(pointer(file));
      matchItem(result,this.folder,name);ownedBy(result,OFFICE_ID);
      const value=await readJSON(result,1024);
      ensure(value.schema===schema&&value.at===payload.at&&value.check===payload.check,'未能回读本次检测文件。');
      const message='小文件写入和回读成功（'+result.size+' B）。大文件仍受学校配额限制。';
      this.log(message);return message;
    }catch(e){
      this.log('小文件检测未通过 · '+publicError(e));throw e;
    }finally{this.studio.quota=await driveCapacity(this.local)??this.studio.quota}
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
  graphFor(ref){return ref.drive===OFFICE_DRIVE?this.local:this.share}
  async inspect(code){
    this.guard();await confirmSeat(this);
    if(!this.data)await this.open();
    const {ref,hash}=parseTicket(code);
    const graph=this.graphFor(ref),meta=await graph.get(ref);
    ensure(!meta.remoteItem&&sameRef(pointer(meta),ref)&&/^entry-[0-9a-f-]{36}\.json$/.test(meta.name),'该编号没有指向合法投稿。');
    const principal=meta.createdBy?.user;
    ensure(guid(principal?.id)&&memberMail(principal.email),'未能验证文件创建人的学校账号。');
    ownedBy(meta,principal.id);
    ensure(!this.data.accounts.some(a=>a.id===principal.id&&a.paused),'该投稿账号已暂停收件。');
    const parent={drive:ref.drive,id:meta.parentReference.id};
    const box=this.data.boxes.find(v=>sameRef(v,parent));
    if(parent.drive===OFFICE_DRIVE&&(box||principal.id!==OFFICE_ID)){
      ensure(box?.active&&(box.owner?box.owner===principal.id:box.mail===principal.email.toLowerCase()),
        '专属目录与文件所有人不符，已拒绝导入。');
    }else{
      await schoolFolder(graph,parent,principal.id,/^Submitted-[a-f0-9-]{36}$/,{verifiedFile:true});
    }
    const raw=await readJSON(meta,128*1024);
    ensure(await fingerprint(raw)===hash,'投递后记录已变化，未自动覆盖，需重新提交。');
    const record=readEnvelope(raw,principal);
    ensure(meta.name===deliveryName(record.id));
    const archived=this.data.entries.find(r=>r.id===record.id);
    if(archived)ensure(archived.fingerprint===hash&&archived.author.id===record.author.id,'回执号与另一条记录冲突。');
    const pending=this.data.pending.find(r=>r.id===record.id);
    if(pending)ensure(pending.code===code&&pending.author.id===record.author.id,'待归档编号与来源不一致。');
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
        const dir=await this.local.get({drive:OFFICE_DRIVE,id:origin.folderId});
        matchItem(dir,this.archive,origin.id,true);
        const item=await this.local.get({drive:OFFICE_DRIVE,id:old.archiveId});
        matchItem(item,pointer(dir),storedName(file));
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
    const checked=await this.inspect(code);
    const {record,parent,hash,createdAt,archived,pending}=checked;
    if(archived||pending)return archived||pending;
    const files=[];
    for(const file of record.files){
      notify('检查待归档原件 '+file.name);
      const source=await this.sourceFile(checked,file);
      ensure(source.eTag||file.hash,'无法核对原件版本。');
      files.push({...file,sourceVersion:source.eTag||''});
    }
    const queuedAt=now();
    const row={...record,files,code,fingerprint:hash,queuedAt,uploadedAt:ISO(createdAt)?createdAt:null};
    const result=await this.mutate(data=>{
      const known=[...data.entries,...data.pending].find(e=>e.id===record.id);
      if(known){ensure(known.fingerprint===hash);return known}
      connectSource(data,record,parent,queuedAt);
      data.pending.unshift(row);
      return row;
    });
    this.log('已登记，原件待归档 · '+record.id.slice(0,8));
    return result;
  }
  async receive(code,notify=()=>{},{tryCopy=false}={}){
    this.guard();
    const checked=await this.inspect(code);
    const {record,parent,hash,archived,createdAt}=checked;
    if(archived)return archived;
    const graph=this.graphFor(parent),id=record.id;
    const files=[];
    for(const file of record.files){
      notify('核验 '+file.name);
      const source=await this.sourceFile(checked,file);
      files.push({file,source,reuse:await this.reusable(record,file,source)});
    }
    const folder=pointer(await this.local.folder(this.archive,id));
    ensure(folder.drive===OFFICE_DRIVE);
    const copies=[];
    let toCopy=0;
    for(const part of files){
      if(part.reuse)continue;
      const partial=await this.local.find(folder,storedName(part.file));
      if(!partial)toCopy+=part.file.size;
    }
    if(toCopy>0&&!this.seat){
      this.studio.quota=await driveCapacity(this.local);
      if(!tryCopy)requireSpace(this.studio.quota,OFFICE_DRIVE,toCopy);
    }
    for(const {file,source,reuse} of files){
      notify((reuse?'沿用已核验版本 ':'正在归档 ')+file.name);
      const item=reuse?.item??await copyTo(graph,source,folder,storedName(file),notify);
      const archiveReceipt=reuse?.receipt||id;
      copies.push({...file,sourceVersion:source.eTag||null,archiveId:item.id,archiveReceipt,
        archivePath:'Archive/'+archiveReceipt+'/'+storedName(file)});
    }
    if(!this.seat&&toCopy&&this.studio.quota)this.studio.quota=await driveCapacity(this.local)??this.studio.quota;
    const receivedAt=now();
    const entry={...record,files:copies,folderId:folder.id,fingerprint:hash,receivedAt,
      uploadedAt:ISO(createdAt)?createdAt:null,review:'new',memo:''};
    const name='receipt.json';
    const existing=await this.local.find(folder,name);
    if(existing){
      const data=await readJSON(existing,128*1024);
      ensure(data.fingerprint===hash&&data.id===id,'归档目录存在不相符的历史版本。');
      entry.receivedAt=data.receivedAt;
    }else await this.local.write(folder,name,{schema:'101id-archive/v1',...entry},null,128*1024);
    notify('正在更新报名与投稿总表');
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
    this.log(stageLabel[entry.stage]+'已归档 · '+entry.id.slice(0,8));
    return saved;
  }
  async review(id,review,memo){
    this.guard('edit');ensure(Object.hasOwn(reviewLabel,review),'请选择核对状态。');
    const result=await this.mutate(data=>{
      const r=data.entries.find(r=>r.id===id);ensure(r,'没有找到这条记录。');
      r.review=review;r.memo=field(memo,1200);r.reviewedAt=now();return r;
    },'edit');
    this.log('更新收件记录 · '+id.slice(0,8));
    return result;
  }
  async pause(id,paused){
    ensure(guid(id)&&id!==OFFICE_ID&&typeof paused==='boolean','不能停用组委会账号。');
    await this.mutate(data=>{
      const a=data.accounts.find(a=>a.id===id);ensure(a);a.paused=paused;a.modifiedAt=now();
    });
    this.log((paused?'暂停':'恢复')+'收件 · '+id.slice(0,8));
  }
  async scan(notify=()=>{},{mail=false,review='accepted',comment=''}={}){
    this.guard();
    const feedback=mail?receiptFeedback(review,comment):null;
    await this.open();
    const candidates=new Map();
    for(const source of this.data.sources)candidates.set(sourceKey(source),source);
    for(const box of this.data.boxes)if(box.active)candidates.set(sourceKey(box),box);
    let imported=0,queued=0,failed=0,seen=0,notified=0,mailFailed=0;
    if(mail)await this.share.getToken(SCOPE.mail);
    const report=e=>{failed++;this.log(publicError(e))};
    for(const source of candidates.values()){
      notify('正在同步目录 '+(++seen)+' / '+candidates.size);
      if(this.data.accounts.some(a=>a.paused&&[source.owner,source.author].includes(a.id)))continue;
      const graph=this.graphFor(source);
      let items;
      try{items=await graph.list(source)}catch(e){report(e);continue}
      for(const meta of items){
        const id=/^entry-([a-f0-9-]{36})\.json$/.exec(meta.name)?.[1];
        if(!guid(id)||!meta.file||this.data.entries.some(e=>e.id===id)||this.data.pending.some(e=>e.id===id))continue;
        try {
          ensure(meta.size<=128*1024&&meta.parentReference?.id===source.id);
          const ref=pointer(meta);
          const raw=await readJSON(await graph.get(ref),128*1024);
          const code=ticket(ref,await fingerprint(raw));
          try{
            const accepted=await this.receive(code,notify);imported++;
            if(mail&&!accepted.ack){
              notify('已归档，正在发送回执');
              try{await this.emailReceipt(accepted.id,feedback);notified++}
              catch(e){
                mailFailed++;this.log('已归档，邮件需核对 · '+accepted.id.slice(0,8)+' · '+publicError(e));
                if(e.status===412)throw e;
              }
            }
          }
          catch(e){
            if(e.status!==507)throw e;
            await this.holdEntry(code,notify);queued++;
          }
        }catch(e){if(e.status===412)throw e;report(e)}
      }
    }
    const summary='同步完成，新增 '+imported+' 条，转入待归档 '+queued+' 条，未完成 '+failed+' 项'+
      (mail?'。邮件已受理 '+notified+' 封，需核对 '+mailFailed+' 封':'');
    this.log(summary);return summary;
  }

  async provision(input){
    this.guard();await confirmSeat(this);
    const mail=String(input).trim().toLowerCase();
    ensure(memberMail(mail),'仅能分配给本校 Microsoft 365 邮箱。');
    if(!this.data)await this.open();
    const known=this.data.boxes.find(b=>b.mail===mail&&b.active);
    if(known)return known;
    ensure(!this.data.accounts.find(a=>a.mail===mail)?.paused,'请先恢复该账号的收件权限。');
    const self=[this.studio.identity.upn,this.studio.identity.schoolEmail].includes(mail);
    if(!self)await this.share.getToken(SCOPE.share);
    const dir=await this.local.folder(this.intake,'Inbox-'+uuid());
    const ref=pointer(dir);
    const grant=self?{user:{id:this.studio.identity.id}}:await this.share.invite(ref,mail,'write');
    const owner=guid(grant.user?.id)?grant.user.id:null;
    const box={...ref,mail,owner,issuer:this.studio.identity.id,active:true,createdAt:now(),permission:grant.permission||null};
    await this.local.write(ref,'binding.json',{schema:'101id-inbox/v1',mail,owner,box:ref.id,active:true});
    await this.mutate(data=>{data.boxes.unshift(box)});
    this.log('已建立独立收件目录');
    return box;
  }
  async revoke(id){
    this.guard();await confirmSeat(this);
    const box=this.data.boxes.find(b=>b.id===id&&b.active);
    ensure(box&&box.drive===OFFICE_DRIVE);
    const dir=await schoolFolder(this.local,box,box.issuer||OFFICE_ID,/^Inbox-[a-f0-9-]{36}$/);
    ensure(dir.parentReference?.id===this.intake.id);
    if(box.permission){
      ensure(/^[a-z0-9!._=-]{5,300}$/i.test(box.permission)&&!box.permission.includes('..'));
      const path=address(box)+'/permissions/'+encodeURIComponent(box.permission);
      const p=await this.share.call(path,{missing:true});
      if(p){
        const user=(p.grantedToV2||p.grantedTo)?.user;
        ensure(!p.link&&!p.roles.includes('owner')&&(box.owner?box.owner===user?.id:user?.email?.toLowerCase()===box.mail),
          '权限主体已变化，请在 OneDrive 管理访问权限。');
        await this.share.call(path,{method:'DELETE'});
      }
    }
    const binding=await this.local.find(box,'binding.json');
    if(binding)await this.local.write(box,'binding.json',{schema:'101id-inbox/v1',box:id,active:false},binding);
    await this.mutate(data=>{
      const v=data.boxes.find(b=>b.id===id);v.active=false;v.disabledAt=now();
      data.sources=data.sources.filter(s=>!sameRef(s,box));
    });
    this.log('已停用专属目录，保留已收材料');
  }
  async archiveUrl(id,fileId){
    this.guard('read');await confirmSeat(this);
    const r=this.data.entries.find(r=>r.id===id);ensure(r);
    const f=fileId?r.files.find(f=>f.id===fileId):null;
    ensure(!fileId||f);
    const origin=f?.archiveReceipt?this.data.entries.find(e=>e.id===f.archiveReceipt&&e.author.id===r.author.id&&e.project===r.project&&e.files.some(v=>v.id===f.id&&v.archiveId===f.archiveId)):r;
    ensure(origin,'原始归档版本缺失，请核对总表。');
    const folder=await this.local.get({drive:OFFICE_DRIVE,id:origin.folderId});
    matchItem(folder,this.archive,origin.id,true);
    if(!fileId)return safeUrl(folder.webUrl);
    const meta=await this.local.get({drive:OFFICE_DRIVE,id:f.archiveId});
    matchItem(meta,pointer(folder),storedName(f));
    ensure(meta.size===f.size&&(!f.hash||fileHash(meta)===f.hash));
    return safeUrl(meta['@microsoft.graph.downloadUrl'],true);
  }
  async emailReceipts(ids,{review,comment='',resend=false}={},notify=()=>{}){
    this.guard();
    const feedback=receiptFeedback(review,comment);
    const selected=[...new Set(ids)];
    ensure(selected.length&&selected.every(id=>this.data.entries.some(e=>e.id===id)),'请重新选择已归档的记录。');
    await this.share.getToken(SCOPE.mail);
    const sent=[],issues=[];
    for(const [i,id] of selected.entries()){
      notify('正在发送回执 '+(i+1)+' / '+selected.length);
      try{
        await this.emailReceipt(id,{...feedback,resend});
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
    return {sent,issues};
  }
  async emailReceipt(id,{resend=false,review,comment=''}={}){
    this.guard();await confirmSeat(this);
    const r=this.data.entries.find(e=>e.id===id);
    ensure(r&&memberMail(r.author.mail)&&guid(r.author.id),'没有找到已核验的收件人。');
    const feedback=receiptFeedback(review===undefined?(r.review==='revise'?'revise':'accepted'):review,comment);
    await this.share.getToken(SCOPE.mail);
    const folder=pointer(matchItem(await this.local.get({drive:OFFICE_DRIVE,id:r.folderId}),this.archive,r.id,true));
    const original=await readJSON(await this.local.find(folder,'receipt.json'),128*1024);
    ensure(original.author.id===r.author.id&&original.author.mail===r.author.mail&&original.fingerprint===r.fingerprint,
      '原始投稿人与当前记录不匹配，已暂停发送。');
    const notice={schema:'101id-microfilm/ack/v1',receipt:r.id,project:r.project,stage:r.stage,title:original.snapshot.title,
      submittedAt:r.submittedAt,receivedAt:r.receivedAt,...feedback,verifiedAt:now(),fingerprint:r.fingerprint,
      files:original.files.map(({kind,name,size})=>({kind,name,size})),
      notice:'组委会归档确认。核对状态不代表评审结果。'};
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
      row.ack={state,attempt,actor,at:now(),...feedback,count:(row.ack?.count||0)+(state==='sent'?1:0)};
    });
    await stamp('sending');
    try{
      await this.share.mail(original.author.mail,'[101ID-MF2] 归档回执 · '+feedback.status+' '+r.id,
        '北京一零一中国际部第二届微电影节\n\n组委会已归档《'+original.snapshot.title+'》的「'+stageLabel[r.stage]+'」记录。'+
        '\n收到的文件数量为 '+notice.files.length+'。核对状态为「'+feedback.status+'」。'+
        (feedback.comment?'\n\n组委会注释\n'+feedback.comment:'')+'\n\n回执号 '+r.id+
        '\n\n附件是 JSON 收件回执。此邮件不代表评审结果。可在「我的作品」核对材料。\n'+PUBLIC_URL+'#/works',notice);
    }catch(e){
      const definitive=e.status>=400&&e.status<500&&e.status!==408;
      await stamp(definitive?'failed':'unknown').catch(()=>{});
      this.log((definitive?'发信未完成':'发信结果待核对')+' · '+id.slice(0,8));
      throw e;
    }
    try{await stamp('sent')}
    catch{ensure(false,'微软已接受邮件，但总表未能确认发信状态。请核对已发送邮件，避免重复发送。')}
    this.log('Outlook 已接受归档通知 · '+id.slice(0,8));
  }
}
