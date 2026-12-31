import {GraphError,ensure} from './graph.mjs';
import {mailDirectory,publishDistribution} from './school.mjs';
import {effectivePolicy,policyFor} from './mail-policy.mjs';
import {mountMail} from './mail-desk.mjs';

// Editing a recipient list needs the existing directory access, never another mailbox session.
export function cloudMail(office,guard,{load=mailDirectory,write=publishDistribution}={}){
  let stored=null,who=null,closed=false;
  const key='101id-mf2:receipt-draft:'+office.studio.identity.id;
  try{stored=JSON.parse(sessionStorage.getItem(key))}catch{}
  const safe=()=>{ensure(!closed&&guard(),'组委会会话已结束。');office.guard('admin')};
  const people=()=>who.people.map(p=>p.mail);
  function save(draft){
    try{if(draft)sessionStorage.setItem(key,JSON.stringify(draft));else sessionStorage.removeItem(key)}
    catch{throw new GraphError('浏览器不允许保存本标签页草稿。')}
    stored=draft;
  }
  async function run(job,input={}){
    safe();
    if(!who||['refresh','publish'].includes(job))who=await load(office);
    safe();
    if(job==='draft')save(policyFor(input.policy,people()));
    else if(job==='discard')save(null);
    else if(job==='publish'){
      ensure(!who.readOnly,'请由原归档账号发布校内收件名单。');
      ensure(input.version===who.version,'成员或收件设置已变动，请刷新后核对。');
      who=await write(office,policyFor(input.policy,people()),input.version);
      save(null);
    }else ensure(['refresh','view'].includes(job));
    safe();
    const policy=effectivePolicy(stored||who.published,people());
    return {people:who.people,policy,hasDraft:!!stored,syncedAt:who.syncedAt,readOnly:who.readOnly,version:who.version,
      published:who.published,live:{synced:!who.drift,drift:who.drift}};
  }
  return {run,close:()=>{closed=true}};
}
export function mountCloudMail(view,office,guard){
  const session=cloudMail(office,guard);
  const stop=mountMail(view,{run:session.run});
  return ()=>{stop();session.close()};
}
