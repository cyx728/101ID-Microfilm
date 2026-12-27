import { SERVICE, keyOf, validateProject, validateSubmission, validateFile, pullFromPriority, formChangeTime } from './rules.mjs';
import { read, store, localWorks, storeWorks, guestWorks, guestIdentity, clearBrowser, migrateSession, addLocalFile, removeLocalFile, localFile, saveBlob } from './browser.mjs';
export { temporaryOnly, guestWorks } from './browser.mjs';

export const state = {
  isDemo: false, user: null, projects: [], selected: '', schoolReady: true, available: false, pending: true
};
export const selectedProject = () => state.projects.find(p => p.id === state.selected) || state.projects[0] || null;
const api = new URL('./api/', document.baseURI);
export const uid = () => globalThis.crypto.randomUUID?.() || [...crypto.getRandomValues(new Uint8Array(16))].map(x => x.toString(16).padStart(2, '0')).join('');
const timestamp = () => new Date().toISOString();
const demoUser = () => state.user?.id || 'scratch';
export const accountKey=()=> (state.isDemo?'demo:':'live:')+demoUser();
export const guestForm=()=>read('demo:guest:registration');
export const hasGuestData=()=>guestWorks().length>0 || !!guestForm();
let lastCode = null;
let schoolTicket = null;
function saveDemo() {
  storeWorks(demoUser(),state.projects);
  store('session',state.user?.id||null,true);
}
function loadDemo() {
  migrateSession();
  const id=read('session','',true);
  const user = id==='guest' ? guestIdentity() : Object.values(read('people',{})).find(p=>p.profile.id===id)?.profile || null;
  Object.assign(state, { isDemo:true, available:false, schoolReady:true, user, projects:localWorks(user?.id||'scratch') });
  chooseProject();
}
export async function clearDemo() {
  if (!state.isDemo) return;
  await clearBrowser();
  lastCode = schoolTicket = null;
  state.user = null;
  state.projects = [];
  state.selected = '';
}
export function chooseProject(id) {
  const key = accountKey()+':selection';
  const selected = id || read(key,null,!state.isDemo);
  state.selected = state.projects.find(p => p.id === selected)?.id || state.projects[0]?.id || '';
  store(key, state.selected,!state.isDemo);
}
export function mergeBrowserWorks(projects,other) {
  const result=[...projects];
  const existing=new Set(result.map(p=>keyOf(p.title)));
  for (const source of other) {
    if (result.some(p=>p.id===source.id)) continue;
    const project={...source};
    let n=0;
    while (existing.has(keyOf(project.title))) project.title=source.title.slice(0,84)+'（访客 '+(++n)+'）';
      if (source.title !== project.title) project.formUpdatedAt=timestamp();
    existing.add(keyOf(project.title));
    result.push(project);
  }
  return result;
}
export function transferGuest() {
  if (!state.isDemo || !state.user || state.user.kind==='guest') fail('请先登录目标账号。');
  const source=guestWorks();
  const merged=mergeBrowserWorks(state.projects,source);
  if (!storeWorks(state.user.id,merged)) fail('浏览器空间不足，原访客记录已保留。');
  state.projects=merged;
  storeWorks('guest',[]);
  const draft=guestForm();
  if (draft && !read(accountKey()+':registration')) {
    if(store(accountKey()+':registration',draft)) store('demo:guest:registration',null);
  }
  const selected=read('demo:guest:selection');
  chooseProject(source.find(p=>p.id===selected)?.id||source[0]?.id);
  return source.length;
}
export async function openLocalFile(id) {
  const file=state.projects.flatMap(p=>p.files).find(f=>f.id===id);
  if(!state.isDemo || !file) fail('找不到这份材料。');
  const source=await localFile(id);
  if(!source) fail('浏览器没有保存这份材料的内容，请重新选择文件。');
  saveBlob(source,file.name);
}
export class RequestError extends Error {
  constructor(message, status = 0) { super(message); this.status = status; }
}
const dropped = '收件服务连接中断，未确认保存。请重新连接后核对我的作品。';
export async function request(path, method = 'GET', body, keepalive = false) {
  let response;
  try {
    response = await fetch(new URL(path, api), { method, credentials: 'same-origin', cache: 'no-store', redirect: 'error', keepalive,
      headers: { 'X-Festival-Request': '1', 'Content-Type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body), signal: AbortSignal.timeout(method === 'GET' ? 4500 : 30000) });
  } catch { throw new RequestError(dropped); }
  const value = await response.json().catch(() => null);
  if (value?.offline || response.status===502) throw new RequestError(dropped);
  if (!response.ok || !value) throw new RequestError(value?.error || '收件服务暂时不可用。', response.status);
  return value;
}
export async function refresh(id) {
  if (state.isDemo) { saveDemo(); chooseProject(id); return; }
  const current = await request('state');
  if (current.service !== SERVICE) throw new RequestError('当前地址没有微电影节收件服务。', 404);
  Object.assign(state, { available: true, user: current.user, projects: current.projects, schoolReady: current.schoolReady });
  chooseProject(id);
}
export async function initialize() {
  try {
    if (!['local','preview'].includes(document.querySelector('meta[name="festival-service"]')?.content)) loadDemo();
    else await refresh();
  } catch (error) {
    // Failed authentication or an explicit service error must never become a fake success.
    if (![401, 403].includes(error.status) && error.status < 500) loadDemo();
    else state.available = false;
  } finally { state.pending = false; }
}
export function demoFallback() {
  loadDemo();
}
const fail = text => { throw new RequestError(text, 400); };
const demoPass = async (salt, password) => {
  if (!crypto.subtle) fail('体验账号需要 HTTPS 或本机地址。也可关闭窗口，以访客身份模拟报名和投稿。');
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey('raw', enc.encode(password), 'PBKDF2', false, ['deriveBits']);
  const value = await crypto.subtle.deriveBits({ name:'PBKDF2', salt: enc.encode(salt), iterations: 150000, hash:'SHA-256' }, key, 256);
  return Array.from(new Uint8Array(value)).join('.');
};
async function simulateAuth(action, fields) {
  const email = fields.email?.trim().toLowerCase();
  const people=read('people',{});
  if (fields.kind==='admin') fail('管理入口仅在本机后端提供。');
  if (action==='guest') {
    const guest=guestIdentity();
    store('guest',guest);
    state.projects=mergeBrowserWorks(guestWorks(),localWorks('scratch'));
    state.user=guest;
    saveDemo();
    storeWorks('scratch',[]);
    chooseProject();
    return {ok:true};
  }
  if (action==='profile' || action==='password') {
    const u=state.user;
    const entry=Object.values(people).find(e=>e.profile.id===u?.id);
    if (!entry) fail('请先登录浏览器账号。');
    if (action==='profile') {
      if(u.kind==='external') u.name=fields.username?.trim() || u.name;
      if(u.kind==='school')u.email=email||'';
      u.phone=fields.phone?.trim()||'';
      entry.profile=u;
    } else {
      if(entry.proof!==await demoPass(u.id,fields.password)) fail('当前密码不正确。');
      if(!fields.next?.trim() || fields.next.length<8 || fields.next===fields.password)fail('请设置不同的密码，至少 8 个字符。');
      entry.proof=await demoPass(u.id,fields.next);
    }
    store('people',people);
    return {ok:true};
  }
  if (action === 'school') {
    const names = [fields.name, ...fields.others].map(keyOf);
    if (new Set(names).size !== 4 || names.some(n => !n)) fail('请填写四位不同的虚构姓名。');
    schoolTicket = { ticket: uid(), name: fields.name.trim() };
    return { ticket: schoolTicket.ticket, role: '校内体验' };
  }
  if (action === 'code') {
    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/u.test(email)) fail('请填写正确的邮箱格式。');
    lastCode = { email, code: String(crypto.getRandomValues(new Uint32Array(1))[0] % 1000000).padStart(6, '0'), expires: Date.now()+600000 };
    return { code: lastCode.code };
  }
  if (action === 'logout') {
    saveDemo();
    state.user = null;
    state.projects = localWorks('scratch');
  } else if (action === 'register') {
    const school = fields.kind === 'school';
    if (school && (!schoolTicket || schoolTicket.ticket !== fields.ticket)) fail('请重新进行模拟验证。');
    if (!school && (!lastCode || lastCode.expires < Date.now() || lastCode.email !== email || lastCode.code !== fields.code)) fail('请核对模拟验证码。');
    const account = fields.kind + '/' + (school ? keyOf(schoolTicket.name) : email);
    if (people[account]) fail('这个体验账号已创建，请直接登录。');
    if (!fields.password.trim() || fields.password.length < 8) fail('请填写至少 8 位的体验密码。');
    const profile = { id: uid(), name: school ? schoolTicket.name : (fields.username?.trim() || email.split('@')[0]),
      kind: fields.kind, role: school ? '校内体验' : '校外体验', email: email || '', phone: fields.phone || '' };
    profile.createdAt=timestamp();
    people[account] = { profile, proof: await demoPass(profile.id, fields.password) };
    store('people',people);
    lastCode = schoolTicket = null;
    state.projects = [];
    state.user = profile;
  } else if (action === 'login') {
    const key = fields.kind + '/' + (fields.kind === 'school' ? keyOf(fields.account) : fields.account.trim().toLowerCase());
    const entry = people[key];
    if (!entry || entry.proof !== await demoPass(entry.profile.id, fields.password)) fail('体验账号或密码不匹配，请先在本浏览器注册。');
    state.user = entry.profile;
    state.projects = localWorks(state.user.id);
  }
  if (action==='register'||action==='login') {
    const scratch=localWorks('scratch');
    if(scratch.length){
      state.projects=mergeBrowserWorks(state.projects,scratch);
      if(storeWorks(state.user.id,state.projects))storeWorks('scratch',[]);
    }
    state.user.lastLogin=timestamp();
    store('people',people);
  }
  saveDemo();
  chooseProject();
  const transferred=fields.transferGuest && action!=='logout' ? transferGuest() : 0;
  return { ok:true,transferred,formTransferred:!!fields.transferGuest && !guestForm() };
}
export async function auth(action, fields) {
  if (state.isDemo) return simulateAuth(action, fields);
  const result = await request('auth/' + action, 'POST', fields);
  if (result.ok) await refresh();
  return result;
}
export async function saveProject(fields, id = null) {
  const reason = validateProject(fields);
  if (reason) fail(reason);
  if (!state.isDemo) {
    const result = await request('projects' + (id ? '/' + id : ''), id ? 'PUT' : 'POST', fields);
    await refresh(result.id);
    return result.id;
  }
  if (state.projects.some(p => p.id !== id && keyOf(p.title) === keyOf(fields.title))) fail('同名作品已存在，请直接更新已有作品。');
  const before = state.projects.find(p => p.id === id);
  if (before && before.track !== fields.track && (before.files.length || before.receipts.length)) fail('已有材料的作品不能更换单元。');
  const project = { id: id || uid(), steps:{}, files:[], receipts:[], createdAt:timestamp(),
    ...before, ...fields, revision: (before?.revision || 0) + 1, updatedAt:timestamp() };
  project.formUpdatedAt = formChangeTime(before,project,project.updatedAt);
  state.projects = [project, ...state.projects.filter(p => p.id !== project.id)];
  await refresh(project.id);
  return project.id;
}
export async function saveStage(project, stage, step, submit) {
  const data = { ...step, revision:project.revision, clientId:uid() };
  if (submit) {
    const invalid = validateSubmission(project, stage, data);
    if (invalid) fail(invalid);
  }
  if (!state.isDemo) {
    const result = await request('projects/' + project.id + '/stages/' + stage + (submit ? '/submit' : ''), submit ? 'POST' : 'PUT', data,!submit);
    if (submit) await refresh(project.id);
    else {
      const p=state.projects.find(item=>item.id===project.id);
      if (p) {
        p.steps[stage]={checked:data.checked,note:data.note,answer:data.answer,updatedAt:result.updatedAt};
        p.updatedAt=result.updatedAt;
      }
    }
    return result;
  }
  const updatedAt = timestamp();
  project.steps[stage] = { checked:data.checked, note:data.note, answer:data.answer, updatedAt };
  project.updatedAt = updatedAt;
  const id = uid();
  if (submit) {
    const { steps, files, receipts, ...snapshot } = project;
    project.receipts.unshift({ ...data, id, stage, submittedAt:updatedAt, snapshot });
  }
  saveDemo();
  return { id,updatedAt };
}
export async function pullPriority(project,receiptId,replace) {
  if (!state.isDemo) {
    await request('projects/'+project.id+'/stages/regular/pull','POST',{receiptId,replace,revision:project.revision});
    return refresh(project.id);
  }
  const {refs,step}=pullFromPriority(project,receiptId,replace,timestamp());
  project.regularRefs=refs;
  project.steps.regular=step;
  project.updatedAt=step.updatedAt;
  saveDemo();
}
export const downloadUrl = id => new URL('files/' + id, api).href;
export async function removeDraft(project, id) {
  if (!project?.files.some(file => file.id === id)) fail('没有找到草稿文件。');
  if (project.receipts.some(receipt => receipt.fileIds.includes(id))) fail('此版本已随回执提交，不能撤下。');
  let purged = true;
  if (state.isDemo) {
    if (project.files.find(file=>file.id===id)?.local) await removeLocalFile(id);
    project.files = project.files.filter(file => file.id !== id);
    project.updatedAt = timestamp();
  } else {
    const response = await request('files/' + id, 'DELETE');
    purged = response.purged;
  }
  await refresh(project.id);
  return purged;
}
export async function uploadFile(project, stage, kind, file, onProgress, signal, shareWithRegular=false) {
  const invalid = validateFile(stage, project.track, kind, file.name, file.size);
  if (invalid) fail(invalid);
  if (state.isDemo) {
    if (signal.aborted) fail('上传已取消。');
    const result = { id:uid(), name:file.name, size:file.size, kind, stage, createdAt:timestamp() };
    if (state.user) {
      await addLocalFile(result.id,file);
      if (signal.aborted) { await removeLocalFile(result.id); fail('上传已取消。'); }
      result.local=true;
    }
    if (stage==='regular' && project.regularRefs) delete project.regularRefs[kind];
    project.files.unshift(result);
    project.updatedAt = result.createdAt;
    onProgress(100);
    saveDemo();
    return result;
  }
  const result = await new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('PUT', new URL('projects/' + project.id + '/files/' + stage + '/' + kind, api));
    xhr.setRequestHeader('Content-Type','application/octet-stream');
    xhr.setRequestHeader('X-Festival-Request','1');
    xhr.setRequestHeader('X-File-Name',encodeURIComponent(file.name));
    if (kind==='form') xhr.setRequestHeader('X-Form-Revision', String(project.revision));
    if (shareWithRegular && stage==='priority') xhr.setRequestHeader('X-Festival-Share','regular');
    xhr.responseType = 'json';
    xhr.upload.onprogress = e => e.lengthComputable && onProgress(Math.min(99, Math.round(e.loaded / e.total * 100)));
    xhr.onload = () => xhr.status === 201 ? resolve(xhr.response) :
      reject(new RequestError(xhr.response?.error || '上传失败，请检查文件和服务状态。', xhr.status));
    xhr.onerror = () => reject(new RequestError(dropped));
    xhr.onabort = () => reject(new RequestError('上传已取消，请核对材料。', 400));
    signal.addEventListener('abort', () => xhr.abort(), { once:true });
    xhr.send(file);
  });
  project.files.unshift(result);
  if (stage==='regular' && project.regularRefs) delete project.regularRefs[kind];
  onProgress(100);
  return result;
}
