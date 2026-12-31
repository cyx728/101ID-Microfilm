import { infoTip } from './info.mjs';
import { crewEditor } from './crew-form.mjs';
import { creditsSection, bindingPanel } from './crew-works.mjs';
import {filmName,languageFields,submissionBlock,pendingStages} from './rules.mjs';
import {rich} from './markdown.mjs';
import {editor} from './editor.mjs';
import { esc, icon, link, button, input, option, fmtSize, fmtTime, downloadBlob } from './ui.mjs';
import {records, statusOf, sent as delivered, stageLabel, cloudReceipt, formLink, formCode} from './envelope.mjs';
import { downloadReceiptPdf } from './receipt-download.mjs';
import { receiptRecord } from './receipt.mjs';
import { receiptCopy, receiptFields as F, beijingTime } from './receipt-copy.mjs';
import { translate } from './i18n.mjs';
import { receiptStill, STILLS } from './alpaca.mjs';
import { rewardPanel } from './album.mjs';
import { state, selectedProject, downloadUrl, canParticipate, paperMode, mayFill, accountKey } from './data.mjs';
import { read } from './browser.mjs';
import { TRACKS, ROUNDS, ATTENDANCE, FILES, isRound, slots, has, currentFiles, formWarning } from './rules.mjs';
import { STAGES, RESOURCES, DOCUMENTS, calendarUrl, resourceUrl, resourceName, stageById, stagePath, currentStage, projectProgress } from './content.mjs';
import { pageHeading, modeNote, visitorPanel } from './shell.mjs';
import { registrationDraft, recoverable, crewDraft } from './progress.mjs';

const trackChoice = (track, p) => `<div class="track-choices">
  ${Object.entries(TRACKS).map(([id,t],i) => `<label class="track-choice">
    <input name="track" type="radio" value="${id}" ${track === id ? 'checked' : ''} ${p && (p.files.length || p.receipts.length) && track !== id ? 'disabled' : ''}>
    <span class="pick-indicator">${icon('check',13)}</span><span class="track-count">0${i + 1}</span><strong>${t.title}</strong><small>${i === 2 ? '非竞赛展映' : i ? '人机协同创作' : '非 AI 主导'}</small></label>`).join('')}
  </div>`;
