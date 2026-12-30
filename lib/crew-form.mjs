import { $, $$, esc, icon, showDialog, closeDialog, button } from './ui.mjs';
import { infoTip } from './info.mjs';
import { crewLimit, cleanRow, filled, crewIssue } from './crew.mjs';
import { parseCrew } from './crew-import.mjs';

const columns=[
  ['name','姓名','张三',60],
  ['className','年级与班级 / 身份','高二 1 班或教师',40],
  ['role','分工（选填）','导演、编剧',60],
  ['email','学校邮箱（选填）','@beijing101id.com',254]
];
const headings=()=>columns.map(([,label])=>`<th scope="col">${label}</th>`).join('');
const row=(data={})=>`<tr>
  ${columns.map(([key,label,example,max])=>`<td><label><span>${label}</span>
    <input data-crew-field="${key}" type="text" ${key==='email'?'inputmode="email" autocapitalize="none" spellcheck="false"':''}
      autocomplete="off" maxlength="${max}" placeholder="${example}" value="${esc(data[key])}"></label></td>`).join('')}
  <td><button type="button" class="plain crew-remove" data-action="crew-remove" aria-label="删除此行" title="删除此行">${icon('close',16)}</button></td>
</tr>`;

export function crewEditor(rows=[],paper=false,cloud=false) {
  const explanation=paper?'填表模式只生成 PDF。请连接 OneDrive 并保存作品后再绑定学校邮箱。':
    cloud?'请填写姓名及班级或教师身份。保存后，填写学校邮箱的成员可在「我的作品」查看影片、本人分工和投稿状态。只有创建者能编辑、上传和投稿。移除邮箱并保存后会解除绑定。':
    '请填写姓名及班级或教师身份。分工和邮箱可留空。本机服务仅绑定校内名单中已核实的学校邮箱。';
  return `<section class="crew-editor" aria-labelledby="crew-title">
    <div class="crew-toolbar"><h3 id="crew-title">团队成员${infoTip(explanation)}</h3>
      <button type="button" class="text-link" data-action="crew-import">${icon('copy',16)}批量添加</button></div>
    <table aria-labelledby="crew-title" class="crew-table"><thead><tr>${headings()}<th scope="col"><span class="sr-only">删除此行</span></th></tr></thead>
      <tbody>${rows.length?rows.map(row).join(''):row()}</tbody></table>
    <div class="crew-toolbar crew-footer">
      <button type="button" class="text-link" data-action="crew-add">${icon('plus',16)}添加一行</button>
      <span class="help" data-crew-status ${cloud&&!paper?'data-autolink':''} aria-live="polite"></span>
    </div>
    <p class="crew-error" role="alert" hidden></p>
  </section>`;
}
const inputs=tr=>$$('[data-crew-field]',tr);
const readRow=tr=>Object.fromEntries(inputs(tr).map(el=>[el.dataset.crewField,el.value]));
const entries=form=>$$('.crew-table tbody tr',form);
export function readCrew(form,draft=false) {
  const rows=entries(form).map(readRow);
  return draft?rows:rows.map(cleanRow).filter(filled);
}
export function crewStatus(form) {
  const target=$('[data-crew-status]',form);
  if(!target)return;
  const rows=readCrew(form);
  const linked=rows.filter(r=>r.email).length;
  target.innerHTML=rows.length?`<span>成员人数</span> ${rows.length} <span>已填邮箱</span> ${linked}${linked&&target.hasAttribute('data-autolink')?' <span>保存后自动绑定</span>':''}`:'个人参赛可留空';
  $('[data-action="crew-add"]',form).disabled=entries(form).length>=crewLimit;
  $('.crew-error',form).hidden=true;
  $('#crew-field-error',form)?.remove();
  for(const input of $$('[data-crew-field][aria-invalid]',form)){
    input.removeAttribute('aria-invalid');
    input.removeAttribute('aria-describedby');
  }
}
export function validCrewForm(form) {
  crewStatus(form);
  const problem=crewIssue(readCrew(form));
  if(!problem)return true;
  const rows=entries(form),el=rows.filter(tr=>filled(cleanRow(readRow(tr))))[problem.index];
  if(el){
    const input=$('[data-crew-field="'+problem.field+'"]',el);
    const message=document.createElement('p');
    message.className='crew-error';message.id='crew-field-error';message.textContent=problem.error;
    input.closest('td').append(message);
    input.setAttribute('aria-invalid','true');
    input.setAttribute('aria-describedby',message.id);
    input.focus();
  }else{
    const error=$('.crew-error',form);
    error.textContent=problem.error;error.hidden=false;
  }
  return false;
}
function preview(text,form) {
  const {rows,issues,skipped}=parseCrew(text,readCrew(form));
  const box=$('#crew-preview');
  box.innerHTML=`<div class="crew-tally"><span>可添加</span> ${rows.length}${skipped?` <span>已跳过重复行</span> ${skipped}`:''}</div>
    ${issues.length?`<div class="crew-error" role="alert">${issues.slice(0,6).map(item=>`<p><span>行号</span> ${item.line} – ${item.error}</p>`).join('')}</div>`:''}
    ${rows.length?crewTable(rows):''}`;
  $('#crew-batch button[type="submit"]').disabled=!rows.length||!!issues.length;
  return {rows,issues};
}
export function crewTable(rows) {
  if(!rows?.length)return '';
  return `<div class="crew-display"><table><thead><tr>${headings()}</tr></thead>
    <tbody translate="no">${rows.map(r=>`<tr>${columns.map(([key])=>`<td${r[key]?'':' class="crew-blank"'}>${key==='email'&&r[key]?icon('mail',14):''}${esc(r[key]||'—')}</td>`).join('')}</tr>`).join('')}</tbody>
  </table></div>`;
}
export function openBatch(form,text='') {
  showDialog(`<div class="modal-content">
    <h2 id="dialog-title">批量添加团队成员</h2>
    <form id="crew-batch">
      <label class="field"><span>每行一人，依次填写姓名、年级与班级或身份、分工、学校邮箱。后两项选填。</span>
        <textarea autofocus rows="5" maxlength="50000" placeholder="张三，高二 1 班，导演、编剧，example@beijing101id.com&#10;李四，高一 2 班，摄影" spellcheck="false">${esc(text)}</textarea>
      </label>
      <p class="help">支持粘贴 Excel 表格，或用逗号、空格分列。第三列直接填邮箱也可以。多个职位请用顿号分隔。</p>
      <div id="crew-preview" aria-live="polite"></div>
      <div class="actions">${button('取消','close','','secondary')}<button type="submit" class="btn primary">确认添加</button></div>
    </form>
  </div>`,'crew-dialog');
  const area=$('#crew-batch textarea');
  area.addEventListener('input',()=>preview(area.value,form));
  preview(text,form);
}
function updated(form) {
  // Trigger the same draft and form-reference updates as a typed edit.
  $('[data-crew-field]',form).dispatchEvent(new Event('input',{bubbles:true}));
}
export function importCrew(form) {
  if(!form||form.inert)return;
  const {rows,issues}=preview($('#crew-batch textarea').value,form);
  if(issues.length||!rows.length)return;
  for(const tr of entries(form))if(!filled(cleanRow(readRow(tr))))tr.remove();
  $('.crew-table tbody',form).insertAdjacentHTML('beforeend',rows.map(row).join(''));
  closeDialog();
  updated(form);
  inputs(entries(form).at(-1))[0].focus();
}
export function editCrew(el) {
  const form=el.form;
  if(!form||form.inert)return;
  const action=el.dataset.action;
  if(action==='crew-import')return openBatch(form);
  const tbody=$('.crew-table tbody',form);
  let focus;
  if(action==='crew-add'){
    if(entries(form).length>=crewLimit)return;
    tbody.insertAdjacentHTML('beforeend',row());
    focus=tbody.lastElementChild;
  }else if(action==='crew-remove'){
    const tr=el.closest('tr');
    focus=tr.nextElementSibling||tr.previousElementSibling;
    tr.remove();
    if(!focus){tbody.innerHTML=row();focus=tbody.firstElementChild}
  }
  updated(form);
  inputs(focus)[0].focus();
}
