import { esc, icon, link, button, input, option, fmtSize, fmtTime, downloadBlob } from './ui.mjs';
import {records, statusOf, sent as delivered, stageLabel, cloudReceipt, formLink, formCode} from './envelope.mjs';
import { downloadReceiptPdf } from './receipt-download.mjs';
import { receiptRecord } from './receipt.mjs';
import { receiptStill } from './alpaca.mjs';
import { state, selectedProject, downloadUrl, canParticipate, paperMode, mayFill } from './data.mjs';
import { TRACKS, ROUNDS, ATTENDANCE, FILES, isRound, slots, has, currentFiles, formWarning } from './rules.mjs';
import { STAGES, RESOURCES, stageById, stagePath, currentStage, projectProgress } from './content.mjs';
import { pageHeading, modeNote, visitorPanel } from './shell.mjs';
import { registrationDraft, recoverable } from './progress.mjs';

const trackChoice = (track, p) => `<div class="track-choices">
  ${Object.entries(TRACKS).map(([id,t],i) => `<label class="track-choice">
    <input name="track" type="radio" value="${id}" ${track === id ? 'checked' : ''} ${p && (p.files.length || p.receipts.length) && track !== id ? 'disabled' : ''}>
    <span class="pick-indicator">${icon('check',13)}</span><span class="track-count">0${i + 1}</span><strong>${t.title}</strong><small>${i === 2 ? '非竞赛展映' : i ? '人机协同创作' : '非 AI 主导'}</small></label>`).join('')}
  </div>`;
