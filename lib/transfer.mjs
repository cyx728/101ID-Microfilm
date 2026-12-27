import { currentFiles, STAGE_IDS, TASK_IDS, ATTENDANCE, PROJECT_LIMITS, validateProject, validateFile, keyOf } from './rules.mjs';
import { state, request, refresh, uploadFile, guestWorks, guestForm, transferGuest, accountKey } from './data.mjs';
import { registrationDraft } from './progress.mjs';
import { registrationFile } from './form-pdf.mjs';
import { localFile, saveBlob, store } from './browser.mjs';
import { esc, fmtSize, showDialog, button } from './ui.mjs';

const header='MF2027-DRAFT\n';
const encoder=new TextEncoder();
const { purpose:unusedPurpose, ...limits } = PROJECT_LIMITS;
let pending;
function ensure(ok,message='迁移包格式不正确，请使用本站导出的原文件。') {
  if (!ok) throw new Error(message);
}
function safeProject(p) {
  ensure(p && typeof p.source==='string' && /^[a-f0-9-]{16,80}$/i.test(p.source));
  const details={purpose:'direct'};
  for (const [field,max] of Object.entries(limits)) {
    const value=p.details?.[field]??'';
    ensure(typeof value==='string' && value.length<=max);
    details[field]=value;
  }
  ensure(!validateProject(details));
  const steps={};
  for (const stage of STAGE_IDS) {
    const step=p.steps?.[stage];
    if (!step) continue;
    ensure(Array.isArray(step.checked) && step.checked.length<=3 && step.checked.every(k=>TASK_IDS[stage].includes(k)));
    ensure(typeof step.note==='string' && step.note.length<=2000);
    steps[stage]={checked:step.checked,note:step.note,answer:stage==='awards' && ATTENDANCE.includes(step.answer)?step.answer:''};
  }
  return {source:p.source,details,steps};
}
function safeForm(form) {
  if(!form) return null;
  const draft={purpose:form.purpose==='intent'?'intent':'direct'};
  for(const [field,max] of Object.entries(limits)) {
    const text=form[field]??'';
    ensure(typeof text==='string' && text.length<=max);
    draft[field]=text;
  }
  return draft;
}
async function collect(projects) {
  ensure(projects.length<=50,'单个迁移包最多包含 50 部作品。');
  const results=[];
  for(const p of projects) {
    const entry=safeProject({source:p.id,details:p,steps:p.steps});
    entry.files=[];
    entry.missing=0;
    const ids=new Set();
    const shared=new Set(currentFiles(p,'priority').filter(f=>currentFiles(p,'regular').some(r=>r.id===f.id)).map(f=>f.id));
    for (const stage of STAGE_IDS) {
      for (const f of currentFiles(p,stage)) {
        // A preparation outline is already shared automatically by both submission rounds.
        if (f.stage==='prepare' && stage!=='prepare' && currentFiles(p,'prepare').some(i=>i.id===f.id)) continue;
        if (stage==='regular' && shared.has(f.id)) continue;
        const key=stage+'/'+f.kind;
        if (ids.has(key)) continue;
        ids.add(key);
        if (f.kind === 'form' && !/\.pdf$/i.test(f.name)) { entry.missing++; continue; }
        const blob=f.local?await localFile(f.id):null;
        if (!blob) {entry.missing++;continue;}
        entry.files.push({stage,kind:f.kind,name:f.name,size:blob.size,blob,shared:stage==='priority' && shared.has(f.id)});
      }
    }
    results.push(entry);
  }
  return results;
}
export async function exportDrafts() {
  ensure(state.isDemo && state.user,'请先使用访客或体验账号登录。');
  const projects=await collect(state.projects);
  const draft=safeForm(registrationDraft());
  ensure(projects.length || draft,'请先创建作品或填写报名草稿。');
  const bytes=[];
  const metadata=projects.map(p=>({...p,files:p.files.map(({blob,...file})=>{bytes.push(blob);return file;})}));
  const index=encoder.encode(JSON.stringify({projects:metadata,draft}));
  ensure(index.byteLength<4*1024*1024,'迁移包目录过大。');
  const size=new Uint8Array(4);
  new DataView(size.buffer).setUint32(0,index.byteLength);
  saveBlob(new Blob([encoder.encode(header),size,index,...bytes],{type:'application/octet-stream'}),
    '下一帧-作品迁移-'+new Date().toISOString().slice(0,10)+'.mfguest');
  return projects.reduce((n,p)=>n+p.missing,0);
}
async function unpack(file) {
  const head=await file.slice(0,header.length+4).arrayBuffer();
  ensure(head.byteLength===header.length+4 && new TextDecoder().decode(head.slice(0,header.length))===header);
  const length=new DataView(head).getUint32(header.length);
  let offset=head.byteLength+length;
  ensure(length<4*1024*1024 && offset<=file.size);
  let raw;
  try {raw=JSON.parse(await file.slice(head.byteLength,offset).text());} catch {ensure(false);}
  const draft=safeForm(raw?.draft);
  const entries=Array.isArray(raw)?raw:raw?.projects;
  ensure(Array.isArray(entries) && (entries.length || draft) && entries.length<=50);
  const seen=new Set();
  const projects=entries.map(p=>{
    const result=safeProject(p);
    ensure(!seen.has(result.source));
    seen.add(result.source);
    ensure(Array.isArray(p.files) && p.files.length<=12);
    result.missing=Number.isSafeInteger(p.missing) && p.missing>0 ? p.missing : 0;
    result.files=p.files.flatMap(f=>{
      // Older transfer packages can include a locally edited registration form.
      // Only restore the web fields. A fresh PDF can be attached from the stage page.
      const legacy=f.kind==='form' && ['priority','regular'].includes(f.stage) &&
        /\.(docx?|xlsx?)$/i.test(f.name) && Number.isSafeInteger(f.size) && f.size>0 && f.size<=50*1024*1024;
      ensure(STAGE_IDS.includes(f.stage) && (legacy || !validateFile(f.stage,result.details.track,f.kind,f.name,f.size)));
      ensure(offset+f.size<=file.size && !seen.has(p.source+'/'+f.stage+'/'+f.kind));
      seen.add(p.source+'/'+f.stage+'/'+f.kind);
      const blob=file.slice(offset,offset+f.size);
      offset+=f.size;
      if (legacy) { result.missing++; return []; }
      return {name:f.name,size:f.size,stage:f.stage,kind:f.kind,blob,shared:f.stage==='priority' && f.shared===true};
    });
    return result;
  });
  ensure(offset===file.size);
  return {projects,draft};
}
export async function previewImport(file) {
  if (state.isDemo) {
    ensure(state.user && state.user.kind!=='guest','请先登录体验账号。');
    const count=guestWorks().length;
    const draft=guestForm();
    ensure(count || draft,'未找到本浏览器的访客记录。');
    ensure(count || !registrationDraft(),'当前账号已有报名草稿。请先完成或清除这份草稿，再转入访客草稿。');
    pending={user:state.user.id,demo:true,draft};
    showDialog(`<div class="modal-content"><h2 id="dialog-title">转入访客数据</h2><p>将本浏览器的${count?count+' 部访客作品、任务、文件和模拟回执':'报名草稿'}移至「${esc(state.user.name)}」。同名作品将另存。已有报名草稿会保留。</p>
      <div class="actions">${button('取消','close','','secondary')}${button('确认转入','confirm-import')}</div></div>`);
    return;
  }
  const user=state.user?.id;
  ensure(user && state.user.kind!=='admin','请先登录个人账号。');
  const {projects,draft}=file?await unpack(file):{projects:await collect(guestWorks()),draft:safeForm(guestForm())};
  ensure(projects.length || draft,'未找到可转入的作品或草稿。');
  const keep=!!draft && !!registrationDraft();
  ensure(projects.length || !keep,'当前账号已有报名草稿。请先完成或清除这份草稿，再转入访客草稿。');
  const files=projects.flatMap(p=>p.files);
  const missing=projects.reduce((n,p)=>n+p.missing,0);
  ensure(user===state.user?.id,'登录状态已变化，请重试。');
  pending={user,projects,draft:keep?null:draft};
  showDialog(`<div class="modal-content"><p class="eyebrow">Import drafts</p><h2 id="dialog-title">转入本机账号</h2>
    ${projects.length?`<p>将 ${projects.length} 部作品的资料、进度和 ${files.length} 份当前材料（${fmtSize(files.reduce((n,f)=>n+f.size,0))}）发送到「${esc(state.user.name)}」。</p>
    <ul class="import-list">${projects.map(p=>`<li>${esc(p.details.title)} · ${p.files.length} 份材料</li>`).join('')}</ul>
    <p>转入后为草稿。不会自动报名或投稿，不带入模拟回执和账号密码。已导入的作品只补齐缺少的文件，不覆盖原进度。</p>`:''}
    ${draft?`<p>${keep?'当前账号已有报名草稿，本次不覆盖。':'将报名草稿「'+esc(draft.title||'未命名作品')+'」转入「'+esc(state.user.name)+'」的本标签页，继续填写后再提交。'}</p>`:''}
    ${missing?`<p class="demo-warning">有 ${missing} 份文件需补齐。旧版登记表可在投稿页用网页资料重新生成 PDF。</p>`:''}
    <div class="actions">${button('取消','close','','secondary')}${button('确认转入','confirm-import')}</div>
    <p id="import-progress" role="status"></p></div>`);
}
export function forgetImport() { pending=null; }
export function importingOnlyForm() { return !!pending?.draft && (pending.demo?!guestWorks().length:!pending.projects.length); }
export async function acceptImport(onUpdate) {
  const plan=pending;
  ensure(plan?.user && plan.user===state.user?.id && !!plan.demo===state.isDemo,'请重新选择要转入的作品。');
  if (plan.demo) {
    const count=transferGuest();
    return count?'已转入 '+count+' 部访客作品。':'已转入访客报名草稿。';
  }
  let written=0,first,skipped=0;
  for (const [index,p] of plan.projects.entries()) {
    const active=()=>ensure(state.user?.id===plan.user && !state.isDemo,'登录状态已变化，请重新登录核对资料。');
    active();
    const original=p.details.title;
    const details={...p.details};
    let suffix=0;
    while (state.projects.some(item=>keyOf(item.title)===keyOf(details.title))) details.title=original.slice(0,84)+'（转入 '+(++suffix)+'）';
    onUpdate('正在转入第 '+(index+1)+' / '+plan.projects.length+' 部作品…');
    const res=await request('guest','POST',{source:p.source,details,steps:p.steps});
    await refresh(res.id);
    active();
    first??=res.id;
    const project=state.projects.find(item=>item.id===res.id);
    ensure(project,'未能读取已转入作品，请检查登录状态。');
    for (const f of p.files) {
      active();
      if (res.existing && project.files.some(v=>v.stage===f.stage&&v.kind===f.kind)) {skipped++;continue;}
      try {
        // Guest imports become drafts. The title or intent may differ, so use
        // the current web fields rather than an untrusted attachment.
        const file=f.kind==='form'?await registrationFile(project):new File([f.blob],f.name);
        active();
        await uploadFile(project,f.stage,f.kind,file,n=>onUpdate('正在保存 '+file.name+' · '+n+'%'),new AbortController().signal,f.shared);
        written++;
      } catch (err) {
        if (![400,413,415].includes(err.status)) throw err;
        skipped++;
      }
    }
  }
  if(plan.draft && !registrationDraft()) store(accountKey()+':registration',plan.draft,true);
  if(!first) return '已转入本标签页，请核对并完成报名。';
  await refresh(first);
  return '已核对 '+plan.projects.length+' 部作品，转入 '+written+' 份材料。'+(skipped?'有 '+skipped+' 份重复或不支持的材料已跳过，请核对。':'请核对草稿后再正式提交。');
}
