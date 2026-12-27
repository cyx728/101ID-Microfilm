import { icon, $, esc, button, showDialog } from './ui.mjs';
import { state, temporaryOnly } from './data.mjs';
import { STAGES, stagePath, siteName } from './content.mjs';
import { syncMusicButton } from './music.mjs';

const looks = [['light','sun','白天模式'], ['system','system','跟随系统'], ['dark','moon','黑夜模式']];

export function renderHeader(route) {
  const active = key => key === route ? 'aria-current="page"' : '';
  const admin = !state.isDemo && state.user?.kind==='admin';
  const accountLabel = state.user ? '个人主页 · ' + esc(state.user.name) : '登录 / 注册';
  const appearance = document.documentElement.dataset.appearance || 'system';
  const office = [['管理后台','#/admin'],['下载中心','#/downloads'],['个人主页','#/profile']];
  $('#header').innerHTML = `<div class="nav-wrap">
    <a href="#/" class="identity" aria-label="北京一零一中微电影节首页">
      <img src="./assets/school.webp" alt="北京一零一中" width="135" height="40"><span class="identity-line"></span><span class="wordmark">微电影节</span>
    </a>
    <nav id="nav" aria-label="主导航">
      <a href="#/" ${active('home')}>首页</a>
      ${admin ? office.map(([label,href])=>`<a href="${href}" ${active(href.slice(2))}>${label}</a>`).join('') : `
      <a href="#/register" ${active('register')}>参赛报名</a>
      <div class="process-nav">
        <button class="stage-toggle" type="button" data-action="stages" aria-expanded="false" aria-controls="stage-menu" ${active('stage')}>电影节进程 ${icon('down',14)}</button>
        <div class="stage-menu" id="stage-menu" hidden>
          ${STAGES.map(s => `<a href="${stagePath(s.id)}"><span>${s.num}</span><div>${s.title}<small>${s.compact}</small></div>${icon('next',14)}</a>`).join('')}
        </div>
      </div>
      <a href="#/downloads" ${active('downloads')}>下载中心</a>
      <a href="#/works" ${active('works')}>我的作品</a>
      <a class="mobile-profile" href="#/profile" ${active('profile')}>个人主页</a>`}
    </nav>
    <div class="nav-user">
      <div class="theme-picker" role="group" aria-label="页面外观">
        ${looks.map(([value,glyph,label]) => `<button type="button" data-theme-choice="${value}" aria-label="${label}" title="${label}" aria-pressed="${appearance === value}">${icon(glyph,17)}</button>`).join('')}
      </div>
      <button type="button" class="score-toggle" data-action="music" aria-controls="score">${icon('music',19)}${icon('equalizer',19)}</button>
      <button type="button" class="account-btn" data-action="${state.user ? 'profile' : 'login'}" title="${accountLabel}" aria-label="${accountLabel}">${icon('user',17)}<span>${state.user ? esc(state.user.name) : '登录 / 注册'}</span></button>
      <button type="button" class="menu-toggle plain" aria-controls="nav" aria-expanded="false" aria-label="展开导航" data-action="menu">${icon('menu',23)}</button>
    </div>
  </div>`;
  syncHeader();
  syncMusicButton();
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
  const admin=state.user?.kind==='admin' && !state.isDemo;
  $('#footer').innerHTML = `<div class="wrap foot-content">
    <div class="foot-brand"><p>${siteName}</p><span lang="en">THE NEXT FRAME　·　2026 — 2027</span></div>
    <nav aria-label="页脚导航">${admin?'<a href="#/admin/accounts">账户管理</a><a href="#/admin/submissions">报名与投稿</a>':'<a href="#/register">参赛报名</a><a href="#/works">我的作品</a>'}<a href="#/downloads">下载中心</a><a href="#/profile">个人主页</a>
      ${state.available && !state.isDemo?'<a href="#/admin">管理后台</a>':''}
      <button type="button" class="plain footer-mode" data-action="about-mode">${state.isDemo ? '模拟模式' : state.available ? '本机收件服务' : '检查连接'} ${icon('info',14)}</button>
    </nav></div>`;
}
export function modeNote() {
  return state.isDemo ? `<div class="mode-note">${icon('info',17)}<span><b>模拟模式</b>　${state.user?'进度和文件仅保存在此浏览器。':'当前无后端，请使用虚构信息。访客登录可在此浏览器保存文件。'}提交内容不会发送给组委会。${temporaryOnly() ? '浏览器已限制存储，请及时导出。' : ''}</span><button type="button" class="plain text-link" data-action="${state.user?'about-mode':'login'}">${state.user?'了解详情':'登录体验'}</button></div>` :
  !state.available ? `<div class="mode-note">${icon('offline',17)}<span>服务暂时不可用，请检查本机服务。</span>${button('重试','retry','','small soft')}</div>` : '';
}
export function connectionLost() {
  showDialog(`<div class="modal-content"><h2 id="dialog-title">没有收到服务器确认</h2>
    <p>请恢复本机服务后重新连接，核对登录状态和「我的作品」中的记录。</p>
    <p>切换到模拟模式会打开独立的体验记录，模拟数据不会发往组委会。</p>
    <div class="actions">${button('切换到模拟模式','simulate','','secondary')}${button('重新连接','retry')}</div></div>`);
}
export function pageHeading(english, title, text, cls = '', side = '') {
  return `<div class="page-head ${cls}"><div class="wrap page-head-inner">
    <div><p class="eyebrow">${icon('spark',13)} ${english}</p>
    <h1>${title}</h1><p class="page-intro">${text}</p></div>${side}</div></div>`;
}
export function aboutMode() {
  return `<div class="modal-content"><p class="eyebrow">The Next Frame</p><h2 id="dialog-title">${state.isDemo ? '模拟模式' : '本机收件服务'}</h2>
  ${state.isDemo ? `<p>无后端，提交仅为模拟。你可以直接体验报名和投稿，也可以使用虚构姓名、邮箱与密码演练注册。校内姓名仅检查格式，模拟验证码显示在网页上。</p>
  <p>未登录时只在本标签页记录文件名等信息。访客和体验账号的资料、进度及所选文件会保存在此浏览器，退出后仍会保留。请留意公共电脑上的隐私。</p>
  <p>在个人主页可将访客作品转入体验账号，或导出迁移包并登录本机个人账号导入。正式投稿需要重新核对并提交。</p>
  <div class="actions">${button('清空体验记录','clear-demo','','secondary')}${button('知道了','close')}</div>` :
  `<p>当前页面连接本地收件服务。账号、报名、进度和上传材料由本机保存。以「我的作品」里的阶段回执为准。</p><p>邮箱服务接入前，校外注册验证码显示在运行服务的控制台中。</p><div class="actions">${button('知道了','close')}</div>`}</div>`;
}
