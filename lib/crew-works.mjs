import {state,canParticipate} from './data.mjs';
import { $, $$, esc, icon, fmtTime, notify } from './ui.mjs';
import {infoTip} from './info.mjs';
import {TRACKS} from './rules.mjs';
import {stageLabel} from './envelope.mjs';
import {SCOPE} from './graph.mjs';
import {crewAddresses} from './crew.mjs';
import {creditUrl,discoverCredits,syncCredits} from './crew-sharing.mjs';

const permit=()=>`<button type="button" class="btn small secondary" data-action="ms-permit" data-scope="${SCOPE.share}">连接 OneDrive</button>`;
const action=(type,label,id='',index='')=>`<button type="button" class="text-link" data-action="${type}" data-id="${esc(id)}" data-index="${index}">${label}</button>`;
const ready=()=>state.cloud&&canParticipate()&&state.studio&&!state.studio.closed;

function ownerView(p) {
  if(!ready())return '';
  const studio=state.studio, s=p.crewSync;
  const emails=crewAddresses(p,studio.identity);
  if(!s&&!emails.length)return p.crew?.some(r=>r.email)?'<div class="crew-bindings"><span class="crew-state positive">'+icon('check',16)+'<span>已关联创建者账号</span></span></div>':'';
  const status=studio.creditState?.get(p.id)||{};
  if(status.changed||studio.conflict)return '<div class="crew-bindings">作品信息已变化，请刷新后重试。</div>';
  const busy=status.busy, links=s?.links||[];
  const pending=!s||s.pending||status.pending;
  const label=busy?'正在绑定团队成员…':status.permission?'需要 OneDrive 授权':s?.removals?'有成员尚未解除绑定':pending?'部分绑定尚未完成':'团队成员已绑定';
  return `<div class="crew-bindings">
    <div class="crew-toolbar">
      <span class="crew-state ${busy||pending?'':'positive'}">${icon(busy?'clock':pending?'info':'check',16)}
        <span>${label}</span> <span>${busy&&status.total?status.done:links.length} / ${emails.length}</span>
      </span>
      ${status.permission?permit():busy?'':action('crew-sync',pending?'重试绑定':'同步绑定',p.id)}
    </div>
    ${emails.length?`<details><summary>查看绑定详情</summary>
      ${p.crew.map(({name,role,email},i)=>{
        if(!emails.includes(email))return '';
        const bound=links.find(l=>l.email===email&&l.drive===studio.base.drive);
        return `<div class="crew-toolbar crew-link-row"><span translate="no">${esc([name,role,email].filter(Boolean).join(' – '))}</span>
          ${bound?action('crew-link','复制专属链接',p.id,i):'<span>待绑定</span>'}</div>`;
      }).join('')}
      <p class="help">若成员暂时看不到作品，可把专属链接发给本人。只有对应学校账号可以打开。</p>
    </details>`:''}
  </div>`;
}
export function bindingPanel(p) {
  if(!state.cloud)return '';
  return `<div data-bindings="${esc(p.id)}" aria-live="polite">${ownerView(p)}</div>`;
}
export function refreshBindings() {
  for(const node of $$('[data-bindings]')){
    const p=state.projects.find(p=>p.id===node.dataset.bindings);
    const open=$('details',node)?.open;
    node.innerHTML=p?ownerView(p):'';
    if(open&&$('details',node))$('details',node).open=true;
  }
}
function card(film) {
  const submitted=Object.keys(stageLabel).filter(key=>film.stages[key]);
  return `<article class="panel crew-film">
    <div class="crew-toolbar"><h3 translate="no">${esc(film.title)}</h3><span class="crew-role">团队成员 – 只读</span></div>
    ${film.role?`<p><span>我的职位</span>　<strong translate="no">${esc(film.role)}</strong></p>`:''}
    <p><span>${TRACKS[film.track].title}</span> – ${esc(film.genre)} – <span>负责人</span> <span translate="no">${esc(film.leader)}${film.team?' / '+esc(film.team):''}</span></p>
    ${submitted.length?`<ul>${submitted.map(s=>`<li>${icon('check',15)}<span>${stageLabel[s]}</span> <time>${fmtTime(film.stages[s])}</time></li>`).join('')}</ul>`:'<p class="help">暂无提交记录。</p>'}
  </article>`;
}
export function creditsSection() {
  if(!state.cloud&&!state.credited?.length)return '';
  return `<section class="credits-section" aria-labelledby="credits-heading">
    <div class="crew-toolbar"><h2 id="credits-heading">我参与的作品${infoTip('使用团队成员表中填写的学校邮箱登录，即可查看关联作品和投稿状态。编辑和提交由创建者完成。')}</h2>
      ${state.cloud?action('crew-refresh','刷新'):''}</div>
    <div id="credit-list" aria-live="polite">${state.cloud?'正在查找团队作品…':state.credited.map(card).join('')}</div>
  </section>`;
}
let search=0;
export async function loadCredits() {
  const node=$('#credit-list');
  if(!node||!ready())return;
  const studio=state.studio,serial=++search;
  const valid=()=>node.isConnected&&serial===search&&state.studio===studio&&!studio.closed;
  const credit=new URLSearchParams(location.hash.split('?')[1]).get('credit')||'';
  node.setAttribute('aria-busy','true');
  try{
    const {films,incomplete,invalid}=await discoverCredits(studio,credit);
    if(!valid())return;
    node.innerHTML=(invalid?'<p class="crew-error">此链接已失效，或当前登录邮箱与成员邮箱不符。</p>':'')+
      (incomplete?'<p class="help">未能读取全部团队作品，请稍后刷新。</p>':'')+
      (films.length?films.map(card).join(''):incomplete||invalid?'':'<p class="help">还没有关联作品。刚加入团队时，OneDrive 可能需要一些时间，稍后可以刷新。</p>');
    const zero=$('[data-empty-owner]');
    if(zero)zero.hidden=!!films.length;
    if(credit&&valid())$('#credits-heading')?.scrollIntoView({block:'center'});
  }catch(e){
    if(valid())node.innerHTML=e.status===401?`<p class="help">请授权 OneDrive，以查找与你的学校邮箱绑定的团队作品。</p>${permit()}`:
      '<p class="crew-error">未能读取全部团队作品，请稍后刷新。</p>';
  }finally{if(valid())node.removeAttribute('aria-busy')}
}
export async function creditAction(el) {
  if(!ready())return;
  if(el.dataset.action==='crew-refresh')return loadCredits();
  const p=state.studio.data.projects.find(p=>p.id===el.dataset.id);
  if(!p)return;
  if(el.dataset.action==='crew-sync')return syncCredits(state.studio,p.id,true);
  const email=p.crew?.[Number(el.dataset.index)]?.email;
  const link=p.crewSync?.links.find(l=>l.email===email&&l.drive===state.studio.base.drive);
  const url=creditUrl(link);
  if(!url)return;
  try{await navigator.clipboard.writeText(url);notify('已复制成员专属链接。')}
  catch{notify(url,'info')}
}
