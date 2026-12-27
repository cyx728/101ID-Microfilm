import { SERVICE, validateProject, validateSubmission, validateFile } from './rules.mjs';
import { read, store, guestWorks } from './browser.mjs';
export { guestWorks } from './browser.mjs';

export const state = {
  user:null, projects:[], selected:'', schoolReady:false, available:false, pending:true, offline:false
};
export const canParticipate = () => state.available && state.user?.kind==='school' && !state.user.mustChange;
export const selectedProject = () => canParticipate() ? state.projects.find(p => p.id===state.selected) || state.projects[0] || null : null;
const api = new URL('./api/', document.baseURI);
const served = ['local','preview'].includes(document.querySelector('meta[name="festival-service"]')?.content)
  && ['localhost','127.0.0.1'].includes(location.hostname);
export const uid = () => crypto.randomUUID();
export const accountKey = () => 'live:' + (state.user?.id || 'scratch');
export const guestForm = () => read('demo:guest:registration');
export const hasGuestData = () => guestWorks().length>0 || !!guestForm();

export function chooseProject(id) {
  if (!canParticipate()) { state.selected=''; return; }
  const key = accountKey()+':selection';
  const selected = id || read(key,null,true);
  state.selected = state.projects.find(p => p.id === selected)?.id || state.projects[0]?.id || '';
  store(key,state.selected,true);
}
export class RequestError extends Error {
  constructor(message, status = 0) { super(message); this.status = status; }
}
const dropped = '收件服务连接中断，未确认保存。请重新连接后核对我的作品。';
export async function request(path, method = 'GET', body, keepalive = false) {
  if (!served) throw new RequestError('公开页面仅供浏览。',403);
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
  const current = await request('state');
  if (current.service !== SERVICE) throw new RequestError('当前地址没有微电影节收件服务。', 404);
  const user = ['school','admin'].includes(current.user?.kind) ? current.user : null;
  Object.assign(state, { available:true, offline:false, user, schoolReady:current.schoolReady,
    projects:user?.kind==='school' && !user.mustChange ? current.projects : [] });
  chooseProject(id);
}
export async function initialize() {
  try { if (served) await refresh(); }
  catch { state.offline=true; state.available=false; }
  finally { state.pending=false; }
}
const fail = text => { throw new RequestError(text, 400); };
export function requireParticipant() {
  if (!canParticipate()) throw new RequestError('请先完成校内身份验证。',403);
}
export async function auth(action, fields) {
  if (!state.available || !['login','register','school','password','profile','logout'].includes(action)
      || (action==='register' && fields.kind!=='school')
      || (action==='login' && !['admin','school'].includes(fields.kind))) {
    throw new RequestError('仅限校内账号登录。',403);
  }
  const result = await request('auth/' + action, 'POST', fields);
  if (result.ok) await refresh();
  return result;
}
export async function saveProject(fields, id = null) {
  requireParticipant();
  const reason = validateProject(fields);
  if (reason) fail(reason);
  const result = await request('projects' + (id ? '/' + id : ''), id ? 'PUT' : 'POST', fields);
  await refresh(result.id);
  return result.id;
}
export async function saveStage(project, stage, step, submit) {
  requireParticipant();
  const data = { ...step, revision:project.revision, clientId:uid() };
  if (submit) {
    const invalid = validateSubmission(project, stage, data);
    if (invalid) fail(invalid);
  }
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
export async function pullPriority(project,receiptId,replace) {
  requireParticipant();
  await request('projects/'+project.id+'/stages/regular/pull','POST',{receiptId,replace,revision:project.revision});
  return refresh(project.id);
}
export const downloadUrl = id => new URL('files/' + id, api).href;
export async function removeDraft(project, id) {
  requireParticipant();
  if (!project?.files.some(file => file.id === id)) fail('没有找到草稿文件。');
  if (project.receipts.some(receipt => receipt.fileIds.includes(id))) fail('此版本已随回执提交，不能撤下。');
  const {purged} = await request('files/' + id, 'DELETE');
  await refresh(project.id);
  return purged;
}
export async function uploadFile(project, stage, kind, file, onProgress, signal, shareWithRegular=false) {
  requireParticipant();
  if (signal.aborted) fail('上传已取消。');
  const invalid = validateFile(stage, project.track, kind, file.name, file.size);
  if (invalid) fail(invalid);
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
