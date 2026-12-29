import {musicPreference} from './music.mjs';
import {filmName} from './rules.mjs';
import { workroom } from './workroom.mjs';
import { expandedBoard } from './room-board.mjs';
import { state, selectedProject, guestWorks, guestForm } from './data.mjs';
import { registrationDraft } from './progress.mjs';
import { stageById, stagePath, currentStage, projectProgress } from './content.mjs';
import { TRACKS } from './rules.mjs';
import { esc, icon, input, link, button, fmtTime, fmtSize } from './ui.mjs';
import { pageHeading, visitorPanel } from './shell.mjs';
import { infoTip } from './info.mjs';

export function credentialsForm(forced=false) {
  const admin=state.user?.kind==='admin';
  const min=admin?12:8;
  const account=admin?'admin':state.user?.name;
  return `<form id="password-form" class="stack-form">
    <input type="text" autocomplete="username" value="${esc(account)}" readonly hidden>
    ${input({label:forced?'临时密码':'当前密码',name:'password',type:'password',required:true,max:128,placeholder:forced?'输入控制台中的临时密码':'核对当前登录密码',extra:'autocomplete="current-password"'})}
    ${input({label:'新密码',name:'next',type:'password',required:true,max:128,placeholder:'至少 '+min+' 个字符',extra:`minlength="${min}" autocomplete="new-password"`})}
    ${input({label:'确认新密码',name:'repeat',type:'password',required:true,max:128,placeholder:'再输入一次新密码',extra:`minlength="${min}" autocomplete="new-password"`})}
    <div class="form-actions">${forced?button('退出登录','logout','','secondary'):button('取消','close','','secondary')}
      <button class="btn primary" type="submit">${forced?'设置密码并继续':'确认修改'} ${icon('right',16)}</button></div>
    </form>`;
}
export function passwordDialog() {
  return `<div class="modal-content"><h2 id="dialog-title">修改密码</h2><p>设置新密码后，其他设备上的本机登录将失效。</p>${credentialsForm()}</div>`;
}
export function editProfileDialog(u,admin=false) {
  return `<div class="modal-content"><h2 id="dialog-title">${admin?'编辑账号资料':'编辑个人资料'}</h2>
    <form id="${admin?'admin-edit':'profile-form'}" class="stack-form" data-id="${esc(u.id)}">
    <p class="help">校内姓名　<span translate="no">${esc(u.name)}</span></p>${input({name:'email',label:'邮箱（选填）',type:'email',value:u.email,max:254})}
    ${input({name:'phone',label:'手机号（选填）',value:u.phone,max:28,type:'tel'})}
    <div class="form-actions">${button('取消','close','','secondary')}<button class="btn primary" type="submit">保存修改</button></div></form></div>`;
}
function transferCard() {
  const count=guestWorks().length;
  const transfer=count?'转入访客作品（'+count+'）':guestForm()?'转入访客草稿':'';
  return `<section class="panel profile-card transfer-box"><h2>转入访客作品${infoTip('可导入旧版作品迁移包，保留作品资料、任务进度和当前文件。转入后需核对并重新提交。')}</h2>
    ${count?'<p>此浏览器有 '+count+' 部访客作品待转入。</p>':''}
    <div class="actions">${transfer?button(transfer,'import-guest','folder'):''}
    <label class="btn secondary">${icon('upload',17)}导入迁移包<input type="file" aria-label="导入迁移包" accept=".mfguest" id="import-file" class="sr-only"></label></div></section>`;
}
function projectCard({project,progress},selected) {
  const {steps,done,total}=progress;
  const recent=steps.map(({stage})=>stage).filter(s=>project.steps[s.id]?.updatedAt)
    .sort((a,b)=>project.steps[b.id].updatedAt.localeCompare(project.steps[a.id].updatedAt))[0] || stageById(currentStage());
  const query='?project='+encodeURIComponent(project.id);
  const title=esc(filmName(project));
  return `<article class="resume-project" data-track="${esc(project.track)}">
    <div>
      <p>${project.id===selected?'当前作品 – ':''}${esc(TRACKS[project.track].title)} – ${recent.short}</p>
      <h3 translate="no"><a href="#/works${query}">${title}</a></h3>
      <div class="resume-progress"><progress value="${done}" max="${total}" aria-label="${title}的任务进度">${done} / ${total}</progress><span>${done} / ${total} 项</span></div>
      ${project.updatedAt?`<p>更新于 ${fmtTime(project.updatedAt)}</p>`:''}
    </div>
    <footer class="resume-links">
      <a class="btn gold small" href="${stagePath(recent.id)}${query}" aria-label="继续创作《${title}》">继续创作 ${icon('right',16)}</a>
      <a class="text-link" href="#/works${query}" aria-label="查看《${title}》的作品详情">作品详情 ${icon('next',15)}</a>
    </footer>
  </article>`;
}
export function profilePage() {
  const u=state.user;
  if (u?.mustChange) return pageHeading('设置新密码','当前使用临时密码。请先完成修改，再进入账号。','profile-head','',{visible:true})+
    `<div class="wrap page-body"><section class="panel profile-card password-setup"><h2 translate="no">${esc(u.name)}</h2>${credentialsForm(true)}</section></div>`;
  return workroom();
}

