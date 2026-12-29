import { state } from './data.mjs';
import { STAGES, stagePath, siteName } from './content.mjs';
import { TRACKS } from './rules.mjs';
import { icon, $, $$, link, showDialog } from './ui.mjs';
import { suspendMusic } from './music.mjs';
import { STILLS } from './alpaca.mjs';

const count = n => String(n).padStart(2,'0');
function gallery(art, expanded = false) {
  const img = `<img src="${art.src}" alt="${art.alt}" width="1440" height="810" ${expanded?'':'loading="lazy"'}>`;
  return `<figure class="still-gallery" data-index="${art.index}" aria-label="小羊驼片场花絮">
    ${expanded ? img : `<button class="still-zoom" type="button" aria-label="放大查看小羊驼插画" aria-haspopup="dialog">${img}</button>`}
    <figcaption>
      <span aria-live="polite" aria-atomic="true"><strong>${art.title}</strong><span>${count(art.index+1)} / ${STILLS.length}</span></span>
      <button class="round" type="button" data-step="-1" aria-label="上一张小羊驼插画">${icon('prev',18)}</button>
      <button class="round" type="button" data-step="1" aria-label="下一张小羊驼插画">${icon('next',18)}</button>
    </figcaption>
  </figure>`;
}

function bindGallery(panel, source) {
  const update = index => {
    const art = STILLS[index], img = panel.querySelector('img');
    panel.dataset.index = index;
    img.alt = art.alt;
    img.src = art.src;
    panel.querySelector('strong').textContent = art.title;
    panel.querySelector('strong + span').textContent = count(index+1)+' / '+STILLS.length;
    source?.(index);
  };
  const step = delta => update((Number(panel.dataset.index)+delta+STILLS.length)%STILLS.length);
  panel.addEventListener('click',event => {
    const button = event.target.closest('button');
    if (button?.dataset.step) step(Number(button.dataset.step));
    if (button?.classList.contains('still-zoom')) {
      showDialog(`<h2 class="sr-only" id="dialog-title">小羊驼片场花絮</h2>${gallery(STILLS[panel.dataset.index],true)}`, 'still-dialog');
      const large = $('.still-dialog .still-gallery');
      bindGallery(large,update);
      large.querySelector('[data-step="1"]').focus({preventScroll:true});
    }
  });
  panel.addEventListener('keydown',event => {
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
    event.preventDefault();
    step(event.key === 'ArrowLeft' ? -1 : 1);
  });
}

