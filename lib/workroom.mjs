import { chalkboard } from './room-board.mjs';
import { collectionOf } from './receipt.mjs';
import { state, canParticipate, paperMode, festivalTime, todaySticker } from './data.mjs';
import { ARTWORK,STILLS } from './alpaca.mjs';
import { icon, esc } from './ui.mjs';
import { openWindow } from './window.mjs';

// The portrait painting has a reel but no cup. Use the original ceramic cup
// in both layouts, with the same contour for the visible rim and the button.
const cupBox=[14,688,156,140];
const cupShape='M16 708C16 687 123 683 128 705L128 721C175 704 190 772 124 792L122 810C120 829 27 830 24 813Z';
const handleHole='M128 735C161 715 170 766 125 776Z';

// Coordinates are measured on the two independently composed room renders.
// Keep the native button and its outline in one plane, including during motion.
export const layouts={
  landscape:{
    size:[1672,941],desk:617,glass:[1167,49,463,417],transom:[1167,0,463,15],
    board:[487,42,627,453,'M489 43H1112V478H1114V493H488V479H489Z'],
    writing:[531,82,540,362],
    coffee:[...cupBox,cupShape],
    film:[78,622,274,250,'M80 647C80 619 272 615 276 643L275 684Q350 685 350 705L349 733Q346 759 260 757Q215 756 208 739L172 741Q167 713 130 716L130 705Q124 693 83 689Z M120 824L188 811Q180 807 185 796L197 765Q208 751 246 763L331 789 319 827 267 813 273 841 122 870Z'],
    account:[203,343,232,274,'M204 396L225 386 238 368 238 344 419 343 434 600 214 616Z'],
    photo:[251,385,136,184],
    wall:[52,22,427,327,'M52 156L56 22 232 42 229 84 246 85 245 68 337 60 340 95 352 36 442 56 428 148 341 136 342 158 285 158 284 162 352 161 363 325 102 327 101 291 111 278 107 243 82 235 87 214 81 157Z M372 179L444 169 459 251 384 262Z M403 264L478 271 470 348 396 343Z'],
    projects:[344,588,474,278,'M345 856L415 643Q419 632 431 632L461 630 469 621H563V613C554 597 575 583 595 591Q608 596 604 611L613 621H742L762 631Q773 631 776 648L778 663 791 667 800 714 790 718 816 847Q818 856 805 857L355 865Z'],
    slate:[800,614,262,189,'M800 661L1000 614L1009 634 891 663 1026 658 1060 767Q1066 784 1049 786L837 801Q825 802 822 786Z'],
    album:[1078,600,569,291,'M1123 607L1512 601Q1527 601 1537 616L1643 773Q1650 786 1634 788L1623 789 1626 824 1644 836Q1646 847 1631 849L1231 855 1230 883 1207 876 1187 889 1176 856 1132 858Q1117 855 1116 828L1079 663Q1073 616 1123 607Z'],
    camera:[1173,257,205,251,'M1204 339C1150 315 1181 242 1227 264Q1247 273 1251 290C1266 232 1342 267 1308 329L1293 338 1314 346 1328 346 1357 330 1374 332 1374 396 1357 397 1328 384 1310 383 1310 409 1284 412 1315 476 1337 480 1337 503 1193 506 1194 483 1207 478 1232 412 1207 409 1207 381 1195 378 1196 363 1205 361Z'],
    lamp:[9,229,230,394,'M85 290Q65 259 83 243Q92 220 119 242L120 259 150 295Q217 283 239 342Q239 372 87 397L81 387Q80 349 103 327L41 365 114 488 118 560Q175 566 178 605Q130 636 26 614L26 584 82 558 83 508 16 383Q0 355 26 340Z']
  },
  portrait:{
    size:[941,1672],desk:1195,glass:[481,648,422,434],
    board:[45,80,851,504,'M46 81H894V564H896V582H46Z'],writing:[94,131,754,388],
    coffee:[674,1150,196,176,cupShape,cupBox],
    film:[107,1201,216,106,'M110 1236C113 1194 238 1192 251 1235Q325 1238 320 1258L320 1275Q315 1296 264 1305L262 1281 292 1272Q308 1259 252 1257L251 1270C241 1306 110 1303 110 1267Z'],
    account:[224,958,182,223,'M231 960L403 959 405 1177 225 1180Z'],photo:[262,994,109,152],
    wall:[14,632,410,279,'M15 746H63V651H224V691L236 693 236 662 310 654 316 737 232 741 228 747 320 750 328 905 92 908 87 861 14 861Z M332 632L411 647 394 735 313 720Z M340 774L399 766 411 839 351 847Z M361 850L424 865 414 911 353 907Z'],
    projects:[7,1302,412,309,'M8 1599L70 1349 88 1338 200 1336C191 1290 256 1296 249 1337L369 1338 394 1353 398 1401 408 1402 410 1444 406 1448 418 1596Q417 1608 405 1609L21 1608Z'],
    slate:[369,1172,249,159,'M371 1219L569 1174 578 1193 486 1217 590 1214 615 1316Q615 1325 604 1325L389 1329Q381 1329 381 1318Z'],
    album:[426,1336,506,293,'M473 1340L839 1339Q855 1339 861 1350L929 1515Q933 1530 916 1535L911 1566Q941 1591 918 1594L550 1598 548 1624 526 1617 501 1629 494 1600 464 1601Q446 1599 444 1578L427 1402Q425 1354 473 1340Z'],
    camera:[489,898,178,222,'M523 974C471 959 486 888 532 904Q550 911 553 923C579 872 649 930 601 965L589 970 619 980 640 965 664 969 664 1024 643 1023 617 1012 611 1032 593 1033 613 1090 632 1091 633 1116 507 1118 507 1094 518 1093 541 1032 520 1031 518 1011 508 1008 510 993 519 992Z'],
    lamp:[20,880,207,318,'M95 936L105 922Q82 885 115 881Q135 879 140 903L166 933Q208 932 225 978Q185 1009 93 1018Q84 1004 102 970L55 990 117 1087 117 1146Q174 1150 168 1182Q100 1205 36 1181L39 1160 91 1144 93 1094 24 996Q9 974 32 964Z']
  }
};

