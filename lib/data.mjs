import { validSite, restoreSession, disconnect } from './school.mjs';
import { publicError } from './graph.mjs';
import {loadGifts,syncAlbum} from './sticker-sync.mjs';
import { Studio } from './studio.mjs';
import { beijingDay } from './alpaca.mjs';
import { collectionOf } from './receipt.mjs';
import { Office } from './office.mjs';
import { acknowledgeJoin } from './member-status.mjs';
import { verifySeat } from './committee.mjs';
import { SERVICE, validateProject, validateSubmission, validateFile, submissionBlock } from './rules.mjs';
import { read, store, guestWorks } from './browser.mjs';
export { guestWorks } from './browser.mjs';

export const state = {
  checkins:[],serverClock:null,
  cloud:validSite(location)&&document.querySelector('meta[name="festival-service"]')?.content==='static', studio:null, user:null, paper:null, projects:[], selected:'', schoolReady:false, available:false, pending:true, offline:false
};
export const canParticipate = () => state.available && state.user?.kind==='school' && !state.user.mustChange;
export function personalCollection(recent=false){
  if(!canParticipate())return [];
  const grant=state.cloud&&state.studio?.grant?.owner===state.user.id?state.studio.grant:!state.cloud&&state.localGrant?.owner===state.user.id?state.localGrant:undefined;
  return collectionOf(state.projects,{recent,checkins:state.checkins,grant});
}
export function festivalTime(){
  if(state.cloud)return state.studio?.graph?.clock?.()??Date.now();
  return state.serverClock?state.serverClock.ms+performance.now()-state.serverClock.t:Date.now();
}
export function todaySticker(){
  if(!canParticipate())return;
  const day=beijingDay(festivalTime());
  return state.checkins.find(item=>item.day===day);
}
function loadCheckins(data){
  if(!data||data.grant)state.localGrant=data?.grant;
  state.checkins=data?.checkins||[];
  state.serverClock=Number.isFinite(data?.serverTime)?{ms:data.serverTime,t:performance.now()}:null;
}
export const paperMode=()=>!!(state.cloud&&state.available&&!state.user&&state.paper?.kind==='school');
export const mayFill=()=>canParticipate()||paperMode();
export async function leavePaper(){
  if(!paperMode())return;
  const key=accountKey();
  state.paper=null;state.authError=null;
  try{for(const k of Object.keys(sessionStorage))if(k.startsWith('101id-2027:'+key+':'))sessionStorage.removeItem(k)}catch{}
  await disconnect();
}
export const selectedProject = () => canParticipate() ? state.projects.find(p => p.id===state.selected) || state.projects[0] || null : null;
const api = new URL('./api/', document.baseURI);
const served = ['local','preview'].includes(document.querySelector('meta[name="festival-service"]')?.content)
  && ['localhost','127.0.0.1'].includes(location.hostname);