export const genreChoices = (track, selected) => TRACKS[track].genres.map(g => option(g,g,selected)).join('');
const wordLink = (kind,label) => `<a class="text-link" href="${resourceUrl(DOCUMENTS[kind])}" download="${resourceName(DOCUMENTS[kind])}">${icon('download',15)} ${label}</a>`;
export function trackInfo(track) {
  return `<h3>${TRACKS[track].title}${infoTip(TRACKS[track].text)}</h3>
    <div class="mini-label">${track === 'showcase' ? '展映材料' : '投稿材料'}</div>
    <ul class="requirements">${slots('regular', track).map(s => `<li>${icon('check',16)}${FILES[s.kind].label}${s.required?'':'（选交）'}</li>`).join('')}</ul>
    ${track !== 'showcase' ? '<p class="subtle">MP4 / MOV – 1080p 及以上 – 16:9</p>' : '<p class="subtle">展映作品按组委会通知安排。</p>'}
    <div class="actions guide-link">${wordLink('rules','下载赛事说明')}${track==='showcase'?'':wordLink('form','下载作品登记表')}</div>
    ${mayFill()&&track!=='showcase'?`<details class="registration-templates">
      <summary>在线填写投稿材料</summary>
      <p class="help">使用本页资料生成 PDF。下载后请在投稿时添加所需文件。</p>
      ${slots('regular',track).filter(s=>DOCUMENTS[s.kind]).map(({kind})=>`<button type="button" class="text-link" data-action="draft-material" data-template="${kind}">${icon('edit',15)} ${FILES[kind].label}</button>`).join('')}
    </details>`:''}`;
}
function trackGuide(pick) {
  const entries=Object.keys(TRACKS);
  if (entries.includes(pick)) entries.unshift(...entries.splice(entries.indexOf(pick),1));
  return `<div class="public-tracks">${entries.map(id=>`<article class="panel task-panel">${trackInfo(id)}</article>`).join('')}</div>`;
}
export function paperNext(stage,id){
  if(!paperMode()||!Object.hasOwn(stageLabel,stage))return '';
  const block=submissionBlock(null,stage);
  if(block)return `<div class="modal-content"><h2 id="dialog-title">已下载报名表</h2><p>${block}</p>
    <p>连接学校 OneDrive 后可核对本片的任务回执。</p>${button('完成','close','check')}</div>`;
  const record={id,stage};
  return `<div class="modal-content"><h2 id="dialog-title">还需在校内表单提交</h2>
    <p>本次选择「${stageLabel[stage]}」。请在学校表单上传刚下载的报名表 PDF 及所需材料，核对识别码后提交。</p>
    <p class="help">下方仅为补交识别码，不代表组委会已收到材料。</p>
    <code class="ms-code">${formCode(record)}</code>
    <div class="actions"><a class="btn primary" href="${esc(formLink(record))}" target="_blank" rel="noopener noreferrer">前往校内补交 ${icon('upRight',16)}</a>
    ${button('返回填写','close','','secondary')}</div></div>`;
}
function publicRegistration(params) {
  return `${pageHeading('报名须知','可以个人创作，也可组队参加，建议每组不超过 8 人。选择参赛单元，提前准备对应材料。','register-head')}
    <div class="wrap page-body">${modeNote()}${visitorPanel()}
      <section class="guide-section"><div class="subheading"><h2>各单元投稿材料</h2>
        <a href="#/downloads?type=guides" class="text-link">创作参考 ${icon('right',16)}</a></div>
        ${trackGuide(params.get('track'))}</section>
      <section class="panel task-panel"><h2>两轮投稿安排</h2>
        <p class="task-intro">意向报名自愿填写。每部作品先提交任务 1 和任务 2，顺序不限。优先轮截至 3 月 29 日，标准轮为 3 月 30 日至 5 月 21 日，均按北京时间计算。可只参加标准轮，也可在标准轮沿用首轮材料。</p>
        <div class="actions">${link('首轮要求','#/stage/priority','secondary small')}${link('第二轮要求','#/stage/regular','secondary small')}</div>
      </section></div>`;
}
export function registration(params) {
  if (!mayFill()) return publicRegistration(params);
  const paper=paperMode();
  const p = state.projects.find(item => params.get('edit') === item.id);
  const stored = registrationDraft(p?.id);
  const draft = !p || stored?.revision===p.revision ? stored : null;
  const info = draft || p;
  const title=languageFields(info),synopsis=languageFields(info,'description');
  const useLink = !p && draft?.entry!==location.hash;
  const track = p && (p.files.length || p.receipts.length) ? p.track
    : useLink && has(TRACKS,params.get('track')) ? params.get('track') : has(TRACKS,info?.track)?info.track:'main';
  const to = stageById(params.get('to'));
  const purpose = useLink && params.get('mode')==='direct' ? 'direct' : info?.purpose || 'intent';
  const round = useLink && isRound(to?.id) ? to.id : info?.round || 'undecided';
  const header = paper?'校内填表':p ? '编辑作品信息' : purpose === 'direct' ? '创建投稿作品' : '参赛报名';
  const template=params.get('template');
  return `${pageHeading(header, '可个人参加或组队创作，建议每组不超过 8 人。在线填写后可直接下载 PDF。','register-head')}
  <div class="wrap page-body">${modeNote()}
    ${paper?`<div class="ms-capacity"><strong>学校身份已验证 – 填表模式</strong>
      <p>草稿只存本标签页。填好后下载 PDF，再到学校 Microsoft Forms 上传。以微软表单提交成功为准。</p>
      <div class="actions">${button('连接 OneDrive 完整参赛','ms-login','','secondary small')}${button('退出填表模式','ms-paper-exit','','ghost small')}</div></div>`:''}
    <div class="registration-grid">
      <form id="register-form" class="panel register-form" data-id="${esc(p?.id)}" data-return="${to?.id || ''}" autocomplete="off">
        <div class="form-block">
          <div class="subheading"><h2>选择参与单元${infoTip(TRACKS[track].text,'track-text')}</h2><small><b>*</b> 为必填项</small></div>
          <div class="draft-row"><small id="register-saving">${draft?'已恢复上次填写的草稿':'填写时自动保存草稿，提交后生效'}</small><button type="button" data-action="reset-registration" class="text-link">${p?'还原资料':'清空草稿'}</button></div>
          ${trackChoice(track,p)}
          ${p && (p.files.length || p.receipts.length) ? '<p class="help">已有材料或回执，参与单元已锁定。</p>' : ''}
        </div>
        <div class="form-block">
          <h2>作品信息</h2>
          <div class="stack-form">
            <fieldset class="name-fields"><legend>作品名称 <b>*</b></legend>
              <p class="help">中文、英文至少填写一种，也可以同时填写。可使用暂定片名。</p>
              <div class="two-fields">
                ${input({name:'titleZh',label:'中文片名',value:title.zh,placeholder:'填写中文片名',extra:'lang="zh-CN"'})}
                ${input({name:'titleEn',label:'英文片名',value:title.en,placeholder:'填写英文片名',extra:'lang="en"'})}
              </div>
            </fieldset>
            <div class="two-fields">
              <label class="field"><span>作品类型 <b>*</b></span><select name="genre" required>${genreChoices(track,info?.genre)}</select></label>
              <label class="field" id="round-field" ${track === 'showcase' ? 'hidden' : ''}><span>计划提交轮次</span><select name="round">
                ${Object.entries(ROUNDS).map(([id,name]) => option(id,name,round)).join('')}</select></label>
            </div>
            <fieldset class="name-fields synopsis"><legend>故事简介${infoTip('选填。可以只写一种语言，或同时提交中英文简介。')}</legend>
              ${editor('descriptionZh','中文简介',synopsis.zh,'介绍你的选题、人物或创作想法…',1600,4)}
              ${editor('descriptionEn','英文简介',synopsis.en,'Describe your story, characters or creative idea…',1600,4)}
            </fieldset>
          </div>
        </div>
        <div class="form-block">
          <h2>主创信息</h2>
          <div class="stack-form">
            <div class="two-fields">
              ${input({ name:'leader', label:'负责人姓名', required:true, value:info?.leader ?? (state.user?.name||state.paper?.name), placeholder:'个人创作请填本人姓名', max:60 })}
              ${input({ name:'team', label:'团队名称', value:info?.team, placeholder:'个人参赛可留空', max:90 })}
            </div>
            ${input({ name:'contact', label:'联系方式', value:info?.contact, placeholder:'便于组委会联系的邮箱或手机号（选填）', max:160 })}
            ${crewEditor(draft?.crew??crewDraft(p)??p?.crew,paper,state.cloud)}
          </div>
        </div>
        <div class="form-block register-tail">
          ${['form','outline','process'].includes(template)?`<div class="template-shortcut"${slots('regular',track).some(s=>s.kind===template)?'':' hidden'}>
            <p class="help">填好上方资料后，可继续填写这份材料并下载 PDF。</p>
            <button type="button" class="btn secondary small" data-action="draft-material" data-template="${template}">${icon('edit',16)}${FILES[template].label}</button>
          </div>`:''}
          ${paper?`<label class="field"><span>本次补交进程</span><select name="backupStage">
            ${Object.entries(stageLabel).map(([key,label])=>option(key,label,info?.backupStage||'registration')).join('')}</select></label>
            <p class="help">意向报名只需上传 PDF。投稿请附相应进程的材料。单次最多 5 份文件，每份不超过 1 GB。</p>
            <div class="form-actions">${button('下载报名表 PDF 并查看补交入口','registration-pdf','download')}</div>`:`
          ${p?.purpose === 'intent' ? '<input type="hidden" name="purpose" value="intent">' : `<label class="choice-line"><input type="checkbox" name="purpose" value="intent" ${purpose === 'intent' ? 'checked' : ''}><span>同时提交意向报名</span></label>
            <p class="help">取消勾选可直接创建作品。同一作品不得跨单元重复投稿。</p>`}
          ${state.cloud?'<p class="ms-hint">保存后可在个人 OneDrive 继续编辑。提交意向报名会将这一版报名资料和各阶段已勾选的任务数量交给组委会。修改已报名的作品时会保留旧版记录。</p>':''}
          <p class="help">PDF 包含本页填写的资料。下载不会提交报名，正式投稿请在对应轮次完成。</p>
          <div class="form-actions">
            ${button('下载报名表 PDF','registration-pdf','download','secondary')}
            <button id="register-submit" type="submit" class="btn primary">${p ? '保存修改' : purpose === 'intent' ? '提交意向报名' : '创建作品'} ${icon('right',17)}</button>
          </div>`}
        </div>
      </form>
      <aside class="registration-side">
        <div class="panel track-summary">
          <img src="./assets/alpaca/script.webp" alt="羊驼在书桌前构思剧本">
          <div class="track-info" id="track-info">${trackInfo(track)}</div>
        </div>
        <div class="panel dates-panel">
          <h3>${icon('calendar',19)} 提交日期${infoTip('任务 1 和任务 2 可按任意顺序提交。两项提交后，按各轮开放时间投稿。')}</h3>
          ${STAGES.slice(2,4).map(s => `<a href="${stagePath(s.id)}"><div><span>${s.short}</span><strong>${s.compact}</strong></div>${icon('next',15)}</a>`).join('')}
          <a class="text-link calendar-link" download="微电影节启幕与投稿日历.ics" href="${calendarUrl}">${icon('calendar',16)} 下载投稿日历 ${icon('download',16)}</a>
        </div>
      </aside>
    </div>
  </div>`;
}

