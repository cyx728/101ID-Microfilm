import { $, $$, icon, link, button, showDialog, closeDialog, getDialog, notify, working } from './ui.mjs';
import { state, initialize, selectedProject, chooseProject, saveProject, saveStage, uploadFile, removeDraft, clearDemo, auth, demoFallback, RequestError } from './data.mjs';
import { renderHeader, renderFooter, syncHeader, setMenu, setStages, aboutMode, connectionLost } from './shell.mjs';
import { home, initHome, moveShot, showTrailer } from './home.mjs';
import { RESOURCES, currentStage, stageById, stagePath, siteName } from './content.mjs';
import { slots, currentFiles, TRACKS, isRound } from './rules.mjs';
import { openAccount, showProfile } from './account.mjs';
import { registration, downloads, stagePage, worksPage, trackInfo, genreChoices, previewResource, receiptDialog, downloadReceipt, slotContent, confirmWithdrawal } from './pages.mjs';

let route, params, stage, cleanupHome;
const drafts = new Map();
const transfers = new Map();
const draftKey = (p = selectedProject(), s = stage) => p && s ? [p.id, s.id].join('/') : '';
const transferKey = (p, s, kind) => draftKey(p, s) + '/' + kind;
function to(path) {
  if (location.hash === path) render();
  else location.hash = path;
}
function render(reset = true) {
  cleanupHome?.();
  const [path, query] = location.hash.replace(/^#\/?/, '').split('?');
  const [key, segment] = path.split('/');
  params = new URLSearchParams(query);
  route = key || 'home';
  stage = route === 'stage' ? stageById(segment || currentStage()) : null;
  const titles = { home:'下一帧', register:'参赛报名', stage:stage?.title, downloads:'下载中心', works:'我的作品' };
  document.title = (titles[route] || '下一帧') + ' · ' + siteName;
  document.documentElement.classList.toggle('home-route', route === 'home');
  if (reset) {
    window.scrollTo({ top:0, behavior:'instant' });
    closeDialog();
  }
  const main = $('#main');
  switch (route) {
    case 'home': main.innerHTML = home(); cleanupHome = initHome(); break;
    case 'register': main.innerHTML = registration(params); break;
    case 'downloads':
      main.innerHTML = downloads();
      if (params.get('type') === 'guides') applyFilter($('[data-filter="创作参考"]'));
      break;
    case 'works': main.innerHTML = worksPage(); break;
    case 'stage':
      if (!stage) { to(stagePath(currentStage())); return; }
      main.innerHTML = stagePage(stage, drafts.get(draftKey()));
      updateTransfers();
      break;
    default: main.innerHTML = `<div class="wrap home-inset"><h1>没有找到这一页</h1>${link('返回首页','#/')}</div>`;
  }
  renderHeader(route);
  renderFooter();
  if (reset) {
    main.focus({ preventScroll:true });
    window.scrollTo({ top:0, behavior:'instant' });
  }
}
function applyFilter(el) {
  $$('.filter').forEach(btn => btn.setAttribute('aria-pressed',String(btn === el)));
  $$('.resource-card').forEach(card => { card.hidden = el.dataset.filter !== '全部' && el.dataset.filter !== card.dataset.category; });
  $('#resource-count').textContent = '共 ' + $$('.resource-card:not([hidden])').length + ' 项资源';
}
function signedIn() {
  if (route === 'register') {
    const leader = $('#register-form').elements.leader;
    if (!leader.value.trim()) leader.value = state.user.name;
    renderHeader(route);
    renderFooter();
  } else render(false);
}
function showError(error) {
  if (error instanceof RequestError && !state.isDemo && error.status === 401) {
    state.user = null;
    state.projects = [];
    drafts.clear();
    render(false);
    openAccount(signedIn);
  }
  if (error instanceof RequestError && !state.isDemo && error.status === 0) {
    connectionLost();
  }
  notify(error.message || '操作未完成，请稍后重试。','error',state.isDemo);
}
function report(message) { notify(message,'good',state.isDemo); }
function readStep(form) {
  const data = new FormData(form);
  return { checked:data.getAll('checked'), note:data.get('note') || '', answer:data.get('answer') || '', confirmed:data.has('confirmed') };
}
function rememberStep(form) {
  if (!selectedProject() || !stage || !form?.isConnected) return;
  const local = readStep(form);
  drafts.set(draftKey(), local);
  $('#check-count').textContent = String(local.checked.length);
  $('#save-hint').textContent = '有未保存的修改';
}
async function persistStep(submit, control) {
  const form = $('#stage-form');
  const project = selectedProject();
  if (!form || !project || !stage || form.dataset.busy) return;
  const s = stage;
  const key = draftKey();
  if (submit && [...transfers.keys()].some(k => k.startsWith(key + '/'))) return notify('请等待文件上传完成。','info',state.isDemo);
  const data = { ...readStep(form), fileIds:currentFiles(project,s.id).map(f => f.id) };
  form.dataset.busy = 'true';
  working(control);
  try {
    const result = await saveStage(project,s.id,data,submit);
    drafts.delete(key);
    if (draftKey() === key) {
      render(false);
      if (submit) showDialog(receiptDialog(result.id));
    }
    report(submit ? (isRound(s.id) ? '作品提交完成。' : '阶段记录提交完成。') : '任务进度已保存。');
  } catch (e) { showError(e); }
  finally { working(control,false); delete form.dataset.busy; }
}
function updateTransfers() {
  const p = selectedProject();
  if (!stage || !p || !$('#stage-form')) return;
  let uploading = false;
  $$('.slot').forEach(slot => {
    const entry = transfers.get(transferKey(p,stage,slot.dataset.slot));
    $('.transfer',slot).hidden = !entry;
    $('.drop-zone',slot).hidden = !!entry;
    if (entry) {
      uploading = true;
      $('progress',slot).value = entry.percent;
      $('.transfer span',slot).textContent = entry.percent + '%';
    }
  });
  const submit = $('#stage-form button[type=submit]');
  if (submit && !$('#stage-form').dataset.busy) submit.disabled = uploading;
}
function invalidateConfirmation(p, fileStage) {
  for (const round of ['priority','regular']) {
    if (fileStage !== round && fileStage !== 'prepare') continue;
    const key = draftKey(p,stageById(round));
    const cached = drafts.get(key);
    if (cached) cached.confirmed = false;
    const field = $('#stage-form [name="confirmed"]');
    if (field && draftKey() === key) field.checked = false;
  }
}
async function handleFile(slot, file) {
  const p = selectedProject();
  const s = stage;
  if (!p || !s || !file) return;
  const kind = slot.dataset.slot;
  const key = transferKey(p,s,kind);
  if (transfers.has(key)) return;
  const entry = { percent:0, controller:new AbortController() };
  transfers.set(key,entry);
  updateTransfers();
  try {
    const fileRecord = await uploadFile(p, s.id, kind, file, value => {
      entry.percent = value;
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
    report('文件已添加，请核对后提交本阶段材料。');
  } catch (error) {
    const input = $('input',slot);
    if (input) input.value = '';
    showError(error);
  } finally {
    transfers.delete(key);
    updateTransfers();
  }
}
async function example() {
  if (!state.isDemo) return;
  await saveProject({ title:'放学后的十分钟', track:'main', genre:'剧情片', leader:'示例导演', team:'光影小组', round:'priority',
    purpose:'direct', description:'放学铃声响起，一台相机在校园里开始了一次接力。', contact:'', members:'' });
  render(false);
  report('已创建示例作品。');
}
document.addEventListener('submit', async e => {
  if (e.defaultPrevented) return;
  const form = e.target;
  if (form.id === 'stage-form') {
    e.preventDefault();
    await persistStep(true,e.submitter);
  }
  if (form.id !== 'register-form') return;
  e.preventDefault();
  if (form.dataset.busy) return;
  if (!state.isDemo && !state.user) {
    openAccount(signedIn);
    notify('请先登录。登录后核对表单，再点击提交。','info');
    return;
  }
  const control = $('#register-submit');
  const details = Object.fromEntries([...new FormData(form)].map(([k, v]) => [k,v.trim()]));
  if (!details.purpose) details.purpose = 'direct';
  if (details.track === 'showcase') details.round = 'undecided';
  const existing = state.projects.find(p => p.id === form.dataset.id);
  if (existing) details.revision = existing.revision;
  form.dataset.busy = 'true';
  working(control);
  try {
    await saveProject(details,existing?.id);
    to(form.dataset.return ? stagePath(form.dataset.return) : '#/works');
    report(existing ? '作品信息已更新。' : details.purpose === 'intent' ? '意向报名已提交，接下来可以准备作品。' : '作品已创建，可前往对应阶段投稿。');
  } catch (error) { showError(error); }
  finally { working(control,false); delete form.dataset.busy; }
});
document.addEventListener('input', e => {
  const form = e.target.closest('#stage-form');
  if (form && e.target.type !== 'file') rememberStep(form);
});
document.addEventListener('change', e => {
  const el = e.target;
  const form = el.form;
  if (el.matches('[data-select-project]')) {
    chooseProject(el.value);
    render(false);
  } else if (form?.id === 'register-form' && el.name === 'track') {
    const track = el.value;
    $('#track-info').innerHTML = trackInfo(track);
    $('#track-text').textContent = TRACKS[track].text;
    form.elements.genre.innerHTML = genreChoices(track);
    $('#round-field').hidden = track === 'showcase';
  } else if (form?.id === 'register-form' && el.name === 'purpose' && !form.dataset.id) {
    $('#register-submit').innerHTML = (el.checked ? '提交意向报名' : '创建作品') + ' ' + icon('right',17);
  } else if (el.matches('[data-kind]')) {
    handleFile(el.closest('.slot'),el.files[0]);
  }
});
for (const type of ['dragover','dragleave','drop']) {
  document.addEventListener(type,e => {
    if (type !== 'dragleave' && e.dataTransfer?.types?.includes('Files')) e.preventDefault();
    const zone = e.target.closest('.drop-zone:not(.locked)');
    if (!zone) return;
    e.preventDefault();
    zone.classList.toggle('drag-over', type === 'dragover');
    if (type === 'drop') {
      if (e.dataTransfer.files.length !== 1) return notify('每次请放入一份材料。','error',state.isDemo);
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
  try { switch (el.dataset.action) {
    case 'menu': return setMenu(el.getAttribute('aria-expanded') !== 'true');
    case 'stages': return setStages(el.getAttribute('aria-expanded') !== 'true');
    case 'dismiss': return el.closest('.toast').remove();
    case 'close': return closeDialog();
    case 'shot-prev': return moveShot(-1);
    case 'shot-next': return moveShot(1);
    case 'trailer': return showTrailer();
    case 'discover': return $('#units').scrollIntoView({ behavior:matchMedia('(prefers-reduced-motion:reduce)').matches ? 'instant':'smooth' });
    case 'about-mode': return showDialog(aboutMode());
    case 'retry': return location.reload();
    case 'login': return openAccount(signedIn);
    case 'profile': return showProfile();
    case 'logout':
      if (transfers.size) return notify('请先等待上传完成或取消上传。','info');
      await auth('logout',{});
      drafts.clear(); closeDialog(); render(false); report('已退出登录。'); return;
    case 'clear-demo':
      return showDialog(`<div class="modal-content"><h2 id="dialog-title">清空本标签页的体验记录？</h2>
        <p>将清除当前标签页里的模拟账号、作品和回执，正式记录不会受到影响。</p>
        <div class="actions">${button('取消','close','','secondary')}${button('确认清空','clear-confirm')}</div></div>`);
    case 'clear-confirm':
      clearDemo(); drafts.clear(); closeDialog(); render(false); report('已清空体验记录。'); return;
    case 'simulate':
      if (transfers.size) return notify('请等待正在上传的文件完成或取消上传。','info');
      demoFallback(); drafts.clear(); closeDialog(); render(false); report('已切换到模拟模式。'); return;
    case 'example': return await example();
    case 'password': {
      const field = el.previousElementSibling;
      const show = field.type === 'password';
      field.type = show ? 'text' : 'password';
      el.innerHTML = icon(show ? 'hide':'eye',19);
      el.setAttribute('aria-label',show ? '隐藏密码':'显示密码');
      field.focus(); return;
    }
    case 'save-progress': return await persistStep(false,el);
    case 'cancel-upload': return transfers.get(transferKey(selectedProject(),stage,el.closest('.slot').dataset.slot))?.controller.abort();
    case 'receipt': return showDialog(receiptDialog(el.dataset.id));
    case 'save-receipt': return downloadReceipt(el.dataset.id);
    case 'withdraw':
    case 'confirm-withdraw': {
      const p = selectedProject();
      const file = p?.files.find(f => f.id === el.dataset.id);
      if (!file || transfers.size || $('#stage-form')?.dataset.busy) {
        return notify('材料正在更新，请稍后核对再试。','info',state.isDemo);
      }
      if (el.dataset.action === 'withdraw') return showDialog(confirmWithdrawal(file));
      working(el);
      try {
        const purged = await removeDraft(p,file.id);
        invalidateConfirmation(p,file.stage);
        closeDialog();
        render(false);
        report(purged ? '已撤下草稿，请核对当前材料。' : '已撤下草稿。文件正被占用，服务重启时将重试清理。');
      } finally { working(el,false); }
      return;
    }
    case 'filter': return applyFilter(el);
    case 'preview': {
      const resource = RESOURCES[Number(el.dataset.index)];
      return showDialog(previewResource(resource),resource.theme === 'guide' ? '' : 'resource-dialog');
    }
  } } catch (error) { showError(error); }
});
document.addEventListener('keydown', event => {
  if (event.key === 'Escape' && !getDialog().open) {
    if (!$('#stage-menu').hidden) { setStages(false); $('.stage-toggle').focus(); }
    else setMenu(false);
  }
});
document.addEventListener('focusin', e => {
  if (!e.target.closest('.process-nav')) setStages(false);
});
getDialog().addEventListener('close', () => { if (!getDialog().open) getDialog().replaceChildren(); });
getDialog().addEventListener('click', e => {
  if (e.target !== getDialog()) return;
  const box = getDialog().getBoundingClientRect();
  if (e.clientX < box.left || e.clientX > box.right || e.clientY < box.top || e.clientY > box.bottom) closeDialog();
});
window.addEventListener('scroll',syncHeader,{ passive:true });
window.addEventListener('hashchange',() => render());
window.addEventListener('resize',() => { if (window.innerWidth > 830 && $('#header').classList.contains('expanded')) setMenu(false); });
if ('scrollRestoration' in history) history.scrollRestoration = 'manual';
async function start() {
  const initial = initialize();
  if (!location.hash || location.hash === '#/') render();
  await initial;
  if (route === 'home') { renderHeader(route); renderFooter(); }
  else render();
}
start();
