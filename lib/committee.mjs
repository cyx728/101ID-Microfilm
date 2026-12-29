// The team library owns all permits. An old URL is resolved in that same
// library and can never fall back to an obsolete personal-drive grant.
import {SCOPE,PUBLIC_URL,address,ensure,guid,memberMail,readJSON,now,uuid,validId,pointer,
  matchItem,digest,GraphError,publicError} from './graph.mjs';
import {TEAM_OFFICE,TEAM_ARCHIVE,TEAM_ROOT,teamPath} from './team-site.mjs';
import {OFFICE_ID,isOfficeAddress} from './school.mjs';
import {validRef,sameRef,ISO,stageLabel,readCounts} from './envelope.mjs';
import {emptyJoin,joinName,memberStates} from './member-status.mjs';
import {TRACKS,STAGE_IDS,TASK_IDS} from './rules.mjs';

const DIRECTORY='committee.json',SUMMARY='film-index.json',VERSION='101id-committee/v1',CARD='101id-member/v1';
const LEDGER='101id-film-index/v1';
const ref=id=>({drive:TEAM_ROOT.drive,id});
const allowed=r=>validRef(r)&&r.drive===TEAM_ROOT.drive;
const legacySeat=id=>typeof id==='string'&&/^01SIBEKO[A-Z0-9]{26}$/.test(id);
const seatName=m=>m.legacySeat?'legacy-'+m.legacySeat+'.json':'seat-'+m.key+'.json';
const verified=new WeakSet();
const principal=p=>p?.grantedToV2?.user||p?.grantedTo?.user;
const recipient=p=>principal(p)?.email||p?.grantedToV2?.siteUser?.email||p?.invitation?.email||'';
const permId=s=>typeof s==='string'&&/^[a-z0-9!._=+:-]{3,512}$/i.test(s)&&!s.includes('..');
export const roles={
  progress:{title:'查看进度',hint:'仅查看片名、负责人、单元及进度。文件中不含联系方式、校内邮箱、内部备注或影片。'},
  viewer:{title:'查阅材料',hint:'可阅读和下载报名总表与已归档材料，包括联系方式和内部备注，不能修改。'},
  reviewer:{title:'核对材料',hint:'可查看归档文件，修改核对状态与备注。此权限使对方能在学校云端直接编辑整份总表。'},
  admin:{title:'共同管理员',hint:'可管理成员、归档、核对及从本人学校邮箱发回执。将授予 Office 和 Archive 两个目录的编辑权限，包括修改和删除文件。'}
};
export const roleAllowed=(role,access)=>Object.hasOwn(roles,role)&&(
  access==='board'||access==='read'&&role!=='progress'||access==='edit'&&['reviewer','admin'].includes(role)||access==='admin'&&role==='admin');
export const teamLink=seat=>{
  ensure(validId(seat));return PUBLIC_URL+'#/admin/join?seat='+encodeURIComponent(seat);
};
export function canonicalPath(item,parts){
  return item?.parentReference?.driveId===TEAM_ROOT.drive&&teamPath(item,parts);
}
function verifyPermit(permit,studio,item){
  const actor=studio.identity;
  ensure(permit?.schema===CARD&&Object.hasOwn(roles,permit.role)&&permit.enabled===true&&guid(permit.key)&&
    memberMail(permit.mail)&&(permit.oid?permit.oid===actor.id:[actor.schoolEmail,actor.upn].includes(permit.mail))&&
    actor.id!==OFFICE_ID,'链接已停用或并非分配给当前登录账号。');
  ensure(sameRef(permit.folder,TEAM_OFFICE)&&item.name===seatName(permit)&&canonicalPath(item,['Office',item.name]),'成员授权文件不属于活动正式管理目录。');
  matchItem(item,permit.folder,item.name);
  if(permit.role==='progress')ensure(allowed(permit.index));
  else ensure(allowed(permit.db)&&sameRef(permit.archive,TEAM_ARCHIVE));
  if(permit.join)ensure(allowed(permit.join)&&permit.join.drive===permit.folder.drive);
}
export async function verifySeat(studio,id){
  ensure(validId(id)&&studio.identity.kind==='school'&&!studio.closed,'请使用分配给本人的组委会链接。');
  const legacy=legacySeat(id);
  const item=legacy?await studio.graph.find(TEAM_OFFICE,'legacy-'+id+'.json'):await studio.graph.get(ref(id));
  ensure(item&&canonicalPath(item,['Office',item.name])&&(legacy?item.name==='legacy-'+id+'.json':
    sameRef(ref(id),pointer(item))&&/^seat-[a-f0-9-]{36}\.json$/.test(item.name)),'成员链接来源不正确。');
  const permit=await readJSON(item,4096);
  ensure(legacy?permit?.legacySeat===id:!permit?.legacySeat,'成员链接与授权文件不符。');
  verifyPermit(permit,studio,item);
  const seat=Object.freeze({...permit,seat:id,account:studio.identity.id});
  verified.add(seat);return seat;
}
export const authorizedSeat=(seat,studio)=>verified.has(seat)&&seat.account===studio.identity.id;
export async function confirmSeat(office){
  const {seat,studio}=office;
  if(!seat)return;
  ensure(authorizedSeat(seat,studio));
  try{
    const next=await verifySeat(studio,seat.seat);
    ensure(next.key===seat.key&&next.role===seat.role&&sameRef(seat.folder,next.folder)&&
      (seat.role==='progress'?sameRef(next.index,seat.index):sameRef(next.db,seat.db)&&sameRef(next.archive,seat.archive))&&
      ((!seat.join&&!next.join)||sameRef(next.join,seat.join)),'权限已更新，请重新打开本人专属链接。');
  }catch(e){if([403,404,422].includes(e.status))office.revoked=true;throw e}
}

