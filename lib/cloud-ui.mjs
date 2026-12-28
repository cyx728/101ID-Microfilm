import {cloudFilms,mountFilms,filmBoardState} from './films.mjs';
import {state,selectedProject,chooseProject,paperMode,leavePaper,openCommittee} from './data.mjs';
import {esc,button,link,icon,input,option,fmtTime,fmtSize,showDialog,closeDialog,working,notify,downloadBlob,$} from './ui.mjs';
import {receiptDialog} from './pages.mjs';
import {pageHeading,visitorPanel,quotaNote} from './shell.mjs';
import {signIn,OFFICE_ID} from './school.mjs';
import {checkTeam} from './team-site.mjs';
import {roles,teamLink,confirmSeat} from './committee.mjs';
import {SCOPE,memberMail,validId,safeUrl,publicError,GraphError,ensure} from './graph.mjs';
import {stageLabel,reviewLabel,sent,parseTicket} from './envelope.mjs';
import {boxLink,parseBox} from './office.mjs';
import {FILES,TRACKS} from './rules.mjs';
import {downloadRegistration} from './form-pdf.mjs';
import {flushProgress} from './progress.mjs';
import {ackLabel,archiveRows,selectedReceipts,updateSelection,receiptForm,receiptReport} from './receipt-mail.mjs';