export function downloads() {
  const filters = ['全部',...new Set(RESOURCES.map(r => r.category))];
  const filterIds = {'全部':'','电影节':'festival','学校标识':'school','创作参考':'guides'};
  return `${pageHeading('下载中心', '下载电影节主视觉、金荷奖标志、赛事说明、作品登记表和两份创作参考稿。','resource-head')}
    <div class="wrap page-body downloads">
      <div class="filter-row"><div class="filter-tabs" aria-label="资源分类">
        ${filters.map((f,i) => `<button type="button" class="filter" aria-pressed="${!i}" data-action="filter" data-filter="${f}" data-type="${filterIds[f]}">${f}</button>`).join('')}
        </div><span class="help" id="resource-count" aria-live="polite">共 ${RESOURCES.length} 项资源</span>
      </div>
      <a class="text-link calendar-link" download="微电影节启幕与投稿日历.ics" href="${calendarUrl}">${icon('calendar',17)} 下载启幕与投稿日历 (.ics) ${icon('download',16)}</a>
      <div class="resources-grid">
        ${RESOURCES.map((r,i) => r.form ? `<article class="panel resource-card" data-category="${r.category}">
          <a class="preview guide web-form-cover" href="#/register" aria-label="在线填写参赛报名表">
            <span class="guide-cover">${icon('edit',24)}<strong>参赛报名表</strong><small>在线填写 – PDF 导出</small></span>
            <span class="round">${icon('right',18)}</span>
          </a>
          <div class="resource-meta"><div><h2>参赛报名表</h2><p>在线填写 – 下载 PDF</p></div>
            <a class="round" href="#/register" aria-label="前往报名页">${icon('right',19)}</a></div>
        </article>` : `<article class="panel resource-card" data-category="${r.category}">
          <button type="button" class="preview ${r.theme}" aria-label="预览${r.name}" data-action="preview" data-index="${i}">
            ${r.theme === 'guide' ? `<span class="guide-cover">${icon('file',24)}<strong>${r.subject}</strong><small>${r.cover}</small></span>`
              : `<img alt="${r.name}" src="./assets/${r.preview || 'resources/' + r.path}" ${i > 2 ? 'loading="lazy"' : ''}>`}
            <span class="round">${icon('eye',18)}</span>
          </button>
          <div class="resource-meta"><div><h2>${r.name}</h2>
            <p>${r.path.split('.').pop().toUpperCase()} / ${r.size} / ${r.weight}</p></div>
            <a href="${resourceUrl(r)}" class="round" aria-label="下载${r.name}" title="下载${r.name}" download="${resourceName(r)}">${icon('download',19)}</a>
          </div>
        </article>`).join('')}
      </div>
    </div>`;
}
export function previewResource(resource) {
  if (resource.theme === 'guide') {
    const kind=Object.keys(DOCUMENTS).find(key=>DOCUMENTS[key].path===resource.path);
    const edit=kind&&kind!=='rules'&&state.available&&state.user?.kind!=='admin';
    return `<div class="modal-content"><h2 id="dialog-title">${resource.name}</h2>
      <p>${resource.summary}</p>
      <ul class="requirements">${resource.fields.map(item => `<li>${icon('check',16)}${item}</li>`).join('')}</ul>
      <div class="actions"><a href="${resourceUrl(resource)}" download="${resourceName(resource)}" class="btn primary">${icon('download',17)}下载 Word 文件</a>
        ${edit?link('前往在线填写',`#/register?track=${kind==='process'?'ai':'main'}&template=${kind}`,'secondary','edit'):''}</div></div>`;
  }
  return `<div class="preview-dialog-content"><div class="large-preview ${resource.theme}"><img src="./assets/resources/${resource.path}" alt="${resource.name}"></div>
    <div class="preview-info"><h2 id="dialog-title">${resource.name}</h2><a class="btn primary small" href="./assets/resources/${resource.path}" download="${resource.name}.${resource.path.split('.').pop()}">${icon('download',16)}下载</a></div></div>`;
}

