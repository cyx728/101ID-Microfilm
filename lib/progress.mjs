import { state, accountKey, saveStage } from './data.mjs';
import { read, store } from './browser.mjs';
import { STAGE_IDS } from './rules.mjs';
import { $, SIMULATION } from './ui.mjs';

// Account, film and stage each have their own write queue. A fast second click
// must never be overwritten by a slower first response.
const jobs = new Map();
const keyFor=(id,stage)=>accountKey()+':progress:'+id+':'+stage;
const recordKey=id=>accountKey()+':registration'+(id?':'+id:'');
const ephemeral=()=>!state.isDemo || !state.user;
export const registrationDraft=id=>read(recordKey(id),null,ephemeral());
export const forgetRegistration=id=>store(recordKey(id),null,ephemeral());
export const forgetAnonymousForm=()=>store((state.isDemo?'demo:':'live:')+'scratch:registration',null,true);
export function rememberRegistration(form) {
  if(!form || !form.isConnected || form.dataset.busy) return;
  const data=Object.fromEntries(new FormData(form));
  data.entry=location.hash;
  data.purpose ||= 'direct';
  if(form.dataset.id) data.revision=state.projects.find(p=>p.id===form.dataset.id)?.revision;
  const saved=store(recordKey(form.dataset.id),data,ephemeral());
  const text=$('#register-saving');
  if(text) text.textContent=saved?'草稿已自动保存到'+(ephemeral()?'本标签页':'此浏览器'):'浏览器存储受限，草稿仅暂存于本页';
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
          hint(job,'已自动保存 · '+new Date(result.updatedAt).toLocaleTimeString('zh-CN',{hour12:false})+(state.isDemo?'　'+SIMULATION:''));
        } else {
          p.steps[job.stage]={...job.pending,updatedAt:new Date().toISOString()};
        }
      }
    } catch(err) {
      hint(job,'未能自动保存，请检查连接并点「保存进度」重试。');
      throw err;
    } finally { job.writing=null; }
  })();
  return job.writing;
}
function queue(p,stage,step,delay) {
  const key=keyFor(p.id,stage);
  const job=jobs.get(key) || {key,owner:accountKey(),id:p.id,stage};
  clearTimeout(job.timer);
  job.pending=step;
  jobs.set(key,job);
  // Store only the checklist, attendance and note. Consent must be renewed on submission.
  store(key,step,true);
  p.steps[stage]={...step,updatedAt:new Date().toISOString()};
  hint(job,'正在自动保存…');
  if (!delay) saveNow(job).catch(()=>{});
  else job.timer=setTimeout(()=>saveNow(job).catch(()=>{}),delay);
}
export function rememberStep(form,delay=0) {
  if(!form?.isConnected || form.dataset.busy) return;
  const p=state.projects.find(p=>p.id===form.dataset.project);
  if(!p) return;
  const step=readStep(form);
  $('#check-count').textContent=String(step.checked.length);
  queue(p,form.dataset.stage,step,state.isDemo?0:delay);
}
export const currentDraft=(p,s)=>p && jobs.get(keyFor(p.id,s.id))?.pending;
export function restoreProgress() {
  for (const p of state.projects) {
    for (const stage of STAGE_IDS) {
      const key=keyFor(p.id,stage);
      const step=read(key,null,true);
      if (step && !jobs.has(key)) queue(p,stage,step,100);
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