export function home() {
  return `<section class="home-screen hero" id="opening" aria-label="微电影节主视觉">
    <div class="hero-pictures" aria-hidden="true">
      <picture class="shot shot-0 on"><source media="(max-width: 760px)" srcset="./assets/curtain-small.webp">
        <img src="./assets/curtain.webp" alt="" fetchpriority="high" decoding="sync"></picture>
      <picture class="shot shot-1"><img src="./assets/campus.webp" alt="" fetchpriority="low"></picture>
      <picture class="shot shot-2"><img src="./assets/alpaca/slate.webp" alt="" fetchpriority="low"></picture>
    </div>
    <div class="hero-layout wrap">
      <div class="hero-copy">
        <p class="festival-label"><span class="rule-star" aria-hidden="true"></span>北京一零一中国际部第二届微电影节</p>
        <h1>下一帧</h1>
        <p class="hero-english" lang="en">THE NEXT FRAME</p>
        <p class="tagline">光影青春，我们的<span>101</span>种可能</p>
        <div class="hero-buttons">
          <a class="btn gold" href="#/register">${state.available?'立即报名':'报名须知'} ${icon('upRight',18)}</a>
          <button class="play-button" data-action="trailer"><span>${icon('play', 18)}</span>观看宣传片</button>
        </div>
      </div>
    </div>
    <div class="hero-foot wrap">
      <div class="season">${icon('calendar', 18)}<span>2026.12.28</span><i></i><span>2027.06</span></div>
      <button class="discover" data-action="discover" aria-label="向下浏览参赛单元"><span>向下探索</span>${icon('down', 18)}</button>
      <div class="shot-controls" aria-label="切换主视觉">
        <span class="shot-count" aria-live="polite"><b>01</b><i></i>03</span>
        <button class="round" data-action="shot-prev" aria-label="上一张主视觉">${icon('prev',17)}</button>
        <button class="round" data-action="shot-next" aria-label="下一张主视觉">${icon('next',17)}</button>
      </div>
    </div>
  </section>
  <section class="home-screen units light" id="units" aria-labelledby="units-title">
    <div class="wrap home-inset">
      <div class="section-heading reveal">
        <h2 id="units-title">两条赛道，一个舞台</h2>
        <p>全体在校学生和老师均可参加。个人或组队创作，建议每组不超过 8 人。同一作品只能投一个单元。</p>
      </div>
      <div class="unit-grid reveal">
        ${Object.entries(TRACKS).map(([id, item], i) => `<a class="unit" href="#/register?track=${id}">
          <img src="./assets/alpaca/${['script','imagine','screen'][i]}.webp" loading="lazy" alt="">
          <div class="unit-label"><span>0${i+1}</span><span class="round">${icon('upRight',18)}</span></div>
          <div class="unit-copy"><p lang="en">${item.en}</p><h3>${item.title}</h3><div>${item.text}</div></div>
        </a>`).join('')}
      </div>
      <div class="unit-foot"><span>${icon('film', 19)}竞赛影片　MP4 / MOV　·　1080p 及以上　·　16:9</span><a class="text-link" href="#/stage/prepare">查看准备事项 ${icon('right',16)}</a></div>
    </div>
  </section>
  <section class="home-screen program light" id="program" aria-labelledby="program-title">
    <div class="wrap home-inset program-grid">
      <div class="program-info reveal">
        <h2 id="program-title">从启幕到红毯</h2>
        <p>沿着五个时间节点，跟进任务、整理创作材料，完成作品提交。意向报名自愿填写，正式参赛请随作品提交网页生成的参赛报名表。</p>
        ${gallery(STILLS[Math.floor(Math.random()*STILLS.length)])}
        <a href="./assets/resources/festival.ics" class="text-link calendar-link" download="微电影节启幕与投稿日历.ics">${icon('calendar',17)} 下载启幕与投稿日历 ${icon('download',16)}</a>
      </div>
      <div class="program-list reveal">${STAGES.map(s => `<a href="${stagePath(s.id)}">
        <div><time>${s.compact}</time><h3>${s.title}</h3></div>
        <span class="round">${icon('upRight', 20)}</span></a>`).join('')}</div>
    </div>
  </section>
  <section class="home-screen awards" id="awards" aria-labelledby="award-title">
    <div class="wrap home-inset award-grid">
      <div class="award-body reveal">
        <h2 id="award-title">金荷奖</h2>
        <p>2027 年 6 月，走上红毯，一起揭晓年度评审团大奖、单元核心奖、个人单项奖和共创与贡献奖。</p>
        <div class="rating"><span><b>50<small>%</small></b>专家评审</span><span><b>20<small>%</small></b>教师评审</span><span><b>30<small>%</small></b>学生评审</span></div>
        <p class="award-note">AI 影像单元首要考察作者的创作决策，拒绝一键成片。</p>
        ${link('查看典礼进程', stagePath('awards'), 'gold')}
      </div>
      <div class="award-art reveal">
        <img src="./assets/film.webp" loading="lazy" alt="胶片中的羊驼从创作走向红毯">
        <p>下一帧，由你开场。</p>
      </div>
    </div>
    <div class="co-create wrap">${icon('spark', 16)}<span>幕后的共创机会</span><p>学生组委会和任务集市提供 20 余个任务包，涵盖策展、传播、典礼与评审协调。具体认领方式请留意组委会通知。</p></div>
  </section>`;
}