export function projectSelector() {
  const p = selectedProject();
  if (!p) return '';
  return `<label class="project-selector">
    <span>当前作品</span>
    <select data-select-project aria-label="切换当前作品">${state.projects.map(item => option(item.id, filmName(item), p.id)).join('')}</select>
  </label>`;
}
export function timeline(stage, project) {
  const titles = ['启幕','报名','首轮','二轮','颁奖'];
  const compactDates = ['12.28','12 – 02','03.29','05.21','05 – 06'];
  return `<aside class="panel timeline"><h2>电影节时间线 <small class="mobile-year">2026 — 2027</small></h2>
    <nav aria-label="阶段时间线">${STAGES.map(s => {
      const sent = project?.receipts.some(r => r.stage === s.id && delivered(r));
      return `<a class="time-item ${sent ? 'sent' : ''}" href="${stagePath(s.id)}" aria-label="${s.title} ${s.date}${sent ? ' 已提交' : ''}" ${stage.id === s.id ? 'aria-current="step"' : ''}>
        <span class="time-dot">${sent ? icon('check',12) : ''}</span><span class="time-caption"><span>${s.short}</span>
        <time>${s.compact}</time></span><span class="mobile-time"><span data-en="${compactEn[s.id]}">${titles[s.index]}</span><time>${compactDates[s.index]}</time></span></a>`;
    }).join('')}</nav>
    ${canParticipate()?`<a class="text-link" href="#/works">查看我的作品 ${icon('right',16)}</a>`:`<a class="text-link" href="#/register">报名须知 ${icon('right',16)}</a>`}
  </aside>`;
}
const disabledFor = p => !p ? 'disabled' : '';
export function submissionNotice(p,id,block=submissionBlock(p,id)) {
  if(!block)return '';
  const pending=isRound(id)?pendingStages(p):[];
  const links=pending.map(key=>link(key==='launch'?'任务 1 – 创作计划':'任务 2 – 创作进度',
    stagePath(key)+'?project='+encodeURIComponent(p.id),'text-link','next')).join('');
  return `<div><strong>${block}</strong><p>仍可查看表单和保存草稿，暂不能上传或提交。</p></div>${links?`<div class="actions">${links}</div>`:''}`;
}
const usedByReceipt = (p,file) => p.receipts.some(r => r.fileIds.includes(file.id));
export function fileLine(file, project = null) {
  return `<span class="file-line">${icon(file.kind === 'film' ? 'film' : 'file',17)}<span translate="no">${esc(file.name)} <small>${fmtSize(file.size)}</small></span>
    ${state.cloud?`<button type="button" class="plain" data-action="ms-download" data-id="${esc(file.id)}" aria-label="下载${esc(file.name)}">${icon('download',18)}</button>`:`<a href="${downloadUrl(file.id)}" class="plain" title="下载此版本" aria-label="下载${esc(file.name)}" download>${icon('download',18)}</a>`}
    ${project && !usedByReceipt(project,file) ? `<button type="button" class="text-link withdraw" data-action="withdraw" data-id="${esc(file.id)}" aria-label="撤下草稿${esc(file.name)}">撤下</button>` : ''}</span>`;
}
export function confirmWithdrawal(file) {
  return `<div class="modal-content"><h2 id="dialog-title">撤下这份草稿？</h2>
    <p translate="no">${esc(file.name)} (${fmtSize(file.size)})</p>
    <p>确认后将从作品各阶段移除此草稿。${state.cloud?'云端文件会移至个人 OneDrive 回收站。':'此操作无法恢复。'}若有较早版本，页面会重新选用之前的文件。</p>
    <div class="actions">${button('取消','close','','secondary')}
      <button class="btn primary" type="button" data-action="confirm-withdraw" data-id="${esc(file.id)}">确认撤下</button></div></div>`;
}
export const outlineChoice=(p,stage,id)=>accountKey()+':outline:'+JSON.stringify([p.id,stage,id]);
export function slotContent(stage, p, s) {
  const locked=!p||!!submissionBlock(p,stage.id);
  const file = currentFiles(p, stage.id).find(f => f.kind === s.kind);
  const spec = FILES[s.kind];
  const warning = s.kind === 'form' && formWarning(p,file);
  const ref=stage.id==='regular' && p?.regularRefs?.[s.kind];
  const source=file && (ref && ref.fileId===file.id ? ref.receiptId?'已引用首轮回执':'共用首轮草稿'
    : file.stage!==stage.id?'引用准备阶段大纲':usedByReceipt(p,file)?'已记录版本':'草稿');
  return `<div class="slot-title"><strong>${s.kind==='form'?'作品登记表':spec.label}${s.required ? '<b> *</b>' : ' <small>选填</small>'}${s.kind === 'form' && p && !warning ? infoTip('在线填写并签名，或下载模板后上传已签名的 PDF。修改作品资料后请更新登记表。') : ''}</strong>
    <span>${spec.extensions.join(' / ').toUpperCase()} (≤ ${fmtSize(spec.max)})</span></div>
    ${file ? `<div class="file-ready">${fileLine(file,p)}
      <small>${source} – ${fmtTime(file.createdAt)}</small></div>` : ''}
    ${file&&s.kind==='outline'&&isRound(stage.id)?`<label class="choice-line outline-choice">
      <input type="checkbox" name="includeOutline" value="${esc(file.id)}" ${read(outlineChoice(p,stage.id,file.id),file.stage!=='prepare'||!!ref||p.track==='main',true)?'checked':''}>
      <span>本轮随片提交这份大纲</span></label>`:''}
    ${s.kind === 'form' ? `<div class="form-slot">
      ${warning ? `<p class="demo-warning">${warning}</p>` : p ? '' : '<p class="help">请先在报名页填写作品资料。</p>'}
      <div class="actions">
        <button class="btn secondary small" type="button" data-action="attach-registration" ${locked?'disabled':''} ${p&&locked?'hidden':''}>${icon('file',16)} ${file?'重新填写登记表':'填写作品登记表'}</button>
        ${p?`<button class="btn secondary small" type="button" data-action="draft-registration" ${locked?'':'hidden'}>${icon('edit',16)} 填写并下载登记表</button>`:''}
        <label class="btn secondary small signed-entry"><input class="sr-only" type="file" data-kind="form" name="form" accept=".pdf,application/pdf" ${locked?'disabled':''}>${icon('upload',16)}上传签名版 PDF</label>
        ${wordLink('form','下载 Word 模板')}
        ${p ? `<a class="text-link" href="#/register?edit=${esc(p.id)}&to=${stage.id}">修改报名资料 ${icon('next',14)}</a>` : ''}
      </div>
    </div>` : `${s.kind==='outline'||s.kind==='process'?`<div class="actions material-tools">
      <button class="btn secondary small" type="button" data-action="write-material" ${disabledFor(p)}>${icon('edit',16)} ${s.kind==='outline'?'填写作品大纲':'填写 AI 创作过程说明'}</button>
      ${wordLink(s.kind,'下载 Word 参考稿')}
    </div>`:''}<label class="drop-zone ${file ? 'replace' : ''} ${locked ? 'locked' : ''}">
      <input type="file" name="${s.kind}" data-kind="${s.kind}" accept="${spec.extensions.map(e => '.' + e).join(',')}" class="sr-only" ${locked?'disabled':''} aria-label="上传${spec.label}">
      ${icon('upload',file ? 16 : 21)}
      <span>${file ? '替换文件' : '选择文件'}<small>${file ? '' : ' 或拖放到这里'}</small></span>
    </label>`}
    <div class="transfer" hidden><progress max="100" value="0"></progress><span>准备中</span><button type="button" class="text-link" data-action="cancel-upload">取消</button></div>`;
}
function pullPanel(p) {
  const count=p.receipts.filter(r=>r.stage==='priority'&&delivered(r)).length;
  const used=Object.values(p.regularRefs||{}).filter(ref=>ref.receiptId).length;
  if(!count) return `<p class="pull-hint">没有首轮回执，也可以直接参加第二轮。完成首轮投稿后，可在此拉取材料。</p>`;
  return `<section class="panel pull-panel">
    <div><h3>沿用首轮材料</h3><p>${used?'已引用 '+used+' 份材料，可逐项替换。':'可从 '+count+' 份首轮回执中选择一个版本，免去重复上传。'}核对后需再次提交。</p></div>
    <button type="button" class="btn secondary small" data-action="pull-priority" ${submissionBlock(p,'regular')?'disabled':''}>${icon('folder',17)}从首轮拉取</button></section>`;
}
export function pullDialog(p) {
  const receipts=p.receipts.filter(r=>r.stage==='priority'&&delivered(r));
  if(!receipts.length) throw new Error('当前作品还没有首轮投稿回执。');
  return `<div class="modal-content"><h2 id="dialog-title">从首轮拉取材料</h2>
    <p><span translate="no">《${esc(filmName(p))}》</span>将引用所选回执中的文件和补充说明。首轮回执、原始文件和第二轮清单均会保留。</p>
    <form id="pull-form" class="stack-form" data-id="${esc(p.id)}">
      <label class="field"><span>首轮投稿版本</span><select name="receiptId" required>${receipts.map((r,i)=>option(r.id,(i===0?'最新 – ':'')+fmtTime(r.submittedAt)+' – '+r.id.slice(0,8),receipts[0].id)).join('')}</select></label>
      <div id="pull-preview">${pullPreview(p,receipts[0].id)}</div>
      <label class="choice-line"><input type="checkbox" name="replace"><span>将第二轮已有材料和说明也切换为所选版本</span></label>
      <small class="help">默认仅补齐缺项。拉取后可以替换单个文件，不会自动投稿。</small>
      <div class="form-actions">${button('取消','close','','secondary')}<button type="submit" class="btn primary">确认拉取 ${icon('right',17)}</button></div>
    </form></div>`;
}
export function pullPreview(p,receiptId) {
  const r=p.receipts.find(item=>item.stage==='priority' && item.id===receiptId);
  if(!r) return '';
  return `<ul class="import-list">${p.files.filter(f=>r.fileIds.includes(f.id)).map(f=>`<li>${FILES[f.kind].label} – <span translate="no">${esc(f.name)}</span> – ${fmtSize(f.size)}</li>`).join('')}</ul>${r.note?`<div class="help">补充说明${rich(r.note)}</div>`:''}`;
}
function taskHeading(s, count) {
  // Keep delivery specifications and the attendance closure in plain view.
  const visible = isRound(s.id) || s.id === 'awards';
  return `<div class="subheading"><h2>${s.subtitle}${visible ? '' : infoTip(s.body)}</h2>${count}</div>
    ${visible ? `<p class="task-intro">${s.body}</p>` : ''}`;
}
function stageHeader(s) {
  const banner = `<div class="stage-deadline">${icon('calendar',18)}${s.date}</div>`;
  return pageHeading(s.title,s.intro,'stage-head stage-'+s.id,banner,{visible:isRound(s.id)});
}
function publicStage(s) {
  const round=isRound(s.id);
  const info=slots(s.id,'main');
  const before=STAGES[s.index-1], next=STAGES[s.index+1];
  return `${stageHeader(s)}
    <div class="wrap page-body">${modeNote()}<div class="stage-layout">${timeline(s,null)}
      <div class="stage-content">
        <section class="panel task-panel">
          ${taskHeading(s,`<small>共 ${s.tasks.length} 项任务</small>`)}
          <ol class="checklist public-checklist">${s.tasks.map((t,i)=>`<li class="task-row" data-stage-task="${t.key}">
            <b aria-hidden="true">${String(i+1).padStart(2,'0')}</b>
            <span><strong>${t.title}</strong>${infoTip(t.detail)}</span></li>`).join('')}</ol>
        </section>
        ${info.length?`<section class="panel submission"><h2>${round?'本轮材料':'阶段材料'}</h2>
          <ul class="requirements${round?' round-files':''}">${(round?Object.keys(TRACKS):['main']).map(id=>`<li>${icon('file',17)}
            <div>${round?`<strong>${TRACKS[id].title}</strong>`:''}<div class="material-list">${slots(s.id,id).map(slot=>
              `<span>${slot.kind==='form'?'作品登记表':FILES[slot.kind].label}${slot.required?'':'（选交）'}</span>`).join('')}</div></div></li>`).join('')}</ul>
          ${round?'<p class="subtle">可在线填写作品登记表或上传已签名的 PDF。成片支持 MP4 或 MOV，单份不超过 4 GiB。</p>':''}
          ${link('下载中心','#/downloads','text-link','right')}</section>`:''}
        <aside class="panel create-first public-access"><div><h3>仅限校内成员提交${infoTip(state.available?'完成身份验证后即可跟进个人任务，保存进度与提交材料。':'此处可查看任务要求。报名及上传请使用组委会通知的校内入口。')}</h3></div>
          <div class="actions">${state.available?button('校内登录','login','user','primary small'):link('报名须知','#/register','primary small','right')}</div></aside>
        <div class="stage-foot">${before?link(before.short,stagePath(before.id),'ghost previous','left'):'<span></span>'}
          ${next?link(next.short,stagePath(next.id),'ghost'):link('返回首页','#/','ghost')}</div>
      </div>
    </div></div>`;
}
function recoveryPanel(p,s) {
  const local=recoverable(p,s.id);
  if(!local)return '';
  const tasks=s.tasks.filter(t=>local.checked.includes(t.key)).map(t=>t.title).join('、');
  return `<section class="panel task-panel" data-recovery="${esc(p.id)}">
    <h3>有一份未同步的草稿</h3>
    <p class="task-intro">下方显示当前进度。这个标签页保留了另一个版本，请核对后选择。恢复只会替换本阶段的任务勾选、说明及出席意向。</p>
    <p><strong>草稿已勾选</strong> ${esc(tasks||'无')}</p>
    ${local.answer?`<p>出席意向 ${esc(local.answer)}</p>`:''}
    <div class="ms-saved-note">${local.note?rich(local.note):'没有补充说明'}</div>
    <div class="actions">${button('保留当前进度','keep-progress','','primary small')}
      ${button('恢复并保存这份草稿','restore-progress','','secondary small')}</div>
  </section>`;
}
export function stagePage(s, draft) {
  if (!canParticipate()) return publicStage(s);
  const p = selectedProject();
  const track = p?.track || 'main';
  const step = draft || p?.steps[s.id] || { checked:[], note:'', answer:'' };
  const checked = step.checked || [];
  const receipt = p?.receipts.find(r => r.stage === s.id);
  const block=p?submissionBlock(p,s.id):'';
  const files = slots(s.id,track);
  const newPath = '#/register?to=' + s.id + (isRound(s.id) || s.id === 'awards' ? '&mode=direct' : '');
  const action = track === 'showcase' && isRound(s.id) ? '提交展映作品' : s.action;
  return `${stageHeader(s)}
    <div class="wrap page-body">${modeNote()}
      <div class="stage-layout">
      ${timeline(s,p)}
      <div class="stage-content">
        ${p ? `<div class="stage-project">${projectSelector()}<div class="project-context"><span>${TRACKS[track].title}</span>
        <a class="plain" href="#/register?edit=${esc(p.id)}&to=${s.id}" aria-label="编辑作品信息">${icon('edit',17)}</a></div></div>` :
        `<div class="panel create-first"><div><h3>先添加一部作品${infoTip('选择作品后即可跟进任务和提交材料。也可以跳过意向报名，直接创建作品。')}</h3></div>
        <div class="actions">${link('添加作品',newPath,'primary small','plus')}</div></div>`}
        ${recoveryPanel(p,s)}
        ${p?`<aside class="submission-notice" id="submission-notice" data-block="${esc(block)}" role="status" ${block?'':'hidden'}>${submissionNotice(p,s.id,block)}</aside>`:''}
        ${s.id==='regular' && p ? pullPanel(p) : ''}
        <form id="stage-form" data-stage="${s.id}" data-project="${esc(p?.id)}">
          <section class="panel task-panel">
            ${taskHeading(s,`<span class="task-count"><b id="check-count">${checked.length}</b> / ${s.tasks.length} 项完成</span>`)}
            <div class="checklist">
              ${s.tasks.map(task => `<div class="task-row" data-stage-task="${task.key}">
                <input type="checkbox" id="task-${task.key}" name="checked" value="${task.key}" ${checked.includes(task.key) ? 'checked' : ''} ${disabledFor(p)}>
                <span><label for="task-${task.key}"><strong>${task.title}</strong></label>${infoTip(task.detail)}</span>
              </div>`).join('')}
            </div>
            ${p?'<details class="art-explainer"><summary>每部作品可集 52 张静态贴画</summary><p>任务 1 和任务 2 各 14 张，优先轮与标准轮共用 24 张。报名封面和每个文件的 2 张计入阶段额度。每次成功提交另得 1 张动态贴画。集齐 '+STILLS.length+' 张静态贴画后，每 2 张剩余额度换 1 张动态贴画，余数保留。</p></details>':''}
            <div class="progress-foot"><small id="save-hint" role="status">${draft ? '正在自动保存…' : p?.steps[s.id] ? '上次保存于 ' + fmtTime(p.steps[s.id].updatedAt) : '勾选任务或填写说明后自动保存'}</small>
              <button type="button" class="btn small secondary" data-action="save-progress" ${disabledFor(p)}>保存进度</button></div>
          </section>
          <section class="panel submission">
            <div class="subheading"><h2>${isRound(s.id) ? '提交作品' : ['创作计划','创作进度','','','出席意向'][s.index]}</h2>
              ${receipt ? `<button class="text-link" type="button" data-action="receipt" data-id="${esc(receipt.id)}">查看回执 ${icon('next',14)}</button>` : ''}</div>
            ${isRound(s.id) ? `<p class="task-intro">${p ? TRACKS[track].title : '以下为主竞赛示例，选择作品后切换到对应单元'}。带 <b>*</b> 的材料为必填项。文件上传后，还需点击下方提交按钮。</p>` : ''}
            ${p&&isRound(s.id)?`<div class="stage-crew">
              ${crewEditor(crewDraft(p)??p.crew,false,state.cloud)}
              <div class="crew-save" hidden><span class="help">成员有修改，请先保存。已有作品登记表需要重新生成。</span>
                ${button('保存成员','crew-save','check','secondary small')}</div>
              ${bindingPanel(p)}
            </div>`:''}
            ${s.id === 'awards' ? `<label class="field"><span>出席计划 <b>*</b></span><select name="answer" ${disabledFor(p)} required>
              <option value="">请选择出席意向</option>${ATTENDANCE.map(a=>option(a,a,step.answer)).join('')}</select></label>` : ''}
            ${files.length && (p?.track !== 'showcase' || !isRound(s.id)) && s.id !== 'awards' ? `<a class="text-link guide-link" href="#/downloads?type=guides">${icon('download',15)} 获取创作参考稿</a>` : ''}
            ${files.map(f => `<div class="slot" data-slot="${f.kind}">${slotContent(s,p,f)}</div>`).join('')}
            ${editor('note','补充说明',step.note,s.placeholder,2000,3,!p)}
            ${isRound(s.id) ? `<label class="choice-line"><input type="checkbox" name="confirmed" required ${disabledFor(p)}><span>我已核对材料，并确认有权提交及展映这部作品。</span></label>` : ''}
            ${state.cloud&&p?`<p class="ms-hint">${state.studio.identity?.organizer?'提交后将直接写入你的组委会总表。':'提交后，组委会获得本次资料和所选文件的只读副本。PDF 和 JSON 回执发到你的学校邮箱，并按阶段密送给所选成员。'}每次提交会附上各阶段已勾选的任务数量。其他阶段的草稿内容和未提交文件仍留在个人工作区。</p>`:''}
            <div class="form-actions"><small>${receipt ? '重复提交将生成新回执，保留原记录。' : '提交后可在「我的作品」查看回执。'}</small>
              ${p ? `<button class="btn primary" type="submit" ${block?'disabled aria-describedby="submission-notice"':''}>${action} ${icon('right',17)}</button>` : link('添加作品',newPath,'primary','plus')}</div>
          </section>
        </form>
        <div class="stage-foot">
          ${s.index > 0 ? link(STAGES[s.index-1].short,stagePath(STAGES[s.index-1].id),'ghost previous','left') : '<span></span>'}
          ${s.index < 4 ? link(STAGES[s.index+1].short,stagePath(STAGES[s.index+1].id),'ghost') : link('我的作品','#/works','ghost')}
        </div>
      </div></div>
    </div>`;
}

