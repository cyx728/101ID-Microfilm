import { SERIES,STILLS,MOTIONS,ARTWORK,findArtwork,rewardsOf,receiptStill } from './alpaca.mjs';
import { sent,stages } from './receipt.mjs';
import { stageById } from './content.mjs';
import { state,featureIllustration,canParticipate,checkIn,todaySticker,personalCollection } from './data.mjs';
import { icon,esc,fmtTime,showDialog,getDialog,working,notify } from './ui.mjs';

const perLeaf=9,spread=perLeaf*2;
// Keep the series identifiers stable when reordering the filter buttons.
const filters=['全部',...SERIES].map((name,id)=>({name,id}));
filters.splice(1,0,...filters.splice(SERIES.indexOf('动态贴画')+1,1));
const albumLink=(name='打开插画册')=>`<button type="button" class="text-link" data-action="album-open">${name} ${icon('next',16)}</button>`;
const reduced=()=>globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
const preview=art=>art.animated?
  '<picture class="motion-preview"><source media="(prefers-reduced-motion: reduce)" srcset="'+art.poster+'"><img src="'+art.src+'" alt="'+art.alt+'" loading="lazy" width="512" height="512"></picture>':
  '<img width="512" height="288" src="'+art.thumb+'" alt="'+art.alt+'">';
const movieBadge=()=>'<i class="motion-badge" aria-label="动态贴画">'+icon('play',13)+'</i>';

export function rewardPanel(record) {
  if(!sent(record))return `<p class="album-pending receipt-pair" translate="no"><span lang="zh-CN">投递成功后，贴画会收进个人主页的收藏册。</span><span lang="en">Your stickers will appear in your album after delivery.</span></p>`;
  const cards=rewardsOf(record).map(({key})=>findArtwork(key));
  if(!cards.length)return '';
  const cover=receiptStill(record);
  const count=cards.filter(a=>!a.animated).length;
  const animated=cards.length-count,bonus=record.bonusAnimations?.length||0;
  const pair=(zh,en)=>`<span class="receipt-pair" translate="no"><span lang="zh-CN">${zh}</span><span lang="en">${en}</span></span>`;
  const draw=(art,primary=false)=>`<button type="button" data-action="album-look" data-art="${art.key}" aria-label="查看插画 ${art.title}" class="${art===cover?'is-cover':primary&&art.animated?'is-motion':''}">
    <div class="reward-image">${preview(art)}${art.animated?movieBadge():''}</div>
    ${pair(art.title,art.en)}<b>#${art.serial}${art===cover?' '+pair('回执封面','Receipt cover'):''}</b></button>`;
  const lead=cards[0],motion=cards.find(a=>a.animated&&a!==lead);
  const featured=motion?[lead,motion]:[lead];
  const rest=cards.slice(1);
  if(motion)rest.splice(rest.indexOf(motion),1);
  const summary=pair('静态贴画 '+count+' 张 / 动态贴画 '+animated+' 张',
    count+' still sticker'+(count===1?'':'s')+' / '+animated+' animated sticker'+(animated===1?'':'s'));
  const more=rest.length>4;
  return `<section class="earned" aria-label="本次获得的插画">
    <div><strong>${summary}</strong>${albumLink('查看全部')}</div>
    ${bonus?pair('含 '+bonus+' 张兑换奖励','Includes '+bonus+' bonus animated sticker'+(bonus===1?'':'s')):''}
    ${record.carry?pair('已保留 1 张静态额度，下次自动合并兑换。','One unused credit carries over to the next exchange.'):''}
    <div class="earned-list">${featured.map(a=>draw(a,true)).join('')}${more?'':rest.map(a=>draw(a)).join('')}</div>
    ${more?`<details class="earned-more"><summary>${pair('其余 '+rest.length+' 张贴画',rest.length+' more stickers')}</summary>
       <div class="earned-list">${rest.map(a=>draw(a)).join('')}</div></details>`:''}
  </section>`;
}

