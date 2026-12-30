import { capacityMessage } from './graph.mjs';
import { icon, $, esc, button, showDialog } from './ui.mjs';
import { state, paperMode } from './data.mjs';
import { STAGES, stagePath, siteName } from './content.mjs';
import { syncMusicButton } from './music.mjs';
import { infoTip } from './info.mjs';

export function renderHeader(route,stageId) {
  const automatic=route==='profile'&&!state.user?.mustChange?'工作室按北京时间自动切换':'跟随系统';
  const looks = [['light','sun','白天模式'], ['system','system',automatic], ['dark','moon','黑夜模式']];
  const active = key => key === route ? 'aria-current="page"' : '';
  const admin = state.available && (state.user?.kind==='admin'||route==='admin'&&state.user?.organizer);
  const accountLabel = paperMode()?'退出填表模式':state.user ? '个人主页 – ' + esc(state.user.name) : state.available ? '校内登录' : '参与须知';
  const appearance = document.documentElement.dataset.appearance || 'system';
  const english = document.documentElement.lang === 'en';
  const office = [['管理后台','#/admin'],...(state.cloud?[[ '我的作品','#/works']]:[]),['下载中心','#/downloads'],['个人主页','#/profile']];
  $('#header').innerHTML = `<div class="nav-wrap">
    <a href="#/" class="identity" aria-label="北京一零一中微电影节首页">
      <img src="./assets/school.webp" alt="北京一零一中" width="135" height="40"><span class="identity-line"></span><span class="wordmark">微电影节</span>
    </a>
    <nav id="nav" aria-label="主导航">
      <a href="#/" ${active('home')}>首页</a>
      <a href="#/announcements" ${active('announcements')}>公告</a>
      ${admin ? office.map(([label,href])=>`<a href="${href}" ${active(href.slice(2))}>${label}</a>`).join('') : `
      <a href="#/register" ${active('register')}>${state.available?'参赛报名':'报名须知'}</a>
      <div class="process-nav">
        <button class="stage-toggle" type="button" data-action="stages" aria-expanded="false" aria-controls="stage-menu" ${active('stage')}>电影节进程 ${icon('down',14)}</button>
        <div class="stage-menu" id="stage-menu" hidden>
          ${STAGES.map(s => `<a href="${stagePath(s.id)}"${s.id===stageId?' aria-current="step"':''}><span>${s.num}</span><div>${s.title}<small>${s.compact}</small></div>${icon(s.id===stageId?'check':'next',14)}</a>`).join('')}
        </div>
      </div>
      <a href="#/downloads" ${active('downloads')}>下载中心</a>
      ${state.available?`<a href="#/works" ${active('works')}>我的作品</a>
      <a class="mobile-profile" href="#/profile" ${active('profile')}>个人主页</a>`:''}`}
      <a href="#/community" ${active('community')}>社区</a>
      <a href="#/contact" ${active('contact')}>联系我们</a>
    </nav>
    <div class="nav-user">
      <div class="nav-tools">
      <div class="theme-picker language-switch" role="group" aria-label="中文 / English">
        <button type="button" data-language="zh" lang="zh-CN" title="中文" aria-label="中文" aria-pressed="${!english}">中</button>
        <button type="button" data-language="en" lang="en" title="English" aria-label="English" aria-pressed="${english}">EN</button>
      </div>
      <div class="theme-picker" role="group" aria-label="页面外观">
        ${looks.map(([value,glyph,label]) => `<button type="button" data-theme-choice="${value}" aria-label="${label}" title="${label}" aria-pressed="${appearance === value}">${icon(glyph,17)}</button>`).join('')}
      </div>
      <button type="button" class="score-toggle" data-action="music" aria-controls="score">${icon('music',19)}${icon('equalizer',19)}</button>
      </div>
      <button type="button" class="account-btn" data-action="${paperMode()?'ms-paper-exit':state.user ? 'profile' : 'login'}" title="${accountLabel}" aria-label="${accountLabel}">${icon('user',17)}<span ${state.user?'translate="no"':''}>${state.user ? esc(state.user.name) : accountLabel}</span></button>
      <button type="button" class="menu-toggle plain" aria-controls="nav" aria-expanded="false" aria-label="展开导航" data-action="menu">${icon('menu',23)}</button>
    </div>
  </div>`;
  layoutHeader();
  syncHeader();
  syncMusicButton();
}
export function layoutHeader() {
  const tools = $('.nav-tools');
  if (!tools) return;
  const nav = $('#nav');
  // Keep a single set of controls, including the current audio state.
  if (window.innerWidth < 360 || (state.user && window.innerWidth <= 640)) {
    if (tools.parentElement !== nav) nav.append(tools);
  } else if (tools.parentElement === nav) $('.nav-user').prepend(tools);
  if ($('#header').classList.contains('expanded') && !$('.menu-toggle').offsetWidth) setMenu(false);
}
export function syncHeader() {
  const header = $('#header');
  const hero = $('.hero');
  header.classList.toggle('away', !hero || window.scrollY > 55);
}
export function setMenu(open = false) {
  const node = $('.menu-toggle');
  if (!node) return;
  $('#header').classList.toggle('expanded', open);
  node.setAttribute('aria-expanded', String(open));
  node.setAttribute('aria-label', open ? '收起导航' : '展开导航');
  node.innerHTML = icon(open ? 'close' : 'menu',23);
  setStages(false);
}
export function setStages(open = false) {
  const menu = $('#stage-menu');
  if (!menu) return;
  menu.hidden = !open;
  $('.stage-toggle').setAttribute('aria-expanded', String(open));
}
export function renderFooter() {
  const admin=(state.user?.kind==='admin'||state.user?.organizer) && state.available;
  $('#footer').innerHTML = `<div class="wrap foot-content">
    <div class="foot-brand"><p>${siteName}</p></div>
    <nav aria-label="页脚导航">${admin?'<a href="#/admin/films">片子报名管理</a><a href="#/admin/accounts">账户管理</a><a href="#/admin/submissions">报名与投稿</a>':
      state.available?'<a href="#/register">参赛报名</a><a href="#/works">我的作品</a>':'<a href="#/register">报名须知</a><a href="#/stage">电影节进程</a>'}
      <a href="#/downloads">下载中心</a>
      <a href="#/contact">联系我们</a>
      ${state.available?'<a href="#/profile">个人主页</a>'+(!state.cloud||admin?'<a href="#/admin">管理后台</a>':''):''}
      <button type="button" class="plain footer-mode" data-action="about-mode">${state.cloud?'学校 Microsoft 365':state.available?'本机收件服务':'公开浏览'} ${icon('info',14)}</button>
    </nav></div>`;
}
export function quotaNote(always,q,label){
  if(!q||(!always&&q.percent<90))return '';
  const stateLabel={normal:'正常',nearing:'空间紧张',critical:'空间极少',exceeded:'超过配额'}[q.state];
  return `<div class="ms-capacity ${q.percent>=90?'ms-low':''}"><div><strong>${esc(label)}</strong>
    <span>剩余 ${capacityMessage(q.remaining)} / ${capacityMessage(q.total)} – 已用 ${q.percent}%${stateLabel?' – '+stateLabel:''}</span></div>
    <progress max="100" value="${q.percent}" aria-label="${esc(label)} 已用百分比"></progress>
    ${q.percent>=90?'<small>微软报告的容量可能滞后，以实际写入结果为准。沿用首轮材料可减少重复占用。</small>':''}</div>`;
}
export function modeNote() {
  return state.offline ? `<div class="mode-note">${icon('offline',17)}<span>收件服务暂时不可用，当前仅可浏览。</span>${button('重新连接','retry','','small soft')}</div>` : '';
}
export function visitorPanel() {
  if(paperMode())return `<section class="panel zero-works access-panel"><img src="./assets/alpaca/envelope.webp" alt=""><div>
    <h2>已验证校内身份</h2>
    <p>当前可在线填表、下载 PDF 并转至校内补交。个人作品库、进度和常规投稿需连接学校 OneDrive。</p>
    <div class="actions"><a class="btn primary" href="#/register">前往填表</a>${button('连接 OneDrive','ms-login','','secondary')}</div></div></section>`;
  const title=state.available?'登录后开始创作':'校内参赛，开放浏览';
  const description=state.cloud?'请使用本校 Microsoft 365 账号登录。个人进度与草稿保存在学校 OneDrive，校外访客可浏览赛程、任务和下载中心。':state.available?'本校学生和教职工完成身份验证后，可填写报名表、保存进度并上传作品。':
    '本校学生和教职工通过校内验证后方可报名与投稿。此页面可查阅赛程、材料要求和创作参考，暂未开放在线收件。';
  return `<section class="panel zero-works access-panel"><img src="./assets/alpaca/ticket.webp" alt=""><div>
  <h2>${title}${infoTip(description)}</h2>
     <div class="actions">${state.available?button(state.cloud?'使用学校账号登录':'校内登录','login','user'):'<a class="btn primary" href="#/stage">查看赛程</a>'}
     <a class="btn secondary" href="#/downloads">下载中心</a></div></div></section>`;
}
export function connectionLost() {
  showDialog(`<div class="modal-content"><h2 id="dialog-title">没有收到服务器确认</h2>
    <p>请恢复收件服务后重新连接，再到「我的作品」核对保存状态与回执。</p>
    <div class="actions">${button('关闭','close','','secondary')}${button('重新连接','retry')}</div></div>`);
}
export function pageHeading(title, text, cls = '', side = '', { visible = false } = {}) {
  return `<div class="page-head ${cls}"><div class="wrap page-head-inner">
    <div><h1>${title}${visible ? '' : infoTip(text)}</h1>${visible ? `<p class="page-intro">${text}</p>` : ''}</div>${side}</div></div>`;
}
export function aboutMode() {
  if(state.cloud)return `<div class="modal-content">
    <h2 id="dialog-title">学校云端工作区</h2>
    <p>每位校内成员使用自己的 OneDrive 保存作品、任务和素材。学校之外的访客可浏览公开内容。</p>
    <p>提交时，组委会只会获得已选材料和本次报名资料。网站会通过你的学校邮箱通知组委会。组委会核对归档后可发送 PDF 和 JSON 回执。</p>
    <p>在公共设备上请退出本站账号，再关闭微软登录会话。</p><div class="actions">${button('知道了','close')}</div></div>`;
  return `<div class="modal-content"><h2 id="dialog-title">${state.available?'本机收件服务':'参与须知'}</h2>
    <p>报名和作品提交仅向通过身份验证的本校学生与教职工开放。校外访客可以浏览赛程、任务说明和公开资源。</p>
    <p>${state.available?'当前页面连接本机收件服务，提交后请到「我的作品」核对回执。':'此页面暂未开放在线收件。请通过组委会通知的校内入口参加。'}</p>
    <div class="actions"><a href="#/register" class="btn secondary" data-action="close">查看报名须知</a>${button('知道了','close')}</div></div>`;
}