// A film may be submitted in either round. An upload alone never counts as a receipt.
function nextSubmission(p, rounds) {
  const lastRegular=rounds.find(r=>r.stage==='regular');
  const pulled=Object.values(p.regularRefs||{}).some(ref=>!lastRegular || ref.importedAt>lastRegular.submittedAt);
  const pending = pulled ? {stage:'regular'} : p.files.find(f => {
    if (!isRound(f.stage)) return false;
    const receipt = rounds.find(r => r.stage === f.stage);
    return !receipt || f.createdAt > receipt.submittedAt && !receipt.fileIds.includes(f.id);
  });
  const later = ['regular','awards'].includes(currentStage());
  // With a priority receipt, the next useful upload is the regular entry.
  // Never switch a film that already has an unfinished upload in either round.
  const round = later ? 'regular' : pending?.stage || (rounds.length ? 'regular' : isRound(p.round) ? p.round : 'priority');
  const block=submissionBlock(p,round);
  const url=stagePath(round)+'?project='+encodeURIComponent(p.id);
  const selected = currentFiles(p, round);
  const missing = slots(round,p.track).filter(s => s.required && !selected.some(f => f.kind === s.kind));
  const status = !pending && lastRegular ? '已完成第二轮投稿，可在回执中查看已交版本。' :
    !pending && rounds.length ? '可以从首轮回执拉取已提交的材料。' :
    missing.length ? '还需上传' + missing.map(s => FILES[s.kind].label).join('、')+'。' :
    '材料已备齐，核对后点击提交才能生成新回执。';
  const target = stageById(round);
  return `<footer class="next-step"><div><strong>${target.short} – ${target.compact} 截止</strong>
    <small>${block||status}</small></div>
    <div class="work-submit">
      ${rounds.length?`<button type="button" class="text-link" data-action="receipt" data-id="${esc(rounds[0].id)}">核对回执</button>`:''}
      <a class="btn primary small" href="${url}">${block?icon('file',17)+' 查看表单':icon('upload',17)+' 提交素材'}</a>
    </div></footer>`;
}

