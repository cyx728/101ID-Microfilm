import {editor} from './editor.mjs';
import {filmName} from './rules.mjs';
import { $, $$, esc, button, fmtTime } from './ui.mjs';
import { receiptLabels, stageLabel, reviewLabel } from './envelope.mjs';
import { translate } from './i18n.mjs';

export const ackLabel=r=>({sending:'发信结果待核对',sent:'邮件已受理',failed:'发信失败',unknown:'发信结果待核对'})[r.ack?.state]||'尚未发邮件';
export const selectedReceipts=()=>$$('#office-rows [data-receipt-id]:checked').map(box=>box.value);
export function updateSelection(el){
  const root=el.closest('#office-rows');
  if(!root)return;
  const boxes=$$('[data-receipt-id]',root),all=$('[data-receipt-all]',root);
  if(!all)return;
  if(el===all)for(const box of boxes)box.checked=all.checked;
  const count=boxes.filter(box=>box.checked).length;
  all.checked=count===boxes.length;
  all.indeterminate=count>0&&count<boxes.length;
  $('[data-receipt-count]',root).textContent='已选 '+count+' 条';
  $('[data-action="ms-batch-ack"]',root).disabled=!count;
}
export function archiveRows(entries){
  if(!entries.length)return '<p class="help">没有符合条件的归档记录。</p>';
  return `<div class="ack-batch">
    <label class="choice-line"><input type="checkbox" data-receipt-all>全选当前结果</label>
    <small role="status" data-receipt-count>已选 0 条</small>
    <button type="button" class="btn primary small" data-action="ms-batch-ack" disabled>批量发送回执</button>
  </div>${entries.map(e=>`<div class="ms-row ack-row">
    <label><input data-receipt-id type="checkbox" value="${esc(e.id)}">
      <span><strong translate="no">${esc(filmName(e.snapshot))}</strong><small>${stageLabel[e.stage]} – <span translate="no">${esc(e.author.name||e.author.mail)}</span> – ${fmtTime(e.receivedAt)} – ${ackLabel(e)}</small></span>
    </label>
    <span class="ack-state" data-status="${esc(e.review)}">${reviewLabel[e.review]}</span>
    <button type="button" class="text-link" data-action="ms-review" data-id="${esc(e.id)}">查看与修改</button>
    <button type="button" class="btn secondary small" data-action="ms-ack" data-id="${esc(e.id)}">${e.ack?'重发回执':'发送回执'}</button>
  </div>`).join('')}`;
}
export function receiptForm(rows,scan=false){
  const count=rows.length;
  const repeat=rows.filter(r=>r.ack&&r.ack.state!=='failed').length;
  const revise=rows.filter(r=>r.review==='revise').length;
  const choice=revise?(revise===count?'revise':''):'accepted';
  const label=scan?'确认同步并发送':count>1?'确认发送 '+count+' 封':'确认发送';
  return `<div class="modal-content ms-record">
    <h2 id="dialog-title">${scan?'同步并发送回执':count>1?'批量发送回执':'发送回执'}</h2>
    <p>${scan?'仅向本次新归档记录的投稿人逐条发信。待归档及历史记录不会发信。':
      count>1?'所选 '+count+' 条记录将使用同一状态和注释。每条记录单独发信，收件人互不可见。':'请核对作品和收件人，确认后将从你的学校邮箱发信。'}</p>
    <form id="ms-send-ack" class="stack-form" data-scan="${scan}">
      ${scan?'':`<ul class="ack-targets">${rows.map(r=>`<li>
        <input type="hidden" name="receipt" value="${esc(r.id)}">
        <strong><span translate="no">${esc(filmName(r.snapshot))}</span> – ${stageLabel[r.stage]}</strong>
        <small>${esc(r.author.mail)} – ${fmtTime(r.receivedAt)} – ${ackLabel(r)}</small>
        </li>`).join('')}</ul>`}
      <fieldset class="ack-options"><legend>回执状态</legend>
        ${Object.entries(receiptLabels).map(([key,label])=>`<label><input type="radio" name="review" value="${key}" ${key===choice?'checked autofocus':''} required><span translate="no"><span lang="zh-CN">${label}</span><span lang="en">${translate(label)}</span></span></label>`).join('')}
      </fieldset>
      ${editor('comment','中文注释（选填）',count===1?rows[0].ack?.comment:'','填写给投稿人的说明或需要修改的具体内容…',1200,3)}
      ${editor('commentEn','英文注释（选填）',count===1?rows[0].ack?.commentEn:'','Add a note or describe the changes requested…',1200,3)}
      <p class="help">回执以中英双语发送。注释可填一种或两种语言，按原文写入邮件正文、PDF 和 JSON。内部备注不会发送。</p>
      ${repeat?`<label class="choice-line ms-warning"><input type="checkbox" name="resend" required><span>其中 ${repeat} 条已发信或结果待核对。我已核对已发送邮件，确认需要重发。</span></label>`:''}
      <div class="actions">${button('取消','close','','secondary')}<button type="submit" class="btn primary">${label}</button></div>
    </form>
  </div>`;
}
export function receiptReport(rows,{sent,issues}){
  const index=new Map(rows.map(r=>[r.id,r]));
  return `<div class="modal-content ms-record"><h2 id="dialog-title">回执发送结果</h2>
    <p>Outlook 已受理 ${sent.length} 封，另有 ${issues.length} 条需要核对。</p>
    <ul class="ack-targets">${issues.map(({id,message})=>{
      const r=index.get(id);
      return `<li><strong><span translate="no">${esc(filmName(r.snapshot))}</span> – ${stageLabel[r.stage]}</strong><small>${esc(r.author.mail)} – ${esc(message)}</small></li>`;
    }).join('')}</ul>
    <p class="help">请先核对 Outlook 已发送邮件，避免重复发送。已归档的材料会保留。</p>
    <div class="actions">${button('完成','close')}</div></div>`;
}