let repaint,activeView,operation=null;
const resumeKey='101id-2027:resume';
const office=()=>state.studio?.office;
const admin=()=>state.cloud&&state.user?.organizer&&state.user.id===profile()?.id&&office()?.can('board')&&office();
const profile=()=>state.studio?.identity;
const ext=(url,label)=>`<a class="btn secondary small" target="_blank" rel="noopener noreferrer" href="${esc(url)}">${label} ${icon('upRight',15)}</a>`;
const action=(label,key,id='',cls='secondary small')=>`<button type="button" class="btn ${cls}" data-action="ms-${key}" data-id="${esc(id)}">${label}</button>`;
export const cloudBusy=()=>!!operation;
const resumeLabel=scope=>scope===SCOPE.share?'授权 OneDrive':scope===SCOPE.mail?'授权 Outlook 发信':'重新验证账号';
function askPermission(scope,id=''){
  const isAdmin=!!admin()||location.hash.startsWith('#/admin/join');
  const explain=scope===SCOPE.share?(isAdmin?'核对参赛者明确共享给你的材料，或为指定校内账号分配独立目录。':
    '投递时，网站会在你的 OneDrive 中建立一个只放正式投稿的目录，单独授权给组委会只读访问。已绑定专属目录的账号直接向该目录投递。'):
    scope===SCOPE.mail?(isAdmin?'以你的学校账号分别向对应校内投稿人发送带 JSON 回执的邮件。':'以你的校内邮箱向电影节组委会发送一封收件通知，内含官网收件链接。'):'微软登录会话已到期，请重新选择你的学校账号。';
  const note=scope===SCOPE.share?'微软的文件权限覆盖你的个人文件。本站只操作活动目录、指定配置和明确关联的投递材料。':scope===SCOPE.mail?'网站不读取邮箱。授权返回后，需再次点击确认才能发信。':'草稿仍然保留。';
  showDialog(`<div class="modal-content"><p class="eyebrow">Microsoft 365</p><h2 id="dialog-title">${resumeLabel(scope)}</h2>
    <p>${explain}</p><p class="help">${note}</p><div class="actions">${id?action('查看回执与补交','show-record',id):button('稍后再说','close','','secondary')}
      <button class="btn primary" type="button" data-action="ms-permit" data-id="${esc(id)}" data-scope="${esc(scope)}">前往微软确认 ${icon('upRight',17)}</button></div></div>`);
}
function missingAddress(id,message){
  showDialog(`<div class="modal-content"><p class="eyebrow">School delivery</p><h2 id="dialog-title">核对组委会收件邮箱</h2>
    <p>${esc(message)}</p><form id="ms-address" class="stack-form" data-id="${esc(id)}">
    ${input({type:'email',name:'recipient',label:'组委会校内邮箱',required:true,max:254,extra:'autocomplete="off"'})}
    <p class="help">只允许预先绑定的组委会地址，任何其他邮箱都会被拒绝。</p>
    <div class="actions">${button('稍后再试','close','','secondary')}<button class="btn primary">核验并投递</button></div></form></div>`);
}
function fail(e){
  if(e?.status===401)return askPermission(e.code);
  notify(e instanceof GraphError?publicError(e):'操作未完成，请检查连接后重试。','error');
}
function progress(message){
  const el=$('#ms-busy'),msg=$('#office-progress');
  if(el)el.textContent=message;
  if(msg)msg.textContent=message;
}
function hold(title){
  showDialog(`<div class="modal-content"><p class="eyebrow">School OneDrive</p><h2 id="dialog-title">${title}</h2>
    <progress class="ms-meter" aria-label="正在处理"></progress><p id="ms-busy" role="status">正在连接学校 OneDrive…</p>
    <p class="help">请保持此标签页打开。关闭提示后，操作仍会继续。</p></div>`);
}
export async function deliver(id,manual=''){
  const studio=state.studio;if(!studio)return;
  if(operation)return notify('正在处理上一份记录，请稍候。','info');
  const ref=studio.findReceipt(id);
  chooseProject(ref.p.id);
  const key=operation=Symbol();
  hold('正在投递');
  try{
    const result=await studio.attempt(id,{manual,notify:progress});
    if(studio!==state.studio)return;
    repaint?.(false);
    if(result.status===401)return askPermission(result.code,id);
    if(result.code==='recipient')return missingAddress(id,result.error);
    if(selectedProject()?.id===ref.p.id)showDialog(receiptDialog(id));
    if(result.error)notify(result.error,'error');
    else if(!sent(result.record))notify('请在「我的作品」继续投递。','info');
  }finally{if(operation===key)operation=null}
}
function goFile(url,filename){
  const a=document.createElement('a');
  a.href=safeUrl(url,true);a.rel='noreferrer noopener';a.referrerPolicy='no-referrer';
  if(filename)a.download=filename;
  a.target='_blank';
  document.body.append(a);a.click();a.remove();
}
export function cloudResume(render){
  repaint=render;
  if(!state.cloud)return;
  if(state.authError)notify(state.authError,'error');
  let resume;
  try{resume=JSON.parse(sessionStorage.getItem(resumeKey));sessionStorage.removeItem(resumeKey)}catch{}
  if(resume?.account===state.user?.id&&resume?.id&&state.studio){
    try{
      const {p}=state.studio.findReceipt(resume.id);
      chooseProject(p.id);render(false);
      showDialog(receiptDialog(resume.id));
    }catch{}
  }
}
export function portal(segment,params){
  const title=segment==='inbox'?'接入专属目录':'组委会工作台';
  if(!state.user)return pageHeading('Festival office',title,'请先使用学校账号登录。','profile-head')+'<div class="wrap page-body">'+visitorPanel()+'</div>';
  if(segment==='join'){
    const id=params.get('seat');
    return pageHeading('Festival office','加入组委会','请用收到专属链接的学校账号确认成员身份。','profile-head')+
      `<div class="wrap page-body"><section class="panel profile-card"><h2>核验成员权限</h2>
        <p>当前账号为 ${esc(state.user.schoolEmail)}。网站会核对学校 OneDrive 中的授权文件和分配对象，并将入口关联至你的个人工作区。</p>
        <div class="actions">${validId(id)?action('核验并加入','join-team',id,'primary'):'<span>请重新获取成员链接。</span>'}
        ${link('个人主页','#/profile','secondary')}</div></section></div>`;
  }
  if(segment==='inbox'){
    const binding=params.get('box')||'';
    let ok=true;try{parseBox(binding)}catch{ok=false}
    return pageHeading('Private submission',title,'绑定后，正式材料直接交到组委会为你分配的学校 OneDrive 目录。','profile-head')+
      `<div class="wrap page-body"><section class="panel profile-card"><h2>${ok?'核对参与账号':'专属链接不完整'}</h2>
      <p>${ok?'登录身份为 '+esc(state.user.schoolEmail)+'。网站会核验目录创建者及账号绑定信息。':'请向组委会索取分配给本人的完整链接。'}</p>
      <div class="actions">${ok?action('核验并绑定','bind',binding,'primary'):''}${link('个人主页','#/profile','secondary')}</div></section></div>`;
  }
  if(!admin())return pageHeading('Festival office','组委会工作台','当前账号没有收件管理权限。','profile-head',link('我的作品','#/works','gold'));
  const full=admin().can();
  const section=full?(['accounts','submissions','films','members'].includes(segment)?segment:'overview'):'films';
  const nav=full?[['overview','收件概览'],['films','片子报名管理'],['submissions','报名与投稿'],['accounts','账号与目录'],['members','组委会成员']]:[['films','片子报名管理']];
  return pageHeading('Festival office',section==='films'?'片子报名管理':section==='members'?'组委会成员':title,section==='films'?'按作品查询负责人、进度与历次投稿。':section==='members'?'为本校成员分配权限，管理组委会访问范围。':'核对报名、集中归档和管理专属收件目录。','profile-head',link('个人主页','#/profile','gold'))+
    `<div class="wrap page-body ms-office"><nav class="ms-tabs" aria-label="管理导航">${nav.map(([k,v])=>`<a href="#/admin${k==='overview'?'':'/'+k}" ${k===section?'aria-current="page"':''}>${v}</a>`).join('')}</nav>
    <div id="office-progress" role="status" aria-live="polite">正在读取组委会 OneDrive…</div>
    <div id="office-view" data-section="${section}"></div></div>`;
}
const mailOption=()=>`<label class="choice-line ms-ack-choice"><input type="checkbox" data-mail-new><span>同步时向本次新归档的投稿人发送 JSON 回执</span></label>`;
function cards(o){
  const {entries,accounts,pending}=o.data;
  const numbers=[[new Set([...entries,...pending].map(r=>r.author.id+'/'+r.project)).size,'部作品'],[entries.filter(e=>e.stage==='registration').length,'份意向报名'],
    [entries.filter(e=>['priority','regular'].includes(e.stage)).length,'次成片投稿'],[accounts.length,'个投稿账号']];
  return `<section class="panel profile-card"><p class="eyebrow">School OneDrive</p><h2>云端收件</h2>${o.seat?'':quotaNote(true)}
    ${pending.length?`<a class="text-link" href="#/admin/submissions">${pending.length} 份投稿已登记，待归档原件 →</a>`:''}
    <div class="profile-stats">${numbers.map(([count,label])=>`<div><strong>${count}</strong><small>${label}</small></div>`).join('')}</div>
    ${mailOption()}
    <div class="actions">${action('同步已接入目录','scan','','primary small')}${link('片子报名管理','#/admin/films','secondary small')}${link('核对投稿','#/admin/submissions','secondary small')}${action('更新总表','reload')}${o.seat?'':action('检测读写','check-write')+action('检测团队文档库','check-team')}</div>
    ${o.seat?'<p class="help">已共享给收件账号的原件需要对方归档后才能查看。学校表单答复由表单所有者核对。</p>':`<p class="help">首次投稿请打开学校 Outlook 通知中的官网链接，或在「报名与投稿」粘贴收件编号。归档后可同步该投稿人的新记录。已分配的专属目录可直接同步。使用校内补交的记录请另行打开 <a class="text-link" href="https://forms.cloud.microsoft/Pages/DesignPageV2.aspx?origin=NeoPortalPage&amp;subpage=design&amp;id=jyU_rlLhXUm0rYAmoc9FjRnydnZ0abNKg66ZmLIN19BUOVZPTjZRVVVER1E4OE9ONUszWVUwUlZQTy4u&amp;analysis=true" target="_blank" rel="noopener noreferrer">Microsoft Forms</a> 核对学校账号和附件。</p>`}</section>
    <div class="ms-grid"><section class="panel profile-card"><h2>数据与文件</h2><p>总表为 JSON，保留原始报名快照。可在本站更新状态和内部备注。待归档原件仍在投稿目录，归档后可下载组委会副本。沿用相同版本的材料只存一份。</p>
    <div class="actions">${ext(o.links.database,'数据库 JSON')}${ext(o.links.office,'数据目录')}${ext(o.links.archive,'归档文件')}${ext(o.links.intake,'专属收件夹')}${action('导出总表','export')}</div></section>
    <section class="panel profile-card"><h2>本次会话日志</h2><ol class="ms-log" id="office-log">${logRows(o)}</ol></section></div>`;
}
const logRows=o=>o.journal.slice(0,12).map(l=>`<li><time>${fmtTime(l.at).slice(-5)}</time><span>${esc(l.text)}</span></li>`).join('')||'<li>连接正常，等待操作</li>';
function entryRows(o,query='',stage='',status=''){
  const matches=e=>(!stage||e.stage===stage)&&(!status||(e.review||'pending')===status||
      status==='unsent'&&!e.queuedAt&&(!e.ack||e.ack.state==='failed'))&&
    [e.id,e.snapshot.title,e.author.name,e.author.mail,e.snapshot.leader,e.snapshot.team,e.snapshot.contact,e.memo]
      .some(v=>String(v||'').toLowerCase().includes(query.trim().toLowerCase()));
  const entries=o.data.entries.filter(matches),pending=o.data.pending.filter(matches);
  const queue=pending.length||status==='pending'?`<div class="subheading"><h2>待归档</h2><small>共 ${pending.length} 条</small></div>
    <p class="help">已登记原件位置，尚未保存组委会副本。请在投稿人保留共享时完成归档。</p>
    ${pending.map(e=>`<div class="ms-row"><div><strong>${esc(e.snapshot.title)}</strong><small>${stageLabel[e.stage]} · ${esc(e.author.name||e.author.mail)} · ${fmtTime(e.queuedAt)}</small></div>
      <span>待归档</span>${action('核验原件','pending',e.id)}</div>`).join('')}`:'';
  if(status==='pending')return queue;
  return `${queue}<div class="subheading"><h2>已归档记录</h2><small>共 ${entries.length} 条</small></div>
    ${archiveRows(entries)}`;
}
function submissions(o){
  return `<section class="panel profile-card"><h2>核验新投稿</h2><p>从 Outlook 打开通知链接，或粘贴其中的收件编号。检查投稿人和文件后确认归档。</p>
    <form id="ms-lookup" class="ms-inline">${input({name:'ticket',label:'收件编号或官网收件链接',required:true,max:600,extra:'autocomplete="off" spellcheck="false"'})}
    <button class="btn primary">核验</button>${action('同步目录','scan','','secondary')}</form>${mailOption()}</section>
    <section class="panel profile-card"><div class="ms-inline" id="office-filters">${input({name:'q',label:'搜索',type:'search',placeholder:'作品、团队、邮箱或回执号'})}
    <label class="field"><span>进程</span><select name="stage">${option('','全部进程','')}${Object.entries(stageLabel).map(([k,v])=>option(k,v,'')).join('')}</select></label>
    <label class="field"><span>状态</span><select name="status">${option('','全部状态','')}${option('pending','待归档','')}${option('unsent','未发信或发送失败','')}${Object.entries(reviewLabel).map(([k,v])=>option(k,v,'')).join('')}</select></label>${action('导出 JSON','export')}</div>
    <div id="office-rows">${entryRows(o)}</div></section>`;
}
function accounts(o){
  return `<section class="panel profile-card"><h2>分配专属收件目录</h2>
    <p>只向下方指定的一个校内账号开放独立子目录的编辑权限。总表、归档及其他人的目录保持私有。系统不自动群发邀请。</p>
    <form class="ms-inline" id="ms-create-box">${input({label:'学校 Microsoft 365 邮箱',type:'email',name:'mail',required:true,max:254,extra:'autocomplete="off"'})}
    <button class="btn primary">核对并分配</button></form>
    ${o.data.boxes.map(b=>`<div class="ms-row"><div><strong>${esc(b.mail)}</strong><small>${fmtTime(b.createdAt)}</small></div>
      ${b.active?`${action('专属链接','box',b.id)}${action('停用','disable',b.id,'ghost small')}`:'<small>已停用</small>'}</div>`).join('')}</section>
    <section class="panel profile-card"><h2>投稿账号</h2><p class="help">暂停后，组委会不再导入该账号的材料。若已分配专属目录，可另行停用其写入权限。学校账号和密码由学校管理。</p>
    ${o.data.accounts.map(a=>`<div class="ms-row"><div><strong>${esc(a.name||a.mail)}</strong><small>${esc(a.mail)} · 已归档 ${o.data.entries.filter(e=>e.author.id===a.id).length} 条 · 待归档 ${o.data.pending.filter(e=>e.author.id===a.id).length} 条</small></div><span>${a.paused?'已暂停':'接收中'}</span>
      ${a.id===OFFICE_ID?'<small>组委会</small>':action(a.paused?'恢复收件':'暂停收件','pause',a.id)}</div>`).join('')||'<p class="help">首次登记或归档后会显示该投稿账号。</p>'}</section>`;
}

