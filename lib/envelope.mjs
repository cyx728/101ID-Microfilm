// Private records are never rendered directly from a URL or from a submitted JSON.
import {guid,validId,memberMail,ensure,digest,textBytes,PUBLIC_URL} from './graph.mjs';
import {PROJECT_LIMITS,REGISTRATION_KEYS,projectKeys,STAGE_IDS,TASK_IDS,ATTENDANCE,validateProject,validateMaterials,validateFile,slots,projectDetails} from './rules.mjs';
import {receiptRecord,records,sent} from './receipt.mjs';
import {crewFields} from './crew.mjs';
import {bilingualReceipt,deliveryStatus} from './receipt-copy.mjs';
import {coverField,findArtwork,validDraws,validCheckins} from './alpaca.mjs';
export {records,sent};

export const EVENT='101id-microfilm/delivery/v1';
export const PORTFOLIO='101id-studio/v1';
export const DATABASE='101id-office/v1';
export const SIGNUP='registration';
export const stageLabel={registration:'意向报名',launch:'电影节启幕',prepare:'初期报名与工作坊',
  priority:'首轮 Priority',regular:'第二轮常规投稿',awards:'金荷奖红毯与颁奖典礼'};
export const statusLabel=deliveryStatus;
export const receiptLabels=Object.freeze({accepted:'已确定',revise:'待修改'});
export const reviewLabel={new:'待核对',...receiptLabels,closed:'已办结'};
export function receiptFeedback(review,comment='',commentEn=''){
  ensure(Object.hasOwn(receiptLabels,review),'请选择「已确定」或「待修改」。');
  const translated=field(commentEn,1200);
  return {review,status:receiptLabels[review],comment:field(comment,1200),...(translated?{commentEn:translated}:{})};
}
export const statusOf=r=>r?.delivery?statusLabel[r.delivery.state]||'请核对投递状态':'已收件';
export const ISO=v=>typeof v==='string'&&v.length===24&&Number.isFinite(Date.parse(v))&&new Date(v).toISOString()===v;
export function field(value,max){
  ensure(value==null||typeof value==='string'&&value.length<=max&&!/[\u0000\u000b\u000c\u202a-\u202e\u2066-\u2069]/.test(value),'文本过长或含有不支持的控制字符。');
  return (value||'').trim();
}
export function cleanDetails(input,{registration=false}={}){
  ensure(input&&typeof input==='object');
  const keys=registration?REGISTRATION_KEYS:projectKeys(input);
  const values=Object.fromEntries(keys.map(k=>[k,field(input[k],PROJECT_LIMITS[k])]));
  const problem=validateProject({...values,crew:input.crew});ensure(!problem,problem);
  return projectDetails({...values,...crewFields(input.crew)});
}
export function cleanStep(stage,data){
  ensure(STAGE_IDS.includes(stage)&&Array.isArray(data?.checked)&&data.checked.length<=3&&
    data.checked.every(k=>TASK_IDS[stage].includes(k)),'任务清单不完整。');
  const answer=stage==='awards'?field(data.answer,20):'';
  ensure(!answer||ATTENDANCE.includes(answer),'请核对出席意向。');
  return {checked:[...new Set(data.checked)],note:field(data.note,2000),answer};
}
export const deliveryName=id=>{ensure(guid(id));return 'entry-'+id+'.json'};
export function storedName(f){
  ensure(guid(f.id)&&typeof f.name==='string');
  const ext=f.name.split('.').pop().toLowerCase();
  ensure(/^[a-z0-9]{2,5}$/.test(ext));
  return f.id+'.'+ext;
}
export const sameRef=(a,b)=>!!a&&!!b&&a.drive===b.drive&&a.id===b.id;
export const validRef=a=>validId(a?.drive)&&validId(a?.id);
export function ticket(ref,hash) {
  ensure(validRef(ref)&&/^[a-f0-9]{64}$/.test(hash));
  return ref.drive+'.'+ref.id+'.'+hash;
}
export function parseTicket(code){
  const pieces=String(code||'').trim().split('.');
  ensure(pieces.length===3,'收件编号格式不正确。');
  const [drive,id,hash]=pieces;
  ensure(ticket({drive,id},hash)===code,'收件编号不完整。');
  return {ref:{drive,id},hash};
}
export const officeLink=code=>PUBLIC_URL+'#/admin/submissions?take='+encodeURIComponent(code);
export function material(file,item){
  return {id:file.id,stage:file.stage,kind:file.kind,name:file.name,size:file.size,createdAt:file.createdAt,
    item:item.id,hash:item.file?.hashes?.quickXorHash||''};
}
export function taskCounts(project){
  return Object.fromEntries(STAGE_IDS.map(stage=>[stage,
    TASK_IDS[stage].filter(key=>project.steps?.[stage]?.checked?.includes(key)).length]));
}
export function readCounts(value){
  ensure(value&&typeof value==='object'&&!Array.isArray(value)&&Object.keys(value).length===STAGE_IDS.length&&
    STAGE_IDS.every(stage=>Number.isInteger(value[stage])&&value[stage]>=0&&value[stage]<=TASK_IDS[stage].length),
    '投稿的阶段任务数量异常。');
  return Object.fromEntries(STAGE_IDS.map(stage=>[stage,value[stage]]));
}
export function makeEnvelope(user,project,record,files){
  return {schema:EVENT,id:record.id,project:project.id,revision:record.revision,stage:record.stage,submittedAt:record.submittedAt,
    author:{id:user.id,mail:user.schoolEmail},snapshot:cleanDetails(record.snapshot),
    checked:record.checked||[],note:record.note||'',answer:record.answer||'',confirmed:record.confirmed===true,files,
    ...(record.taskCounts?{taskCounts:readCounts(record.taskCounts)}:{}),...coverField(record)};
}
export const fingerprint=value=>digest(textBytes(JSON.stringify(value)));
export function readEnvelope(input,principal){
  ensure(input?.schema===EVENT&&guid(input.id)&&guid(input.project)&&ISO(input.submittedAt)&&
    Number.isSafeInteger(input.revision)&&input.revision>0,'投递记录缺少有效的作品和版本。');
  ensure(guid(principal?.id)&&memberMail(principal.email)&&principal.id===input.author?.id&&
    memberMail(input.author?.mail)&&principal.email.toLowerCase()===input.author.mail.toLowerCase(),
    '文件创建者与校内投稿身份不一致，拒绝归档。');
  const stage=input.stage;
  const snapshot=cleanDetails(input.snapshot);
  ensure(Array.isArray(input.files)&&input.files.length<=slots(stage,snapshot.track).length);
  const files=input.files.map(f=>{
    ensure(guid(f?.id)&&validId(f.item)&&ISO(f.createdAt)&&typeof f.hash==='string'&&f.hash.length<=128&&
      !validateFile(f.stage,snapshot.track,f.kind,f.name,f.size),'投稿的文件描述不符合规则。');
    ensure(f.stage===stage||(stage==='regular'&&f.stage==='priority')||
      (['priority','regular'].includes(stage)&&f.stage==='prepare'&&f.kind==='outline'),'材料轮次与投稿轮次不匹配。');
    return {id:f.id,item:f.item,kind:f.kind,name:f.name,size:f.size,createdAt:f.createdAt,stage:f.stage,hash:f.hash};
  });
  ensure(new Set(files.map(f=>f.kind)).size===files.length&&new Set(files.map(f=>f.item)).size===files.length);
  const data=stage===SIGNUP?{checked:[],note:'',answer:''}:cleanStep(stage,input);
  const clean={id:input.id,project:input.project,revision:input.revision,submittedAt:input.submittedAt,
    author:{id:principal.id,mail:principal.email.toLowerCase(),name:field(principal.displayName||'',160)},
    snapshot,stage,files,...data,confirmed:input.confirmed===true,fileIds:files.map(f=>f.id)};
  if(Object.hasOwn(input,'illustration')){
    ensure(findArtwork(input.illustration),'回执插画编号不在活动图库中。');
    clean.illustration=input.illustration;
  }
  if(Object.hasOwn(input,'taskCounts')){
    clean.taskCounts=readCounts(input.taskCounts);
    ensure(stage===SIGNUP||clean.taskCounts[stage]===data.checked.length,'本阶段任务数量与提交清单不符。');
  }
  if(stage===SIGNUP){
    ensure(snapshot.purpose==='intent'&&!files.length,'这不是一份意向报名。');
  } else {
    ensure(files.every(f=>slots(stage,snapshot.track).some(s=>s.kind===f.kind)));
    const regularRefs=stage==='regular'?Object.fromEntries(files.map(f=>[f.kind,{fileId:f.id}])):{};
    // A previously sent envelope stays readable after the submission window.
    const reason=validateMaterials({...snapshot,files,regularRefs},stage,clean);
    ensure(!reason,reason);
  }
  return clean;
}
export function cloudReceipt(p,r){
  const receipt=r.stage===SIGNUP?{
    schema:'101id-microfilm/registration/v1',festival:'北京一零一中国际部第二届微电影节',
    receipt:r.id,project:p.id,stage:stageLabel.registration,stageId:SIGNUP,submittedAt:r.submittedAt,
    snapshot:r.snapshot,simulated:false,files:[],...coverField(r)
  }:receiptRecord(p.id,r,r.files??p.files);
  const delivery=r.delivery;
  return bilingualReceipt({...receipt,revision:r.revision,...(r.taskCounts?{taskCounts:readCounts(r.taskCounts)}:{}),delivery:{state:delivery.state,updatedAt:delivery.updatedAt,
    ...(delivery.ticket?{ticket:delivery.ticket}:{})},notice:statusOf(r)+(delivery.state==='archived'?'。本记录不代表评审结果。':'。归档前请保留原始材料。')});
}
export function checkPortfolio(value,owner){
  ensure(value?.schema===PORTFOLIO&&value.owner===owner&&ISO(value.createdAt)&&Array.isArray(value.projects)&&value.projects.length<=50,
    '个人作品库格式异常或所属账号不符，未覆盖原文件。');
  delete value.box;
  if(value.committee)ensure(validId(value.committee));
  if(value.outbox)ensure(guid(value.outbox));
  if(value.creditRefs)ensure(Array.isArray(value.creditRefs)&&value.creditRefs.length<=100&&
    value.creditRefs.every(r=>validId(r?.drive)&&validId(r?.id)));
  if(value.profile){field(value.profile.email,254);field(value.profile.phone,28)}
  if(value.checkins!==undefined)ensure(validCheckins(value.checkins),'签到记录异常，未覆盖个人作品库。');
  for(const p of value.projects){
    ensure(guid(p.id)&&ISO(p.createdAt)&&ISO(p.updatedAt)&&Number.isInteger(p.revision)&&p.revision>0);
    cleanDetails(p);
    if(p.crewSync){
      const sync=p.crewSync;
      ensure(guid(sync.version)&&typeof sync.pending==='boolean'&&Array.isArray(sync.links)&&
        sync.links.every(l=>validId(l?.drive)&&validId(l.id)&&memberMail(l.email)&&(!l.oid||guid(l.oid))));
    }
    ensure(p.steps&&Array.isArray(p.files)&&Array.isArray(p.receipts)&&Array.isArray(p.registrations));
    for(const [s,v] of Object.entries(p.steps)){cleanStep(s,v);ensure(ISO(v.updatedAt))}
    for(const f of p.files){
      ensure(guid(f.id)&&validId(f.item)&&ISO(f.createdAt)&&!validateFile(f.stage,p.track,f.kind,f.name,f.size));
    }
    for(const r of records(p)){
      ensure(guid(r.id)&&ISO(r.submittedAt)&&Object.hasOwn(stageLabel,r.stage)&&Object.hasOwn(statusLabel,r.delivery?.state)&&
        Array.isArray(r.fileIds)&&r.fileIds.every(id=>p.files.some(f=>f.id===id)));
      if(r.delivery.ticket)parseTicket(r.delivery.ticket);
      if(['illustrations','animation','bonusAnimations','stickerUnits','carry'].some(k=>Object.hasOwn(r,k)))ensure(validDraws(r),'回执插画记录有误，未覆盖原文件。');
      else if(Object.hasOwn(r,'illustration'))ensure(findArtwork(r.illustration),'回执插画编号不在活动图库中。');
      if(Object.hasOwn(r,'taskCounts'))readCounts(r.taskCounts);
      cleanDetails(r.snapshot);field(r.note,2000);field(r.answer,20);
    }
    for(const [kind,ref] of Object.entries(p.regularRefs||{})){
      ensure(p.files.some(f=>f.id===ref.fileId&&f.kind===kind));
    }
  }
  return value;
}

const RESPONSE='https://forms.cloud.microsoft/Pages/ResponsePage.aspx?id=jyU_rlLhXUm0rYAmoc9FjRnydnZ0abNKg66ZmLIN19BUOVZPTjZRVVVER1E4OE9ONUszWVUwUlZQTy4u';
const REF_FIELD='r97e3d88098e5473e92fb54e68d7e3a55';
export function formCode(r){
  ensure(guid(r.id)&&Object.hasOwn(stageLabel,r.stage));
  return 'MF2-'+r.stage+'-'+r.id;
}
export function formLink(r){
  const url=new URL(RESPONSE);
  url.searchParams.set(REF_FIELD,formCode(r));
  return url.href;
}