export async function catalog(data){
  const tags=new Map();
  const safe=async r=>{
    const k=r.author.id+'/'+r.project;
    if(!tags.has(k))tags.set(k,digest('101id:work:'+k));
    const key=await tags.get(k);
    const {title,leader,track,genre,purpose,round,titleEn}=r.snapshot;
    // Neither contact details, free text nor SharePoint references enter the index.
    const record={id:r.id,project:key,author:{id:key},revision:r.revision,stage:r.stage,submittedAt:r.submittedAt,
      uploadedAt:r.uploadedAt||null,snapshot:{title:titleEn&&titleEn!==title?title+' / '+titleEn:title,leader,track,genre,purpose,round}};
    if(r.queuedAt)record.queuedAt=r.queuedAt;
    if(r.taskCounts)record.taskCounts=readCounts(r.taskCounts);
    if(STAGE_IDS.includes(r.stage))record.stageDone=TASK_IDS[r.stage].filter(k=>r.checked?.includes(k)).length;
    return record;
  };
  return {schema:LEDGER,updatedAt:data.updatedAt||null,entries:await Promise.all(data.entries.map(safe)),
    pending:await Promise.all(data.pending.map(safe))};
}
export async function readCatalog(graph,seat){
  const m=matchItem(await graph.get(seat.index),seat.folder,SUMMARY);
  const data=await readJSON(m,24*1024*1024);
  ensure(data?.schema===LEDGER&&Array.isArray(data.entries)&&Array.isArray(data.pending)&&(!data.updatedAt||ISO(data.updatedAt)));
  for(const row of [...data.entries,...data.pending]){
    ensure(guid(row.id)&&/^[0-9a-f]{64}$/.test(row.project)&&row.author?.id===row.project&&ISO(row.submittedAt)&&
      (!row.uploadedAt||ISO(row.uploadedAt))&&Object.hasOwn(stageLabel,row.stage)&&Object.hasOwn(TRACKS,row.snapshot?.track)&&
      typeof row.snapshot.title==='string'&&typeof row.snapshot.leader==='string');
    if(row.taskCounts)readCounts(row.taskCounts);
  }
  return {...data,accounts:[],sources:[]};
}

