import { setupLanguage } from './i18n.mjs';
import { setupInfo, closeInfo } from './info.mjs';
import { crewStatus, editCrew, openBatch, importCrew, validCrewForm, readCrew } from './crew-form.mjs';
import { loadCredits, refreshBindings, creditAction } from './crew-works.mjs';
import { setupEditors } from './editor.mjs';
import { portal, mountOffice, cloudAction, cloudForm, filterOffice, cloudResume, deliver, cloudBusy } from './cloud-ui.mjs';
import { callback } from './school.mjs';
import { GraphError, publicError } from './graph.mjs';
import { $, $$, icon, link, button, showDialog, closeDialog, getDialog, notify, working, formData } from './ui.mjs';
import { state, initialize, selectedProject, chooseProject, saveProject, saveStage, uploadFile, removeDraft, auth, canParticipate, RequestError, accountKey, hasGuestData, pullPriority, mayFill, paperMode, uid } from './data.mjs';
import { renderHeader, renderFooter, layoutHeader, syncHeader, setMenu, setStages, aboutMode, connectionLost } from './shell.mjs';
import { announcements, community, copyCrewPost, copyInvite } from './notices.mjs';
import { home, initHome, moveShot, showTrailer } from './home.mjs';
import { toggleMusic } from './music.mjs';
import { readRegistration, downloadRegistration } from './form-pdf.mjs';
import { openEntry } from './entry-dialog.mjs';
import { openMaterial } from './material-dialog.mjs';
import { store } from './browser.mjs';
import { RESOURCES, currentStage, stageById, stagePath, siteName } from './content.mjs';
import { slots, currentFiles, TRACKS, REGISTRATION_KEYS, isRound, submissionBlock, submissionTimes } from './rules.mjs';
import { openAccount } from './account.mjs';
import { contactPage, loadContacts, copyContact } from './contact.mjs';
import { profilePage, profilePanel, editProfileDialog, passwordDialog } from './profile.mjs';
import { mountRoom, refreshPhoto } from './workroom.mjs';
import { albumAction, albumKeys } from './album.mjs';
import { adminPage, mountAdmin } from './admin.mjs';
import { rememberCrew, finishCrew, rememberRegistration, forgetRegistration, bindTemplateDrafts, rememberStep, readStep, currentDraft, restoreProgress, flushProgress, detachProgress, resolveDraft } from './progress.mjs';
import { previewImport, acceptImport, forgetImport, importingOnlyForm } from './transfer.mjs';
import { registration, paperNext, downloads, stagePage, worksPage, trackInfo, genreChoices, previewResource, receiptDialog, downloadReceipt, slotContent, outlineChoice, submissionNotice, confirmWithdrawal, pullDialog, pullPreview } from './pages.mjs';