const compactStage={launch:'启幕',prepare:'准备',priority:'首轮',regular:'第二轮',awards:'颁奖'};
const compactEn={launch:'Start',prepare:'Prep',priority:'R1',regular:'R2',awards:'Final'};
function filmProgress(p) {
  const {steps,total,done}=projectProgress(p);
  return `<div class="film-progress">
    <div class="film-progress-label"><strong>任务进度${infoTip('点击阶段继续任务。进度按勾选项统计，投稿以回执为准。')}</strong><span>已完成 ${done} / ${total} 项</span></div>
    <progress value="${done}" max="${total}" aria-label="${esc(filmName(p))}的任务进度">${done} / ${total}</progress>
    <nav aria-label="${esc(filmName(p))}的各阶段任务" class="film-steps">
      ${steps.map(({stage:s,count})=>{
        const sent=p.receipts.some(r=>r.stage===s.id&&delivered(r));
        const amount=count+' / '+s.tasks.length;
        const label=s.title+' – '+s.compact+' – 已完成 '+amount+(sent?' – 已提交':'');
        return `<a href="${stagePath(s.id)}?project=${encodeURIComponent(p.id)}" aria-label="${esc(label)}" title="${esc(label)}" ${sent?'data-sent':''}>
          <span class="film-stage-name">${s.short}</span><span class="film-stage-short" data-en="${compactEn[s.id]}">${compactStage[s.id]}</span>
          <time>${s.compact}</time>
          <small class="${sent?'sent-label':''}">${sent?icon('check',13)+'已提交':amount}</small></a>`;
      }).join('')}
    </nav>
  </div>`;
}
export function worksPage() {
  const summary = '跟进每部作品的进度，查看上传记录和提交回执。';
  if (!canParticipate()) return pageHeading('我的作品',summary,'works-head')+
    '<div class="wrap page-body">'+modeNote()+visitorPanel()+'</div>';
  const header = pageHeading('我的作品', summary, 'works-head', link('添加作品','#/register','gold','plus'));
  if (!state.projects.length) {
    return `${header}<div class="wrap page-body">${modeNote()}
      <div class="panel zero-works" data-empty-owner ${!state.cloud&&state.credited?.length?'hidden':''}><img src="./assets/alpaca/director.webp" alt=""><div>
      <h2>你的第一部作品${infoTip('从一个暂定片名开始，随时回来补充团队和创作信息。')}</h2>
      <div class="actions">${link('添加作品','#/register')}</div></div></div>
      ${creditsSection()}
    </div>`;
  }
  return `${header}<div class="wrap page-body works">${modeNote()}
    <div class="works-list">${state.projects.map(workCard).join('')}</div>${creditsSection()}</div>`;
}
// Keep the latest entry immediately accessible, even with years of revisions.
function recentRows(items,render,label,empty) {
  if(!items.length)return `<p class="help">${empty}</p>`;
  return render(items[0])+(items.length>1?`<details class="work-history">
    <summary>${label} <span>${items.length-1}</span> ${icon('down',16)}</summary>
    ${items.slice(1).map(render).join('')}</details>`:'');
}
function workFile(file,p) {
  return `<div class="work-file">${fileLine(file,p)}
    <small>${stageById(file.stage).short} – ${FILES[file.kind].label} – ${usedByReceipt(p,file) ? (state.cloud?'已记录':'已提交') : '草稿'} – ${fmtTime(file.createdAt)}</small></div>`;
}
function workReceipt(r) {
  const cover=delivered(r)&&receiptStill(r);
  return `<button type="button" class="receipt-button" data-action="receipt" data-id="${esc(r.id)}">
    ${cover?`<img class="receipt-thumb" loading="lazy" src="${cover.thumb}" alt="">`:icon(delivered(r)?'film':'clock',21)}
    <span>${stageLabel[r.stage]}<small>${fmtTime(r.submittedAt)} – ${statusOf(r)}</small></span>${icon('next',16)}</button>`;
}
function workCard(p) {
  const rounds = p.receipts.filter(r => isRound(r.stage)&&delivered(r));
  const track = TRACKS[p.track];
  const history = records(p);
  return `<article class="panel works-layout" data-work-id="${esc(p.id)}" aria-label="${esc(filmName(p))}" tabindex="-1">
        <section class="work-summary">
          <div class="subheading"><h2 translate="no">${esc(filmName(p))}</h2><a class="text-link" href="#/register?edit=${esc(p.id)}">${icon('edit',16)} 修改</a></div>
          <p>${track.title} – ${esc(p.genre)} – <span translate="no">${esc(p.leader)}${p.team ? ' / ' + esc(p.team) : ''}</span></p>
          ${p.description?`<details class="synopsis-preview"><summary>故事简介 ${icon('down',15)}</summary>
            ${Object.values(languageFields(p,'description')).filter(Boolean).map(rich).join('')}</details>`:''}
          <div class="project-status">
            <span>${icon('success',16)}${p.purpose === 'intent' ? (state.cloud?'意向报名 – '+statusOf(p.registrations[0]):'已提交意向报名') : '已创建投稿作品'}</span>
            <span>${rounds.length ? '作品已提交 ' + rounds.length + ' 次' : '尚未提交成片'}</span>
            <button type="button" class="text-link work-pdf" data-action="registration-pdf">${icon('download',16)} 下载报名表 PDF</button>
          </div>
        </section>
      ${bindingPanel(p)}
      ${filmProgress(p)}
      <div class="work-records">
        <section class="receipts-panel">
          <h3>提交回执</h3>
          ${recentRows(history,workReceipt,'更多回执','还没有阶段回执')}
        </section>
        <section class="my-files"><h3>上传记录</h3>
          ${recentRows(p.files,file=>workFile(file,p),'更多文件','尚未上传材料。')}
        </section>
      </div>
      ${nextSubmission(p,rounds)}
    </article>`;
}
export function receiptHeading(record,title) {
  const still = receiptStill(record);
  return `<div class="receipt-heading"><h2 id="dialog-title" translate="no">${esc(title)}</h2>
    ${still?`<span class="receipt-frame"><img src="${still.thumb}" alt="${still.alt}"><span>#${still.serial}</span></span>`:''}</div>`;
}
export function receiptDialog(id) {
  const p = selectedProject();
  const r = records(p).find(rec => rec.id === id);
  if (!r) return '';
  const block=submissionBlock(p,r.stage);
  const files=r.fileIds.map(fileId=>(r.files??p.files).find(f=>f.id===fileId)).filter(Boolean);
  const {zh,en}=receiptCopy({...r,files});
  const pair=(a,b)=>`<span class="receipt-pair" translate="no"><span lang="zh-CN">${esc(a)}</span><span lang="en">${esc(b)}</span></span>`;
  const row=([a,b],value)=>`<div><dt>${pair(a,b)}</dt><dd>${value}</dd></div>`;
  const hint=({queued:'资料已保存到个人 OneDrive，请继续投递。',linked:'组委会已获只读权限。请继续投递回执，或将下方收件编号交给组委会。',mailed:'Outlook 已接受回执邮件。请保留文件，等待组委会确认归档。',deposited:'材料已送达，请保留原件并等待组委会归档。',archived:'资料和文件已存入组委会归档库。'})[r.delivery?.state];
  return `<div class="modal-content receipt-detail">
    <h2 id="dialog-title">${pair(zh.heading,en.heading)}</h2>
    ${rewardPanel(r)}
    <div class="ms-hint"><strong>${pair(zh.status,en.status)}</strong><p>${hint?pair(hint,translate(hint)):pair(zh.notice,en.notice)}</p>
    ${r.delivery?.rosterUnavailable?`<p class="help">${pair('暂未能核对组委会名单，邮件仅发给你。请把收件编号交给组委会。','The committee list could not be verified. Only you received the email. Please give the code to the committee.')}</p>`:''}
    ${r.delivery?.ticket?`<details><summary translate="no">收件编号 / Receipt code</summary><code>${esc(r.delivery.ticket)}</code></details>`:''}
    ${r.delivery&&!delivered(r)?`${block?`<p>${block}</p>`:''}<button type="button" class="btn primary small" data-action="ms-retry" data-id="${esc(r.id)}" ${block?'disabled':''}>继续投递</button>`:''}</div>
    <dl>${row(F.title,`<strong translate="no">${esc(filmName(r.snapshot))}</strong>`)}
    ${row(F.stage,pair(zh.stage,en.stage))}${row(F.track,pair(zh.track,en.track))}
    ${row(F.submitted,beijingTime(r.submittedAt)+' (UTC+8)')}${row(F.id,esc(r.id))}
    ${r.answer ? row(F.attendance,pair(zh.attendance,en.attendance)) : ''}
    ${r.note ? row(F.note,rich(r.note)) : ''}
    ${files.length?files.map((f,i)=>row([zh.fileTypes[i],en.fileTypes[i]],fileLine(f))).join(''):row(F.files,pair('未附文件','No files attached'))}</dl>
    ${!block&&r.delivery&&r.delivery.state!=='archived'?`<details class="ms-resubmit"><summary>投递受阻？使用校内补交</summary>
      <p>仅在投递失败或收到补交通知时使用。请下载本版报名表，连同对应材料交至学校 Microsoft Forms。单文件上限 1 GB，更大的影片请通过官网投递。</p>
      <p>识别码已随链接带入。备用表单单独收件，以微软提交确认及组委会核对为准，本站不会自动标记已归档。</p>
      <code>${esc(formCode(r))}</code>
      <div class="actions"><button class="btn secondary small" type="button" data-action="ms-pdf" data-id="${esc(r.id)}">下载本版报名表 PDF</button>
      <a class="btn primary small" target="_blank" rel="noopener noreferrer" href="${esc(formLink(r))}">前往校内补交 ${icon('upRight',15)}</a></div></details>`:''}
    <div class="actions"><button type="button" data-action="save-receipt-pdf" data-id="${esc(r.id)}" class="btn secondary">${icon('download',16)} 下载 PDF 回执</button><button type="button" data-action="save-receipt" data-id="${esc(r.id)}" class="btn secondary">${icon('download',16)} 下载 JSON 回执</button>${button('完成','close','check')}</div>
  </div>`;
}
export async function downloadReceipt(id, project = selectedProject(), pdfControl = null) {
  const record = records(project).find(r => r.id === id);
  if (!record) throw new Error('没有找到这份回执。');
  const data = record.delivery?cloudReceipt(project,record):receiptRecord(project.id,record,record.files ?? project.files);
  if (pdfControl) return downloadReceiptPdf(data,pdfControl,{status:statusOf(record)});
  const json = new Blob([JSON.stringify(data,null,2) + '\n'], { type:'application/json;charset=utf-8' });
  downloadBlob(json,'微电影节' + '回执-' + record.id + '.json');
}