function prop(item,label,content='',action='room-panel',href='',extra=''){
  const element=href?'a':'button';
  const attr=href?'href="'+href+'"':'type="button" data-action="'+action+'"';
  return `<${element} ${attr} class="room-prop prop-${item}" data-object="${item}" aria-label="${esc(label)}"${extra}>
    <svg class="edge" aria-hidden="true" preserveAspectRatio="none"><path vector-effect="non-scaling-stroke"/></svg>
    ${content}<span class="room-tip" aria-hidden="true">${esc(label)}</span>
  </${element}>`;
}

export function roomPhoto(){
  const list=canParticipate()?collectionOf(state.projects,{recent:true,checkins:state.checkins}):[];
  const selected=list.find(c=>c.art.key===state.user?.featured)||list[0];
  const art=selected?.art||STILLS[6];
  const motion=art.animated&&!globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  return `<img class="${art.animated?'motion-photo':''}" src="${motion?art.src:art.poster||art.thumb}" alt="${selected?'展示插画，'+art.title:''}">
    <strong ${state.user?'translate="no"':''}>${esc(state.user?.name|| (paperMode()?'填表模式':state.available?'校内登录':'参与须知'))}</strong>`;
}

function albumCount(){
  const total=canParticipate()?collectionOf(state.projects,{checkins:state.checkins}).length:0;
  return total+' / '+ARTWORK.length;
}

function portraitCup(){
  return `<svg class="portrait-cup" viewBox="${cupBox.join(' ')}" preserveAspectRatio="none">
    <defs>
      <clipPath id="coffee-outline"><path clip-rule="evenodd" d="${cupShape} ${handleHole}"/></clipPath>
      <radialGradient id="coffee-shadow"><stop stop-color="#190801" stop-opacity=".88"/><stop offset="1" stop-color="#220d03" stop-opacity="0"/></radialGradient>
    </defs>
    <ellipse cx="68" cy="817" rx="84" ry="19" fill="url(#coffee-shadow)"/>
    <image href="./assets/studio/landscape.webp" width="1672" height="941" clip-path="url(#coffee-outline)"/>
  </svg>`;
}

const dailyLabel=done=>done?'今日已签到':'每日签到';
const stamp=done=>done?'已签':'签到';
const dailyTip=done=>done?'查看今天的贴纸，北京时间零点后可再次签到。':'每天签到可领取一张随机静态贴纸。';
function dailyButton(){
  const active=canParticipate(),done=!!todaySticker();
  if(!active&&(state.user||!state.available||state.paper))return '';
  const tip=active?dailyTip(done):'使用学校账号登录后，每天可领取一张随机静态贴纸。';
  return prop('coffee',dailyLabel(done),`<span class="cup-stamp" aria-hidden="true">${stamp(done)}</span>`,
    active?'album-checkin':'login','',` data-claimed="${done}" aria-description="${tip}"`);
}
function syncDaily(root){
  const button=root.querySelector('[data-action="album-checkin"]'),done=!!todaySticker();
  if(!button||button.dataset.claimed===String(done))return;
  button.dataset.claimed=String(done);
  button.setAttribute('aria-label',dailyLabel(done));
  button.setAttribute('aria-description',dailyTip(done));
  button.querySelector('.room-tip').textContent=dailyLabel(done);
  button.querySelector('.cup-stamp').textContent=stamp(done);
}