function filterCards(all,series){
  return series?all.filter(c=>c.art.series===SERIES[series-1]):all;
}
function mount(card,featured){
  const {art}=card;
  return `<button type="button" data-action="album-look" data-art="${art.key}" class="album-print ${art.animated?'is-motion':''}" aria-label="查看第 ${art.serial} 号插画，${art.title}">
    ${preview(art)}${art.animated?movieBadge():''}
    <span><strong>${art.title}</strong><b>#${art.serial}</b></span>
    ${featured===art.key?`<span class="album-favorite" title="正在个人主页展示">${icon('check',14)}<span class="sr-only">正在展示</span></span>`:''}
  </button>`;
}
function emptyAlbum(all,series){
  const heading=all.length?'这一辑还没有收集到插画':'收集你的片场记忆';
  const description=all.length?'试试别的系列，或在下次提交时抽取新插画。':canParticipate()?
    '点击工作室桌上的咖啡杯签到，每天可领取一张随机静态贴纸。提交作品还可获得动态贴画。':
    '使用学校账号登录后，签到和提交作品获得的贴纸都会保存在这里。';
  return `<div class="album-blank">
    <div class="album-stamp">${icon(series===4?'success':'camera',46)}</div>
    <h3>${heading}</h3><p>${description}</p>
    ${all.length ? albumLink('查看全部系列') : canParticipate()?`<a href="${state.projects.length?'#/works':'#/register'}" class="btn primary small">${state.projects.length?'继续创作':'添加作品'} ${icon('right',16)}</a>`:
      state.available&&!state.user&&!state.paper?'<button type="button" data-action="login" class="btn primary small">校内登录</button>':'<a class="text-link" href="#/stage">查看电影节进程</a>'}
  </div>`;
}
const turnButton=(dir,disabled,detail=false)=>`<button class="round" type="button" data-action="album-turn" data-dir="${dir}" aria-label="${dir<0?'上一':'下一'}${detail?'张插画':'页'}" ${disabled?'disabled':''}>${icon(dir<0?'prev':'next',19)}</button>`;

export function albumSpread(all,featured,series=0,requested=0) {
  const cards=filterCards(all,series),pages=Math.max(1,Math.ceil(cards.length/spread));
  const page=Math.max(0,Math.min(requested,pages-1));
  const animated=all.filter(c=>c.art.animated).length;
  const visible=cards.slice(page*spread,(page+1)*spread);
  const leaf=(start)=>`<div class="album-leaf">${Array.from({length:perLeaf},(_,i)=>{
    const card=visible[start+i];
    return card?mount(card,featured):`<span class="album-slot" aria-hidden="true">${icon('film',24)}</span>`;
  }).join('')}</div>`;
  return `<div class="collection" data-series="${series}" data-page="${page}">
    <header><h2 id="dialog-title">小羊驼插画册</h2>
      <span>已集齐 ${all.length} / ${ARTWORK.length} 张</span>
      <span class="album-counts"><span><span>静态贴画</span> ${all.length-animated} / ${STILLS.length}</span><span><span>动态贴画</span> ${animated} / ${MOTIONS.length}</span></span></header>
    <div class="album-filters" role="group" aria-label="按系列筛选插画">
      ${filters.map(({name,id})=>`<button type="button" data-action="album-filter" data-series="${id}" aria-pressed="${id===series}">${name} <span>${filterCards(all,id).length}</span></button>`).join('')}
    </div>
    <div class="album-binding">${visible.length?leaf(0)+leaf(perLeaf):emptyAlbum(all,series)}</div>
    <footer>
      <span>${visible.length?'点击插画可放大、下载或设为主页展示':'签到或提交成功后自动收藏'}</span>
      ${visible.length?`<div>${turnButton(-1,page===0)}<strong>${page+1} / ${pages}</strong>${turnButton(1,page===pages-1)}</div>`:''}
    </footer>
  </div>`;
}

export function albumDetail(cards,key,featured,series=0,claimStatus=''){
  const index=cards.findIndex(c=>c.art.key===key);
  if(index<0)throw new Error('没有找到这张已获得的插画。');
  const {art,at,task,fileId,fileName,stage,title,count,bonus,daily,gift}=cards[index];
  const playing=art.animated&&!reduced();
  const from=gift?'特别赠送'+(cards[index].reason?' / '+cards[index].reason:''):daily?'每日签到':stageById(stage)?.tasks.find(t=>t.key===task)?.title||stages[stage]||'活动回执';
  const pinned=featured===key;
  return `<div class="album-detail" data-art="${art.key}" data-series="${series}" data-page="${Math.floor(index/spread)}">
    <div class="album-full ${art.animated?'motion-stage':''}"><img src="${art.animated&&!playing?art.poster:art.src}" alt="${art.alt}" width="${art.animated?512:1440}" height="${art.animated?512:810}">
      ${cards.length>1?turnButton(-1,false,true)+turnButton(1,false,true):''}</div>
    <div class="album-meta">
      <div><h2 id="dialog-title">${art.title} <span>#${art.serial}</span></h2>
        <p>${art.series} – ${fmtTime(at)}${count>1?' – 已获得 '+count+' 次':''}</p>
        ${claimStatus?`<p class="daily-status" role="status">${icon('success',17)}<strong>${esc(claimStatus)}</strong><span>已存入插画册</span></p>`:
          `<p>${title?'<span translate="no">《'+esc(title)+'》</span> – ':''}${esc(from)}${bonus?' – <span>兑换奖励</span>':''}${fileId?' – '+(fileName?'<span translate="no">'+esc(fileName)+'</span>':'文件奖励'):''}</p>`}
      </div>
      <div class="album-options">
        ${art.animated?'<button type="button" class="btn secondary small" data-action="album-play" aria-pressed="'+playing+'">'+(playing?'暂停播放':'播放贴画')+'</button>':''}
        <button type="button" class="btn primary small" data-action="album-pin" aria-pressed="${pinned}">${pinned?'取消主页展示':'设为主页展示'}</button>
        <a href="${art.gif||art.src}" download="小羊驼-${art.serial}-${art.title}.${art.animated?'gif':'webp'}" class="btn secondary small">${icon('download',16)} ${art.animated?'下载 GIF':'下载插画'}</a>
        <button type="button" class="text-link" data-action="album-back">返回插画册</button>
      </div>
    </div>
  </div>`;
}