const roleOptions=selected=>Object.entries(roles).map(([key,role])=>option(key,role.title,selected)).join('');
function members(o){
  const rows=(o.team.data?.members||[]).filter(r=>r.status!=='disabled');
  if(!o.team.data)return `<section class="panel profile-card">${action('重新读取成员','reload')}</section>`;
  return `<section class="panel profile-card">
    <h2>添加组委会成员</h2>
    <p>填写本校 Microsoft 365 邮箱，核对权限后再授权。请把生成的专属链接单独交给本人。网站不会自动发送邀请。</p>
    <form id="ms-team" class="ms-inline">${input({label:'成员学校邮箱',type:'email',name:'mail',required:true,max:254,extra:'autocomplete="off"'})}
      <label class="field"><span>授予权限</span><select name="role">${roleOptions('progress')}</select></label>
      <button class="btn primary">核对权限</button></form>
    <dl class="ms-dl ms-roles">${Object.values(roles).map(r=>`<div><dt>${r.title}</dt><dd>${r.hint}</dd></div>`).join('')}</dl>
    <p class="help">共同管理员可以使用全部网站管理功能。微软仍按当前账号限制共享、文件访问和发信。学生只共享给收件账号的原件，其他成员需等组委会完成归档后查看。</p>
    </section>
    <section class="panel profile-card">
      <div class="subheading"><h2>成员与权限</h2>${action('刷新成员','reload')}</div>
      <div class="ms-row"><div><strong>收件账号</strong><small>${o.seat?'学校 OneDrive 所有者':esc(o.studio.identity.schoolEmail)}</small></div><span>所有者</span></div>
      ${rows.map(m=>{
        const self=m.oid===o.studio.identity.id||[o.studio.identity.schoolEmail,o.studio.identity.upn].includes(m.mail);
        const ok=m.status==='active';
        return `<div class="ms-row"><div><strong>${esc(m.mail)}</strong><small>${roles[m.role].title} · ${ok?'已授权':'需核查共享权限'} · ${fmtTime(m.at)}</small></div>
          ${ok?action('成员链接','team-link',m.key):''}
          ${self?'<span>当前账号</span>':(ok?action('调整权限','team-change',m.key):'')+action(ok?'撤销':'重试撤销','team-remove',m.key,'ghost small')}</div>`;
      }).join('')}
      <p class="help">变更权限会先撤销原授权，再生成新的成员链接。停用后对方无法用旧链接重新加入。已下载的文件无法收回。</p>
      ${rows.some(r=>r.role==='progress'&&r.status==='active')?`<div class="actions">${action('同步进度摘要','publish-board')}</div>`:''}
    </section>`;
}
function memberLink(m){
  ensure(m?.status==='active');
  showDialog(`<div class="modal-content"><p class="eyebrow">Festival Office</p><h2 id="dialog-title">成员专属链接</h2>
    <p>已为 ${esc(m.mail)} 授予「${roles[m.role].title}」。请把此链接单独交给对方，由本人登录学校账号完成绑定。</p>
    <label class="field"><span>组委会成员链接</span><textarea rows="4" readonly>${esc(teamLink(m.seat))}</textarea></label>
    <div class="actions">${action('复制成员链接','team-copy',m.key,'primary')}${button('完成','close','','secondary')}</div></div>`);
}
function editMember(m){
  showDialog(`<div class="modal-content"><h2 id="dialog-title">调整成员权限</h2><p>${esc(m.mail)}</p>
    <form class="stack-form" id="ms-team" data-key="${m.key}">
      <label class="field"><span>新的权限</span><select name="role">${roleOptions(m.role)}</select></label>
      <div class="actions">${button('取消','close','','secondary')}<button class="btn primary">核对权限</button></div>
    </form></div>`);
}
function planMember(o,d,oldKey){
  o.guard();
  const old=oldKey&&o.team.data.members.find(m=>m.key===oldKey&&m.status==='active');
  const mail=String(old?.mail||d.mail||'').trim().toLowerCase();
  ensure((!oldKey||old)&&memberMail(mail)&&Object.hasOwn(roles,d.role),'请核对校内收件邮箱和权限类型。');
  ensure(!old||old.role!==d.role,'请先选择不同的权限。');
  const role=roles[d.role];
  confirmDialog('确认授予「'+role.title+'」？',mail+' 将获得以下权限。'+role.hint+
    (old?' 将先收回旧权限。若新授权失败，旧权限不会自动恢复。':'')+
    ' 该操作会实际更改学校 OneDrive 共享设置。','确认授权','team-grant',[mail,d.role,oldKey||''].join('|'));
}
async function teamAction(o,key,id){
  o.guard();
  const m=o.team.data?.members.find(m=>m.key===id);
  if(key==='team-link')return memberLink(m);
  if(key==='team-copy'){
    ensure(m?.status==='active');await navigator.clipboard.writeText(teamLink(m.seat));notify('成员专属链接已复制。');return;
  }
  if(key==='team-change'){ensure(m?.status==='active');return editMember(m)}
  if(key==='team-remove'){
    ensure(m);return confirmDialog('停用成员并收回权限？','将撤销 '+m.mail+' 通过本站获得的 OneDrive 访问权限。请另行检查手工共享。','确认撤销','team-revoke',m.key);
  }
  if(key==='team-grant'||key==='team-revoke'){
    hold('正在核对学校 OneDrive 共享权限');
    try{
      if(key==='team-revoke'){
        await o.team.revoke(id);closeDialog();view();notify('该成员链接及对应的访问权限已撤销。');
      }else{
        const [mail,role,old]=id.split('|');
        if(old){
          const prev=o.team.data.members.find(row=>row.key===old&&row.mail===mail);
          ensure(prev&&Object.hasOwn(roles,role));
          await o.team.revoke(old);
        }
        const member=await o.team.add(mail,role);
        view();memberLink(member);
      }
    }catch(e){
      closeDialog();await o.team.load().catch(()=>{});view();throw e;
    }
  }
}