const badPermission='无法确认原授权对象。请先在 SharePoint 核查「管理访问权限」。';
function samePerson(p,m){
  const who=principal(p);
  if(m.oid&&who?.id)return who.id===m.oid;
  return recipient(p).toLowerCase()===m.mail;
}
async function removeGrant(graph,item,member){
  ensure(allowed(item)&&permId(item.permission),badPermission);
  const path=address(item)+'/permissions/'+encodeURIComponent(item.permission);
  const permission=await graph.call(path,{missing:true});
  if(!permission)return;
  ensure(!permission.link&&!permission.inheritedFrom&&!permission.roles?.includes('owner')&&
    samePerson(permission,member)&&principal(permission)?.id!==OFFICE_ID,badPermission);
  await graph.call(path,{method:'DELETE'});
  ensure(!await graph.call(path,{missing:true}),'微软仍报告此项权限，请稍后重试。');
}
async function existingGrant(graph,target,m){
  const result=await graph.call(address(target)+'/permissions');
  ensure(Array.isArray(result.value)&&!result['@odata.nextLink'],badPermission);
  return result.value.some(p=>!p.link&&samePerson(p,m)&&p.roles?.some(r=>['owner','write','read'].includes(r)));
}
function permit(m,o,enabled){
  return {schema:CARD,key:m.key,oid:m.oid,mail:m.mail,role:m.role,enabled,folder:o.folder,
    ...(m.role==='progress'?{index:m.index}:{db:pointer(o.meta),archive:o.archive}),
    ...(m.legacySeat?{legacySeat:m.legacySeat}:{}),...(m.join?{join:m.join}:{})};
}
export class Committee{
  constructor(office){
    this.office=office;
    // Keep the same access pattern used when restoring the original grants.
    // Only try the existing sharing permission on an explicit app-folder denial.
    const acl=async(method,...args)=>{
      try{return await office.local[method](...args)}
      catch(e){
        if(e.status!==403||office.local===office.share)throw e;
        return office.share[method](...args);
      }
    };
    this.graph={call:(...a)=>acl('call',...a),invite:(...a)=>acl('invite',...a)};
  }
  async load(withStatus=false){
    const o=this.office;
    o.guard('admin');await confirmSeat(o);
    if(!o.data)await o.open();
    const m=await o.local.find(o.folder,DIRECTORY);
    if(!m){this.meta=null;this.data={schema:VERSION,members:[]};return this}
    matchItem(m,o.folder,DIRECTORY);
    const data=await readJSON(m,2*1024*1024);
    ensure(data.schema===VERSION&&Array.isArray(data.members),'成员名单格式异常，已停止写入。');
    for(const row of data.members){
      ensure(guid(row.key)&&memberMail(row.mail)&&(!row.oid||guid(row.oid)&&row.oid!==OFFICE_ID)&&
        Object.hasOwn(roles,row.role)&&['starting','active','cleanup','disabled'].includes(row.status)&&
        (!row.legacySeat||legacySeat(row.legacySeat))&&(!row.join||allowed(row.join))&&Array.isArray(row.grants)&&row.grants.every(g=>allowed(g)&&permId(g.permission)));
    }
    this.meta=m;this.data=data;
    if(withStatus)this.states=await memberStates(o,data.members);
    return this;
  }
  async save(){
    const o=this.office;
    o.guard('admin');
    this.data.updatedAt=now();
    this.meta=await o.local.write(o.folder,DIRECTORY,this.data,this.meta,2*1024*1024);
  }
  async publish(){
    const o=this.office;
    o.guard('admin');await confirmSeat(o);
    const existing=await o.local.find(o.folder,SUMMARY);
    if(existing){
      matchItem(existing,o.folder,SUMMARY);
      const previous=await readJSON(existing,24*1024*1024);
      ensure(previous.schema===LEDGER,'进度摘要已有其他内容，未覆盖。');
    }
    const value=await catalog(o.data);
    const current=await o.local.get(pointer(o.meta));
    ensure(current.eTag===o.meta.eTag,'总表已更新。请刷新后再同步进度摘要。');
    return pointer(await o.local.write(o.folder,SUMMARY,value,existing,24*1024*1024));
  }
  async add(input,role,notify=()=>{}){
    notify('核对校内账号与现有权限',0);
    const o=this.office,actor=o.studio.identity;
    o.guard('admin');
    const mail=String(input).trim().toLowerCase();
    ensure(Object.hasOwn(roles,role)&&memberMail(mail)&&!await isOfficeAddress(mail)&&
      ![actor.schoolEmail,actor.upn].includes(mail),'请填写另一位校内成员本人的学校邮箱。');
    await o.local.getToken(SCOPE.own);
    await this.load();
    ensure(!this.data.members.some(m=>m.mail===mail&&m.status!=='disabled'),'该成员已有权限或未完成撤销，请先核对现有记录。');
    const m={key:uuid(),mail,role,oid:null,status:'starting',grants:[],at:now(),by:actor.id};
    notify('准备授权范围',.12);
    const plan=[];
    if(role==='progress'){
      m.index=await this.publish();
      plan.push([m.index,'read']);
    }else if(role==='admin')plan.push([o.archive,'write'],[o.folder,'write']);
    else plan.push([pointer(o.meta),role==='reviewer'?'write':'read'],[o.archive,'read']);
    for(const [target] of plan){
      ensure(!await existingGrant(this.graph,target,m),'这个账号已有独立访问权限，请在 SharePoint 核实，系统不会覆盖已有共享。');
    }
    notify('建立成员链接与加入记录',.26);
    this.data.members.unshift(m);
    await this.save();
    try{
      const name='seat-'+m.key+'.json';
      const signal=await o.local.write(o.folder,joinName(m.key),emptyJoin(m.key));
      m.join=pointer(signal);
      const binding=await o.local.write(o.folder,name,permit(m,o,false));
      m.seat=binding.id;
      ensure(canonicalPath(binding,['Office',name]),'学校目录路径不一致。未开放访问。');
      await this.save();
      if(role!=='admin')plan.push([pointer(binding),'read'],[m.join,'write']);
      for(const [i,[target,access]] of plan.entries()){
        notify('正在授予 SharePoint 权限',.42+.46*i/plan.length,'权限 '+(i+1)+' / '+plan.length);
        await confirmSeat(o);
        m.inFlight={...target,access};await this.save();
        const grant=await this.graph.invite(target,mail,access);
        ensure(permId(grant.permission),badPermission);
        if(grant.user?.id){
          ensure(guid(grant.user.id)&&grant.user.id!==OFFICE_ID&&grant.user.id!==actor.id&&(!m.oid||grant.user.id===m.oid),
            '交叉核对成员身份失败，请核实该邮箱。');
          m.oid=grant.user.id;
        }
        m.grants.push({...target,permission:grant.permission,access});
        delete m.inFlight;await this.save();
      }
      notify('核对权限并启用链接',.88);
      const fresh=await o.local.get(pointer(binding));
      ensure(fresh.id===binding.id&&fresh.name===name&&fresh.parentReference.id===o.folder.id);
      const old=await readJSON(fresh,4096);
      ensure(old.key===m.key&&!old.enabled&&old.mail===mail&&old.schema===CARD);
      await o.local.write(o.folder,name,permit(m,o,true),fresh);
      m.status='active';await this.save();
      o.log('已授权组委会成员 · '+roles[role].title);
      notify('成员权限已保存',1);
      return m;
    }catch(error){
      m.status='cleanup';
      try{await this.clean(m)}
      catch{await this.save().catch(()=>{})}
      if(m.status!=='disabled')throw new GraphError('成员授权没有全部完成。请在成员页重试撤销，并到 SharePoint 核对已授权限。'+publicError(error),409);
      throw error;
    }
  }
  async clean(m,notify=()=>{}){
    notify('正在停用成员链接',.12);
    const o=this.office;
    o.guard('admin');await confirmSeat(o);
    ensure(m.oid!==OFFICE_ID&&!await isOfficeAddress(m.mail)&&m.oid!==o.studio.identity.id&&
      ![o.studio.identity.schoolEmail,o.studio.identity.upn].includes(m.mail),'不能通过这里撤销本人或收件账号。');
    m.status='cleanup';await this.save();
    if(m.seat){
      const target=await o.local.find(o.folder,seatName(m));
      if(target){
        ensure(target.id===m.seat);
        const old=await readJSON(target,4096);
        ensure(old.key===m.key&&old.mail===m.mail&&old.schema===CARD);
        if(old.enabled)await o.local.write(o.folder,target.name,permit(m,o,false),target);
      }
    }
    const allowedIds=new Set([o.folder.id,o.archive.id,m.join?.id,o.meta.id,m.index?.id,m.seat]);
    const failures=[];
    const grants=[...m.grants].reverse();
    for(const [i,grant] of grants.entries()){
      notify('正在撤销 SharePoint 权限',.30+.55*i/grants.length,'权限 '+(i+1)+' / '+grants.length);
      try{
        ensure(allowedIds.has(grant.id),badPermission);
        await removeGrant(this.graph,grant,m);
        m.grants.splice(m.grants.indexOf(grant),1);
      }catch(e){failures.push(e)}
    }
    notify('正在核对撤销结果',.88);
    if(m.inFlight){
      ensure(allowedIds.has(m.inFlight.id)&&allowed(m.inFlight),badPermission);
      if(!await existingGrant(this.graph,m.inFlight,m))delete m.inFlight;
    }
    if(!m.grants.length&&!m.inFlight){m.status='disabled';m.revokedAt=now()}
    await this.save();
    if(failures.length||m.inFlight)throw new GraphError('尚有共享权限未确认移除，请在学校 SharePoint 中检查，并重试撤销。',409);
    o.log('已撤销成员访问 · '+roles[m.role].title);
    notify('已撤销成员访问',1);
  }
  async revoke(key,notify=()=>{}){
    notify('读取成员授权记录',0);
    await this.office.local.getToken(SCOPE.own);
    await this.load();
    const row=this.data.members.find(m=>m.key===key&&m.status!=='disabled');
    ensure(row,'该成员已停用，请刷新成员列表。');
    await this.clean(row,notify);
  }
}