export const genreChoices = (track, selected) => TRACKS[track].genres.map(g => option(g,g,selected)).join('');
export function trackInfo(track) {
  return `<h3>${TRACKS[track].title}</h3><p>${TRACKS[track].text}</p>
    <div class="mini-label">${track === 'showcase' ? '展映材料' : '投稿材料'}</div>
    <ul class="requirements">${slots('regular', track).map(s => `<li>${icon('check',16)}${FILES[s.kind].label}</li>`).join('')}</ul>
    ${track !== 'showcase' ? '<p class="subtle">MP4 / MOV · 1080p 及以上 · 16:9</p>' : '<p class="subtle">展映作品按组委会通知安排。</p>'}`;
}
function trackGuide(pick) {
  const entries=Object.keys(TRACKS);
  if (entries.includes(pick)) entries.unshift(...entries.splice(entries.indexOf(pick),1));
  return `<div class="public-tracks">${entries.map(id=>`<article class="panel task-panel">${trackInfo(id)}</article>`).join('')}</div>`;
}
export function paperNext(stage,id){
  if(!paperMode()||!Object.hasOwn(stageLabel,stage))return '';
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
        <p class="task-intro">意向报名自愿填写。可参加 3 月 29 日截止的首轮投稿，也可直接参加 5 月 14 日截止的第二轮。已投首轮的作品可以沿用原有材料，再独立确认第二轮提交。</p>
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
  const useLink = !p && draft?.entry!==location.hash;
  const track = p && (p.files.length || p.receipts.length) ? p.track
    : useLink && has(TRACKS,params.get('track')) ? params.get('track') : has(TRACKS,info?.track)?info.track:'main';
  const to = stageById(params.get('to'));
  const purpose = useLink && params.get('mode')==='direct' ? 'direct' : info?.purpose || 'intent';
  const round = useLink && isRound(to?.id) ? to.id : info?.round || 'undecided';
  const header = paper?'校内填表':p ? '编辑作品信息' : purpose === 'direct' ? '创建投稿作品' : '参赛报名';
  return `${pageHeading(header, '可个人参加或组队创作，建议每组不超过 8 人。在线填写后可直接下载 PDF。','register-head')}
  <div class="wrap page-body">${modeNote()}
    ${paper?`<div class="ms-capacity"><strong>学校身份已验证 · 填表模式</strong>
      <p>草稿只存本标签页。填好后下载 PDF，再到学校 Microsoft Forms 上传。以微软表单提交成功为准。</p>
      <div class="actions">${button('连接 OneDrive 完整参赛','ms-login','','secondary small')}${button('退出填表模式','ms-paper-exit','','ghost small')}</div></div>`:''}
    <div class="registration-grid">
      <form id="register-form" class="panel register-form" data-id="${esc(p?.id)}" data-return="${to?.id || ''}" autocomplete="off">
        <div class="form-block">
          <div class="subheading"><h2>选择参与单元</h2><small><b>*</b> 为必填项</small></div>
          <div class="draft-row"><small id="register-saving">${draft?'已恢复上次填写的草稿':'填写时自动保存草稿，提交后生效'}</small><button type="button" data-action="reset-registration" class="text-link">${p?'还原资料':'清空草稿'}</button></div>
          ${trackChoice(track,p)}
          <p class="help" id="track-text">${TRACKS[track].text}</p>
          ${p && (p.files.length || p.receipts.length) ? '<p class="help">已有材料或回执，参与单元已锁定。</p>' : ''}
        </div>
        <div class="form-block">
          <h2>作品信息</h2>
          <div class="stack-form">
            ${input({ name:'title', label:'作品名称', required:true, value:info?.title, placeholder:'可先填暂定片名，后续可以修改' })}
            <div class="two-fields">
              <label class="field"><span>作品类型 <b>*</b></span><select name="genre" required>${genreChoices(track,info?.genre)}</select></label>
              <label class="field" id="round-field" ${track === 'showcase' ? 'hidden' : ''}><span>计划提交轮次</span><select name="round">
                ${Object.entries(ROUNDS).map(([id,name]) => option(id,name,round)).join('')}</select></label>
            </div>
            <label class="field"><span>故事简介</span><textarea name="description" rows="4" maxlength="1600" placeholder="介绍你的选题、人物或创作想法（选填）">${esc(info?.description)}</textarea></label>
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
            <label class="field"><span>其他成员与分工</span><textarea rows="3" name="members" maxlength="1200" placeholder="每行填写一位成员和分工（选填）">${esc(info?.members)}</textarea></label>
          </div>
        </div>
        <div class="form-block film-details">
          <div class="subheading"><h2>成片与授权</h2><small>选填</small></div>
          <div class="stack-form">
            <div class="two-fields">
              <fieldset class="film-pair"><legend>影片时长</legend><div>
                <label><input name="filmMinutes" type="number" inputmode="numeric" min="0" max="9999" step="1" aria-label="片长分钟" value="${esc(info?.filmMinutes)}">分</label>
                <label><input name="filmSeconds" type="number" inputmode="numeric" min="0" max="59" step="1" aria-label="片长秒数" value="${esc(info?.filmSeconds)}">秒</label>
              </div></fieldset>
              <label class="field"><span>成片格式</span><select name="fileFormat">
                ${option('','暂未确定',info?.fileFormat)}${['MP4','MOV'].map(type=>option(type,type,info?.fileFormat)).join('')}</select></label>
            </div>
            <fieldset class="film-pair"><legend>分辨率（像素）</legend><div>
              <label><input name="frameWidth" type="number" inputmode="numeric" min="1" max="99999" step="1" placeholder="宽" aria-label="画面宽度" value="${esc(info?.frameWidth)}"></label>
              <span aria-hidden="true">×</span>
              <label><input name="frameHeight" type="number" inputmode="numeric" min="1" max="99999" step="1" placeholder="高" aria-label="画面高度" value="${esc(info?.frameHeight)}"></label>
            </div></fieldset>
            <label class="field"><span>素材与授权说明</span><textarea name="rightsNote" rows="3" maxlength="1200" placeholder="列出音乐、影像等素材的来源和授权情况（选填）">${esc(info?.rightsNote)}</textarea></label>
          </div>
        </div>
        <div class="form-block register-tail">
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
          <img src="./assets/writing.webp" alt="羊驼在书桌前构思剧本">
          <div class="track-info" id="track-info">${trackInfo(track)}</div>
        </div>
        <div class="panel dates-panel">
          <h3>${icon('calendar',19)} 提交日期</h3>
          ${STAGES.slice(2,4).map(s => `<a href="${stagePath(s.id)}"><div><span>${s.short}</span><strong>${s.compact}</strong></div>${icon('next',15)}</a>`).join('')}
          <p class="help">首轮可获得专属导师支持。初期意向报名为选填。</p>
          <a class="text-link calendar-link" download="微电影节启幕与投稿日历.ics" href="./assets/resources/festival.ics">${icon('calendar',16)} 下载投稿日历 ${icon('download',16)}</a>
        </div>
      </aside>
    </div>
  </div>`;
}

