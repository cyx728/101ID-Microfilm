import {portion,batchPart} from './operation-progress.mjs';
import {ensure,guid,matchItem,memberMail,now,readJSON,publicError} from './graph.mjs';
import {ISO,sameRef} from './envelope.mjs';

const schema='101id-committee-join/v1';
export const joinName=key=>'joined-'+key+'.json';
export const emptyJoin=key=>({schema,key,joined:false});
async function joinRecord(graph,folder,m){
  const name=joinName(m.key);
  const file=m.join?await graph.get(m.join):m.role==='admin'?await graph.find(folder,name):null;
  if(!file)return ISO(m.firstJoin)?{state:'joined',at:m.firstJoin}:{state:m.join?'unknown':'legacy'};
  matchItem(file,folder,name);
  const data=await readJSON(file,2048);
  ensure(data?.schema===schema&&data.key===m.key);
  if(data.joined===false)return {state:'pending',file};
  const who=file.lastModifiedBy?.user;
  // The authorization file is read-only for non-admins. Only a separate,
  // personal acknowledgement can be edited, and Microsoft identifies its writer.
  ensure(data.joined===true&&guid(who?.id)&&data.account===who.id&&
    (m.oid?who.id===m.oid:who.email?.toLowerCase()===m.mail)&&ISO(data.at));
  return {state:'joined',at:ISO(file.lastModifiedDateTime)?file.lastModifiedDateTime:data.at};
}
export async function acknowledgeJoin(office){
  const {seat,studio,folder,local}=office;
  if(!seat||office.joinRecorded||!office.data)return;
  office.guard('board');
  ensure(sameRef(folder,seat.folder)&&seat.account===studio.identity.id);
  try{
    const prior=await joinRecord(local,folder,seat);
    if(prior.state==='joined'){office.joinRecorded=true;return}
    ensure(prior.file||seat.role==='admin');
    await local.write(folder,joinName(seat.key),{schema,key:seat.key,joined:true,account:seat.account,at:now()},prior.file,2048);
    office.joinRecorded=true;
  }catch{
    office.log('已打开管理页，加入状态尚未同步。下次进入时将自动重试。');
  }
}
export async function memberStates(office,members){
  const states=new Map(),queue=members.filter(m=>m.status==='active');
  async function loadNext(){
    while(queue.length){
      const m=queue.shift();
      try{
        const {state,at}=await joinRecord(office.local,office.folder,m);
        states.set(m.key,{state,at});
      }catch{states.set(m.key,{state:'unknown'})}
    }
  }
  await Promise.all(Array.from({length:Math.min(4,queue.length)},loadNext));
  return states;
}
export function memberList(value){
  const raw=String(value||'').toLowerCase().split(/[\s,;，；、]+/).filter(Boolean);
  const list=[...new Set(raw)];
  ensure(list.length,'请填写至少一个校内邮箱。');
  const invalid=list.filter(x=>!memberMail(x));
  ensure(!invalid.length,'请核对以下学校邮箱。'+invalid.slice(0,3).join('、'));
  return {list,duplicates:raw.length-list.length};
}
export async function grantBatch(team,list,role,notify=()=>{}){
  const result=[],seen=new Set();
  let halted=false;
  for(const [i,mail] of list.entries()){
    const update=batchPart(portion(notify,0,.99),i,list.length,'成员');
    if(!halted)update('正在核对成员权限',0);
    if(seen.has(mail)||team.data.members.some(m=>m.mail===mail&&m.status!=='disabled')){
      result.push({mail,status:'skipped',message:'已有授权记录，保留原权限和链接'});continue;
    }
    seen.add(mail);
    if(halted){result.push({mail,status:'failed',message:'尚未处理，请刷新后重试'});continue}
    try{
      const member=await team.add(mail,role,update);
      result.push({mail,status:'added',key:member.key});
    }catch(e){
      if(!i&&e.status===401)throw e;
      result.push({mail,status:'failed',message:publicError(e)});
      if([0,401,412,429,507].includes(e.status)||team.office.revoked)halted=true;
    }
  }
  if(!result.some(r=>r.status==='failed'))notify('成员授权已处理',1);
  return result;
}
