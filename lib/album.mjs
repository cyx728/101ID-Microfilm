import { SERIES,STILLS,findStill,illustrationsOf } from './alpaca.mjs';
import { collectionOf,sent,stages } from './receipt.mjs';
import { stageById } from './content.mjs';
import { state,featureIllustration,canParticipate } from './data.mjs';
import { icon,esc,fmtTime,showDialog,getDialog,working,notify } from './ui.mjs';

const number=art=>String(art.index+1).padStart(3,'0');
const spread=8;
const own=()=>canParticipate()?collectionOf(state.projects):[];
const albumLink=(name='打开插画册')=>`<button type="button" class="text-link" data-action="album-open">${name} ${icon('next',16)}</button>`;
export function rewardPanel(record) {
  if(!sent(record))return `<p class="album-pending receipt-pair" translate="no"><span lang="zh-CN">投递成功后，插画会收进个人主页的收藏册。</span><span lang="en">Your illustration will join your album after delivery.</span></p>`;
  const cards=illustrationsOf(record).map(({key})=>findStill(key));
  return `<section class="earned" aria-label="本次获得的插画">
    <div><strong class="receipt-pair" translate="no"><span lang="zh-CN">已收进插画册 – ${cards.length} 张</span><span lang="en">Added to your album – ${cards.length}</span></strong>${albumLink('查看全部')}</div>
    <div class="earned-list">${cards.map(art=>`<button type="button" data-action="album-look" data-art="${art.key}" aria-label="查看插画 ${art.title}">
      <img src="${art.thumb}" alt="${art.alt}"><span class="receipt-pair" translate="no"><span lang="zh-CN">${art.title}</span><span lang="en">${art.en}</span></span><b>#${number(art)}</b></button>`).join('')}</div>
  </section>`;
}

function filterCards(all,series){
  return series?all.filter(c=>c.art.series===SERIES[series-1]):all;
}
function mount(card,featured){
  const {art}=card;
  return `<button type="button" data-action="album-look" data-art="${art.key}" class="album-print" aria-label="查看第 ${number(art)} 号插画，${art.title}">
    <img width="512" height="288" src="${art.thumb}" alt="${art.alt}">
    <span><strong>${art.title}</strong><b>#${number(art)}</b></span>
    ${featured===art.key?`<span class="album-favorite" title="正在个人主页展示">${icon('check',14)}<span class="sr-only">正在展示</span></span>`:''}
  </button>`;
}
function emptyAlbum(all,series){
  const heading=all.length?'这一辑还没有收集到插画':'收集你的片场记忆';
  const description=all.length?'试试别的系列，或在下次提交时抽取新插画。':canParticipate()?
    '正式提交任务后，每项新完成的任务都会带来一张随机插画。再次打开相册，也能看到以前回执上的画。':
    '使用本校账号登录并提交任务，获得的插画会保存在这里。';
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
  const visible=cards.slice(page*spread,(page+1)*spread);
  const leaf=(start)=>`<div class="album-leaf">${Array.from({length:4},(_,i)=>{
    const card=visible[start+i];
    return card?mount(card,featured):`<span class="album-slot" aria-hidden="true">${icon('film',24)}</span>`;
  }).join('')}</div>`;
  return `<div class="collection" data-series="${series}" data-page="${page}">
    <header><h2 id="dialog-title">小羊驼插画册</h2>
      <span>已集齐 ${all.length} / ${STILLS.length} 张</span></header>
    <div class="album-filters" role="group" aria-label="按系列筛选插画">
      ${['全部',...SERIES].map((s,i)=>`<button type="button" data-action="album-filter" data-series="${i}" aria-pressed="${i===series}">${s} <span>${filterCards(all,i).length}</span></button>`).join('')}
    </div>
    <div class="album-binding">${visible.length?leaf(0)+leaf(4):emptyAlbum(all,series)}</div>
    <footer>
      <span>${visible.length?'点击插画可放大、下载或设为主页展示':'提交成功后自动收藏'}</span>
      ${visible.length?`<div>${turnButton(-1,page===0)}<strong>${page+1} / ${pages}</strong>${turnButton(1,page===pages-1)}</div>`:''}
    </footer>
  </div>`;
}

export function albumDetail(cards,key,featured,series=0){
  const index=cards.findIndex(c=>c.art.key===key);
  if(index<0)throw new Error('没有找到这张已获得的插画。');
  const {art,at,task,stage,title,count}=cards[index];
  const from=stageById(stage)?.tasks.find(t=>t.key===task)?.title||stages[stage]||'活动回执';
  const pinned=featured===key;
  return `<div class="album-detail" data-art="${art.key}" data-series="${series}" data-page="${Math.floor(index/spread)}">
    <div class="album-full"><img src="${art.src}" alt="${art.alt}" width="1440" height="810">
      ${cards.length>1?turnButton(-1,false,true)+turnButton(1,false,true):''}</div>
    <div class="album-meta">
      <div><h2 id="dialog-title">${art.title} <span>#${number(art)}</span></h2>
        <p>${art.series}　–　${fmtTime(at)}${count>1?'　–　已获得 '+count+' 次':''}</p>
        <p>${title?'<span translate="no">《'+esc(title)+'》</span> – ':''}${esc(from)}</p>
      </div>
      <div class="album-options">
        <button type="button" class="btn primary small" data-action="album-pin" aria-pressed="${pinned}">${pinned?'取消主页展示':'设为主页展示'}</button>
        <a href="${art.src}" download="小羊驼-${number(art)}-${art.title}.webp" class="btn secondary small">${icon('download',16)} 下载插画</a>
        <button type="button" class="text-link" data-action="album-back">返回插画册</button>
      </div>
    </div>
  </div>`;
}

// Modal navigation is scoped to this particular album and never persisted in
// the browser. Rebuild from the current account even after switching tabs.
export async function albumAction(el,refreshRoom){
  const modal=getDialog(),root=modal.querySelector('.collection,.album-detail');
  const all=own(),series=Number(root?.dataset.series)||0,page=Number(root?.dataset.page)||0;
  const cards=filterCards(all,series),key=root?.dataset.art;
  const show=(filter,number)=>showDialog(albumSpread(all,state.user?.featured,filter,number),'album-modal');
  const detail=chosen=>showDialog(albumDetail(cards,chosen,state.user?.featured,series),'illustration-modal');
  const focus=selector=>modal.querySelector(selector)?.focus({preventScroll:true});
  switch(el.dataset.action){
    case 'album-open': show(0,0);break;
    case 'album-filter':
      show(Number(el.dataset.series),0);
      focus('[aria-pressed="true"]');break;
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