export function downloads() {
  const filters = ['全部',...new Set(RESOURCES.map(r => r.category))];
  return `${pageHeading('下载中心', '下载电影节主视觉、学校标识和创作参考稿。使用标识时请保留原始比例与完整形态。','resource-head')}
    <div class="wrap page-body downloads">
      <div class="filter-row"><div class="filter-tabs" aria-label="资源分类">
        ${filters.map((f,i) => `<button type="button" class="filter" aria-pressed="${!i}" data-action="filter" data-filter="${f}">${f}</button>`).join('')}
        </div><span class="help" id="resource-count" aria-live="polite">共 ${RESOURCES.length} 项资源</span>
      </div>
      <a class="text-link calendar-link" download="微电影节启幕与投稿日历.ics" href="./assets/resources/festival.ics">${icon('calendar',17)} 下载启幕与投稿日历 (.ics) ${icon('download',16)}</a>
      <div class="resources-grid">
        ${RESOURCES.map((r,i) => r.form ? `<article class="panel resource-card" data-category="${r.category}">
          <a class="preview guide web-form-cover" href="#/register" aria-label="在线填写参赛报名表">
            <span class="guide-cover">${icon('edit',24)}<span>Registration</span><strong>参赛报名表</strong><small>在线填写 · PDF 导出</small></span>
            <span class="round">${icon('right',18)}</span>
          </a>
          <div class="resource-meta"><div><h2>参赛报名表</h2><p>在线填写　·　下载 PDF</p></div>
            <a class="round" href="#/register" aria-label="前往报名页">${icon('right',19)}</a></div>
        </article>` : `<article class="panel resource-card" data-category="${r.category}">
          <button type="button" class="preview ${r.theme}" aria-label="预览${r.name}" data-action="preview" data-index="${i}">
            ${r.theme === 'guide' ? `<span class="guide-cover">${icon('file',24)}<span>${r.en}</span><strong>${r.subject}</strong><small>创作参考稿</small></span>`
              : `<img alt="${r.name}" src="./assets/${r.preview || 'resources/' + r.path}" ${i > 2 ? 'loading="lazy"' : ''}>`}
            <span class="round">${icon('eye',18)}</span>
          </button>
          <div class="resource-meta"><div><h2>${r.name}</h2>
            <p>${r.path.split('.').pop().toUpperCase()}　·　${r.size}　·　${r.weight}</p></div>
            <a href="./assets/resources/${r.path}" class="round" aria-label="下载${r.name}" title="下载${r.name}" download="${r.name}.${r.path.split('.').pop()}">${icon('download',19)}</a>
          </div>
        </article>`).join('')}
      </div>
    </div>`;
}
export function previewResource(resource) {
  if (resource.theme === 'guide') {
    return `<div class="modal-content"><h2 id="dialog-title">${resource.name}</h2>
      <p>这份可编辑的 Word 参考稿用于整理创作材料。参赛报名表请在报名页填写并下载 PDF。</p>
      <ul class="requirements">${resource.fields.map(item => `<li>${icon('check',16)}${item}</li>`).join('')}</ul>
      <div class="actions"><a href="./assets/resources/${resource.path}" download="${resource.name}.docx" class="btn primary">${icon('download',17)}下载参考稿</a></div></div>`;
  }
  return `<div class="preview-dialog-content"><div class="large-preview ${resource.theme}"><img src="./assets/resources/${resource.path}" alt="${resource.name}"></div>
    <div class="preview-info"><h2 id="dialog-title">${resource.name}</h2><a class="btn primary small" href="./assets/resources/${resource.path}" download="${resource.name}.${resource.path.split('.').pop()}">${icon('download',16)}下载</a></div></div>`;
}