export function workroom(){
  const u=state.user,admin=u?.kind==='admin',office=admin||u?.organizer;
  const workspace=office?'组委会工作台':state.cloud&&u?'学校云端工作区':u?'个人工作区':'下载中心';
  const slate=admin?'管理后台':state.available?'参赛报名':'报名须知';
  return `<section class="workroom" aria-label="个人主页 – 片场工作室">
    <h1 class="sr-only">个人主页 – 片场工作室</h1>
    <div class="room-world">
      <div class="studio-set">
        <div class="room-wall">
          <img class="room-art" alt="" draggable="false" fetchpriority="high">
          <div class="desk-depth" aria-hidden="true"></div>
          <div class="room-light" aria-hidden="true"></div>
          <canvas class="room-window" aria-hidden="true"></canvas><span class="room-transom"></span>
          <span class="room-lamplight" aria-hidden="true"></span>
          <span class="room-glints" aria-hidden="true"></span>
          <div class="room-board">
            ${prop('board','放大黑板')}
            <div class="room-chalk" aria-label="作品提交时间线">${chalkboard()}</div>
          </div>
          ${prop('account',u?'账号信息':state.available?'校内登录':'参与须知','<span class="room-photo">'+roomPhoto()+'</span>')}
          ${prop('wall',workspace,`<span class="pin-note">${office?'组委会':u?'工作区':'下载中心'}</span>`,'room-panel',!u?'#/downloads':office?'#/admin':'')}
          ${prop('lamp','切换台灯','','room-lamp')}
          ${prop('camera',admin?'片子报名管理':'我的作品','<span class="camera-plaque">'+(admin?'片子报名管理':'我的作品')+'</span>','room-panel',admin?'#/admin/films':'#/works')}
        </div>
        <div class="room-desk">
          ${dailyButton()}
          ${prop('film','观看宣传片','<span class="reel-play" aria-hidden="true">'+icon('play')+'</span>','trailer')}
          ${prop('projects',admin?'组委会工作台':'创作概览',`<span class="folder-tab">${admin?'管理后台':'创作概览'}</span>`)}
          ${prop('slate',slate,`<span class="slate-name">${slate}</span>`,'room-panel',admin?'#/admin':'#/register')}
          ${prop('album','打开小羊驼插画册',`<span class="album-foil"><strong>插画收藏</strong><span>${albumCount()}</span></span>`,'album-open')}
        </div>
      </div>
    </div>
    <div class="room-controls">
      <button type="button" class="room-help" data-action="room-panel" data-object="guide" aria-label="工作室使用说明" title="工作室使用说明">${icon('info',19)}</button>
      <button type="button" data-action="room-hints" aria-pressed="false">${icon('eye',17)}<span>显示入口</span></button>
    </div>
  </section>`;
}

function place(node,[x,y,w,h,path,viewBox],size){
  const [W,H]=size;
  Object.assign(node.style,{left:x*100/W+'%',top:y*100/H+'%',width:w*100/W+'%',height:h*100/H+'%'});
  if(path){
    node.querySelector('.edge').setAttribute('viewBox',(viewBox||[x,y,w,h]).join(' '));
    node.querySelector('path').setAttribute('d',path);
  }
}

function arrange(root,layout,mode){
  const world=root.querySelector('.room-world');
  const {size,desk,glass,transom}=layout;
  root.dataset.layout=mode;
  world.style.setProperty('--seam',desk*100/size[1]+'%');
  const url='./assets/studio/'+mode+'.webp';
  root.querySelector('.room-art').src=url;
  root.style.setProperty('--backplate','url("'+url+'")');
  const depth=root.querySelector('.desk-depth');
  depth.innerHTML=mode==='portrait'?portraitCup():'';
  if(depth.firstElementChild)place(depth.firstElementChild,layout.coffee.slice(0,4),size);
  for(const prop of root.querySelectorAll('.room-prop'))place(prop,layout[prop.dataset.object],size);
  place(root.querySelector('.room-chalk'),layout.writing,size);
  const [left,top,w,h]=layout.account, [a,b,c,d]=layout.photo;
  place(root.querySelector('.room-photo'),[a-left,b-top,c,d],[w,h]);
  place(root.querySelector('.room-window'),glass,size);
  if(transom)place(root.querySelector('.room-transom'),transom,size);
}