function view(){
  const target=$('#office-view'),o=admin();
  if(!target||!o?.data)return;
  if(target.dataset.section==='films'){
    const guard=()=>admin()===o&&target.isConnected;
    mountFilms(target,cloudFilms(o.data),{cloud:true,access:o.seat?.role||'admin',guard,error:fail,restore:filmBoardState(target),
      refresh:async()=>{if(operation)return;await o.writes;await o.open();if(guard())view()}});
  }else if(target.dataset.section==='submissions'){
    const filters=$('#office-filters',target);
    if(filters)filterOffice(filters);
    else {
      target.innerHTML=submissions(o);
      $('#office-rows',target).addEventListener('change',e=>updateSelection(e.target));
    }
  }else target.innerHTML=({overview:cards,accounts,members})[target.dataset.section](o);
  progress('已连接学校 OneDrive · '+(o.seat?roles[o.seat.role].title+' · ':'')+(o.data.updatedAt?'总表更新于 '+fmtTime(o.data.updatedAt):'总表尚无记录'));
}
function showBox(box){
  showDialog(`<div class="modal-content"><p class="eyebrow">Private inbox</p><h2 id="dialog-title">专属收件链接</h2><p>请只将此链接交给 ${esc(box.mail)}。对方须使用该校内账号登录并核验。</p>
    <label class="field"><span>网站绑定链接</span><textarea rows="5" readonly>${esc(boxLink(box))}</textarea></label><div class="actions">${action('复制链接','copy-box',box.id,'primary')}${button('完成','close','','secondary')}</div></div>`);
}
const labels={title:'片名',genre:'类型',leader:'负责人',team:'团队',members:'分工',contact:'联系方式',description:'作品简介',rightsNote:'授权说明',fileFormat:'格式'};
function details(r,archived,code=''){
  const p=r.snapshot;
  return `<p class="eyebrow">${stageLabel[r.stage]}</p><h2 id="dialog-title">${esc(p.title)}</h2>
    <dl class="ms-dl"><div><dt>学校账号</dt><dd>${esc(r.author.mail)}</dd></div>
    <div><dt>单元</dt><dd>${TRACKS[p.track].title}</dd></div><div><dt>提交时间</dt><dd>${fmtTime(r.submittedAt)}</dd></div>
    ${Object.entries(labels).filter(([k])=>k!=='title'&&p[k]).map(([k,v])=>`<div><dt>${v}</dt><dd>${esc(p[k])}</dd></div>`).join('')}
    ${r.answer?`<div><dt>出席意向</dt><dd>${esc(r.answer)}</dd></div>`:''}
    ${r.note?`<div><dt>说明</dt><dd>${esc(r.note)}</dd></div>`:''}</dl>
    ${r.files.map(f=>`<div class="ms-row"><div><strong>${esc(f.name)}</strong><small>${esc(FILES[f.kind]?.label)} · ${fmtSize(f.size)}${f.archiveReceipt&&f.archiveReceipt!==r.id?' · 沿用已归档版本':''}</small></div>
    ${archived?action('下载','archive-file',r.id+'.'+f.id):code?action('核验并下载原件','original',code+'|'+f.id):''}</div>`).join('')}`;
}
function review(r){
  const o=admin();o.guard('read');
  if(!o.can('edit'))return showDialog(`<div class="modal-content ms-record">${details(r,true)}
    <p class="ms-hint">核对状态　${reviewLabel[r.review]}</p><p>${esc(r.memo)}</p>
    <div class="actions">${action('归档文件','archive-file',r.id)}${action('导出 JSON','entry',r.id)}${button('完成','close')}</div></div>`);
  showDialog(`<div class="modal-content ms-record">${details(r,true)}
    <p class="ms-hint">归档回执　${ackLabel(r)}${r.ack?.at?' · '+fmtTime(r.ack.at):''}${['sending','unknown'].includes(r.ack?.state)?'。请先核对实际发信人的 Outlook 已发送邮件。':''}</p>
    ${r.ack?.status?`<p class="ms-saved-note">上次回执 · ${esc(r.ack.status)}${r.ack.comment?'\n'+esc(r.ack.comment):''}</p>`:''}
    <form class="stack-form" id="ms-review" data-id="${esc(r.id)}">
    <label class="field"><span>核对状态</span><select name="review">${Object.entries(reviewLabel).map(([k,v])=>option(k,v,r.review)).join('')}</select></label>
    <label class="field"><span>内部备注，收件邮件中不显示</span><textarea name="memo" rows="3" maxlength="1200">${esc(r.memo)}</textarea></label>
    <div class="actions"><button class="btn primary">保存修改</button>${action('归档文件','archive-file',r.id)}${action('导出 JSON','entry',r.id)}${o.can()?'<button class="btn secondary small" type="submit" value="compose">保存并填写回执</button>':''}</div></form></div>`);
}
function confirmDialog(title,text,label,key,id){
  showDialog(`<div class="modal-content"><h2 id="dialog-title">${title}</h2><p>${esc(text)}</p><div class="actions">${button('取消','close','','secondary')}${action(label,key,id,'primary')}</div></div>`);
}
async function inspect(code,warn=''){
  if(code.startsWith('https://cyx728.github.io/101ID-Microfilm/#/admin/submissions?take='))code=decodeURIComponent(code.split('?take=')[1]);
  parseTicket(code);
  hold('正在核对投稿来源');
  try{
    const {record,pending,archived}=await admin().inspect(code);
    if(archived)return review(archived);
    const note=pending?'原件待归档。下载和归档都会重新核验来源与版本。':'确认归档会复制材料并登记收件。空间不足时可先登记到待归档列表，原件仍依赖投稿人的共享。';
    showDialog(`<div class="modal-content ms-record">${details(record,false,code)}
      ${warn?`<p class="ms-warning" role="alert">${esc(warn)}</p>`:''}
      <p>${note}</p>${record.files.length&&!admin().seat?quotaNote():''}
      <div class="actions">${button('取消','close','','secondary')}
      ${action('下载核验记录','inspection',code)}
      ${pending?'':action('先登记待归档','hold',code)}
      ${action(warn?'仍尝试归档':'确认归档',warn?'try-receive':'receive',code)}
      ${action(warn?'尝试归档并填写回执':'归档并填写回执',warn?'try-mail':'receive-mail',code,'primary')}</div>
      <p class="help">归档后可选择回执状态、填写注释。确认发送后，${esc(record.author.mail)} 将收到带 JSON 附件的邮件。</p></div>`);
  }catch(e){closeDialog();throw e}
}
export function mountOffice(params){
  const o=admin();
  if(!o||!$('#office-view'))return;
  const id=activeView=Symbol();
  o.onLog=()=>{const log=$('#office-log');if(log)log.innerHTML=logRows(o)};
  (async()=>{
    await o.writes;await o.open();
    if(activeView!==id)return;
    if($('#office-view')?.dataset.section==='members')await o.team.load();
    if(activeView!==id)return;
    view();
    const code=params.get('take');
    if(code&&!operation&&o.can())await inspect(code);
  })().catch(err=>{
    if(activeView!==id)return;
    const node=$('#office-view');
    if(node&&!node.children.length)node.innerHTML=`<section class="panel profile-card"><h2>暂未读取到数据</h2><p>${esc(publicError(err))}</p>${action('重新连接','reload')}</section>`;
    progress(publicError(err));fail(err);
  });
  return ()=>{activeView=null;o.onLog=null};
}
function json(value,name){downloadBlob(new Blob([JSON.stringify(value,null,2)+'\n'],{type:'application/json;charset=utf-8'}),name+'.json')}
async function lockTask(control,callback){
  if(operation)return notify('有一项云端操作正在进行，请稍候。','info');
  operation=Symbol();working(control);
  try{await callback()}catch(e){progress(publicError(e));fail(e)}
  finally{working(control,false);operation=null}
}
export async function cloudAction(el){
  const key=el.dataset.action?.slice(3),id=el.dataset.id;
  if(!state.cloud)return;
  if(key==='retry')return deliver(id);
  await lockTask(el,async()=>{
    if(key==='paper-exit'&&paperMode()){
      await leavePaper();closeDialog();repaint();notify('已退出校内填表模式。');return;
    }
    if(key==='paper-login'&&!state.user){await signIn(SCOPE.identity);return}
    if(['login','permit'].includes(key)){
      await flushProgress();
      if(id)sessionStorage.setItem(resumeKey,JSON.stringify({account:profile()?.id,id}));
      await signIn(key==='login'||![SCOPE.share,SCOPE.mail].includes(el.dataset.scope)?null:el.dataset.scope);
      return;
    }
    ensure(state.user?.cloud&&state.studio&&!state.studio.closed,'请先使用学校账号登录。');
    if(key==='join-team'){
      await openCommittee(id,true);history.replaceState(null,'','#/admin');repaint();notify('组委会权限核验通过。');return;
    }
    if(key==='show-record'){const {p}=state.studio.findReceipt(id);chooseProject(p.id);showDialog(receiptDialog(id));return}
    if(key==='pdf'){
      const {r}=state.studio.findReceipt(id);await downloadRegistration(r.snapshot);return;
    }
    if(key==='download'){
      const file=selectedProject()?.files.find(f=>f.id===id);ensure(file);
      const original=await state.studio.source(file);
      goFile(original['@microsoft.graph.downloadUrl'],file.name);return;
    }
    if(key==='unbind'){await state.studio.unbind();repaint(false);notify('已解除绑定，已投递记录仍然保留。');return}
    if(key==='bind'){await state.studio.bind(parseBox(id));location.hash='#/profile';notify('专属目录核验通过。');return}
    const o=admin();ensure(o,'只有组委会可以使用此功能。');
    if(key.startsWith('team-'))return teamAction(o,key,id);
    if(key==='publish-board'){await o.team.publish();notify('进度摘要已更新。');return}
    if(key==='reload')o.guard('board');
    else if(['review','archive-file','entry'].includes(key)){o.guard('read');await confirmSeat(o)}
    else o.guard();
    const r=o.data?.entries.find(r=>r.id===id),a=o.data?.accounts.find(a=>a.id===id),box=o.data?.boxes.find(b=>b.id===id);
    switch(key){
      case 'check-team':{
        hold('检测团队 SharePoint 读写');
        try{
          const result=await checkTeam(o,progress);
          const msg='已在 Teams 文档库写入并回读检测文件。创建人核验'+(result.owner?'通过':'未通过')+'。';
          progress(msg);o.log(msg);
          showDialog(`<div class="modal-content"><h2 id="dialog-title">团队文档库读写正常</h2><p>${esc(msg)}</p>
          <p class="help" style="overflow-wrap:anywhere">文档库 ${esc(result.root.drive)}<br>活动目录 ${esc(result.root.id)}</p>
          <div class="actions">${ext(result.link,'活动目录')}${button('完成','close')}</div></div>`);
        }catch(e){closeDialog();throw e}
        break;
      }
      case 'reload':await o.open();if($('#office-view')?.dataset.section==='members')await o.team.load();view();notify('总表已重新载入。');break;
      case 'check-write':confirmDialog('检测云盘读写？','将在 Office 目录写入并回读独立的 write-check.json。仅记录随机检测编号和时间，不修改报名、总表或投稿。','开始检测','run-check','');break;
      case 'run-check':{
        const current=activeView;
        hold('正在检测云盘读写');
        progress('正在检测小文件读写…');
        try{
          const message=await o.checkWrite();
          if(current===activeView){
            view();progress(message);
            if($('#ms-busy'))showDialog(`<div class="modal-content"><h2 id="dialog-title">云盘读写正常</h2><p>${esc(message)}</p>
              <p class="help">未更改报名和投稿总表。</p><div class="actions">${button('完成','close')}</div></div>`);
            else notify(message);
          }
        }catch(e){if($('#ms-busy'))closeDialog();if(current===activeView)view();throw e}
        break;
      }
      case 'pending':{
        const row=o.data.pending.find(e=>e.id===id);
        ensure(row);await inspect(row.code);break;
      }
      case 'original':{
        const [code,file]=id.split('|');
        const value=await o.original(code,file);
        goFile(value.url,value.name);break;
      }
      case 'inspection':{
        const {record,hash}=await o.inspect(id);
        json({schema:'101id-inspection/v1',record,fingerprint:hash,code:id,notice:'仅核对投稿清单，非归档回执。'},'核验记录-'+record.id);
        break;
      }
      case 'review':ensure(r);review(r);break;
      case 'export':json(o.data,'微电影节总表');break;
      case 'entry':ensure(r);json(r,'归档-'+r.id);break;
      case 'archive-file':{
        const [entry,file]=id.split('.');
        goFile(await o.archiveUrl(entry,file),file?o.data.entries.find(x=>x.id===entry).files.find(x=>x.id===file).name:'');break;
      }
      case 'ack':ensure(r);showDialog(receiptForm([r]));break;
      case 'batch-ack':{
        const ids=new Set(selectedReceipts());
        const entries=o.data.entries.filter(e=>ids.has(e.id));
        ensure(entries.length&&entries.length===ids.size,'请重新选择已归档的记录。');
        showDialog(receiptForm(entries));break;
      }
      case 'pause':ensure(a);confirmDialog(a.paused?'恢复收件？':'暂停收件？',a.mail+' 的已有记录将被保留。',a.paused?'恢复收件':'暂停收件',a.paused?'resume-account':'pause-account',id);break;
      case 'pause-account':case 'resume-account':await o.pause(id,key==='pause-account');closeDialog();view();notify('已更新收件设置。');break;
      case 'make-box':showBox(await o.provision(id));view();break;
      case 'box':ensure(box?.active);showBox(box);break;
      case 'copy-box':ensure(box?.active);await navigator.clipboard.writeText(boxLink(box));notify('已复制专属链接。');break;
      case 'disable':ensure(box);confirmDialog('停用专属目录？','移除 '+box.mail+' 的目录授权，保留已收到的内容。','确认停用','revoke',id);break;
      case 'revoke':await o.revoke(id);closeDialog();view();notify('专属目录已停用。');break;
      case 'hold':case 'receive':case 'try-receive':case 'receive-mail':case 'try-mail':{
        const mail=['receive-mail','try-mail'].includes(key),tryCopy=key.startsWith('try-');
        hold(key==='hold'?'登记原件与投稿人':'正在归档材料');
        try{
          const value=key==='hold'?await o.holdEntry(id,progress):await o.receive(id,progress,{tryCopy});
          history.replaceState(null,'',location.hash.split('?')[0]);view();
          if(mail&&!value.queuedAt){showDialog(receiptForm([value]));break}
          closeDialog();notify(value.queuedAt?'已登记，原件待归档。':'归档完成，总表已更新。');
        }catch(e){
          closeDialog();
          if(e.status===507){
            const warning=key==='hold'?'学校云盘未能保存待归档信息。请下载核验记录或保留原始链接，恢复容量后再试。':
              tryCopy?'学校云盘未能完成归档。请保留收件链接，释放空间后重试。':publicError(e);
            await inspect(id,warning);break;
          }
          throw e;
        }
        break;
      }
      case 'scan':
        if($('[data-mail-new]')?.checked)showDialog(receiptForm([],true));
        else await syncDirectory(o);
        break;
    }
  });
}
async function syncDirectory(o,options){
  if(o.data.sources.some(s=>s.drive!==o.studio.root.drive))await o.share.getToken(SCOPE.share);
  const summary=await o.scan(progress,options);
  view();progress(summary);notify(summary);
}
async function sendReceipts(o,form,d){
  o.guard();
  const feedback={review:d.review,comment:d.comment};
  if(form.dataset.scan==='true'){
    closeDialog();
    const check=$('[data-mail-new]');
    if(check)check.checked=false;
    return syncDirectory(o,{mail:true,...feedback});
  }
  const ids=new FormData(form).getAll('receipt');
  const rows=ids.map(id=>o.data.entries.find(e=>e.id===id));
  ensure(ids.length&&rows.every(Boolean),'请重新选择已归档的记录。');
  const current=activeView;
  hold('正在逐条发送回执');
  try{
    const result=await o.emailReceipts(ids,{...feedback,resend:d.resend==='on'},progress);
    if(current!==activeView||admin()!==o)return;
    view();
    if(result.issues.length){
      if($('#ms-busy'))showDialog(receiptReport(rows,result));
      progress('已受理 '+result.sent.length+' 封，另有 '+result.issues.length+' 条需要核对。');
    }else{
      if($('#ms-busy'))closeDialog();
      notify('Outlook 已受理 '+result.sent.length+' 封回执邮件。');
    }
  }catch(e){if($('#ms-busy'))closeDialog();throw e}
}
export function cloudForm(form,submitter){
  const d=Object.fromEntries(new FormData(form));
  if(form.id==='ms-address')return deliver(form.dataset.id,d.recipient);
  return lockTask(submitter,async()=>{
    const o=admin();ensure(o,'请使用组委会账号。');
    switch(form.id){
      case 'ms-team':return planMember(o,d,form.dataset.key);
      case 'ms-lookup':return inspect(d.ticket.trim());
      case 'ms-review':{
        const entry=await o.review(form.dataset.id,d.review,d.memo);
        view();
        if(submitter?.value==='compose'&&o.can())showDialog(receiptForm([entry]));
        else {closeDialog();notify('已更新总表中的核对状态与备注。')}
        break;
      }
      case 'ms-send-ack':return sendReceipts(o,form,d);
      case 'ms-create-box':confirmDialog('为这个账号分配目录？',d.mail+' 将可以写入一个独立的空目录。不会共享总表或归档文件。','确认分配','make-box',d.mail.trim());break;
    }
  });
}
export function filterOffice(el){
  const parent=el.closest('#office-filters');
  if(!parent||!admin()?.data)return;
  $('#office-rows').innerHTML=entryRows(admin(),...['q','stage','status'].map(name=>$('[name="'+name+'"]',parent).value));
}
