import {esc,icon,notify} from './ui.mjs';
import {markdown} from './markdown.mjs';

const commands=[
  ['bold','加粗','<b>B</b>','**','**'],
  ['italic','斜体','<i>I</i>','*','*'],
  ['heading','标题','H','## '],
  ['list','列表','<svg viewBox="0 0 18 18" aria-hidden="true"><path d="M6 4h10M6 9h10M6 14h10M2 4h.4M2 9h.4M2 14h.4"/></svg>','- '],
  ['quote','引用','<span>❞</span>','> '],
  ['link','插入链接','<svg viewBox="0 0 18 18" aria-hidden="true"><path d="M7 6.5 10 3.5A3.2 3.2 0 0 1 14.5 8l-3 3m-.5.5-3 3a3.2 3.2 0 0 1-4.5-4.5l3-3m0 4.5 5-5"/></svg>','[','](https://)']
];
export function editor(name,label,value='',placeholder='',max=1200,rows=3,disabled=false){
  const id='md-'+name,lock=disabled?' disabled':'';
  return `<div class="field md-field">
    <label for="${id}">${esc(label)}</label>
    <div class="md-box">
      <div class="md-tools" role="group" aria-label="Markdown 格式">
        ${commands.map(([key,title,glyph])=>`<button type="button" data-md="${key}" aria-label="${title}" title="${title}"${lock}>${glyph}</button>`).join('')}
        <button type="button" data-md="preview" aria-controls="${id}-preview" aria-pressed="false">${icon('eye',16)}<span>预览</span></button>
      </div>
      <textarea id="${id}" name="${name}" rows="${rows}" maxlength="${max}" placeholder="${esc(placeholder)}"${lock}>${esc(value)}</textarea>
      <div id="${id}-preview" class="md-preview rich-text" role="region" tabindex="0" aria-label="格式预览" hidden></div>
      <div class="md-foot"><span>支持 Markdown</span><span data-length>${(value||'').length} / ${max}</span></div>
    </div>
  </div>`;
}
export function changeSelection(text,start,end,key){
  const cmd=commands.find(a=>a[0]===key);if(!cmd)return;
  const [,,,open,close]=cmd;
  const chosen=text.slice(start,end);
  if(close){
    if(start>=open.length&&text.slice(start-open.length,start)===open&&text.slice(end,end+close.length)===close){
      return {start:start-open.length,end:end+close.length,replacement:chosen,a:start-open.length,b:end-open.length};
    }
    const link=key==='link'&&chosen;
    const a=link?end+3:start+open.length;
    return {start,end,replacement:open+chosen+close,a,b:link?a+8:end+open.length};
  }
  start=start===0?0:text.lastIndexOf('\n',start-1)+1;
  const block=text.slice(start,end).split('\n');
  const undo=block.every(line=>line.startsWith(open));
  const replacement=block.map(line=>undo?line.slice(open.length):open+line).join('\n');
  return {start,end,replacement,a:start+replacement.length,b:start+replacement.length};
}
function apply(box,key){
  const area=box.querySelector('textarea'),preview=box.querySelector('.md-preview');
  if(key==='preview'){
    const show=preview.hidden;
    area.hidden=show;preview.hidden=!show;
    const toggle=box.querySelector('[data-md="preview"]');
    toggle.setAttribute('aria-pressed',String(show));
    toggle.querySelector('span').textContent=show?'编辑':'预览';
    for(const btn of box.querySelectorAll('[data-md]:not([data-md=preview])'))btn.disabled=show||area.disabled;
    if(show){
      preview.innerHTML=area.value.trim()?'<div translate="no">'+markdown(area.value)+'</div>':'<p class="help">暂无内容，返回编辑后输入文字。</p>';
      preview.focus({preventScroll:true});
    }else area.focus({preventScroll:true});
    return;
  }
  if(area.disabled||area.hidden)return;
  const {start,end,replacement,a,b}=changeSelection(area.value,area.selectionStart,area.selectionEnd,key);
  if(area.value.length+replacement.length-(end-start)>area.maxLength)return notify('没有足够的剩余字数添加格式。','info');
  area.focus({preventScroll:true});area.setRangeText(replacement,start,end,'end');area.setSelectionRange(a,b);
  // Route format edits through the same draft queue as keyboard input.
  area.dispatchEvent(new Event('input',{bubbles:true}));
}
export function setupEditors(){
  document.addEventListener('input',e=>{
    const area=e.target;
    if(area.matches?.('.md-box textarea'))area.closest('.md-box').querySelector('[data-length]').textContent=area.value.length+' / '+area.maxLength;
  });
  document.addEventListener('click',e=>{
    const btn=e.target.closest('[data-md]');
    if(btn&&!btn.disabled)apply(btn.closest('.md-box'),btn.dataset.md);
  });
  document.addEventListener('keydown',e=>{
    if(!e.target.matches?.('.md-box textarea')||!(e.ctrlKey||e.metaKey)||e.altKey||e.isComposing||e.shiftKey)return;
    const key={b:'bold',i:'italic',k:'link'}[e.key.toLowerCase()];
    if(key){e.preventDefault();apply(e.target.closest('.md-box'),key)}
  });
}