let route, params, stage, cleanupHome, cleanupAdmin, cleanupRoom, importing=false;
const transfers = new Map();
const draftKey = (p = selectedProject(), s = stage) => p && s ? [accountKey(),p.id,s.id].join('/') : '';
const transferKey = (p, s, kind) => draftKey(p, s) + '/' + kind;
function to(path) {
  if (location.hash === path) render();
  else location.hash = path;
}
function render(reset = true) {
  closeInfo();
  cleanupHome?.();
  cleanupAdmin?.();
  cleanupRoom?.();
  cleanupAdmin=cleanupHome=cleanupRoom=null;
  const [path, query] = location.hash.replace(/^#\/?/, '').split('?');
  const [key, segment] = path.split('/');
  params = new URLSearchParams(query);
  route = key || 'home';
  if (state.user?.mustChange) route='profile';
  else if (state.user?.kind==='admin' && ['register','works','stage'].includes(route)) route='admin';
  if ((route==='stage'||(route==='works'&&reset)) && params.has('project') && canParticipate()) {
    const id = params.get('project');
    if (!state.projects.some(p => p.id===id)) {
      notify('当前账号中找不到这部作品，请从创作概览重新选择。','info');
      return to('#/profile');
    }
    if (state.selected!==id) chooseProject(id);
  }
  stage = route === 'stage' ? stageById(segment || currentStage()) : null;
  const titles = { home:'下一帧', announcements:'公告', register:'参赛报名', stage:stage?.title, downloads:'下载中心',
    community:'社区', contact:'联系我们', works:'我的作品', profile:'个人主页', admin:segment==='films'?'片子报名管理':'管理后台' };
  document.title = (titles[route] || '下一帧') + ' – ' + siteName;
  document.documentElement.classList.toggle('home-route', route === 'home');
  document.documentElement.classList.toggle('room-route', route==='profile'&&!state.user?.mustChange);
  if (reset) {
    window.scrollTo({ top:0, behavior:'instant' });
    closeDialog();
  }
  const main = $('#main');
  if(state.studio)state.studio.onCredits=refreshBindings;
  switch (route) {
    case 'home': main.innerHTML = home(); cleanupHome = initHome(); break;
    case 'announcements': main.innerHTML=announcements(); break;
    case 'community': main.innerHTML=community(); break;
    case 'register':
      main.innerHTML = registration(params);
      if($('#register-form'))crewStatus($('#register-form'));
      break;
    case 'contact':
      main.innerHTML = contactPage();
      loadContacts();
      break;
    case 'downloads':
      main.innerHTML = downloads();
      applyFilter($$('.filter',main).find(btn=>btn.dataset.type===params.get('type'))||$('.filter',main));
      break;
    case 'works': main.innerHTML = worksPage();loadCredits();break;
    case 'profile': main.innerHTML=profilePage();cleanupRoom=mountRoom();break;
    case 'inbox':
      to('#/profile');return;
    case 'admin':
      if(state.cloud){main.innerHTML=portal(segment,params);cleanupAdmin=mountOffice(params)}
      else {main.innerHTML=adminPage(segment);cleanupAdmin=mountAdmin(showError)}
      break;
    case 'stage':
      if (!stage) { to(stagePath(currentStage())); return; }
      main.innerHTML = stagePage(stage, currentDraft(selectedProject(),stage));
      if($('.stage-crew')){crewStatus($('#stage-form'));rememberCrew($('#stage-form'),selectedProject())}
      updateTransfers();
      break;
    default: main.innerHTML = `<div class="wrap home-inset"><h1>没有找到这一页</h1>${link('返回首页','#/')}</div>`;
  }
  renderHeader(route,stage?.id);
  renderFooter();
  if (reset) {
    if(route==='stage'&&params.has('task')){
      const task=$$('[data-stage-task]',main).find(node=>node.dataset.stageTask===params.get('task'));
      if(task){
        task.classList.add('task-spotlight');
        const control=$('input:enabled',task)||task;
        if(control===task)task.tabIndex=-1;
        control.focus({preventScroll:true});
        task.scrollIntoView({block:'center',behavior:'instant'});
        return;
      }
    }
    const card=route==='works'&&params.has('project')&&$$('[data-work-id]',main).find(item=>item.dataset.workId===params.get('project'));
    (card||main).focus({ preventScroll:true });
    if(card)card.scrollIntoView({block:'start',behavior:'instant'});
    else window.scrollTo({ top:0, behavior:'instant' });
  }
}
function applyFilter(el,save=false) {
  if(!el)return;
  if(save){
    if(el.dataset.type)params.set('type',el.dataset.type);
    else params.delete('type');
    history.replaceState(history.state,'','#/downloads'+(params.size?'?'+params:''));
  }
  $$('.filter').forEach(btn => btn.setAttribute('aria-pressed',String(btn === el)));
  $$('.resource-card').forEach(card => { card.hidden = el.dataset.filter !== '全部' && el.dataset.filter !== card.dataset.category; });
  $('#resource-count').textContent = '共 ' + $$('.resource-card:not([hidden])').length + ' 项资源';
}
function signedIn(review=false) {
  detachProgress();
  restoreProgress();
  if(state.user.mustChange) return to('#/profile');
  if(state.user.kind==='admin') return to('#/admin');
  if (['home','profile','admin'].includes(route)) to('#/profile');
  else render(false);
  if(review && canParticipate() && hasGuestData()) {
    const invite=()=>previewImport().catch(showError);
    if(['home','admin'].includes(route)) window.addEventListener('hashchange',invite,{once:true});
    else invite();
  }
}
function showError(error) {
  if (state.cloud && error instanceof GraphError) {
    if(error.status===401)openAccount(signedIn);
    return notify(publicError(error),'error');
  }
  if (error instanceof RequestError && error.status === 401) {
    state.user = null;
    state.projects = [];
    state.checkins = [];
    state.serverClock = null;
    detachProgress();
    render(false);
    openAccount(signedIn);
  }
  if (error instanceof RequestError && error.status === 0) {
    connectionLost();
  }
  notify(error.message || '操作未完成，请稍后重试。','error');
}
function report(message) { notify(message,'good'); }
async function saveStageCrew(form) {
  const p=selectedProject(),s=stage,save=$('.crew-save',form);
  if(!save||save.hidden)return true;
  if(!p||form.dataset.project!==p.id||form.dataset.busy||!validCrewForm(form))return false;
  if(transfers.size||cloudBusy()){notify('正在保存材料，请稍后再试。','info');return false}
  const control=$('[data-action=crew-save]',form);
  const key=draftKey();
  form.dataset.busy='true';form.inert=true;working(control);
  try{
    await flushProgress(p.id);
    if(!form.isConnected||draftKey()!==key)return false;
    const fields=Object.fromEntries(REGISTRATION_KEYS.map(k=>[k,p[k]??'']));
    Object.assign(fields,{revision:p.revision,crew:readCrew(form)});
    await saveProject(fields,p.id,{crewOnly:true});
    if(!form.isConnected||draftKey()!==key)return false;
    const saved=selectedProject();
    finishCrew(p,saved);
    refreshBindings();
    save.hidden=true;
    const spec=slots(s.id,saved.track).find(f=>f.kind==='form');
    if(spec)$('.slot[data-slot="form"]',form).innerHTML=slotContent(s,saved,spec);
    report('团队成员已保存。');
    return true;
  }catch(error){showError(error);return false}
  finally{delete form.dataset.busy;form.inert=false;working(control,false);updateTransfers()}
}
async function persistStep(submit, control) {
  const form = $('#stage-form');
  if(form&&submit&&!await saveStageCrew(form))return;
  const project = selectedProject();
  if (!form || !project || !stage || form.dataset.busy) return;
  const s = stage;
  const key = draftKey();
  const block=submit && submissionBlock(project,s.id);
  if(block){updateTransfers();return notify(block,'info')}
  if (state.cloud&&cloudBusy()) return notify('请先等待正在进行的投递。','info');
  if (submit && [...transfers.keys()].some(k => k.startsWith(key + '/'))) return notify('请等待文件上传完成。','info');
  const outline=form.elements.includeOutline;
  const fileIds=currentFiles(project,s.id).filter(f=>f.kind!=='outline'||!isRound(s.id)||
    (outline?.checked&&outline.value===f.id)).map(f=>f.id);
  const data = { ...readStep(form), confirmed:submit && !!form.elements.confirmed?.checked, fileIds };
  form.dataset.busy = 'true';
  form.inert=true;
  working(control);
  try {
    await flushProgress(project.id,s.id);
    const result = await saveStage(project,s.id,data,submit);
    if(state.cloud&&submit){
      if(draftKey()===key){render(false);await deliver(result.id)}
      else notify('阶段记录已保存，请在「我的作品」继续投递。','info');
      return;
    }
    if (draftKey() === key) {
      if(submit) {
        render(false);
        showDialog(receiptDialog(result.id));
      } else $('#save-hint').textContent='已保存进度';
    }
    report(submit ? (isRound(s.id) ? '作品提交完成。' : '阶段记录提交完成。') : '任务进度已保存。');
  } catch (e) { showError(e); }
  finally { working(control,false); delete form.dataset.busy; form.inert=false; updateTransfers(); }
}
function updateTransfers() {
  const p = selectedProject();
  if (!stage || !p || !$('#stage-form')) return;
  const block=submissionBlock(p,stage.id);
  const notice=$('#submission-notice');
  if(notice && notice.dataset.block!==block){
    notice.dataset.block=block;
    notice.hidden=!block;
    notice.innerHTML=submissionNotice(p,stage.id,block);
  }
  for(const control of $$('#stage-form input[type=file], [data-action="attach-registration"], [data-action="pull-priority"]')){
    control.disabled=!!block;
    if(control.dataset.action==='attach-registration')control.hidden=!!block;
    control.closest('.drop-zone')?.classList.toggle('locked',!!block);
  }
  const draft=$('[data-action="draft-registration"]');
  if(draft)draft.hidden=!block;
  let uploading = false;
  $$('.slot').forEach(slot => {
    const entry = transfers.get(transferKey(p,stage,slot.dataset.slot));
    $('.transfer',slot).hidden = !entry;
    $('.drop-zone,.form-slot',slot).hidden = !!entry;
    const tools=$('.material-tools',slot);
    if(tools)tools.hidden=!!entry;
    if (entry) {
      uploading = true;
      $('progress',slot).value = entry.percent;
      $('.transfer span',slot).textContent = entry.percent + '%';
    }
  });
  const submit = $('#stage-form button[type=submit]');
  if (submit && !$('#stage-form').dataset.busy) {
    submit.disabled = uploading || !!block;
    if(block)submit.setAttribute('aria-describedby','submission-notice');
    else submit.removeAttribute('aria-describedby');
  }
}
// Refresh an open form at a deadline without replacing the user's draft.
function watchWindows(){
  const delta=Math.min(...Object.values(submissionTimes).map(t=>t-Date.now()).filter(ms=>ms>0));
  if(Number.isFinite(delta))setTimeout(()=>{
    updateTransfers();
    if(route==='works'&&!getDialog().open)render(false);
    watchWindows();
  },Math.min(delta+25,2_147_000_000));
}
function invalidateConfirmation(p, fileStage) {
  for (const round of ['priority','regular']) {
    if (fileStage !== round && fileStage !== 'prepare') continue;
    const key = draftKey(p,stageById(round));
    const field = $('#stage-form [name="confirmed"]');
    if (field && draftKey() === key) field.checked = false;
  }
}
async function handleFile(slot, file,inlineProgress) {
  const p = selectedProject();
  const s = stage;
  if (!p || !s || $('#stage-form')?.dataset.busy) return;
  const block=submissionBlock(p,s.id);
  if(block){updateTransfers();return notify(block,'info')}
  const kind = slot.dataset.slot;
  if (!file) return;
  if(kind==='form' && !$('.crew-save',slot.closest('form'))?.hidden){
    notify('请先保存团队成员，再核对并上传签名版 PDF。','info');
    const control=$('input',slot);
    if(control)control.value='';
    return;
  }
  const key = transferKey(p,s,kind);
  if (transfers.has(key)) return;
  const entry = { percent:0, controller:new AbortController() };
  transfers.set(key,entry);
  updateTransfers();
  try {
    const fileRecord = await uploadFile(p, s.id, kind, file, value => {
      entry.percent = value;
      inlineProgress?.(value);
      updateTransfers();
    },entry.controller.signal);
    const latest = state.projects.find(item => item.id === p.id);
    if (latest && !latest.files.some(f => f.id === fileRecord.id)) latest.files.unshift(fileRecord);
    invalidateConfirmation(p,s.id);
    if (draftKey() === draftKey(p,s)) {
      const current = $('[data-slot="' + kind + '"]');
      const spec = slots(s.id,p.track).find(item => item.kind === kind);
      if (current && spec) current.innerHTML = slotContent(s,selectedProject(),spec);
    }
    if(!inlineProgress||!$('#entry-form'))report('文件已添加，请核对后提交本阶段材料。');
    return true;
  } catch (error) {
    const input = $('input',slot);
    if (input) input.value = '';
    // Keep the signed form available for a download or retry on a transient failure.
    if(inlineProgress&&$('#entry-form')&&error.status!==401)
      notify(error instanceof GraphError?publicError(error):error.message||'上传失败，请检查文件和服务状态。','error');
    else showError(error);
    return false;
  } finally {
    transfers.delete(key);
    updateTransfers();
  }
}
document.addEventListener('submit', async e => {
  if (e.defaultPrevented) return;
  const form = e.target;
  if(form.id==='crew-batch'){e.preventDefault();importCrew($('.crew-editor')?.closest('form'));return}
  if(form.id.startsWith('ms-')){
    e.preventDefault();if(state.cloud)await cloudForm(form,e.submitter);return;
  }
  if (['profile-form','password-form','pull-form'].includes(form.id)) {
    e.preventDefault();
    if (form.dataset.busy) return;
    const data=formData(form);
    form.dataset.busy='yes';
    working(e.submitter);
    try {
      if (form.id==='pull-form') {
        const p=selectedProject();
        if(p?.id!==form.dataset.id || stage?.id!=='regular' || transfers.size) throw new Error('请先等待上传完成，再选择本作品的首轮回执。');
        await flushProgress(p.id,'regular');
        await pullPriority(p,data.receiptId,!!data.replace);
        closeDialog();
        render(false);
        report('已拉取首轮材料。请核对并确认后提交第二轮。');
      } else {
        const password=form.id==='password-form';
        const forced=state.user?.mustChange;
        if(password && data.next!==data.repeat) throw new Error('两次新密码不一致，请重新输入。');
        delete data.repeat;
        await auth(password?'password':'profile',data);
        closeDialog();
        if(forced && state.user.kind==='admin') to('#/admin');
        else render(false);
        report(password?'新密码已生效。':'个人资料已保存。');
      }
    } catch(error) {
      showError(error);
    } finally { working(e.submitter,false); delete form.dataset.busy; }
    return;
  }
  if (form.id === 'stage-form') {
    e.preventDefault();
    await persistStep(true,e.submitter);
  }
  if (form.id !== 'register-form') return;
  e.preventDefault();
  if (form.dataset.busy) return;
  if(!validCrewForm(form))return;
  if (paperMode()){form.querySelector('[data-action="registration-pdf"]')?.click();return}
  if (!canParticipate()) {
    openAccount(signedIn);
    notify('请先登录。登录后核对表单，再点击提交。','info');
    return;
  }
  const control = $('#register-submit');
  const details = readRegistration(form);
  if(!details.title){form.elements.titleZh.focus();notify('请至少填写一个片名。','error');return}
  const existing = state.projects.find(p => p.id === form.dataset.id);
  const owner = accountKey();
  if (existing) details.revision = existing.revision;
  form.dataset.busy = 'true';
  form.inert=true;
  working(control);
  try {
    await flushProgress();
    if(state.cloud&&cloudBusy())throw new Error('请等待正在进行的云端操作。');
    const savedId=await saveProject(details,existing?.id);
    if(!existing&&owner===accountKey())bindTemplateDrafts(details,savedId);
    forgetRegistration(existing?.id);
    if(existing)finishCrew(existing,state.projects.find(p=>p.id===savedId));
    const next=(form.dataset.return ? stagePath(form.dataset.return) : '#/works')+'?project='+encodeURIComponent(savedId);
    if(state.cloud){
      const id=state.lastEvent;state.lastEvent=null;
      if(!form.isConnected)return notify('作品已保存，请在「我的作品」核对投递状态。','info');
      history.pushState(null,'',next);render();
      if(id)await deliver(id);
      else report('已保存到个人 OneDrive。');
      return;
    }
    const signup=!existing&&selectedProject()?.registrations?.[0];
    if(signup && details.purpose==='intent' && form.isConnected){
      history.pushState(null,'',next);render();showDialog(receiptDialog(signup.id));return;
    }
    to(next);
    report(existing ? '作品信息已更新。' : details.purpose === 'intent' ? '意向报名已提交，接下来可以准备作品。' : '作品已创建，可前往对应阶段投稿。');
  } catch (error) { showError(error); }
  finally { working(control,false); delete form.dataset.busy; form.inert=false; }
});
document.addEventListener('paste', e => {
  if(!e.target.matches('[data-crew-field]'))return;
  const text=e.clipboardData?.getData('text/plain')||'';
  if(!text.includes('\t')&&!/[\r\n]/.test(text.trim()))return;
  e.preventDefault();
  openBatch(e.target.form,text);
});
document.addEventListener('input', e => {
  const el=e.target;
  if(el.matches('[data-crew-field]')){
    crewStatus(el.form);
    if(el.form.id==='stage-form'){
      rememberCrew(el.form,selectedProject());
      invalidateConfirmation(selectedProject(),stage.id);
    }
  }
  if(state.cloud&&el.closest('#office-filters'))return filterOffice(el);
  if(el.form?.id==='register-form'){delete el.form.dataset.reference;rememberRegistration(el.form)}
  if(el.form?.id==='stage-form' && ['checked','answer','note'].includes(el.name)) rememberStep(el.form,el.name==='note'?420:0);
});
document.addEventListener('change', e => {
  const el = e.target;
  const form = el.form;
  if(el.id==='import-file' && el.files[0]) {
    previewImport(el.files[0]).catch(showError);
    el.value='';
  } else if(form?.id==='stage-form' && el.name==='includeOutline'){
    const p=selectedProject();
    if(p&&stage){store(outlineChoice(p,stage.id,el.value),el.checked,true);invalidateConfirmation(p,stage.id)}
  } else if(form?.id==='pull-form' && el.name==='receiptId') {
    $('#pull-preview').innerHTML=pullPreview(selectedProject(),el.value);
  } else if (el.matches('[data-select-project]')) {
    flushProgress().catch(showError);
    chooseProject(el.value);
    if (params.has('project')) {
      params.set('project',state.selected);
      history.replaceState(history.state,'',location.hash.split('?')[0]+'?'+params);
    }
    render(false);
  } else if (form?.id === 'register-form' && el.name === 'track') {
    const track = el.value;
    $('#track-info').innerHTML = trackInfo(track);
    const shortcut=$('.template-shortcut',form);
    if(shortcut)shortcut.hidden=!slots('regular',track).some(s=>s.kind===$('[data-template]',shortcut).dataset.template);
    $('#track-text').setAttribute('aria-description', TRACKS[track].text);
    form.elements.genre.innerHTML = genreChoices(track);
    $('#round-field').hidden = track === 'showcase';
  } else if (form?.id === 'register-form' && el.name === 'purpose' && !form.dataset.id) {
    $('#register-submit').innerHTML = (el.checked ? '提交意向报名' : '创建作品') + ' ' + icon('right',17);
  } else if (el.matches('[data-kind]')) {
    handleFile(el.closest('.slot'),el.files[0]);
  }
  if(form?.id==='register-form') rememberRegistration(form);
});
for (const type of ['dragover','dragleave','drop']) {
  document.addEventListener(type,e => {
    if (type !== 'dragleave' && e.dataTransfer?.types?.includes('Files')) e.preventDefault();
    const zone = e.target.closest('.drop-zone:not(.locked)');
    if (!zone) return;
    e.preventDefault();
    zone.classList.toggle('drag-over', type === 'dragover');
    if (type === 'drop') {
      if (e.dataTransfer.files.length !== 1) return notify('每次请放入一份材料。','error');
      handleFile(zone.closest('.slot'),e.dataTransfer.files[0]);
    }
  });
}
document.addEventListener('click', async event => {
  const el = event.target.closest('[data-action]');
  if (event.target.closest('.skip-link')) { event.preventDefault(); $('#main').focus(); return; }
  if (!event.target.closest('.process-nav')) setStages(false);
  if (!event.target.closest('.nav-wrap') || event.target.closest('#nav a')) setMenu(false);
  if (!el) return;
  try {
    const work=el.closest('[data-work-id]');
    if(work){
      const id=work.dataset.workId;
      if(!canParticipate()||!state.projects.some(p=>p.id===id))return notify('作品信息已变化，请刷新后重试。','info');
      chooseProject(id);
    }
    if(el.dataset.action.startsWith('album-'))return await albumAction(el,refreshPhoto);
    if(el.dataset.action.startsWith('ms-')){
      event.preventDefault();
      if(transfers.size&&['ms-login','ms-permit'].includes(el.dataset.action))return notify('请先等待文件上传完成。','info');
      return await cloudAction(el);
    }
    switch (el.dataset.action) {
    case 'crew-add': case 'crew-remove': case 'crew-import': return editCrew(el);
    case 'crew-save': return await saveStageCrew(el.form);
    case 'crew-refresh': case 'crew-sync': case 'crew-link': return await creditAction(el);
    case 'menu':
      setMenu(el.getAttribute('aria-expanded') !== 'true');
      if(event.detail===0&&el.getAttribute('aria-expanded')==='true')$('#nav > a')?.focus();
      return;
    case 'copy-crew-post': return copyCrewPost();
    case 'copy-invite': return copyInvite();
    case 'contact-retry': return loadContacts();
    case 'contact-copy': return copyContact(el);
    case 'stages': return setStages(el.getAttribute('aria-expanded') !== 'true');
    case 'dismiss': return el.closest('.toast').remove();
    case 'close': if(!importing) closeDialog(); return;
    case 'shot-prev': return moveShot(-1);
    case 'shot-next': return moveShot(1);
    case 'trailer': return showTrailer();
    case 'music': return toggleMusic();
    case 'registration-pdf': {
      if (!mayFill()) return;
      const form=el.closest('#register-form');
      if (form && (!form.reportValidity()||!validCrewForm(form))) return;
      if(form&&!readRegistration(form).title){form.elements.titleZh.focus();notify('请至少填写一个片名。','error');return}
      const info=form?readRegistration(form):selectedProject();
      if(!paperMode())return await downloadRegistration(info,el);
      if(!form||!info.backupStage)return;
      const key=accountKey();
      info.purpose=info.backupStage==='registration'?'intent':'direct';
      if(isRound(info.backupStage)&&slots(info.backupStage,info.track).some(s=>s.kind==='form')){
        return openEntry(info,info.backupStage,{afterDownload(){
          if(form.isConnected&&paperMode()&&key===accountKey()){
            form.dataset.reference??=uid();
            showDialog(paperNext(info.backupStage,form.dataset.reference));
          }
        }});
      }
      form.inert=true;
      try{
        await downloadRegistration(info,el);
        if(form.isConnected&&paperMode()&&key===accountKey()){
          form.dataset.reference??=uid();
          showDialog(paperNext(info.backupStage,form.dataset.reference));
        }
      }finally{form.inert=false}
      return;
    }
    case 'draft-material': {
      const form=$('#register-form');
      if(!mayFill()||!form||!form.reportValidity()||!validCrewForm(form))return;
      const info=readRegistration(form),kind=el.dataset.template;
      if(!info.title){form.elements.titleZh.focus();return notify('请至少填写一个片名。','error')}
      if(!slots('regular',info.track).some(s=>s.kind===kind))return;
      if(form.dataset.id)info.id=form.dataset.id;
      const round=[info.backupStage,form.dataset.return,info.round].find(isRound)||'priority';
      if(kind==='form')openEntry(info,round);
      else openMaterial(info,round,kind);
      return;
    }
    case 'draft-registration': {
      const p=selectedProject();
      if(p&&stage&&validCrewForm(el.form))openEntry({...p,crew:readCrew(el.form)},stage.id);
      return;
    }
    case 'attach-registration':
    case 'write-material': {
      const slot=el.closest('.slot');
      if(!canParticipate()||!slot||!stage||!selectedProject())return;
      if(slot.dataset.slot==='form'&&(!await saveStageCrew(el.form)||!slot.isConnected))return;
      const p=selectedProject(),key=draftKey(),revision=p.revision;
      const attach=submissionBlock(p,stage.id)?undefined:(file,progress)=>{
        if(!slot.isConnected||draftKey()!==key||selectedProject()?.revision!==revision)
          throw new Error('作品资料已变化，请重新生成 PDF。');
        return handleFile(slot,file,progress);
      };
      if(slot.dataset.slot==='form')openEntry(p,stage.id,{attach});
      else openMaterial(p,stage.id,slot.dataset.slot,attach);
      return;
    }
    case 'discover': return $('#units').scrollIntoView({ behavior:matchMedia('(prefers-reduced-motion:reduce)').matches ? 'instant':'smooth' });
    case 'about-mode': return showDialog(aboutMode());
    case 'retry': return location.reload();
    case 'login':
    case 'admin-login':
      if(transfers.size) return notify('请先等待上传完成。','info');
      await flushProgress();
      return openAccount(signedIn,el.dataset.action==='admin-login'?'admin':'school');
    case 'profile': return to('#/profile');
    case 'room-hints': {
      const visible=el.closest('.workroom').classList.toggle('with-hints');
      el.setAttribute('aria-pressed',String(visible));
      $('span',el).textContent=visible?'隐藏入口':'显示入口';
      return;
    }
    case 'room-panel': {
      const panel=el.dataset.object;
      const section=panel==='wall'?'workspace':panel;
      return showDialog(profilePanel(section),'room-panel room-panel-'+section);
    }
    case 'room-lamp': {
      const dim=el.closest('.workroom').classList.toggle('dim-lamp');
      try{localStorage.setItem('101id-studio-lamp',dim?'off':'on')}catch{}
      el.setAttribute('aria-pressed',String(!dim));return;
    }
    case 'edit-profile': return showDialog(editProfileDialog(state.user));
    case 'change-password': return showDialog(passwordDialog());
    case 'import-guest': if(!state.cloud)return await previewImport();return;
    case 'confirm-import': {
      if(importing) return;
      importing=true;
      working(el);
      try {
        await flushProgress();
        const formOnly=importingOnlyForm();
        const message=await acceptImport(text=>{const node=$('#import-progress');if(node)node.textContent=text;});
        closeDialog();
        to(formOnly?'#/register':'#/works');
        report(message);
      } finally { importing=false; working(el,false); }
      return;
    }
    case 'pull-priority':
      if(transfers.size || $('#stage-form')?.dataset.busy) return notify('正在保存材料，请稍后再试。','info');
      return showDialog(pullDialog(selectedProject()));
    case 'reset-registration':
      return showDialog(`<div class="modal-content"><h2 id="dialog-title">放弃本次填写？</h2>
        <p>只清除这份表单的草稿，已提交的作品信息会保留。</p>
        <div class="actions">${button('继续填写','close','','secondary')}${button('清除草稿','reset-confirm')}</div></div>`);
    case 'reset-confirm':
      forgetRegistration($('#register-form').dataset.id);
      closeDialog(); render(false); return;
    case 'logout':
      if(state.cloud&&cloudBusy())return notify('请等待正在进行的投递。','info');
      if (transfers.size) return notify('请先等待上传完成或取消上传。','info');
      await flushProgress();
      await auth('logout',{});
      detachProgress(); closeDialog(); to('#/profile'); report('已退出登录。'); return;
    case 'password': {
      const field = el.previousElementSibling;
      const show = field.type === 'password';
      field.type = show ? 'text' : 'password';
      el.innerHTML = icon(show ? 'hide':'eye',19);
      el.setAttribute('aria-label',show ? '隐藏密码':'显示密码');
      field.focus(); return;
    }
    case 'restore-progress':case 'keep-progress':{
      const key=draftKey(),p=selectedProject(),s=stage;
      const panel=el.closest('[data-recovery]'),form=$('#stage-form');
      if(!p||!s||!form||form.dataset.busy||panel?.dataset.recovery!==p.id||transfers.size||cloudBusy())return;
      const restore=el.dataset.action==='restore-progress';
      form.dataset.busy='true';panel.inert=form.inert=true;working(el);
      try{
        await resolveDraft(p,s.id,restore);
        if(key===draftKey()){render(false);report(restore?'已恢复并保存草稿，请核对后再提交。':'已保留当前进度。')}
      }finally{delete form.dataset.busy;panel.inert=form.inert=false;working(el,false)}
      return;
    }
    case 'save-progress': return await persistStep(false,el);
    case 'cancel-upload': return transfers.get(transferKey(selectedProject(),stage,el.closest('.slot').dataset.slot))?.controller.abort();
    case 'receipt': return showDialog(receiptDialog(el.dataset.id));
    case 'save-receipt-pdf': return await downloadReceipt(el.dataset.id,undefined,el);
    case 'save-receipt': return await downloadReceipt(el.dataset.id);
    case 'withdraw':
    case 'confirm-withdraw': {
      const p = selectedProject();
      const file = p?.files.find(f => f.id === el.dataset.id);
      if (!file || transfers.size || $('#stage-form')?.dataset.busy) {
        return notify('材料正在更新，请稍后核对再试。','info');
      }
      if (el.dataset.action === 'withdraw') return showDialog(confirmWithdrawal(file));
      working(el);
      try {
        const purged = await removeDraft(p,file.id);
        invalidateConfirmation(p,file.stage);
        closeDialog();
        render(false);
        report(purged ? '已撤下草稿，请核对当前材料。' : state.cloud?'已从作品中撤下草稿。云盘仍保留文件，请在个人素材目录核对。':'已撤下草稿。文件正被占用，服务重启时将重试清理。');
      } finally { working(el,false); }
      return;
    }
    case 'filter': return applyFilter(el,true);
    case 'preview': {
      const resource = RESOURCES[Number(el.dataset.index)];
      return showDialog(previewResource(resource),resource.theme === 'guide' ? '' : 'resource-dialog');
    }
  } } catch (error) { showError(error); }
});
document.addEventListener('keydown', event => {
  albumKeys(event);
  if(event.defaultPrevented||getDialog().open)return;
  if(['ArrowDown','ArrowUp'].includes(event.key)&&event.target.closest?.('.process-nav')){
    event.preventDefault();
    setStages(true);
    const items=$$('#stage-menu a'),at=items.indexOf(event.target);
    const delta=event.key==='ArrowDown'?1:-1;
    const next=at<0?(delta>0?0:items.length-1):(at+delta+items.length)%items.length;
    items[next]?.focus();
    return;
  }
  if (event.key === 'Escape' && !getDialog().open) {
    if ($('#stage-menu')?.hidden===false) { setStages(false); $('.stage-toggle').focus(); }
    else if($('#header').classList.contains('expanded')){setMenu(false);$('.menu-toggle').focus()}
  }
});
document.addEventListener('focusin', e => {
  if (!e.target.closest('.process-nav')) setStages(false);
  if (!e.target.closest('.nav-wrap')&&$('#header').classList.contains('expanded')) setMenu(false);
});
getDialog().addEventListener('cancel',e=>{if(importing)e.preventDefault();});
getDialog().addEventListener('close', () => { if (!getDialog().open) { getDialog().replaceChildren(); forgetImport(); } });
getDialog().addEventListener('click', e => {
  if (e.target !== getDialog() || importing) return;
  const box = getDialog().getBoundingClientRect();
  if (e.clientX < box.left || e.clientX > box.right || e.clientY < box.top || e.clientY > box.bottom) closeDialog();
});
window.addEventListener('scroll',syncHeader,{ passive:true });
window.addEventListener('hashchange',() => {if(state.cloud&&state.pending)return;flushProgress().catch(showError); render();});
window.addEventListener('pagehide',()=>{flushProgress().catch(()=>{});});
document.addEventListener('visibilitychange',()=>{if(document.hidden)flushProgress().catch(()=>{});else updateTransfers();});
window.addEventListener('focus',updateTransfers);
watchWindows();
window.addEventListener('resize',layoutHeader);
if ('scrollRestoration' in history) history.scrollRestoration = 'manual';
async function start() {
  if(state.cloud&&window.top!==window.self&&callback(location.hash))return;
  const initial = initialize();
  if(state.cloud&&state.pending&&location.hash&&location.hash!=='#/'){
    renderHeader('');$('#main').innerHTML='<div class="ms-loading" role="status"><div class="ms-loading-inner"><h1>正在连接学校账号</h1><progress class="ms-meter" aria-label="正在验证校内身份"></progress></div></div>';
  }
  if (!location.hash || location.hash === '#/') render();
  await initial;
  restoreProgress();
  if (route === 'home' && !state.available) { renderHeader(route); renderFooter(); }
  else render();
  cloudResume(render);
}
setupLanguage();
setupInfo();
setupEditors();
start();