export function projectSelector() {
  const p = selectedProject();
  if (!p) return '';
  return `<label class="project-selector">
    <span>当前作品</span>
    <select data-select-project aria-label="切换当前作品">${state.projects.map(item => option(item.id, item.title, p.id)).join('')}</select>
  </label>`;
}
export function timeline(stage, project) {
  const titles = ['启幕','报名','首轮','二轮','颁奖'];
  const compactDates = ['12.28','12 – 02','03.29','05.14','05 – 06'];
  return `<aside class="panel timeline"><h2>电影节时间线 <small class="mobile-year">2026 — 2027</small></h2>
    <nav aria-label="阶段时间线">${STAGES.map(s => {
      const sent = project?.receipts.some(r => r.stage === s.id && delivered(r));
      return `<a class="time-item ${sent ? 'sent' : ''}" href="${stagePath(s.id)}" aria-label="${s.title} ${s.date}${sent ? ' 已提交' : ''}" ${stage.id === s.id ? 'aria-current="step"' : ''}>
        <span class="time-dot">${sent ? icon('check',12) : ''}</span><span class="time-caption"><span>${s.short}</span>
        <time>${s.compact}</time></span><span class="mobile-time"><span>${titles[s.index]}</span><time>${compactDates[s.index]}</time></span></a>`;
    }).join('')}</nav>
    ${canParticipate()?`<a class="text-link" href="#/works">查看我的作品 ${icon('right',16)}</a>`:`<a class="text-link" href="#/register">报名须知 ${icon('right',16)}</a>`}
  </aside>`;
}
const disabledFor = p => !p ? 'disabled' : '';
const usedByReceipt = (p,file) => p.receipts.some(r => r.fileIds.includes(file.id));
export function fileLine(file, project = null) {
  return `<span class="file-line">${icon(file.kind === 'film' ? 'film' : 'file',17)}<span>${esc(file.name)} <small>${fmtSize(file.size)}</small></span>
    ${state.cloud?`<button type="button" class="plain" data-action="ms-download" data-id="${esc(file.id)}" aria-label="下载${esc(file.name)}">${icon('download',18)}</button>`:`<a href="${downloadUrl(file.id)}" class="plain" title="下载此版本" aria-label="下载${esc(file.name)}" download>${icon('download',18)}</a>`}
    ${project && !usedByReceipt(project,file) ? `<button type="button" class="text-link withdraw" data-action="withdraw" data-id="${esc(file.id)}" aria-label="撤下草稿${esc(file.name)}">撤下</button>` : ''}</span>`;
}
export function confirmWithdrawal(file) {
  return `<div class="modal-content"><h2 id="dialog-title">撤下这份草稿？</h2>
    <p>${esc(file.name)} · ${fmtSize(file.size)}</p>
    <p>确认后将从作品各阶段移除此草稿。${state.cloud?'云端文件会移至个人 OneDrive 回收站。':'此操作无法恢复。'}若有较早版本，页面会重新选用之前的文件。</p>
    <div class="actions">${button('取消','close','','secondary')}
      <button class="btn primary" type="button" data-action="confirm-withdraw" data-id="${esc(file.id)}">确认撤下</button></div></div>`;
}
export function slotContent(stage, p, s) {
  const file = currentFiles(p, stage.id).find(f => f.kind === s.kind);
  const spec = FILES[s.kind];
  const warning = s.kind === 'form' && formWarning(p,file);
  const ref=stage.id==='regular' && p?.regularRefs?.[s.kind];
  const source=file && (ref && ref.fileId===file.id ? ref.receiptId?'已引用首轮回执':'共用首轮草稿'
    : file.stage!==stage.id?'引用准备阶段大纲':usedByReceipt(p,file)?'已记录版本':'草稿');
  return `<div class="slot-title"><strong>${spec.label}${s.required ? '<b> *</b>' : ' <small>选填</small>'}</strong>
    <span>${spec.extensions.join(' / ').toUpperCase()} · ≤ ${fmtSize(spec.max)}</span></div>
    ${file ? `<div class="file-ready">${fileLine(file,p)}
      <small>${source} · ${fmtTime(file.createdAt)}</small></div>` : ''}
    ${s.kind === 'form' ? `<div class="form-slot">
      <p class="${warning ? 'demo-warning':'help'}">${warning || (p ? '使用已保存的作品资料生成 PDF。修改资料后请重新生成，再核对本轮材料。' : '请先在报名页填写作品资料。')}</p>
      <div class="actions">
        <button class="btn secondary small" type="button" data-action="attach-registration" ${disabledFor(p)}>${icon('file',16)} ${file?'重新生成并替换 PDF':'生成并添加 PDF'}</button>
        ${p ? `<a class="text-link" href="#/register?edit=${esc(p.id)}&to=${stage.id}">修改报名资料 ${icon('next',14)}</a>` : ''}
      </div>
    </div>` : `<label class="drop-zone ${file ? 'replace' : ''} ${!p ? 'locked' : ''}">
      <input type="file" name="${s.kind}" data-kind="${s.kind}" accept="${spec.extensions.map(e => '.' + e).join(',')}" class="sr-only" ${disabledFor(p)} aria-label="上传${spec.label}">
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
    ${button('从首轮拉取','pull-priority','folder','secondary small')}</section>`;
}
export function pullDialog(p) {
  const receipts=p.receipts.filter(r=>r.stage==='priority'&&delivered(r));
  if(!receipts.length) throw new Error('当前作品还没有首轮投稿回执。');
  return `<div class="modal-content"><h2 id="dialog-title">从首轮拉取材料</h2>
    <p>《${esc(p.title)}》将引用所选回执中的文件和补充说明。首轮回执、原始文件和第二轮清单均会保留。</p>
    <form id="pull-form" class="stack-form" data-id="${esc(p.id)}">
      <label class="field"><span>首轮投稿版本</span><select name="receiptId" required>${receipts.map((r,i)=>option(r.id,(i===0?'最新 · ':'')+fmtTime(r.submittedAt)+' · '+r.id.slice(0,8),receipts[0].id)).join('')}</select></label>
      <div id="pull-preview">${pullPreview(p,receipts[0].id)}</div>
      <label class="choice-line"><input type="checkbox" name="replace"><span>将第二轮已有材料和说明也切换为所选版本</span></label>
      <small class="help">默认仅补齐缺项。拉取后可以替换单个文件，不会自动投稿。</small>
      <div class="form-actions">${button('取消','close','','secondary')}<button type="submit" class="btn primary">确认拉取 ${icon('right',17)}</button></div>
    </form></div>`;
}
export function pullPreview(p,receiptId) {
  const r=p.receipts.find(item=>item.stage==='priority' && item.id===receiptId);
  if(!r) return '';
  return `<ul class="import-list">${p.files.filter(f=>r.fileIds.includes(f.id)).map(f=>`<li>${FILES[f.kind].label} · ${esc(f.name)} · ${fmtSize(f.size)}</li>`).join('')}</ul>${r.note?`<small class="help">补充说明　${esc(r.note)}</small>`:''}`;
}
function publicStage(s) {
  const round=isRound(s.id);
  const info=slots(s.id,'main');
  const before=STAGES[s.index-1], next=STAGES[s.index+1];
  return `${pageHeading(s.title,s.intro,'stage-head stage-'+s.id,
      `<div class="stage-deadline">${icon('calendar',18)}${s.date}</div>`)}
    <div class="wrap page-body">${modeNote()}<div class="stage-layout">${timeline(s,null)}
      <div class="stage-content">
        <section class="panel task-panel">
          <div class="subheading"><h2>${s.subtitle}</h2><small>共 ${s.tasks.length} 项任务</small></div>
          <p class="task-intro">${s.body}</p>
          <ol class="checklist public-checklist">${s.tasks.map((t,i)=>`<li class="task-row">
            <b aria-hidden="true">${String(i+1).padStart(2,'0')}</b>
            <span><strong>${t.title}</strong><small>${t.detail}</small></span></li>`).join('')}</ol>
        </section>
        ${info.length?`<section class="panel submission"><h2>${round?'本轮材料':'阶段材料'}</h2>
          <ul class="requirements">${(round?Object.keys(TRACKS):['main']).map(id=>`<li>${icon('file',17)}
            <span>${round?`<strong>${TRACKS[id].title}</strong>　`:''}${slots(s.id,id).map(slot=>FILES[slot.kind].label+(slot.required?'':'（选交）')).join('、')}</span></li>`).join('')}</ul>
          ${round?'<p class="subtle">竞赛报名表通过网站填写后生成 PDF。成片支持 MP4 或 MOV，单份不超过 4 GiB。</p>':''}
          ${link('下载中心','#/downloads','text-link','right')}</section>`:''}
        <aside class="panel create-first public-access"><div><h3>仅限校内成员提交</h3>
          <p>${state.available?'完成身份验证后即可跟进个人任务，保存进度与提交材料。':'此处可查看任务要求。报名及上传请使用组委会通知的校内入口。'}</p></div>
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
    <p><strong>草稿已勾选</strong>　${esc(tasks||'无')}</p>
    ${local.answer?`<p>出席意向　${esc(local.answer)}</p>`:''}
    <p class="ms-saved-note">${esc(local.note||'没有补充说明')}</p>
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
  const files = slots(s.id,track);
  const newPath = '#/register?to=' + s.id + (isRound(s.id) || s.id === 'awards' ? '&mode=direct' : '');
  const action = track === 'showcase' && isRound(s.id) ? '提交展映作品' : s.action;
  const banner = `<div class="stage-deadline">${icon('calendar',18)}${s.date}</div>`;
  return `${pageHeading(s.title, s.intro,'stage-head stage-' + s.id, banner)}
    <div class="wrap page-body">${modeNote()}
      <div class="stage-layout">
      ${timeline(s,p)}
      <div class="stage-content">
        ${p ? `<div class="stage-project">${projectSelector()}<div class="project-context"><span>${TRACKS[track].title}</span>
        <a class="plain" href="#/register?edit=${esc(p.id)}&to=${s.id}" aria-label="编辑作品信息">${icon('edit',17)}</a></div></div>` :
        `<div class="panel create-first"><div><h3>先添加一部作品</h3><p>选择作品后即可跟进任务和提交材料。也可以跳过意向报名，直接创建作品。</p></div>
        <div class="actions">${link('添加作品',newPath,'primary small','plus')}</div></div>`}
        ${recoveryPanel(p,s)}
        ${s.id==='regular' && p ? pullPanel(p) : ''}
        <form id="stage-form" data-stage="${s.id}" data-project="${esc(p?.id)}">
          <section class="panel task-panel">
            <div class="subheading"><h2>${s.subtitle}</h2><span class="task-count"><b id="check-count">${checked.length}</b> / ${s.tasks.length} 项完成</span></div>
            <p class="task-intro">${s.body}</p>
            <div class="checklist">
              ${s.tasks.map(task => `<label class="task-row">
                <input type="checkbox" name="checked" value="${task.key}" ${checked.includes(task.key) ? 'checked' : ''} ${disabledFor(p)}>
                <span><strong>${task.title}</strong><small>${task.detail}</small></span>
              </label>`).join('')}
            </div>
            <div class="progress-foot"><small id="save-hint" role="status">${draft ? '正在自动保存…' : p?.steps[s.id] ? '上次保存于 ' + fmtTime(p.steps[s.id].updatedAt) : '勾选任务或填写说明后自动保存'}</small>
              <button type="button" class="btn small secondary" data-action="save-progress" ${disabledFor(p)}>保存进度</button></div>
          </section>
          <section class="panel submission">
            <div class="subheading"><h2>${isRound(s.id) ? '提交作品' : ['创作计划','创作进度','','','出席意向'][s.index]}</h2>
              ${receipt ? `<button class="text-link" type="button" data-action="receipt" data-id="${esc(receipt.id)}">查看回执 ${icon('next',14)}</button>` : ''}</div>
            ${isRound(s.id) ? `<p class="task-intro">${p ? TRACKS[track].title : '以下为主竞赛示例，选择作品后切换到对应单元'}。带 <b>*</b> 的材料为必填项。文件上传后，还需点击下方提交按钮。</p>` : ''}
            ${s.id === 'awards' ? `<label class="field"><span>出席计划 <b>*</b></span><select name="answer" ${disabledFor(p)} required>
              <option value="">请选择出席意向</option>${ATTENDANCE.map(a=>option(a,a,step.answer)).join('')}</select></label>` : ''}
            ${files.length && (p?.track !== 'showcase' || !isRound(s.id)) && s.id !== 'awards' ? `<a class="text-link guide-link" href="#/downloads?type=guides">${icon('download',15)} 获取创作参考稿</a>` : ''}
            ${files.map(f => `<div class="slot" data-slot="${f.kind}">${slotContent(s,p,f)}</div>`).join('')}
            <label class="field stage-notes"><span>补充说明</span>
            <textarea rows="3" name="note" maxlength="2000" ${disabledFor(p)} placeholder="${s.placeholder}">${esc(step.note)}</textarea></label>
            ${isRound(s.id) ? `<label class="choice-line"><input type="checkbox" name="confirmed" required ${disabledFor(p)}><span>我已核对材料，并确认有权提交及展映这部作品。</span></label>` : ''}
            ${state.cloud&&p?`<p class="ms-hint">${state.studio.identity?.organizer?'提交后将直接写入你的组委会总表。':'点击提交后，组委会将获得本次资料和所选文件的只读副本。网站会通过你的学校邮箱通知组委会。'}每次提交会附上各阶段已勾选的任务数量。其他阶段的草稿内容和未提交文件仍留在个人工作区。</p>`:''}
            <div class="form-actions"><small>${receipt ? '重复提交将生成新回执，保留原记录。' : '提交后可在「我的作品」查看回执。'}</small>
              ${p ? `<button class="btn primary" type="submit">${action} ${icon('right',17)}</button>` : link('添加作品',newPath,'primary','plus')}</div>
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
  if (!pending && rounds.length) {
    const r = rounds[0];
    return `<div class="next-step"><div><strong>最近投稿</strong>
      <small>${stageById(r.stage).short}　·　${fmtTime(r.submittedAt)}</small></div>
      <button type="button" class="text-link" data-action="receipt" data-id="${esc(r.id)}">核对回执 ${icon('next',15)}</button></div>`;
  }
  const later = ['regular','awards'].includes(currentStage());
  const round = pending?.stage || (isRound(p.round) ? p.round : later ? 'regular' : 'priority');
  const selected = currentFiles(p, round);
  const missing = slots(round,p.track).filter(s => s.required && !selected.some(f => f.kind === s.kind));
  const status = missing.length ? '还需上传' + missing.map(s => FILES[s.kind].label).join('、') :
    '材料已备齐，核对后点击提交才能生成新回执。';
  const target = stageById(round);
  return `<div class="next-step"><div><strong>${target.short}　·　${target.compact} 截止</strong>
    <small>${status}</small></div><a class="text-link" href="${stagePath(round)}?project=${encodeURIComponent(p.id)}">${missing.length ? '准备材料' : '核对并投稿'} ${icon('next',15)}</a></div>`;
}

const compactStage={launch:'启幕',prepare:'准备',priority:'首轮',regular:'第二轮',awards:'颁奖'};
function filmProgress(p) {
  const {steps,total,done}=projectProgress(p);
  return `<div class="film-progress">
    <div class="film-progress-label"><strong>任务进度</strong><span>已完成 ${done} / ${total} 项</span></div>
    <progress value="${done}" max="${total}" aria-label="${esc(p.title)}的任务进度">${done} / ${total}</progress>
    <nav aria-label="${esc(p.title)}的各阶段任务" class="film-steps">
      ${steps.map(({stage:s,count})=>{
        const sent=p.receipts.some(r=>r.stage===s.id&&delivered(r));
        const amount=count+' / '+s.tasks.length;
        const label=s.title+' · '+s.compact+' · 已完成 '+amount+(sent?' · 已提交':'');
        return `<a href="${stagePath(s.id)}?project=${encodeURIComponent(p.id)}" aria-label="${esc(label)}" title="${esc(label)}">
          <span class="film-stage-name">${s.short}</span><span class="film-stage-short">${compactStage[s.id]}</span>
          <small class="${sent?'sent-label':''}">${sent?icon('check',13)+'已提交':amount}</small></a>`;
      }).join('')}
    </nav>
    <small class="help">点击阶段继续任务。进度按勾选项统计，投稿以回执为准。</small>
  </div>`;
}
export function worksPage() {
  const summary = '跟进每部作品的进度，查看上传记录和提交回执。';
  if (!canParticipate()) return pageHeading('我的作品',summary,'works-head')+
    '<div class="wrap page-body">'+modeNote()+visitorPanel()+'</div>';
  const header = pageHeading('我的作品', summary, 'works-head', link('添加作品','#/register','gold','plus'));
  if (!state.projects.length) {
    return `${header}<div class="wrap page-body">${modeNote()}
      <div class="panel zero-works"><img src="./assets/alpaca/director.webp" alt=""><div>
      <h2>你的第一部作品</h2>
      <p>从一个暂定片名开始，随时回来补充团队和创作信息。</p>
      <div class="actions">${link('添加作品','#/register')}</div></div></div>
    </div>`;
  }
  return `${header}<div class="wrap page-body works">${modeNote()}
    <div class="works-list">${state.projects.map(workCard).join('')}</div></div>`;
}
function workCard(p) {
  const rounds = p.receipts.filter(r => isRound(r.stage)&&delivered(r));
  const track = TRACKS[p.track];
  const history = records(p);
  return `<article class="panel works-layout" data-work-id="${esc(p.id)}" aria-label="${esc(p.title)}" tabindex="-1">
        <section class="work-summary">
          <div class="subheading"><h2>${esc(p.title)}</h2><a class="text-link" href="#/register?edit=${esc(p.id)}">${icon('edit',16)} 修改</a></div>
          <p>${track.title}　·　${esc(p.genre)}　·　${esc(p.leader)}${p.team ? ' / ' + esc(p.team) : ''}</p>
          <div class="project-status">
            <span>${icon('success',16)}${p.purpose === 'intent' ? (state.cloud?'意向报名 · '+statusOf(p.registrations[0]):'已提交意向报名') : '已创建投稿作品'}</span>
            <span>${rounds.length ? '作品已提交 ' + rounds.length + ' 次' : '尚未提交成片'}</span>
            <button type="button" class="text-link work-pdf" data-action="registration-pdf">${icon('download',16)} 下载报名表 PDF</button>
          </div>
          ${filmProgress(p)}
          ${nextSubmission(p,rounds)}
        </section>
      <div class="work-records">
        <section class="receipts-panel">
          <h3>提交回执</h3>
          ${history.length ? history.map(r => `<button type="button" class="receipt-button" data-action="receipt" data-id="${esc(r.id)}">
            <img class="receipt-thumb" loading="lazy" src="${receiptStill(r.id).thumb}" alt=""><span>${stageLabel[r.stage]}<small>${fmtTime(r.submittedAt)} · ${statusOf(r)}</small></span>${icon('next',16)}</button>`).join('') :
          `<div class="empty-list">${icon('folder',29)}<p>还没有阶段回执</p><small>提交后可在这里核对材料版本。</small></div>`}
        </section>
        <section class="my-files"><h3>上传记录</h3>
          ${p.files.length ? p.files.map(file => `<div>${fileLine(file,p)}<small>${stageById(file.stage).short} · ${FILES[file.kind].label} · ${usedByReceipt(p,file) ? (state.cloud?'已记录':'已提交') : '草稿'}<br>${fmtTime(file.createdAt)}</small></div>`).join('') : '<p class="help">尚未上传材料。</p>'}
        </section>
      </div>
    </article>`;
}
export function receiptHeading(id,title) {
  const still = receiptStill(id);
  return `<div class="receipt-heading"><h2 id="dialog-title">${esc(title)}</h2>
    <span class="receipt-frame"><img src="${still.thumb}" alt="${still.alt}"></span></div>`;
}
export function receiptDialog(id) {
  const p = selectedProject();
  const r = records(p).find(rec => rec.id === id);
  if (!r) return '';
  return `<div class="modal-content receipt-detail">
    ${receiptHeading(r.id,stageLabel[r.stage])}
    ${r.delivery?`<div class="ms-hint"><strong>${statusOf(r)}</strong><p>${({queued:'资料已保存到个人 OneDrive，请继续投递。',linked:'组委会已获只读权限。请继续通知组委会，或将下方收件编号交给组委会。',mailed:'Outlook 已接受通知。请保留文件，等待组委会确认归档。',deposited:'材料已送达，请保留原件并等待组委会归档。',archived:'资料和文件已存入组委会归档库。'})[r.delivery.state]}</p>
    ${r.delivery.ticket?`<details><summary>收件编号</summary><code>${esc(r.delivery.ticket)}</code></details>`:''}
    ${!delivered(r)?`<button type="button" class="btn primary small" data-action="ms-retry" data-id="${esc(r.id)}">继续投递</button>`:''}</div>`:''}
    <dl><div><dt>作品</dt><dd>${esc(r.snapshot.title)}</dd></div><div><dt>单元</dt><dd>${TRACKS[r.snapshot.track].title}</dd></div>
    <div><dt>时间</dt><dd>${fmtTime(r.submittedAt)}（北京时间）</dd></div>
    <div><dt>回执号</dt><dd>${esc(r.id)}</dd></div>
    ${r.answer ? `<div><dt>出席意向</dt><dd>${esc(r.answer)}</dd></div>` : ''}
    ${r.note ? `<div><dt>说明</dt><dd>${esc(r.note)}</dd></div>` : ''}</dl>
    ${p.files.filter(f => r.fileIds.includes(f.id)).map(f => fileLine(f)).join('')}
    ${r.delivery&&r.delivery.state!=='archived'?`<details class="ms-resubmit"><summary>投递受阻？使用校内补交</summary>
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
