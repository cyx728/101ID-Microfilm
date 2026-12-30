import {ARTWORK,findArtwork} from './alpaca.mjs';
import {esc,fmtTime,icon} from './ui.mjs';
import {stages} from './receipt.mjs';
import {stageById} from './content.mjs';
import {uuid} from './graph.mjs';
import {batchDesk} from './sticker-batch.mjs';

const label=a=>'#'+a.serial+' '+a.title;
function origin(item){
  if(item.source==='daily')return '每日签到';
  if(item.source==='gift')return '特别赠送';
  const stage=stageById(item.source);
  return [stage?.short||stages[item.source]||'活动奖励',item.bonus?'兑换奖励':item.file?'文件奖励':
    stage?.tasks.find(t=>t.key===item.task)?.title].filter(Boolean).join(' / ');
}
export function mountStickers(root,{load,give,guard,cloud=false}){
  root.innerHTML=`<section class="panel profile-card sticker-desk">
    <div class="subheading"><h2>贴纸管理</h2><div class="actions"><button type="button" class="btn primary small" data-batch-toggle disabled>批量赠送</button><button type="button" class="text-link" data-reload>刷新</button></div></div>
    ${cloud?'<p class="help">显示已投稿或已同步的账号。成员登录后同步获取明细，未同步时仅显示已知赠送记录。赠送后请对方刷新个人主页。</p>':''}
    <p role="status" class="help" data-state></p>
    <div data-batch hidden></div>
    <div class="sticker-layout"><div><input type="search" aria-label="搜索账号" placeholder="搜索姓名、邮箱或账号" data-query><div data-users></div></div>
    <div data-detail></div></div></section>`;
  const $=sel=>root.querySelector(sel),desk=$('.sticker-desk'),list=$('[data-users]'),panel=$('[data-detail]'),status=$('[data-state]');
  const active=()=>guard()&&desk.isConnected;
  let rows=[],selected='',busy=false;
  const drawList=()=>{
    const q=$('[data-query]').value.trim().toLowerCase();
    list.innerHTML=rows.filter(a=>[a.name,a.mail,a.id].join(' ').toLowerCase().includes(q)).map(a=>`<button type="button" data-person="${esc(a.id)}" aria-pressed="${selected===a.id}">
      <strong translate="no">${esc(a.name||a.mail||a.id)}</strong><small translate="no">${esc(a.mail||a.id)}</small>
      <span>${a.history?'':'尚未同步 / 已知 ' }${a.unique} 款 / ${a.total} 张</span></button>`).join('')||'<p>未找到账号</p>';
  };
  function detail(){
    const row=rows.find(a=>a.id===selected);
    if(!row){panel.replaceChildren();return}
    panel.innerHTML=`<h3 translate="no">${esc(row.name||row.mail||row.id)}</h3>
      <small translate="no">${esc(row.mail)} / ${esc(row.id)}</small>
      <p>${row.history?'收藏':'尚未同步，仅统计赠送'} ${row.unique} 款 / 共 ${row.total} 张${row.updated?' / '+esc(fmtTime(row.updated)):''}</p>
      <form class="stack-form" data-award>
        <h3>特别赠送</h3>
        <div class="sticker-picker"><img alt="" width="80" height="80">
          <label class="field"><span>选择贴纸</span><select name="art">${ARTWORK.map(a=>`<option value="${esc(a.key)}">${a.animated?'动态':'静态'} ${esc(label(a))} (${row.counts.get(a.key)||0})</option>`).join('')}</select></label>
          <label class="field"><span>数量</span><input type="number" min="1" max="999" value="1" name="qty" required></label></div>
        <label class="field"><span>赠送原因（选填）</span><input name="reason" maxlength="120"></label>
        <button type="submit" class="btn primary">${icon('check',16)}确认赠送</button><p role="status" class="help"></p>
      </form>
      <div class="subheading"><h3>获取明细</h3><select aria-label="筛选来源" data-source><option value="">全部来源</option><option value="daily">每日签到</option><option value="film">报名与投稿</option><option value="gift">特别赠送</option></select></div><div data-ledger></div>`;
    const form=$('[data-award]'),art=form.elements.art,feedback=form.querySelector('p');
    const preview=()=>form.querySelector('img').src=findArtwork(art.value).thumb;
    art.onchange=preview;preview();
    const history=()=>{
      const filter=$('[data-source]').value;
      $('[data-ledger]').innerHTML=row.events.filter(e=>!filter||filter===(['daily','gift'].includes(e.source)?e.source:'film')).map(e=>{
        const a=findArtwork(e.key);
        return `<div class="sticker-event"><img loading="lazy" width="48" height="48" src="${a.thumb}" alt=""><div>
          <strong>${esc(label(a))} × ${e.count||1}</strong>
          <small>${esc(origin(e))} / ${esc(fmtTime(e.at))}</small>
          ${e.receipt?'<small>回执 '+esc(e.receipt)+'</small>':''}${e.reason?'<small translate="no">'+esc(e.reason)+'</small>':''}
          </div></div>`;
      }).join('')||'<p class="help">暂无记录</p>';
    };
    $('[data-source]').onchange=history;history();
    let token=uuid();
    form.oninput=()=>{token=uuid();feedback.textContent=''};
    form.onsubmit=async e=>{
      e.preventDefault();
      if(!active()||busy)return;
      const gift={id:token,key:art.value,count:Number(form.elements.qty.value),reason:form.elements.reason.value.trim()};
      if(!confirm([row.name,row.mail||'',row.id,label(findArtwork(gift.key))+' × '+gift.count,gift.reason,'确认赠送？'].filter(Boolean).join('\n')))return;
      busy=true;desk.inert=true;feedback.textContent='正在赠送…';
      try{
        await give(row,gift);
        if(!active())return;
        token=uuid();feedback.textContent='已赠送';
        await refresh('已赠送 '+gift.count+' 张。');
      }catch(err){feedback.textContent=err.message||'请刷新后核对记录。'}
      finally{busy=false;desk.inert=false}
    };
  }
  async function refresh(prefix=''){
    if(!active())return;
    desk.inert=true;status.textContent=prefix+'正在读取贴纸记录…';
    try{
      const data=await load();
      if(!active())return;
      rows=data.rows.map(row=>{
        const events=[...(row.history||[]),...(row.gifts||[]).map(g=>({...g,source:'gift'}))].filter(e=>findArtwork(e.key)).sort((a,b)=>b.at.localeCompare(a.at));
        const counts=new Map();let total=0;
        for(const e of events){counts.set(e.key,(counts.get(e.key)||0)+(e.count||1));total+=e.count||1}
        return {...row,events,counts,total,unique:counts.size};
      });
      if(!rows.some(a=>a.id===selected))selected=rows[0]?.id;
      drawList();detail();
      $('[data-batch-toggle]').disabled=!rows.length;
      status.textContent=prefix+'共 '+rows.length+' 个账号'+(data.partial?'。部分账号同步失败，请稍后刷新。':'');
    }catch(err){status.textContent=prefix+(err.message||'读取失败，请刷新。')}
    finally{desk.inert=false}
  }
  list.onclick=e=>{const id=e.target.closest('[data-person]')?.dataset.person;if(id&&id!==selected&&!busy){selected=id;drawList();detail()}};
  const toggle=$('[data-batch-toggle]'),batch=$('[data-batch]'),single=$('.sticker-layout');
  toggle.onclick=()=>{
    if(busy||!active())return;
    const opening=batch.hidden;
    batch.hidden=!opening;single.hidden=opening;$('[data-reload]').hidden=opening;
    toggle.textContent=opening?'返回账号明细':'批量赠送';
    if(opening)batchDesk(batch,{rows,active:()=>active()&&!batch.hidden,give,refresh});
    else {batch.replaceChildren();refresh()}
  };
  $('[data-reload]').onclick=()=>refresh();
  $('[data-query]').oninput=drawList;
  refresh();
}
