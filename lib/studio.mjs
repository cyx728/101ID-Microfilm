import {syncAlbum} from './sticker-sync.mjs';
import {portion,materialParts} from './operation-progress.mjs';
import {illustrateReceipt,canFeature,dailyReward} from './receipt.mjs';
import {beijingDay,findArtwork,ARTWORK} from './alpaca.mjs';
import {GraphError,ensure,guid,uuid,now,pointer,address,matchItem,readJSON,safeUrl,upload,checkHeader,fileHash,SCOPE,copyTo,publicError,driveCapacity,PUBLIC_URL} from './graph.mjs';
import {roles} from './committee.mjs';
import {queueCredits,syncCredits} from './crew-sharing.mjs';
import {OFFICE_ID,OFFICE_DRIVE,officeAddress as archiveAddress,isOfficeAddress as isArchiveAddress,webDistribution} from './school.mjs';
import {MAIN_INBOX,receiptMessage} from './mail-policy.mjs';
import {receiptPdf} from './receipt-pdf.mjs';
import {sameTitle,validateFile,validateSubmission,pullFromPriority,formChangeTime,submissionBlock} from './rules.mjs';
import {PORTFOLIO,SIGNUP,taskCounts,cleanDetails,cleanStep,checkPortfolio,records,field,deliveryName,storedName,
  material,makeEnvelope,fingerprint,ticket,officeLink,cloudReceipt,sent} from './envelope.mjs';

const PORT='portfolio.json';
const GRANT='album-grant.json';
// This one-off grant lives in the recipient's private Studio folder. A committee
// role, a shared file or a copy in another member's drive cannot activate it.
async function personalGrant(graph,base,identity){
  if(identity.kind!=='school'||identity.id!==OFFICE_ID||base.drive!==OFFICE_DRIVE)return;
  const item=await graph.find(base,GRANT);
  if(!item)return;
  const gift=await readJSON(matchItem(item,base,GRANT),16*1024);
  ensure(gift?.schema==='101id-album-grant/v1'&&gift.owner===identity.id&&
    typeof gift.at==='string'&&Number.isFinite(Date.parse(gift.at))&&new Date(gift.at).toISOString()===gift.at&&
    Array.isArray(gift.keys)&&gift.keys.length>0&&gift.keys.length<=ARTWORK.length&&
    new Set(gift.keys).size===gift.keys.length&&gift.keys.every(findArtwork));
  return Object.freeze({owner:identity.id,at:gift.at,keys:Object.freeze(gift.keys)});
}
const receipt=(project,stage,body={})=>{
  const time=now();
  return {id:uuid(),stage,revision:project.revision,submittedAt:time,snapshot:cleanDetails(project,{registration:true}),
    checked:[],note:'',answer:'',fileIds:[],confirmed:false,taskCounts:taskCounts(project),...body,delivery:{state:'queued',updatedAt:time}};
};
const needsRefresh=()=>new GraphError('另一窗口更新了个人云盘。为保护新版本，请刷新后核对。',412);