export const uid = () => crypto.randomUUID();
export const accountKey = () => (state.cloud?'school365:':'live:') + (state.user?.id || state.paper?.id || 'scratch');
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
    projects:user?.kind==='school' && !user.mustChange ? current.projects : [],
    credited:user?.kind==='school' && !user.mustChange ? current.credited||[] : [] });
  loadCheckins(canParticipate()?current:null);
  chooseProject(id);
}
export async function openCommittee(id,persist=false){
  requireParticipant();
  const studio=state.studio;
  if(!state.cloud||!studio||studio.identity.organizer)fail('请使用本人学校账号的成员链接。');
  const seat=await verifySeat(studio,id);
  const office=new Office(studio,seat);
  await office.open();
  if(persist)await studio.update(data=>{data.committee=seat.seat});
  await acknowledgeJoin(office);
  studio.office=office;studio.emit();
}
export async function initialize() {
  try {
    if(state.cloud){
      state.available=true;
      const result=await restoreSession();
      if(!result)return;
      if(result.paper){state.paper=result.user;return}
      const studio=new Studio(result.graph,result.user,(user,projects,checkins)=>{
        if(studio!==state.studio)return;
        state.user=user;state.projects=projects;state.checkins=checkins;chooseProject(state.selected||null);
      });
      state.studio=studio;
      try {
        await studio.open();
        studio.albumSync=true;
        syncAlbum(studio);
        try{await loadGifts(studio)}catch{state.authError='暂时无法读取赠送贴纸，请刷新后重试。'}
        if(studio.grant===null)state.authError='暂时无法读取赠送贴纸，请刷新后重试。';
        if(result.user.organizer)studio.office=new Office(studio);
        else if(studio.data.committee&&!location.hash.startsWith('#/admin/join')){
          try{
            const seat=await verifySeat(studio,studio.data.committee);
            studio.office=new Office(studio,seat);studio.emit();
          }catch(e){state.authError='组委会权限尚未核验，个人作品仍可使用。'+publicError(e)}
        }
        if(result.denied)state.authError='未完成新增权限的确认。个人作品已保留，可稍后重试。';
      } catch(error){
        studio.closed=true;state.studio=null;state.projects=[];state.checkins=[];state.user=null;
        state.paper=result.user;
        state.authError='校内身份验证成功。暂时无法载入工作区，仍可在报名页填写 PDF。'+publicError(error);
      }
    }else if (served) await refresh();
  }
  catch (error) {
    if(state.cloud){
      state.authError=publicError(error);
      if(!location.hash.startsWith('#/'))history.replaceState(null,'',location.pathname+'#/profile');
    } else {state.offline=true;state.available=false}
  }
  finally { state.pending=false; }
}
const fail = text => { throw new RequestError(text, 400); };
export function requireParticipant() {
  if (!canParticipate()) throw new RequestError('请先完成校内身份验证。',403);
}
export async function auth(action, fields) {
  if (state.cloud) {
    requireParticipant();
    const studio=state.studio;
    if (action==='profile')await studio.profile(fields);
    else if(action==='logout'){
      if(studio.inflight.size)fail('请等待投递结束。');
      await studio.writes;studio.closed=true;
      const key=accountKey();
      Object.assign(state,{studio:null,user:null,projects:[],checkins:[],selected:'',authError:null,lastEvent:null});
      try{
        for(const k of Object.keys(sessionStorage))if(k.startsWith('101id-2027:'+key+':')||k==='101id-2027:resume')sessionStorage.removeItem(k);
      }catch{}
      await disconnect();
    }else fail('云端账号由学校 Microsoft 365 管理。');
    return {ok:true};
  }
  if (!state.available || !['login','register','school','password','profile','logout'].includes(action)
      || (action==='register' && fields.kind!=='school')
      || (action==='login' && !['admin','school'].includes(fields.kind))) {
    throw new RequestError('仅限校内账号登录。',403);
  }
  const result = await request('auth/' + action, 'POST', fields);
  if (result.ok) await refresh();
  return result;
}
export async function checkIn(){
  requireParticipant();
  const claimed=todaySticker();
  if(claimed)return claimed;
  if(state.cloud)return state.studio.checkIn();
  const owner=state.user.id;
  const result=await request('album/checkin','POST',{owner});
  if(state.user?.id===owner)loadCheckins(result);
  return result.reward;
}
export async function featureIllustration(key) {
  requireParticipant();
  if (state.cloud) return state.studio.feature(key);
  const user=state.user;
  await request('album/cover','POST',{key});
  if (state.user?.id===user.id) state.user.featured=key;
}
export async function saveProject(fields, id = null, options={}) {
  requireParticipant();
  const reason = validateProject(fields);
  if (reason) fail(reason);
  if(state.cloud){
    const result=await state.studio.project(fields,id,options);
    state.lastEvent=result.event;
    chooseProject(result.id);return result.id;
  }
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
  if(state.cloud)return state.studio.stage(project.id,stage,data,submit);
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
  const block=submissionBlock(project,'regular');
  if(block) fail(block);
  if(state.cloud)return state.studio.pull(project,receiptId,replace);
  await request('projects/'+project.id+'/stages/regular/pull','POST',{receiptId,replace,revision:project.revision});
  return refresh(project.id);
}
export const downloadUrl = id => new URL('files/' + id, api).href;
export async function removeDraft(project, id) {
  requireParticipant();
  if (!project?.files.some(file => file.id === id)) fail('没有找到草稿文件。');
  if (project.receipts.some(receipt => receipt.fileIds.includes(id))) fail('此版本已随回执提交，不能撤下。');
  if(state.cloud)return state.studio.remove(project,id);
  const {purged} = await request('files/' + id, 'DELETE');
  await refresh(project.id);
  return purged;
}
export async function uploadFile(project, stage, kind, file, onProgress, signal, shareWithRegular=false) {
  requireParticipant();
  if (signal.aborted) fail('上传已取消。');
  const invalid = submissionBlock(project,stage) || validateFile(stage, project.track, kind, file.name, file.size);
  if (invalid) fail(invalid);
  if(state.cloud)return state.studio.storeFile(project,stage,kind,file,onProgress,signal);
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
