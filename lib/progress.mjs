import { state, canParticipate, mayFill, accountKey, saveStage } from './data.mjs';
import { read, store } from './browser.mjs';
import { STAGE_IDS, projectDetails, filmName } from './rules.mjs';
import { cleanStep } from './envelope.mjs';
import { $ } from './ui.mjs';
import { readCrew } from './crew-form.mjs';

// Account, film and stage each have their own write queue. A fast second click
// must never be overwritten by a slower first response.
const jobs = new Map();
const keyFor=(id,stage)=>accountKey()+':progress:'+id+':'+stage;
const recordKey=id=>accountKey()+':registration'+(id?':'+id:'');
export const registrationDraft=id=>mayFill()?read(recordKey(id),null,true):null;
export const forgetRegistration=id=>store(recordKey(id),null,true);
export const templateKey=(p,kind,stage)=>accountKey()+(kind==='form'?':entry:':':material:')+
  JSON.stringify([p.id||filmName(p),p.track,kind==='form'?stage:kind]);
// A new film has no ID while the registration sidebar is being used.
export function bindTemplateDrafts(p,id){
  if(!id||p.id)return;
  for(const [kind,stage] of [['form','priority'],['form','regular'],['outline'],['process']]){
    const from=templateKey(p,kind,stage),to=templateKey({...p,id},kind,stage);
    const value=read(from,null,true);
    if(!value||from===to||read(to,null,true))continue;
    if(kind==='form'&&value.fields)delete value.fields.signatures;
    store(to,value,true);
    store(from,null,true);
  }
}
const crewKey=p=>accountKey()+':crew:'+p.id;
export function rememberCrew(form,p) {
  const dirty=JSON.stringify(readCrew(form))!==JSON.stringify(p.crew||[]);
  $('.crew-save',form).hidden=!dirty;
  store(crewKey(p),dirty?{revision:p.revision,rows:readCrew(form,true)}:null,true);
}
export const crewDraft=p=>{
  if(!p)return;
  const draft=read(crewKey(p),null,true);
  if(draft&&draft.revision===p.revision&&Array.isArray(draft.rows))return draft.rows;
};
export function finishCrew(p,saved) {
  store(crewKey(p),null,true);
  const draft=registrationDraft(p.id);
  if(draft?.revision===p.revision)store(recordKey(p.id),{...draft,revision:saved.revision,crew:saved.crew},true);
}
export function rememberRegistration(form) {
  if(!mayFill() || !form || !form.isConnected || form.dataset.busy) return;
  const data=projectDetails(Object.fromEntries(new FormData(form)));
  data.crew=readCrew(form,true);
  data.entry=location.hash;
  data.purpose ||= 'direct';
  if(form.dataset.id) data.revision=state.projects.find(p=>p.id===form.dataset.id)?.revision;
  const saved=store(recordKey(form.dataset.id),data,true);
  const text=$('#register-saving');
  if(text) text.textContent=saved?'草稿已自动保存到本标签页':'浏览器存储受限，草稿仅暂存于本页';
}
export function readStep(form) {
  const data = new FormData(form);
  return { checked:data.getAll('checked'), note:data.get('note') || '', answer:data.get('answer') || '' };
}
function hint(job, message) {
  const target=$('#stage-form');
  if (target?.dataset.project!==job.id || target?.dataset.stage!==job.stage || accountKey()!==job.owner) return;
  const field=$('#save-hint',target);
  if(field) field.textContent=message;
}
const version=(p,stage)=>p.steps[stage]?.updatedAt||null;
function preserve(job){
  store(job.key,{schema:'progress/v2',revision:job.revision,base:job.base,step:job.pending},true);
}
function sameStep(first,second){
  return !!second&&first.note===(second.note||'')&&first.answer===(second.answer||'')&&
    [...first.checked].sort().join('|')===[...second.checked].sort().join('|');
}
const recoveryKey=(p,s)=>keyFor(p.id,s)+':conflict';
export function recoverable(p,s){
  if(!canParticipate()||!p)return null;
  const local=read(recoveryKey(p,s),null,true);
  if(!local)return null;
  try {return cleanStep(s,local)}catch{return null}
}
export async function resolveDraft(p,s,restore){
  const local=recoverable(p,s);
  if(!local)return;
  if(restore){
    const account=accountKey();
    await flushProgress(p.id,s);
    const current=state.projects.find(x=>x.id===p.id);
    if(!current||accountKey()!==account||current.revision!==p.revision)throw new Error('作品已更新，请先核对。');
    await saveStage(current,s,local,false);
    if(accountKey()!==account)return;
  }
  store(recoveryKey(p,s),null,true);
}
function saveNow(job) {
  clearTimeout(job.timer);
  if(job.writing) return job.writing;
  job.writing=(async()=>{
    try {
      while(job.pending && accountKey()===job.owner && jobs.get(job.key)===job) {
        const current=job.pending;
        const p=state.projects.find(p=>p.id===job.id);
        if(!p) return;
        hint(job,'正在自动保存…');
        const result=await saveStage(p,job.stage,current,false);
        if (jobs.get(job.key)!==job || accountKey()!==job.owner) return;
        if(job.pending===current) {
          job.pending=null;
          store(job.key,null,true);
          jobs.delete(job.key);
          hint(job,'已自动保存 – '+new Date(result.updatedAt).toLocaleTimeString('zh-CN',{hour12:false}));
        } else {
          job.base=result.updatedAt;
          preserve(job);
          const fresh=state.projects.find(x=>x.id===job.id);
          if(fresh)fresh.steps[job.stage]={...job.pending,updatedAt:result.updatedAt};
        }
      }
    } catch(err) {
      hint(job,err.status===412?'另一窗口已更新。请刷新后比较草稿和最新进度。':'未能自动保存，请检查连接并点「保存进度」重试。');
      throw err;
    } finally { job.writing=null; }
  })();
  return job.writing;
}
function queue(p,stage,step,delay) {
  const key=keyFor(p.id,stage);
  const job=jobs.get(key) || {key,owner:accountKey(),id:p.id,stage,revision:p.revision,base:version(p,stage)};
  clearTimeout(job.timer);
  job.pending=step;
  jobs.set(key,job);
  // Store only the checklist, attendance and note. Consent must be renewed on submission.
  preserve(job);
  p.steps[stage]={...step,updatedAt:job.base||new Date().toISOString()};
  hint(job,'正在自动保存…');
  if (!delay) saveNow(job).catch(()=>{});
  else job.timer=setTimeout(()=>saveNow(job).catch(()=>{}),delay);
}
export function rememberStep(form,delay=0) {
  if(!canParticipate() || !form?.isConnected || form.dataset.busy) return;
  const p=state.projects.find(p=>p.id===form.dataset.project);
  if(!p) return;
  const step=readStep(form);
  $('#check-count').textContent=String(step.checked.length);
  queue(p,form.dataset.stage,step,delay);
}
export const currentDraft=(p,s)=>p && jobs.get(keyFor(p.id,s.id))?.pending;
export function restoreProgress() {
  if (!canParticipate()) return;
  for (const p of state.projects) {
    for (const stage of STAGE_IDS) {
      const key=keyFor(p.id,stage);
      const draft=read(key,null,true);
      if(!draft||jobs.has(key))continue;
      const tracked=draft.schema==='progress/v2';
      let step;
      try{step=cleanStep(stage,tracked?draft.step:draft)}catch{continue}
      if(sameStep(step,p.steps[stage])){store(key,null,true);continue}
      // A stale or unversioned local draft must never silently replace a
      // later save from a different tab after Graph rejects an old ETag.
      if(tracked?draft.revision!==p.revision||draft.base!==version(p,stage):!!p.steps[stage]){
        store(recoveryKey(p,stage),step,true);
        store(key,null,true);
      }else queue(p,stage,step,100);
    }
  }
}
export function flushProgress(id,stage) {
  return Promise.all([...jobs.values()].filter(job=>job.owner===accountKey() && (!id || job.id===id) && (!stage || job.stage===stage)).map(saveNow));
}
export function detachProgress() {
  jobs.forEach(job=>clearTimeout(job.timer));
  jobs.clear();
}
