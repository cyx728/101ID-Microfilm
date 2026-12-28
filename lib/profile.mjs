import { state, selectedProject, guestWorks, guestForm } from './data.mjs';
import { registrationDraft } from './progress.mjs';
import { stageById, stagePath, currentStage, projectProgress } from './content.mjs';
import { TRACKS } from './rules.mjs';
import { esc, icon, input, link, button, fmtTime, fmtSize } from './ui.mjs';
import { pageHeading, visitorPanel, quotaNote } from './shell.mjs';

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
    <p class="help">校内姓名　${esc(u.name)}</p>${input({name:'email',label:'邮箱（选填）',type:'email',value:u.email,max:254})}
    ${input({name:'phone',label:'手机号（选填）',value:u.phone,max:28,type:'tel'})}
    <div class="form-actions">${button('取消','close','','secondary')}<button class="btn primary" type="submit">保存修改</button></div></form></div>`;
}
function transferCard() {
  const count=guestWorks().length;
  const transfer=count?'转入访客作品（'+count+'）':guestForm()?'转入访客草稿':'';
  return `<section class="panel profile-card transfer-box"><p class="eyebrow">${icon('folder',15)} Import</p><h2>转入访客作品</h2>
    <p>${count?'此浏览器有 '+count+' 部访客作品待转入。':''}可导入旧版作品迁移包，保留作品资料、任务进度和当前文件。转入后需核对并重新提交。</p>
    <div class="actions">${transfer?button(transfer,'import-guest','folder'):''}
    <label class="btn secondary">${icon('upload',17)}导入迁移包<input type="file" aria-label="导入迁移包" accept=".mfguest" id="import-file" class="sr-only"></label></div></section>`;
}
function projectCard({project,progress},selected) {
  const {steps,done,total}=progress;
  const recent=steps.map(({stage})=>stage).filter(s=>project.steps[s.id]?.updatedAt)
    .sort((a,b)=>project.steps[b.id].updatedAt.localeCompare(project.steps[a.id].updatedAt))[0] || stageById(currentStage());
  const query='?project='+encodeURIComponent(project.id);
  const title=esc(project.title);
  return `<article class="resume-project" data-track="${esc(project.track)}">
    <div>
      <p>${project.id===selected?'当前作品 · ':''}${esc(TRACKS[project.track].title)} · ${recent.short}</p>
      <h3><a href="#/works${query}">${title}</a></h3>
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
  if (!u) return pageHeading('My Profile','个人主页','通过校内验证后，查看个人资料与创作进度。','profile-head')+
    '<div class="wrap page-body">'+visitorPanel()+'</div>';
  if (u.mustChange) return pageHeading('Account security','设置新密码','当前使用临时密码。请先完成修改，再进入账号。','profile-head')+
    `<div class="wrap page-body"><section class="panel profile-card password-setup"><h2>${esc(u.name)}</h2>${credentialsForm(true)}</section></div>`;
  const admin=u.kind==='admin',selected=selectedProject()?.id;
  const projects=state.projects.map(project=>({project,progress:projectProgress(project)}));
  const receipts=state.projects.flatMap(p=>p.receipts);
  const files=state.projects.flatMap(p=>p.files);
  const taskCount=projects.reduce((n,item)=>n+item.progress.done,0);
  return pageHeading('My Profile','个人主页',admin?'管理登录安全与本机收件服务。':'查看个人资料，接着完成上次的创作。','profile-head',link(admin?'进入管理后台':'我的作品',admin?'#/admin':'#/works','gold'))+
    `<div class="wrap page-body profile-grid">
      <aside class="panel profile-card person-card">
        <div class="person-top"><span class="person-avatar">${esc([...u.name][0])}</span>
          <div><h2>${esc(u.name)}</h2><p>${esc(u.role)}　·　${admin?'组委会':'校内已验证'}</p></div>
        </div>
        <dl class="person-info">
          ${admin?'<div><dt>登录名</dt><dd>admin</dd></div>':
            `<div><dt>联系邮箱</dt><dd>${esc(u.email||'未填写')}</dd></div><div><dt>手机号</dt><dd>${esc(u.phone||'未填写')}</dd></div>`}
          ${u.createdAt?`<div><dt>加入时间</dt><dd>${fmtTime(u.createdAt).slice(0,10)}</dd></div>`:''}
          ${u.lastLogin?`<div><dt>最近登录</dt><dd>${fmtTime(u.lastLogin)}</dd></div>`:''}
        </dl>
        <div class="person-links">
          ${!admin?button('编辑个人资料','edit-profile','edit','secondary'):''}
          ${state.cloud?'':button('修改密码','change-password','user','secondary')}
          ${button('退出登录','logout','logout','ghost')}
        </div>
      </aside>
      <div class="profile-main">
      ${admin?`<section class="panel profile-card"><p class="eyebrow">Festival Office</p><h2>组委会工作台</h2>
        <p>进入后台管理参赛账号、核对正式收件记录与查看运行日志。</p><div class="actions">${link('账户管理','#/admin/accounts')}${link('报名与投稿','#/admin/submissions','secondary')}</div></section>`:`
      <section class="panel profile-card">
        <div class="subheading"><h2>创作概览</h2><a class="text-link" href="#/register">${icon('plus',15)} 添加作品</a></div>
        <div class="profile-stats">${[[state.projects.length,'作品'],[taskCount,'已完成任务'],[receipts.length,'阶段回执'],[fmtSize(files.reduce((n,f)=>n+f.size,0)),'材料大小']].map(([n,label])=>`<div><strong>${n}</strong><small>${label}</small></div>`).join('')}</div>
        ${projects.length?`<div class="resume-list">${projects.map(item=>projectCard(item,selected)).join('')}</div>`:
          `<div class="resume-project"><div><p>下一帧 · ${stageById(currentStage()).short}</p><h3>从第一部作品开始</h3>
          <p>个人创作或组建团队都可以参加。</p></div>${link('创建作品','#/register','gold','plus')}</div>`}
      </section>
      ${registrationDraft()?`<section class="panel profile-card draft-link"><div><h3>未完成的报名草稿</h3><p class="help">${esc(registrationDraft().title||'尚未填写片名')}</p></div>${link('继续填写','#/register','secondary small')}</section>`:''}
      ${state.cloud?`<section class="panel profile-card ms-profile">
        <p class="eyebrow">${icon('folder',15)} School OneDrive</p><h2>学校云端工作区</h2>
        ${quotaNote(true)}
        <p>${esc(u.schoolEmail)} · ${state.studio.data.box?'已接入专属收件目录':u.organizer?'组委会收件账号':'使用定向共享投递'}</p>
        <p class="help">任务和作品随账号同步。报名未保存前的表单草稿只保留在当前标签页。请保留已投递的文件，直至组委会归档。</p>
        <div class="actions">${u.organizer?link('组委会工作台','#/admin'):''}<a class="btn secondary" href="${esc(state.studio.url)}" rel="noopener noreferrer" target="_blank">个人 OneDrive ${icon('upRight',15)}</a>
        ${state.studio.data.box?button('解除绑定','ms-unbind','','ghost'):''}</div>
        </section>`:transferCard()}`}
      </div>
    </div>`;
}