export class Studio {
  constructor(graph,identity,onChange=()=>{}){
    this.graph=graph;this.identity=identity;this.onChange=onChange;
    this.writes=Promise.resolve();this.inflight=new Set();this.permission=new Set();
    this.shared=graph.as(SCOPE.share);this.closed=false;
  }
  async open(){
    const [root,quota]=await Promise.all([this.graph.root(),driveCapacity(this.graph),this.graph.syncClock?.()]);
    this.quota=quota;
    const base=await this.graph.folder(pointer(root),'Studio');
    ensure(root.parentReference?.driveId===base.parentReference?.driveId);
    if(this.identity.organizer)ensure(this.identity.id===OFFICE_ID&&pointer(root).drive===OFFICE_DRIVE);
    this.base=pointer(base);this.root=pointer(root);this.url=safeUrl(base.webUrl);
    // A failure of the optional gift must not block access to films or receipts.
    [this.meta,this.grant]=await Promise.all([this.graph.find(this.base,PORT),
      personalGrant(this.graph,this.base,this.identity).catch(()=>null)]);
    if(!this.meta) {
      const empty={schema:PORTFOLIO,owner:this.identity.id,createdAt:now(),outbox:uuid(),profile:{},projects:[]};
      try{this.meta=await this.graph.write(this.base,PORT,empty);this.data=empty}
      catch(err){if(err.status!==409)throw err;this.meta=await this.graph.find(this.base,PORT)}
    }
    matchItem(this.meta,this.base,PORT);
    if(!this.data)this.data=checkPortfolio(await readJSON(this.meta),this.identity.id);
    this.loginTime=now();
    this.emit();
    for(const project of this.data.projects)if(project.crewSync?.pending)syncCredits(this,project.id);
    return this;
  }
  emit(){
    if(this.closed)return;
    const user={...this.identity,email:this.data.profile?.email??this.identity.schoolEmail,phone:this.data.profile?.phone||'',
      createdAt:this.data.createdAt,lastLogin:this.loginTime,cloud:true,featured:this.data.profile?.featured||''};
    if(this.office?.seat&&this.office.can('board')){
      user.organizer=true;user.role=roles[this.office.seat.role].title;
    }
    syncAlbum(this);
    this.onChange(user,structuredClone(this.data.projects),structuredClone(this.data.checkins||[]));
  }
  update(fn,{claimDay}={}){
    const work=this.writes.then(async()=>{
      ensure(!this.closed,'会话已结束，请重新登录。');
      if(this.conflict)throw needsRefresh();
      const existing=claimDay&&this.data.checkins?.find(item=>item.day===claimDay);
      if(existing)return existing;
      const next=structuredClone(this.data),result=fn(next);
      next.updatedAt=now();
      checkPortfolio(next,this.identity.id);
      try{this.meta=await this.graph.write(this.base,PORT,next,this.meta)}
      catch(e){
        if(e.status!==412)throw e;
        // Another device may have saved this exact day first. Read the winner,
        // never retry a stale write or overwrite a change to a film or profile.
        if(claimDay){
          const meta=matchItem(await this.graph.find(this.base,PORT),this.base,PORT);
          const latest=checkPortfolio(await readJSON(meta),this.identity.id);
          const saved=latest.checkins?.find(item=>item.day===claimDay);
          if(saved){
            this.meta=meta;this.data=latest;this.emit();
            return saved;
          }
        }
        this.conflict=true;throw needsRefresh();
      }
      this.data=next;this.emit();return result;
    });
    this.writes=work.catch(()=>{});return work;
  }
  checkIn(){
    ensure(this.identity.kind==='school'&&!this.identity.mustChange,'请先完成校内身份验证。');
    const ms=this.graph.clock?.()??Date.now();
    return this.update(data=>{
      const checkins=data.checkins??=[];
      const reward=dailyReward(data.projects,checkins,ms,this.grant);
      checkins.unshift(reward);
      return reward;
    },{claimDay:beijingDay(ms)});
  }
  profile(fields){
    return this.update(data=>{
      const email=field(fields.email,254),phone=field(fields.phone,28);
      ensure(!email||/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email),'请核对联系邮箱。');
      data.profile={...data.profile,email,phone};
    });
  }
  feature(key){
    return this.update(data=>{
      ensure(canFeature(data.projects,key,data.checkins,this.grant),'只能在个人主页展示自己已获得的插画。');
      data.profile={...data.profile,featured:key};
    });
  }
  async project(fields,id,{crewOnly=false}={}){
    const details=cleanDetails(fields);
    const result=await this.update(data=>{
      const p=data.projects.find(x=>x.id===id);
      if(id){
        ensure(p&&p.revision===fields.revision,'当前作品资料已经更新，请重新核对。');
        ensure(p.track===details.track||(!p.files.length&&!p.receipts.length),'已有材料的作品不能更换参赛单元。');
        if(p.purpose==='intent')details.purpose='intent';
      }else ensure(data.projects.length<50,'已达到个人作品数量上限。');
      if(p?.crew&&details.crew===undefined)details.crew=p.crew;
      ensure(!data.projects.some(x=>x.id!==id&&sameTitle(x,details)),'同名作品已存在，请直接修改已有作品。');
      const time=now(),project=p||{id:uuid(),createdAt:time,revision:0,files:[],steps:{},registrations:[],receipts:[],regularRefs:{}};
      const changed=formChangeTime(p,details,time);
      const announce=!crewOnly&&details.purpose==='intent'&&(!p||p.formUpdatedAt!==changed);
      Object.assign(project,{titleZh:"",titleEn:"",descriptionZh:"",descriptionEn:""},details,{formUpdatedAt:changed,revision:project.revision+1,updatedAt:time});
      if(!p)data.projects.unshift(project);
      queueCredits(project,this.identity);
      if(announce)project.registrations.unshift(illustrateReceipt(data.projects,project.id,receipt(project,SIGNUP),{checkins:data.checkins,grant:this.grant}));
      return {id:project.id,event:announce?project.registrations[0].id:null};
    });
    syncCredits(this,result.id);
    return result;
  }
  async stage(id,stage,values,submit){
    const body=cleanStep(stage,values);
    return this.update(data=>{
      const p=data.projects.find(x=>x.id===id);
      ensure(p&&p.revision===values.revision,'作品资料已更新，请先核对再提交。');
      const time=now();
      p.steps[stage]={...body,updatedAt:time};p.updatedAt=time;
      if(!submit)return {ok:true,updatedAt:time};
      const invalid=validateSubmission(p,stage,values);
      ensure(!invalid,invalid);
      const record=receipt(p,stage,{...body,confirmed:values.confirmed===true,fileIds:[...values.fileIds]});
      p.receipts.unshift(illustrateReceipt(data.projects,p.id,record,{checkins:data.checkins,grant:this.grant}));
      return {ok:true,id:record.id,updatedAt:time};
    });
  }
  pull(project,receiptId,replace){
    return this.update(data=>{
      const p=data.projects.find(x=>x.id===project.id);
      ensure(p?.revision===project.revision);
      const block=submissionBlock(p,'regular');
      ensure(!block,block);
      ensure(sent(p.receipts.find(r=>r.id===receiptId&&r.stage==='priority')),'请先完成原首轮记录的投递。');
      const result=pullFromPriority(p,receiptId,replace,now());
      p.regularRefs=result.refs;p.steps.regular=result.step;p.updatedAt=result.step.updatedAt;
    });
  }
  async files(){
    if(!this.assets)this.assets=pointer(await this.graph.folder(this.base,'Assets'));
    return this.assets;
  }
  async storeFile(project,stage,kind,file,progress,signal){
    const current=this.data.projects.find(p=>p.id===project.id);
    ensure(current && current.revision===project.revision,'作品资料已更新，请先核对再提交。');
    const invalid=submissionBlock(current,stage)||validateFile(stage,current.track,kind,file.name,file.size);
    ensure(!invalid,invalid);
    await checkHeader(file);
    const rec={id:uuid(),stage,kind,name:file.name,size:file.size};
    const assets=await this.files();
    if(file.size>=32*1024**2||this.quota?.percent>=90)this.quota=await driveCapacity(this.graph);
    // Graph's quota snapshot can lag behind OneDrive. The upload endpoint
    // decides whether an explicit upload can proceed, including on a full report.
    const saved=await upload(this.graph,assets,storedName(rec),file,progress,signal);
    Object.assign(rec,{item:saved.id,hash:fileHash(saved),createdAt:now()});
    await this.update(data=>{
      const p=data.projects.find(x=>x.id===project.id);
      ensure(p&&p.revision===project.revision,'报名资料已更新，文件仍在个人素材目录中。请重新选择版本。');
      p.files.unshift(rec);p.updatedAt=rec.createdAt;
      if(stage==='regular')delete p.regularRefs[kind];
    });
    if(this.quota&&this.quota.drive===assets.drive)this.quota=await driveCapacity(this.graph)??this.quota;
    progress(100);return rec;
  }
  async source(f){
    const assets=await this.files();
    const item=matchItem(await this.graph.get({drive:assets.drive,id:f.item}),assets,storedName(f));
    ensure(item.size===f.size&&(!f.hash||fileHash(item)===f.hash),'云端文件已被修改，请重新上传并核对。');
    return item;
  }
  async remove(project,id){
    const p=this.data.projects.find(x=>x.id===project.id),f=p.files.find(x=>x.id===id);
    ensure(f&&!p.receipts.some(r=>r.fileIds.includes(id)),'此文件已用于投递记录，不能撤下。');
    const meta=await this.source(f);
    await this.update(next=>{
      const current=next.projects.find(x=>x.id===p.id);
      ensure(!current.receipts.some(r=>r.fileIds.includes(id)));
      current.files=current.files.filter(x=>x.id!==id);
      for(const [k,ref] of Object.entries(current.regularRefs))if(ref.fileId===id)delete current.regularRefs[k];
      current.updatedAt=now();
    });
    try{await this.graph.call(address(pointer(meta)),{method:'DELETE',headers:{'If-Match':meta.eTag}});return true}
    catch{return false}
  }
  async can(scope){
    if(this.permission.has(scope))return true;
    try{await this.graph.getToken(scope);this.permission.add(scope);return true}
    catch(err){if(err.status===401)return false;throw err}
  }
  findReceipt(id){
    for(const p of this.data.projects){
      const r=records(p).find(r=>r.id===id);
      if(r)return {p,r};
    }
    throw new GraphError('找不到该条记录。',404);
  }
  async progress(id,delivery){
    const projectId=await this.update(data=>{
      const project=data.projects.find(p=>records(p).some(r=>r.id===id));
      ensure(project);
      const record=records(project).find(r=>r.id===id);
      ensure(record);
      record.delivery={updatedAt:now(),...delivery};
      if(sent(record)){
        queueCredits(project,this.identity);
        return project.id;
      }
    });
    if(projectId)syncCredits(this,projectId);
    return this.findReceipt(id).r;
  }
  async outbox(){
    ensure(guid(this.data.outbox));
    const box=await this.graph.folder(this.base,'Submitted-'+this.data.outbox);
    ensure(box.createdBy?.user?.id===this.identity.id);
    return pointer(box);
  }
  async resolveRecipient(box,manual=''){
    let address=manual.trim().toLowerCase();
    // Delivery and storage are different trust boundaries. Never invite the
    // shared mailbox to a student's files, even when entered in the retry UI.
    if(address===MAIN_INBOX)address='';
    if(address)ensure(await isArchiveAddress(address),'归档账号与电影节组委会不匹配。');
    else address=await archiveAddress(this.shared);
    // School users who haven't yet redeemed the organization link can address
    // an invitation to the single published object ID instead.
    let grant=await this.shared.readGrant(box,this.identity.id,OFFICE_ID);
    try {grant??=await this.shared.invite(box,address||OFFICE_ID)}
    catch(e){
      if(!address&&[400,403,404,422].includes(e.status))
        throw new GraphError('学校未返回归档账号。请向组委会核对原归档账号的校内邮箱。',422,'recipient');
      throw e;
    }
    if(grant.user?.id)ensure(grant.user.id===OFFICE_ID,'未能核验组委会账号，已停止投递。');
    const dest=(address||grant.mail||'').toLowerCase();
    if(!dest&&grant.user?.id===OFFICE_ID)return OFFICE_ID;
    if(!await isArchiveAddress(dest))throw new GraphError('请向组委会核对原归档账号的校内邮箱，系统将再次校验。',422,'recipient');
    return dest;
  }

  async emailBackup(id,delivery){
    const {p,r}=this.findReceipt(id),sender=this.identity.schoolEmail.toLowerCase();
    const routing=await webDistribution(this.identity.organizer?this.graph:this.shared,{stage:r.stage,sender});
    // A missing directory must never broaden access. The author's copy still goes through.
    const plan=routing||{to:sender,bcc:[]};
    const receipt=cloudReceipt(p,{...r,delivery});
    const {subject,text}=receiptMessage(receipt,{office:officeLink(delivery.ticket),works:PUBLIC_URL+'#/works'});
    const pdf=await receiptPdf(receipt);
    ensure(!this.closed&&this.identity.schoolEmail.toLowerCase()===plan.to);
    await this.shared.mail(plan.to,subject,text,receipt,pdf,plan);
    return {...delivery,...(!routing?{rosterUnavailable:true}:{})};
  }
  async deliver(id,{manual='',notify=()=>{},mail=true}={}){
    ensure(!this.inflight.has(id),'这份记录正在投递。');
    this.inflight.add(id);
    try {
      const {p,r}=this.findReceipt(id),self=this.identity.organizer;
      if(sent(r)){notify('这份记录已投递',1);return r}
      const block=submissionBlock(p,r.stage);
      ensure(!block,block);
      notify('正在连接校内投稿目录',0);
      if(!self)await this.graph.getToken(SCOPE.share);
      const folder=await this.outbox(),graph=this.graph;
      if(!self){
        notify('核验组委会账号与共享权限',.08);
        await this.resolveRecipient(folder,manual);
      }
      const materials=r.fileIds.map(id=>p.files.find(x=>x.id===id));
      ensure(materials.every(Boolean),'找不到本次提交的文件版本。');
      const files=[],ready=self ? .54 : .81;
      const parts=materialParts(portion(notify,.16,ready-.12),materials);
      for(const [i,f] of materials.entries()){
        const update=parts[i];
        update('正在核验 '+f.name,0);
        const original=await this.source(f);
        const copied=await copyTo(graph,original,folder,storedName(f),portion(update,.05,1,f.name));
        files.push(material(f,copied));
      }
      notify('正在保存投递记录',materials.length?ready-.12:.20);
      const name=deliveryName(r.id);
      let meta=await graph.find(folder,name);
      // A different film may have been delivered while this one was offline.
      // Reconcile only drafts without a shared envelope. A published receipt
      // and its cover must continue to match their original fingerprint.
      if(!meta&&!r.delivery?.ticket&&r.stickerUnits!==undefined){
        const plan=illustrateReceipt(this.data.projects,p.id,r,{beforeDelivery:true,checkins:this.data.checkins,grant:this.grant});
        if(JSON.stringify(plan)!==JSON.stringify(r)){
          await this.update(data=>{
            const project=data.projects.find(item=>item.id===p.id);
            const current=records(project).find(item=>item.id===id);
            ensure(current&&!current.delivery.ticket);
            Object.assign(current,illustrateReceipt(data.projects,p.id,current,{beforeDelivery:true,checkins:data.checkins,grant:this.grant}));
          });
        }
      }
      const value=makeEnvelope(this.identity,p,this.findReceipt(id).r,files);
      const hash=await fingerprint(value);
      if(!meta){
        try {meta=await graph.write(folder,name,value,null,128*1024)}
        catch(e){if(e.status!==409)throw e;meta=await graph.find(folder,name)}
      }
      matchItem(meta,folder,name);
      ensure(meta.createdBy?.user?.id===this.identity.id,'投递记录的所有人不匹配。');
      notify('正在回读并核对投递记录',ready-.06);
      const saved=await graph.get(pointer(meta));
      ensure(await fingerprint(await readJSON(saved,128*1024))===hash,'已有记录与原文件不一致，未覆盖。');
      const code=ticket(pointer(meta),hash);
      if(self){
        const result=await this.office.receive(code,portion(notify,ready,.97),{tryCopy:true});
        let delivery={state:'archived',ticket:code,archivedAt:result.receivedAt,updatedAt:now()};
        if(mail){
          await this.progress(id,{state:'linked',ticket:code,archivedAt:result.receivedAt});
          notify('正在生成并发送 PDF 和 JSON 回执',.96);
          delivery=await this.emailBackup(id,delivery);
        }
        notify('正在保存个人回执',.97);
        const archived=await this.progress(id,delivery);
        notify('投递与归档完成',1);return archived;
      }
      notify('正在保存收件编号',ready);
      const linked=await this.progress(id,{state:'linked',ticket:code});
      if(!mail){notify('已共享，待发送回执',1);return linked}
      notify('正在生成并发送 PDF 和 JSON 回执',.87);
      const delivery=await this.emailBackup(id,{state:'mailed',ticket:code,updatedAt:now()});
      notify('正在保存投递状态',.97);
      const mailed=await this.progress(id,delivery);
      notify('回执已发送，等待组委会归档',1);return mailed;
    } finally{this.inflight.delete(id)}
  }
  async attempt(id,opts={}){
    try{return {record:await this.deliver(id,opts)}}
    catch(err){return {record:this.findReceipt(id).r,error:publicError(err),code:err.code||'',status:err.status||0}}
  }
}
