import { state, selectedProject, guestWorks, guestForm, temporaryOnly } from './data.mjs';
import { registrationDraft } from './progress.mjs';
import { stageById, stagePath, currentStage } from './content.mjs';
import { TRACKS } from './rules.mjs';
import { esc, icon, input, link, button, fmtTime, fmtSize } from './ui.mjs';
import { pageHeading } from './shell.mjs';

export function credentialsForm(forced=false) {
  const admin=state.user?.kind==='admin';
  const min=admin?12:8;
  const account=admin?'admin':state.user?.kind==='external'?state.user.email:state.user?.name;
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
    ${u.kind==='external' ? `<p class="help">登录邮箱　${esc(u.email)}</p>`+input({name:'username',label:'用户名',value:u.name,max:48,required:true}):
      `<p class="help">校内姓名　${esc(u.name)}</p>`+input({name:'email',label:'邮箱（选填）',type:'email',value:u.email,max:254})}
    ${input({name:'phone',label:'手机号（选填）',value:u.phone,max:28,type:'tel'})}
    <div class="form-actions">${button('取消','close','','secondary')}<button class="btn primary" type="submit">保存修改</button></div></form></div>`;
}
function transferCard(guest) {
  const count=guestWorks().length;
  const transfer=count?'转入访客作品（'+count+'）':guestForm()?'转入访客草稿':'';
  const canExport=state.projects.length || registrationDraft();
  const bridge=document.querySelector('meta[name="festival-service"]').content==='preview';
  if (state.isDemo) return `<section class="panel profile-card transfer-box">
    <p class="eyebrow">${icon('folder',15)} Browser storage</p>
    <h2>${guest?'访客数据':'浏览器数据'}</h2>
    <p>${temporaryOnly()?'浏览器限制了本地存储，关闭页面可能丢失记录。请先导出作品迁移包。':'资料、任务和已选文件仅存放在此浏览器。清除网站数据会删除这些内容。'}</p>
    ${guest?'<p>登录或注册体验账号后，可将作品与模拟回执一同转入。换到本机服务时，也可导出迁移包，再用个人账号导入。</p>':
      '<p>如需正式投稿，可在本机服务登录后导入作品迁移包，核对材料后再提交。</p>'}
    <div class="actions">
      ${guest?button('登录并转移数据','login','user'):transfer?button(transfer,'import-guest','folder'):''}
      ${canExport?button('导出作品迁移包','export-guest','download','secondary'):''}
      ${bridge?button('重新连接本机服务','retry','','secondary'):''}
      <button class="text-link" data-action="about-mode">管理浏览器数据 ${icon('next',15)}</button>
    </div>${canExport?'<p class="help">迁移包会包含作品资料、报名草稿与当前文件，请妥善保管。</p>':''}</section>`;
  return `<section class="panel profile-card transfer-box"><p class="eyebrow">${icon('folder',15)} Import</p><h2>转入访客作品</h2>
    <p>${count?'此浏览器有 '+count+' 部访客作品待转入。':''}可从公开站或离线版导入作品迁移包，保留作品资料、任务进度和当前文件。转入后需核对并重新提交。</p>
    <div class="actions">${transfer?button(transfer,'import-guest','folder'):''}
    <label class="btn secondary">${icon('upload',17)}导入迁移包<input type="file" aria-label="导入迁移包" accept=".mfguest" id="import-file" class="sr-only"></label></div></section>`;
}
export function profilePage() {
  const u=state.user;
  if(!u) return pageHeading('My Profile','个人主页','登录后查看个人资料、创作进度与最近动态。','profile-head')+
    `<div class="wrap page-body"><div class="panel zero-works"><img src="./assets/backstage.webp" alt=""><div><h2>欢迎回到片场</h2><p>${state.isDemo?'无需注册，可用访客身份保存进度。':'登录个人账号，继续创作。'}</p><div class="actions">${button('登录 / 注册','login','user')}</div></div></div></div>`;
  if (u.mustChange) return pageHeading('Account security','设置新密码','当前使用临时密码。请先完成修改，再进入账号。','profile-head')+
    `<div class="wrap page-body"><section class="panel profile-card password-setup"><h2>${esc(u.name)}</h2>${credentialsForm(true)}</section></div>`;
  const guest=u.kind==='guest',admin=u.kind==='admin',p=selectedProject();
  const stage=stageById(currentStage());
  const receipts=state.projects.flatMap(p=>p.receipts).sort((a,b)=>b.submittedAt.localeCompare(a.submittedAt));
  const files=state.projects.flatMap(p=>p.files);
  const taskCount=state.projects.reduce((n,p)=>n+Object.values(p.steps).reduce((m,step)=>m+step.checked.length,0),0);
  return pageHeading('My Profile','个人主页',admin?'管理登录安全与本机收件服务。':'查看个人资料，接着完成上次的创作。','profile-head',link(admin?'进入管理后台':'我的作品',admin?'#/admin':'#/works','gold'))+
    `<div class="wrap page-body profile-grid">
      <aside class="panel profile-card person-card">
        <div class="person-top"><span class="person-avatar">${guest?icon('user',32):esc([...u.name][0])}</span>
          <div><h2>${esc(u.name)}</h2><p>${esc(u.role)}　·　${state.isDemo?'模拟模式':'本机账号'}</p></div>
        </div>
        <dl class="person-info">
          ${guest?`<div><dt>保存在</dt><dd>此浏览器</dd></div>`:admin?'<div><dt>登录名</dt><dd>admin</dd></div>':
            `<div><dt>邮箱</dt><dd>${esc(u.email||'未填写')}</dd></div><div><dt>手机号</dt><dd>${esc(u.phone||'未填写')}</dd></div>`}
          ${u.createdAt?`<div><dt>加入时间</dt><dd>${fmtTime(u.createdAt).slice(0,10)}</dd></div>`:''}
          ${u.lastLogin?`<div><dt>最近登录</dt><dd>${fmtTime(u.lastLogin)}</dd></div>`:''}
        </dl>
        <div class="person-links">
          ${!guest&&!admin?button('编辑个人资料','edit-profile','edit','secondary'):''}
          ${!guest?button('修改密码','change-password','user','secondary'):''}
          ${button('退出登录','logout','logout','ghost')}
        </div>
      </aside>
      <div class="profile-main">
      ${admin?`<section class="panel profile-card"><p class="eyebrow">Festival Office</p><h2>组委会工作台</h2>
        <p>进入后台管理参赛账号、核对正式收件记录与查看运行日志。</p><div class="actions">${link('账户管理','#/admin/accounts')}${link('报名与投稿','#/admin/submissions','secondary')}</div></section>`:`
      <section class="panel profile-card">
        <div class="subheading"><h2>创作概览</h2><a class="text-link" href="#/works">全部作品 ${icon('next',15)}</a></div>
        <div class="profile-stats">${[[state.projects.length,'作品'],[taskCount,'已完成任务'],[receipts.length,'阶段回执'],[fmtSize(files.reduce((n,f)=>n+f.size,0)),'材料大小']].map(([n,label])=>`<div><strong>${n}</strong><small>${label}</small></div>`).join('')}</div>
        <div class="resume-project"><div><p>${p?'当前作品 · '+TRACKS[p.track].title:'下一帧 · '+stage.short}</p><h3>${p?esc(p.title):'从第一部作品开始'}</h3>
          <p>${p?'更新于 '+fmtTime(p.updatedAt):'个人创作或组建团队都可以参加。'}</p></div>
          ${p?link('继续创作',stagePath(Object.entries(p.steps).sort((a,b)=>b[1].updatedAt.localeCompare(a[1].updatedAt))[0]?.[0]||stage.id),'gold','right'):link('创建作品','#/register','gold','plus')}</div>
      </section>
      ${registrationDraft()?`<section class="panel profile-card draft-link"><div><h3>未完成的报名草稿</h3><p class="help">${esc(registrationDraft().title||'尚未填写片名')}</p></div>${link('继续填写','#/register','secondary small')}</section>`:''}
      ${transferCard(guest)}`}
      </div>
    </div>`;
}