export function profilePanel(which) {
  const u=state.user;
  if(which==='board')return expandedBoard();
  if(which==='guide')return `<div class="modal-content room-guide"><h2 id="dialog-title">片场工作室</h2>
    <div class="room-guide-actions">
      <button type="button" class="btn secondary small" data-action="room-panel" data-object="board">${icon('calendar',17)} 放大黑板</button>
      <button type="button" class="btn secondary small" data-action="room-panel" data-object="account">${icon('user',17)} ${u?'账号信息':'校内登录'}</button>
      ${u?.kind==='admin'?link('组委会工作台','#/admin','secondary small'):link('我的作品','#/works','secondary small')}
    </div>
    <ul><li><strong>黑板</strong>上方是电影节日程，下方每部作品各有一条时间线。滚动鼠标滚轮或上下滑动查看所有作品，点按节点进入对应阶段。</li>
    <li><strong>相框</strong>${u?'查看账号资料或退出登录。':'查看校内登录与参赛方式。'}</li>
    <li><strong>文件夹</strong>打开创作概览，继续编辑作品和草稿。</li>
    <li><strong>场记板</strong>进入参赛报名。摄影机旁可进入「我的作品」。</li>
    <li><strong>墙上便笺</strong>${u?.organizer?'进入组委会工作台。':u?'查看工作区或转入旧版草稿。':'前往下载中心。'}</li>
    <li><strong>咖啡杯</strong>用学校账号点击杯子签到，每天可领一张随机静态贴纸。再次点击可查看当天的贴纸，北京时间零点重置。</li>
    <li><strong>胶片</strong>点击桌上的胶片或胶片盒，观看电影节宣传片。</li>
    <li><strong>皮面相册</strong>查看和下载静态或动态贴画，也可以选一张放进相框。</li></ul>
    <div class="music-choice"><label class="choice-line"><input type="checkbox" data-autoplay ${musicPreference()?'checked':''}><span>进入网站时自动播放音乐</span></label>
      ${infoTip('浏览器限制自动播放时，点击页面后开始播放。')}</div>
    <div class="actions">${u?`<button type="button" class="btn secondary" data-action="room-panel" data-object="workspace">个人工作区</button>`:''}
    <a class="btn secondary" href="#/downloads">下载中心</a>${button('知道了','close')}</div></div>`;
  if(!u)return `<div class="modal-content"><h2 id="dialog-title">校内工作室</h2>${visitorPanel()}</div>`;
  const admin=u.kind==='admin',selected=selectedProject()?.id;
  const projects=state.projects.map(project=>({project,progress:projectProgress(project)}));
  const receipts=state.projects.flatMap(p=>p.receipts);
  const files=state.projects.flatMap(p=>p.files);
  const taskCount=projects.reduce((n,item)=>n+item.progress.done,0);
  if(which==='account')return `<div class="room-account"><h2 class="sr-only" id="dialog-title">账号信息</h2>
    <aside class="panel profile-card person-card">
        <div class="person-top"><span class="person-avatar">${esc([...u.name][0])}</span>
          <div><h2 translate="no">${esc(u.name)}</h2><p>${esc(u.role)}　–　${admin?'组委会':'校内已验证'}</p></div>
        </div>
        <dl class="person-info">
          ${admin?'<div><dt>登录名</dt><dd>admin</dd></div>':
            `<div><dt>联系邮箱</dt><dd>${esc(u.email||'未填写')}</dd></div><div><dt>手机号</dt><dd>${esc(u.phone||'未填写')}</dd></div>`}
          ${u.createdAt?`<div><dt>加入时间</dt><dd>${fmtTime(u.createdAt).slice(0,10)}</dd></div>`:''}
          ${u.lastLogin?`<div><dt>最近登录</dt><dd>${fmtTime(u.lastLogin)}</dd></div>`:''}
        </dl>
        <div class="person-links">
          ${!admin?'<button type="button" class="btn secondary" data-action="room-panel" data-object="workspace">个人工作区</button>':''}
          ${!admin?button('编辑个人资料','edit-profile','edit','secondary'):''}
          ${state.cloud?'':button('修改密码','change-password','user','secondary')}
          ${button('退出登录','logout','logout','ghost')}
        </div></aside>
    ${admin?'':`<button type="button" data-action="album-open" class="btn secondary">打开我的插画册</button>`}
  </div>`;
  if(admin)return `<div class="profile-main"><h2 class="sr-only" id="dialog-title">管理后台</h2><section class="panel profile-card"><h2>组委会工作台${infoTip('进入后台管理参赛账号、核对正式收件记录与查看运行日志。')}</h2>
        <div class="actions">${link('账户管理','#/admin/accounts')}${link('报名与投稿','#/admin/submissions','secondary')}</div></section></div>`;
  if(which==='workspace')return `<div class="profile-main"><h2 class="sr-only" id="dialog-title">个人工作区</h2>
    ${state.cloud?`<section class="panel profile-card ms-profile">
        <h2>学校云端工作区${infoTip('任务和作品随账号同步。报名未保存前的表单草稿只保留在当前标签页。')}</h2>
        <p>${esc(u.schoolEmail)} – ${u.organizer?'组委会收件账号':'使用定向共享投递'}</p>
        <p class="help">请保留已投递的文件，直至组委会归档。</p>
        <div class="actions">${u.organizer?link('组委会工作台','#/admin'):''}<a class="btn secondary" href="${esc(state.studio.url)}" rel="noopener noreferrer" target="_blank">个人 OneDrive ${icon('upRight',15)}</a>
        </div>
        </section>`:transferCard()}
    <section class="panel profile-card"><h2>常用入口</h2>
    <div class="actions">${link('我的作品','#/works','secondary')}${link('下载中心','#/downloads','secondary')}${link('电影节进程','#/stage','secondary')}</div></section>
  </div>`;
  return `<div class="profile-main"><h2 class="sr-only" id="dialog-title">我的创作概览</h2>
    <section class="panel profile-card">
        <div class="subheading"><h2>创作概览</h2><a class="text-link" href="#/register">${icon('plus',15)} 添加作品</a></div>
        <div class="profile-stats">${[[state.projects.length,'作品'],[taskCount,'已完成任务'],[receipts.length,'阶段回执'],[fmtSize(files.reduce((n,f)=>n+f.size,0)),'材料大小']].map(([n,label])=>`<div><strong>${n}</strong><small>${label}</small></div>`).join('')}</div>
        ${projects.length?`<div class="resume-list">${projects.map(item=>projectCard(item,selected)).join('')}</div>`:
          `<div class="resume-project"><div><p>下一帧 – ${stageById(currentStage()).short}</p><h3>从第一部作品开始${infoTip('个人创作或组建团队都可以参加。')}</h3>
          </div>${link('创建作品','#/register','gold','plus')}</div>`}
      </section>
      ${registrationDraft()?`<section class="panel profile-card draft-link"><div><h3>未完成的报名草稿</h3><p class="help" ${filmName(registrationDraft())?'translate="no"':''}>${esc(filmName(registrationDraft())||'尚未填写片名')}</p></div>${link('继续填写','#/register','secondary small')}</section>`:''}
  </div>`;
}