let shot = 0;
export function moveShot(direction) {
  const pictures = $$('.shot');
  if (!pictures.length) return;
  shot = (shot + direction + pictures.length) % pictures.length;
  pictures.forEach((node, index) => node.classList.toggle('on', index === shot));
  $('.shot-count b').textContent = '0' + (shot + 1);
}
export function showTrailer() {
  suspendMusic();
  const captions = document.querySelector('meta[name="festival-service"]').dataset.captions || './assets/trailer.vtt';
  showDialog(`<h2 class="sr-only" id="dialog-title">${siteName}宣传片</h2>
    <video controls autoplay playsinline preload="metadata" poster="./assets/campus.webp" src="./assets/trailer.mp4" aria-label="电影节宣传片">
    <track kind="captions" srclang="zh" label="中文（画面说明）" src="${captions}"></video>`, 'trailer-dialog');
  $('video').play().catch(() => {});
}
// Native scroll snapping handles touch and keyboard. A small mouse-wheel step
// otherwise often springs back to the same section on desktop browsers.
function wheelSections() {
  let last=0, accumulated=0, lockedUntil=0, direction=0;
  const onWheel=event=>{
    if(event.defaultPrevented || !event.cancelable || event.ctrlKey || event.shiftKey || event.metaKey ||
      !event.deltaY || Math.abs(event.deltaX)>Math.abs(event.deltaY) ||
      document.querySelector('dialog[open],#header.expanded,.stage-toggle[aria-expanded="true"]') ||
      event.target.closest?.('input,textarea,select,video,[contenteditable]')) return;
    const now=performance.now();
    const sign=Math.sign(event.deltaY);
    const gap=now-last;
    const nextGesture=sign!==direction || gap>165;
    last=now;
    if(nextGesture) {
      accumulated=0;
      if(now>=lockedUntil) lockedUntil=0;
    }
    direction=sign;
    // Long sections stay readable. A landing at their lower edge lets the user
    // reach every item before the next section starts, even at 200% zoom.
    const y=window.scrollY;
    const end=Math.max(0,document.documentElement.scrollHeight-innerHeight);
    const points=[0];
    for(const screen of $$('.home-screen')) {
      const rect=screen.getBoundingClientRect();
      const start=rect.top+y;
      if(start>0)points.push(start);
      const extra=rect.height-innerHeight;
      if(extra>40){
        const n=Math.ceil(extra/(innerHeight*.78));
        for(let i=1;i<=n;i++) points.push(start+extra*i/n);
      }
    }
    points.push(end);
    const target=sign>0 ? points.find(v=>v>y+3) : points.reverse().find(v=>v<y-3);
    if(target===undefined)return;
    event.preventDefault();
    if(now<lockedUntil || (!nextGesture && lockedUntil && gap<90))return;
    accumulated+=Math.abs(event.deltaY)*(event.deltaMode===1?16:event.deltaMode===2?innerHeight:1);
    if(accumulated<26 && event.deltaMode===0) return;
    accumulated=0;
    lockedUntil=now+590;
    window.scrollTo({top:target,behavior:'smooth'});
  };
  window.addEventListener('wheel',onWheel,{passive:false});
  return ()=>window.removeEventListener('wheel',onWheel);
}
export function initHome() {
  shot = 0;
  bindGallery($('#program .still-gallery'));
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const stopWheel=reduced?null:wheelSections();
  let observer;
  if (!reduced && 'IntersectionObserver' in window) {
    observer = new IntersectionObserver(entries => {
      entries.filter(e => e.isIntersecting).forEach(entry => {
        entry.target.classList.remove('pre-reveal');
        observer.unobserve(entry.target);
      });
    }, { threshold: 0.06 });
    $$('.reveal').forEach(el => { el.classList.add('pre-reveal'); observer.observe(el); });
  }
  return ()=>{observer?.disconnect();stopWheel?.();};
}