export function refreshPhoto(){
  const root=document.querySelector('.workroom');
  if(!root)return;
  root.querySelector('.room-photo').innerHTML=roomPhoto();
  root.querySelector('.album-foil > span').textContent=albumCount();
  syncDaily(root);
}

export function mountRoom(){
  const root=document.querySelector('.workroom');
  if(!root)return;
  const world=root.querySelector('.room-world');
  const lamp=root.querySelector('.prop-lamp');
  let dim=false;
  try{dim=localStorage.getItem('101id-studio-lamp')==='off'}catch{}
  root.classList.toggle('dim-lamp',dim);
  lamp.setAttribute('aria-pressed',String(!dim));
  const reduce=matchMedia('(prefers-reduced-motion: reduce)');
  let mode,scene,raf=0,tx=0,ty=0,x=0,y=0;
  const apply=()=>{
    world.style.setProperty('--mx',x.toFixed(4));world.style.setProperty('--my',y.toFixed(4));
    scene?.point(x,y);
  };
  const move=()=>{
    raf=0;
    x+=(tx-x)*.108;y+=(ty-y)*.108;
    if(Math.abs(tx-x)+Math.abs(ty-y)>.0008)raf=requestAnimationFrame(move);
    else{x=tx;y=ty}
    apply();
  };
  const aim=(a=0,b=0)=>{
    tx=a;ty=b;
    if(reduce.matches){tx=ty=x=y=0;apply();return}
    if(!raf)raf=requestAnimationFrame(move);
  };
  const track=e=>{
    if(e.pointerType==='touch'||reduce.matches)return;
    const box=root.getBoundingClientRect();
    aim(2*(e.clientX-box.left)/box.width-1,2*(e.clientY-box.top)/box.height-1);
  };
  function layout(){
    const w=root.clientWidth,h=root.clientHeight;
    if(!w||!h)return;
    const next=w/h<1?'portrait':'landscape';
    if(next!==mode){
      scene?.stop();mode=next;
      arrange(root,layouts[mode],mode);
      scene=openWindow(root,layouts[mode],reduce);
    }
    const maxW=mode==='portrait'?.87:2.26;
    world.style.width=Math.min(w,h*maxW)+'px';
    scene.resize();
  }
  const reset=()=>aim();
  // The list scrolls natively. A wheel over the dates or the wooden frame
  // should move the same list without moving the whole studio.
  const board=root.querySelector('.room-board');
  const lines=board.querySelector('.chalk-lines');
  const scrollBoard=event=>{
    if(lines.contains(event.target)||event.ctrlKey||event.metaKey||event.shiftKey||event.defaultPrevented)return;
    if(!event.deltaY||lines.scrollHeight<=lines.clientHeight)return;
    const unit=event.deltaMode===1?parseFloat(getComputedStyle(lines).lineHeight):event.deltaMode===2?lines.clientHeight:1;
    lines.scrollTop+=event.deltaY*unit;
    if(event.cancelable)event.preventDefault();
  };
  board.addEventListener('wheel',scrollBoard,{passive:false});
  const resize=new ResizeObserver(layout);
  resize.observe(root);layout();
  root.addEventListener('pointermove',track);
  root.addEventListener('pointerleave',reset);
  window.addEventListener('blur',reset);
  reduce.addEventListener('change',reset);
  let midnight;
  const watchDay=()=>{
    clearTimeout(midnight);
    if(!canParticipate()||document.hidden)return;
    syncDaily(root);
    const ms=(festivalTime()+8*3600000)%86400000;
    midnight=setTimeout(watchDay,86400000-ms+50);
  };
  document.addEventListener('visibilitychange',watchDay);
  watchDay();
  return ()=>{
    clearTimeout(midnight);
    document.removeEventListener('visibilitychange',watchDay);
    resize.disconnect();cancelAnimationFrame(raf);scene?.stop();
    board.removeEventListener('wheel',scrollBoard);
    root.removeEventListener('pointermove',track);
    root.removeEventListener('pointerleave',reset);
    window.removeEventListener('blur',reset);
    reduce.removeEventListener('change',reset);
  };
}