// Modal navigation is scoped to this particular album and never persisted in
// the browser. Rebuild from the current account even after switching tabs.
export async function albumAction(el,refreshRoom){
  const modal=getDialog(),root=modal.querySelector('.collection,.album-detail');
  if(el.dataset.action==='album-checkin'){
    if(!canParticipate()||el.disabled)return;
    const account=state.user.id,already=!!todaySticker();
    working(el);
    let reward;
    try {reward=await checkIn()} finally {working(el,false)}
    if(!canParticipate()||state.user.id!==account)return;
    refreshRoom();
    if(!el.isConnected||modal.open)return;
    const status=already?'今日已签到':'签到成功';
    el.focus({preventScroll:true});
    showDialog(albumDetail(personalCollection(),reward.key,state.user.featured,0,status),'illustration-modal');
    return;
  }
  const all=personalCollection(),series=Number(root?.dataset.series)||0,page=Number(root?.dataset.page)||0;
  const cards=filterCards(all,series),key=root?.dataset.art;
  const show=(filter,number)=>showDialog(albumSpread(all,state.user?.featured,filter,number),'album-modal');
  const detail=chosen=>showDialog(albumDetail(cards,chosen,state.user?.featured,series),'illustration-modal');
  const focus=selector=>modal.querySelector(selector)?.focus({preventScroll:true});
  switch(el.dataset.action){
    case 'album-play':{
      const art=cards.find(c=>c.art.key===key)?.art;
      if(!art?.animated)return;
      const run=el.getAttribute('aria-pressed')!=='true';
      root.querySelector('.motion-stage img').src=run?art.src:art.poster;
      el.setAttribute('aria-pressed',String(run));
      el.textContent=run?'暂停播放':'播放贴画';
      break;
    }
    case 'album-open': show(0,0);break;
    case 'album-filter':
      show(Number(el.dataset.series),0);
      focus('[aria-pressed="true"]');
      modal.querySelector('.album-filters [aria-pressed="true"]')?.scrollIntoView({block:'nearest',inline:'nearest'});break;
    case 'album-look':
      detail(el.dataset.art);
      focus('[data-action="album-back"]');break;
    case 'album-back':
      show(series,page);
      focus('[data-art="'+key+'"]');break;
    case 'album-turn':{
      const d=Number(el.dataset.dir);
      if(key){
        const idx=cards.findIndex(c=>c.art.key===key);
        if(idx<0||cards.length<2)return;
        detail(cards[(idx+d+cards.length)%cards.length].art.key);
      }else show(series,page+d);
      focus('[data-dir="'+d+'"]:enabled,[data-dir]:enabled:only-child');
      if(!modal.querySelector('[data-dir="'+d+'"]:enabled'))focus('[data-dir]:enabled');
      break;
    }
    case 'album-pin':{
      if(!key||!canParticipate())return;
      const account=state.user.id,next=state.user.featured===key?'':key;
      working(el);
      try {
        await featureIllustration(next);
        if(state.user?.id!==account)return;
        refreshRoom();
        if(root.isConnected&&modal.open){detail(key);focus('[data-action="album-pin"]')}
        notify(next?'已放入个人主页的相框。':'相框将展示最近获得的插画。');
      } finally {working(el,false)}
      break;
    }
  }
}

export function albumKeys(e){
  if(e.key!=='ArrowLeft'&&e.key!=='ArrowRight')return;
  const modal=getDialog();
  if(!modal.open||!modal.querySelector('.collection,.album-detail'))return;
  e.preventDefault();
  modal.querySelector('[data-dir="'+(e.key==='ArrowLeft'?'-1':'1')+'"]:enabled')?.click();
}
