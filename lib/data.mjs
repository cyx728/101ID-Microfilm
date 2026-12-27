import { SERVICE, keyOf, validateProject, validateSubmission, validateFile } from './rules.mjs';

const cacheKey = 'next-frame-demo-v1';
const selection = 'next-frame-selection-';
export const state = {
  isDemo: false, user: null, projects: [], selected: '', schoolReady: true, available: false, pending: true
};
export const selectedProject = () => state.projects.find(p => p.id === state.selected) || state.projects[0] || null;
const api = new URL('./api/', document.baseURI);
const uid = () => globalThis.crypto.randomUUID?.() || [...crypto.getRandomValues(new Uint8Array(16))].map(x => x.toString(16).padStart(2, '0')).join('');
const timestamp = () => new Date().toISOString();
const demoUser = () => state.user?.id || 'guest';
let demo = { active: '', people: {}, works: {} };
let lastCode = null;
let schoolTicket = null;
let offlineStorage = false;
export const temporaryOnly = () => offlineStorage;
function read(key) {
  try { return sessionStorage.getItem(key); } catch { offlineStorage = true; return null; }
}
function store(key, value) {
  try { sessionStorage.setItem(key, value); } catch { offlineStorage = true; }
}
function saveDemo() {
  demo.works[demoUser()] = state.projects;
  demo.active = state.user?.id || '';
  store(cacheKey, JSON.stringify(demo));
}
function loadDemo() {
  try {
    const cached = JSON.parse(read(cacheKey));
    if (cached?.works && cached?.people) demo = cached;
  } catch { /* use empty demo */ }
  const user = Object.values(demo.people).find(p => p.profile.id === demo.active)?.profile || null;
  Object.assign(state, { isDemo: true, available: false, schoolReady: true, user, projects: demo.works[user?.id || 'guest'] || [] });
  chooseProject();
}
export function clearDemo() {
  if (!state.isDemo) return;
  demo = { active: '', people: {}, works: {} };
  lastCode = schoolTicket = null;
  state.user = null;
  state.projects = [];
  state.selected = '';
  saveDemo();
}
export function chooseProject(id) {
  const key = selection + (state.isDemo ? 'demo-' : 'live-') + demoUser();
  const selected = id || read(key);
  state.selected = state.projects.find(p => p.id === selected)?.id || state.projects[0]?.id || '';
  store(key, state.selected);
}
export class RequestError extends Error {
  constructor(message, status = 0) { super(message); this.status = status; }
}
const dropped = '收件服务连接中断，未确认保存。请重新连接后核对我的作品。';
async function request(path, method = 'GET', body) {
  let response;
  try {
    response = await fetch(new URL(path, api), { method, credentials: 'same-origin', cache: 'no-store', redirect: 'error',
      headers: { 'X-Festival-Request': '1', 'Content-Type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body), signal: AbortSignal.timeout(method === 'GET' ? 4500 : 30000) });
  } catch { throw new RequestError(dropped); }
  const value = await response.json().catch(() => null);
  if (!response.ok || !value) throw new RequestError(value?.error || '收件服务暂时不可用。', response.status);
  return value;
}
async function refresh(id) {
  if (state.isDemo) { saveDemo(); chooseProject(id); return; }
  const current = await request('state');
  if (current.service !== SERVICE) throw new RequestError('当前地址没有微电影节收件服务。', 404);
  Object.assign(state, { available: true, user: current.user, projects: current.projects, schoolReady: current.schoolReady });
  chooseProject(id);
}
export async function initialize() {
  try {
    if (document.querySelector('meta[name="festival-service"]')?.content !== 'local') loadDemo();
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
    state.projects = demo.works.guest || [];
  } else if (action === 'register') {
    const school = fields.kind === 'school';
    if (school && (!schoolTicket || schoolTicket.ticket !== fields.ticket)) fail('请重新进行模拟验证。');
    if (!school && (!lastCode || lastCode.expires < Date.now() || lastCode.email !== email || lastCode.code !== fields.code)) fail('请核对模拟验证码。');
    const account = fields.kind + '/' + (school ? keyOf(schoolTicket.name) : email);
    if (demo.people[account]) fail('这个体验账号已创建，请直接登录。');
    if (!fields.password.trim() || fields.password.length < 8) fail('请填写至少 8 位的体验密码。');
    const profile = { id: uid(), name: school ? schoolTicket.name : (fields.username?.trim() || email.split('@')[0]),
      kind: fields.kind, role: school ? '校内体验' : '校外体验', email: email || '', phone: fields.phone || '' };
    demo.people[account] = { profile, proof: await demoPass(profile.id, fields.password) };
    lastCode = schoolTicket = null;
    if (!state.user) {
      demo.works.guest = [];
    } else {
      state.projects = [];
    }
    state.user = profile;
  } else if (action === 'login') {
    const key = fields.kind + '/' + (fields.kind === 'school' ? keyOf(fields.account) : fields.account.trim().toLowerCase());
    const entry = demo.people[key];
    if (!entry || entry.proof !== await demoPass(entry.profile.id, fields.password)) fail('体验账号或密码不匹配，请先在本标签页注册。');
    state.user = entry.profile;
    state.projects = demo.works[state.user.id] || [];
  }
  saveDemo();
  chooseProject();
  return { ok: true };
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
    const result = await request('projects/' + project.id + '/stages/' + stage + (submit ? '/submit' : ''), submit ? 'POST' : 'PUT', data);
    await refresh(project.id);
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
  await refresh(project.id);
  return { id };
}
export const downloadUrl = id => new URL('files/' + id, api).href;
export async function removeDraft(project, id) {
  if (!project?.files.some(file => file.id === id)) fail('没有找到草稿文件。');
  if (project.receipts.some(receipt => receipt.fileIds.includes(id))) fail('此版本已随回执提交，不能撤下。');
  let purged = true;
  if (state.isDemo) {
    project.files = project.files.filter(file => file.id !== id);
    project.updatedAt = timestamp();
  } else {
    const response = await request('files/' + id, 'DELETE');
    purged = response.purged;
  }
  await refresh(project.id);
  return purged;
}
export async function uploadFile(project, stage, kind, file, onProgress, signal) {
  const invalid = validateFile(stage, project.track, kind, file.name, file.size);
  if (invalid) fail(invalid);
  if (state.isDemo) {
    // The mock never reads, stores or sends file bytes.
    if (signal.aborted) fail('上传已取消。');
    const result = { id:uid(), name:file.name, size:file.size, kind, stage, createdAt:timestamp() };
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
  onProgress(100);
  return result;
}
