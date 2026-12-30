import {ARTWORK,SERIES} from './alpaca.mjs';
import {esc} from './ui.mjs';
import {uuid} from './graph.mjs';

export function batchDesk(root,{rows,active,give,refresh}){
  const $=s=>root.querySelector(s);
  const recipients=new Set(),items=new Map();
  let visible=[],filtered=[],jobs=[],busy=false,done=0,total=0,defaultQty=1;
  const name=r=>r.name||r.mail||r.id;
  const label=a=>'#'+a.serial+' '+a.title;
  const matches=(q,values)=>values.some(v=>String(v||'').toLowerCase().includes(q.trim().toLowerCase()));
  root.innerHTML=`<form class="batch-editor">
    <div class="sticker-layout">
      <section><h3>选择账号</h3>
        <input type="search" data-find-user placeholder="搜索姓名、邮箱或账号" aria-label="搜索账号">
        <div class="actions"><button type="button" class="text-link" data-all>全选账号</button>
          <button type="button" class="text-link" data-filtered>全选搜索结果</button>
          <button type="button" class="text-link" data-clear>清空选择</button></div>
        <div data-people></div>
      </section>
      <section><h3>选择贴纸</h3>
        <div class="batch-tools batch-art-filters"><input type="search" data-find-art placeholder="搜索编号或名称" aria-label="搜索贴纸">
          <select data-art-series aria-label="贴纸系列"><option value="">全部系列</option>${SERIES.map(s=>`<option value="${esc(s)}">${esc(s)}</option>`).join('')}</select>
          <select data-type aria-label="贴纸类型"><option value="">全部贴纸</option><option value="static">静态</option><option value="motion">动态</option><option value="picked">已选贴纸</option></select>
        </div>
        <div class="actions batch-art-actions">
          <button type="button" class="text-link" data-art-all>全选全部贴纸</button>
          <button type="button" class="text-link" data-art-filtered>全选筛选结果</button>
          <button type="button" class="text-link" data-art-remove>取消选中筛选结果</button>
          <button type="button" class="text-link" data-art-clear>清空贴纸</button>
        </div>
        <div class="batch-quantity">
          <label>统一数量<input type="number" min="1" max="999" step="1" value="1" data-quantity></label>
          <button type="button" class="btn secondary small" data-apply>应用到全部已选</button>
          <button type="button" class="text-link" data-apply-visible>仅应用到筛选内已选</button>
        </div>
        <p class="help" data-art-status aria-live="polite"></p>
        <p class="help">每款数量按每人计算，范围为 1 至 999 张。</p>
        <div data-art-list></div>
      </section>
    </div>
    <label class="field"><span>赠送原因（选填）</span><input name="reason" maxlength="120"></label>
    <div class="actions"><strong data-total aria-live="polite"></strong><button class="btn primary" type="submit">核对赠送清单</button></div>
  </form>
  <section data-review hidden></section>`;
  const form=$('form'),review=$('[data-review]'),people=$('[data-people]'),arts=$('[data-art-list]');
  const each=()=>[...items.values()].reduce((n,x)=>n+Number(x),0);
  const summary=()=>`已选 ${recipients.size} 个账号，${items.size} 款贴纸，每人 ${each()} 张，共 ${each()*recipients.size} 张`;
  function update(){
    $('[data-total]').textContent=summary();
    $('button[type=submit]').disabled=!recipients.size||!items.size||[...items.values()].some(n=>!Number.isInteger(+n)||+n<1||+n>999);
    $('[data-all]').disabled=recipients.size===rows.length;
    $('[data-filtered]').disabled=visible.every(r=>recipients.has(r.id));
    $('[data-clear]').disabled=!recipients.size;
    const picked=filtered.filter(a=>items.has(a.key)).length;
    $('[data-art-status]').textContent=`筛选结果 ${filtered.length} 款，已选 ${picked} 款，全部已选 ${items.size} 款`;
    $('[data-art-all]').disabled=items.size===ARTWORK.length;
    $('[data-art-filtered]').disabled=picked===filtered.length;
    $('[data-art-remove]').disabled=$('[data-apply-visible]').disabled=!picked;
    $('[data-art-clear]').disabled=$('[data-apply]').disabled=!items.size;
  }
  function showPeople(){
    visible=rows.filter(r=>matches($('[data-find-user]').value,[r.name,r.mail,r.id]));
    people.innerHTML=visible.map(r=>`<label><input type="checkbox" value="${esc(r.id)}" ${recipients.has(r.id)?'checked':''}>
      <span translate="no">${esc(name(r))}<small>${esc(r.mail||r.id)}</small></span></label>`).join('')||'<p>未找到账号</p>';
    update();
  }
  function showArt(){
    const type=$('[data-type]').value,series=$('[data-art-series]').value;
    filtered=ARTWORK.filter(a=>(!series||series===a.series)&&(!type||(type==='picked'?items.has(a.key):type===(a.animated?'motion':'static')))&&
      matches($('[data-find-art]').value,[label(a),a.en]));
    arts.innerHTML=filtered.map(a=>`<div class="batch-item">
        <label><input type="checkbox" value="${esc(a.key)}" ${items.has(a.key)?'checked':''}>
        <img loading="lazy" width="46" height="46" src="${a.thumb}" alt="">
        <span>${esc(label(a))}<small>${esc(a.series)} / ${a.animated?'动态':'静态'}</small></span></label>
        <input type="number" value="${esc(items.get(a.key)??defaultQty)}" min="1" max="999" step="1" required
          aria-label="${esc(label(a))} 数量" ${items.has(a.key)?'':'disabled'}></div>`).join('')||'<p>未找到贴纸</p>';
    update();
  }
  $('[data-find-user]').oninput=showPeople;
  $('[data-find-art]').oninput=showArt;
  $('[data-type]').onchange=showArt;
  $('[data-art-series]').onchange=showArt;
  const quantity=$('[data-quantity]');
  function selectArt(scope){
    if(!quantity.reportValidity())return;
    const n=quantity.valueAsNumber||defaultQty;
    for(const a of scope)if(!items.has(a.key))items.set(a.key,n);
    showArt();
  }
  function applyQty(scope){
    if(!quantity.value)quantity.value=defaultQty;
    if(!quantity.reportValidity())return;
    for(const a of scope)if(items.has(a.key))items.set(a.key,quantity.valueAsNumber);
    showArt();
  }
  quantity.oninput=()=>{if(quantity.validity.valid&&quantity.value)defaultQty=quantity.valueAsNumber};
  quantity.onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();applyQty(ARTWORK)}};
  $('[data-art-all]').onclick=()=>selectArt(ARTWORK);
  $('[data-art-filtered]').onclick=()=>selectArt(filtered);
  $('[data-art-remove]').onclick=()=>{filtered.forEach(a=>items.delete(a.key));showArt()};
  $('[data-art-clear]').onclick=()=>{items.clear();showArt()};
  $('[data-apply]').onclick=()=>applyQty(ARTWORK);
  $('[data-apply-visible]').onclick=()=>applyQty(filtered);
  $('[data-all]').onclick=()=>{rows.forEach(r=>recipients.add(r.id));showPeople()};
  $('[data-filtered]').onclick=()=>{visible.forEach(r=>recipients.add(r.id));showPeople()};
  $('[data-clear]').onclick=()=>{recipients.clear();showPeople()};
  people.onchange=({target:t})=>{if(t.checked)recipients.add(t.value);else recipients.delete(t.value);update()};
  arts.oninput=({target:t})=>{
    const row=t.closest('.batch-item'),box=row.querySelector('[type=checkbox]'),qty=row.querySelector('[type=number]');
    qty.disabled=!box.checked;
    if(t===box&&box.checked)qty.value=defaultQty;
    if(box.checked)items.set(box.value,qty.value);
    else{
      items.delete(box.value);qty.value=1;
      if($('[data-type]').value==='picked')showArt();
    }
    update();
  };
  showPeople();showArt();
  form.onsubmit=e=>{
    e.preventDefault();if(busy||!active()||$('button[type=submit]').disabled)return;
    const reason=form.elements.reason.value.trim(),chosen=rows.filter(r=>recipients.has(r.id));
    const designs=ARTWORK.filter(a=>items.has(a.key));
    jobs=chosen.map(row=>({row,gifts:designs.map(a=>({id:uuid(),key:a.key,count:+items.get(a.key),reason}))}));
    total=jobs.length;done=0;
    form.hidden=true;review.hidden=false;
    review.innerHTML=`<h3>核对赠送清单</h3><strong>${summary()}</strong>
      <details open><summary>赠送账号清单</summary><div class="batch-preview" translate="no">${chosen.map(r=>esc(name(r)+' / '+(r.mail||r.id))).join('<br>')}</div></details>
      <div class="batch-preview">${designs.map(a=>esc(label(a))+' × '+items.get(a.key)).join('<br>')}</div>
      ${reason?'<p translate="no">'+esc(reason)+'</p>':''}
      <div role="status" data-progress></div>
      <div class="actions"><button type="button" class="btn secondary" data-back>返回修改</button>
      <button type="button" class="btn primary" data-send>确认批量赠送</button></div>`;
    $('[data-back]').onclick=()=>{review.hidden=true;form.hidden=false};
    $('[data-send]').onclick=send;
    review.scrollIntoView({block:'nearest'});
  };
  async function send(){
    if(busy||!active()||!jobs.length)return;
    busy=true;
    const sendButton=$('[data-send]'),progress=$('[data-progress]'),failures=[];
    $('[data-back]').hidden=true;sendButton.disabled=true;
    const close=root.parentElement.querySelector('[data-batch-toggle]');
    close.disabled=true;
    const queue=jobs.slice();
    async function worker(){
      while(active()&&queue.length){
        const job=queue.shift();
        progress.textContent=`正在赠送 ${done+failures.length} / ${total}`;
        try{await give(job.row,job.gifts);done++}
        catch(error){job.error=error.message;failures.push(job)}
      }
    }
    await Promise.all(Array.from({length:Math.min(queue.length,3)},worker));
    if(!active())return;
    jobs=failures;busy=false;close.disabled=false;
    if(jobs.length){
      progress.innerHTML=`已完成 ${done} / ${total}，以下账号尚未确认。<div class="batch-preview">${jobs.map(j=>esc(name(j.row)+' / '+j.error)).join('<br>')}</div>`;
      sendButton.disabled=false;sendButton.textContent='仅重试未完成账号';
    }else{
      sendButton.hidden=true;progress.textContent=`赠送完成，共 ${total} 个账号，${total*each()} 张。`;
      await refresh(progress.textContent);
    }
  }
}
