import {directors,entryOrder} from './entry-form.mjs';
import {bindPen,inkBounds,penHeight,penWidth,strokePath} from './ink.mjs';
import {esc,icon,notify} from './ui.mjs';

export const signatureFields=()=>`<fieldset class="entry-signatures">
  <legend><span>团队全体成员签名</span>
    <span class="signature-summary" aria-live="polite"><span>已签名</span> <strong data-sign-count></strong></span>
  </legend>
  <p class="help">请每位成员核对承诺后本人签名。签名不存入草稿，关闭登记表后清除。</p>
  <div class="signature-list"></div>
</fieldset>`;

function preview(mark){
  if(!mark)return '';
  if(mark.text)return `<span class="signature-text" translate="no">${esc(mark.text)}</span>`;
  const b=inkBounds(mark.strokes);
  return `<svg class="signature-sample" aria-hidden="true" viewBox="${b.left-5} ${b.top-5} ${b.width+10} ${b.height+10}">
    <path d="${mark.strokes.map(strokePath).join(' ')}"/></svg>`;
}
function panel(mark){
  return `<div class="signature-edit">
    <div class="signature-tools">
      <div class="signature-mode" role="group" aria-label="签名方式">
        <button type="button" data-mode="ink">手写</button>
        <button type="button" data-mode="type">键入姓名</button>
      </div>
      <div class="signature-corrections">
        <button type="button" data-undo>撤销一笔</button>
        <button type="button" data-clear>清空</button>
      </div>
    </div>
    <div class="signature-paper" role="img" aria-label="手写签名区">
      <span class="signature-hint">用鼠标、手指或触控笔在此签名</span>
      <svg class="signature-pad" aria-hidden="true" viewBox="0 0 ${penWidth} ${penHeight}" preserveAspectRatio="none"></svg>
    </div>
    <label class="field signature-type" hidden><span>请本人键入姓名</span>
      <input type="text" autocomplete="off" maxlength="60" value="${esc(mark?.text)}">
    </label>
    <div class="signature-actions">
      ${mark?'<button type="button" class="signature-remove" data-remove>移除签名</button>':''}
      <button type="button" class="btn secondary small" data-cancel>取消</button>
      <button type="button" class="btn primary small" data-accept>确认签名</button>
    </div>
  </div>`;
}

// A signature is scoped to one open form. Neither strokes nor typed names
// are named form controls, so the draft serializer never sees them.
export function setupSignatures(form,project){
  const field=form.querySelector('.entry-signatures');
  const list=field.querySelector('.signature-list');
  const director=form.elements.director;
  const people=directors(project),marks=new Map();
  let editing=null;
  const order=()=>entryOrder(project,director.value);
  const button=i=>list.querySelector('[data-sign-member="'+i+'"]');
  function render(){
    const ids=order();
    for(const i of marks.keys())if(!ids.includes(i))marks.delete(i);
    field.querySelector('.signature-summary').hidden=!ids.length;
    field.querySelector('[data-sign-count]').textContent=marks.size+' / '+ids.length;
    list.innerHTML=ids.length?ids.map((i,n)=>{
      const person=people[i],mark=marks.get(i);
      const details=n?[person.className,person.role].filter(Boolean).join(' / '):form.elements.directorClass.value;
      return `<div class="signature-row${mark?' is-signed':''}">
        <button type="button" data-sign-member="${i}" aria-expanded="false">
          <span class="signature-number">${n+1}</span>
          <span class="signature-person">
            <strong translate="no">${esc(person.name)}</strong>
            <span>${n?'':'<span>导演</span>'}<span translate="no">${!n&&details?' / ':''}${esc(details)}</span></span>
          </span>
          ${mark?`<span class="signature-preview">${preview(mark)}</span>`:''}
          <span class="signature-cta">${icon(mark?'success':'edit',16)}<span>${mark?'修改签名':'手写签名'}</span></span>
        </button>
      </div>`;
    }).join(''):'<p class="help">请先在团队成员信息中选择导演。</p>';
    if(editing){
      const active=button(editing.i);
      if(active){
        active.setAttribute('aria-expanded','true');
        active.after(editing.element);
      }else editing=null;
    }
  }
  function reveal(element){
    element.scrollIntoView({block:'nearest',inline:'nearest'});
  }
  function finish(i){
    editing=null;
    render();
    button(i)?.focus({preventScroll:true});
    if(button(i))reveal(button(i));
  }
  function pending(){
    if(!editing)return false;
    reveal(editing.element);
    notify('请先确认或取消当前签名。','error');
    return true;
  }
  function edit(i){
    const trigger=button(i);
    trigger.setAttribute('aria-expanded','true');
    trigger.insertAdjacentHTML('afterend',panel(marks.get(i)));
    const element=trigger.nextElementSibling;
    const find=q=>element.querySelector(q);
    const original=marks.get(i);
    const paper=find('.signature-paper'),typed=find('.signature-type input');
    const pen=bindPen(find('.signature-pad'),original?.strokes||[],refresh);
    let mode=original?.text?'type':'ink';
    editing={i,element};
    function refresh(){
      const writing=mode==='ink';
      paper.hidden=!writing;
      find('.signature-type').hidden=writing;
      for(const b of element.querySelectorAll('[data-mode]'))b.setAttribute('aria-pressed',String(b.dataset.mode===mode));
      find('.signature-hint').hidden=!!pen.lines.length;
      find('[data-undo]').hidden=!writing;
      find('[data-undo]').disabled=!pen.lines.length;
      find('[data-clear]').disabled=writing?!pen.lines.length:!typed.value;
      find('[data-accept]').disabled=writing?!inkBounds(pen.lines):!typed.value.trim();
    }
    function accept(){
      if(find('[data-accept]').disabled)return;
      marks.set(i,mode==='ink'?{strokes:pen.lines}:{text:typed.value.trim()});
      finish(i);
    }
    typed.addEventListener('input',refresh);
    element.addEventListener('keydown',event=>{
      if(event.key==='Escape'){event.preventDefault();event.stopPropagation();finish(i)}
      if(event.key==='Enter'&&event.target===typed){event.preventDefault();accept()}
    });
    element.addEventListener('click',event=>{
      const control=event.target.closest('button');
      if(!control)return;
      const action=control.dataset;
      if(action.mode){
        mode=action.mode;
        refresh();
        if(mode==='type')typed.focus();
      }else if('undo' in action)pen.undo();
      else if('clear' in action){
        if(mode==='ink')pen.clear();
        else {typed.value='';refresh();typed.focus()}
      }else if('remove' in action){marks.delete(i);finish(i)}
      else if('cancel' in action)finish(i);
      else if('accept' in action)accept();
    });
    refresh();
    reveal(trigger.parentElement);
  }
  list.addEventListener('click',event=>{
    const trigger=event.target.closest('[data-sign-member]');
    if(!trigger)return;
    const i=Number(trigger.dataset.signMember);
    if(editing?.i===i)return reveal(editing.element);
    if(!pending())edit(i);
  });
  render();
  return {
    render,
    collect(required){
      if(pending())return null;
      const missing=order().find(i=>!marks.has(i));
      if(required&&missing!==undefined){
        button(missing).focus();
        edit(missing);
        notify('还有成员未签名。请逐一签名，或下载后手写签名再上传。','error');
        return null;
      }
      return new Map(marks);
    }
  };
}
