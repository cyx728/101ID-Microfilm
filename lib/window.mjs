// The view through the glass is generated in place. The branches are linked,
// tapered segments; a leaf follows its branch tip before twisting in the wind.
const {sin,cos,PI}=Math, tau=2*PI;
const bound=a=>Math.min(1,Math.max(0,a));
function randomSource(seed){
  return ()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
}
function layer(w,h){
  const c=document.createElement('canvas');
  c.width=w;c.height=h;
  return c.getContext('2d');
}
function blend(a,b,f){
  const values=[1,3,5].map(i=>[a,b].map(s=>parseInt(s.slice(i,i+2),16)));
  return 'rgb('+values.map(([a,b])=>Math.round(a+(b-a)*bound(f))).join(',')+')';
}
export function daylight(date=new Date(),appearance='system'){
  if(appearance==='light')return {hour:12,night:0,dusk:0,progress:.5};
  if(appearance==='dark')return {hour:0,night:1,dusk:0,progress:0};
  // Beijing local time. Shift the length of the day slightly with the season.
  const d=new Date(date.getTime()+8*3600000);
  const hour=d.getUTCHours()+d.getUTCMinutes()/60;
  const day=(d-Date.UTC(d.getUTCFullYear(),0,0))/86400000;
  const season=cos(tau*(day-172)/365.25);
  const rise=6.18-season*1.32,set=18.32+season*1.32;
  const altitude=Math.min(hour-rise,set-hour);
  const night=bound((.32-altitude)/1.32);
  const dusk=bound(1-Math.abs(altitude-.18)/1.8);
  const progress=bound((hour-rise)/(set-rise));
  return {hour,night,dusk,progress};
}
function palette({night:n,dusk:d}){
  const mix=(day,dusk,night)=>{
    const value=[1,3,5].map(i=>[day,dusk,night].map(s=>parseInt(s.slice(i,i+2),16)))
      .map(([a,b,c])=>Math.round((a+(b-a)*d)*(1-n)+c*n).toString(16).padStart(2,'0'));
    return '#'+value.join('');
  };
  return {
    upper:mix('#77bde6','#767bac','#112144'),mid:mix('#c9ecfb','#ffbea2','#324f78'),
    lower:mix('#fff4d4','#ffda8e','#607892'),sun:mix('#fffcd6','#ffe09b','#fff9d9'),
    bark:mix('#644532','#622e2b','#182038'),edge:mix('#b79056','#ca7658','#46607c'),
    shadow:mix('#35281c','#462233','#0e1b32'),
    far:mix('#79af83','#c18c57','#334263'),roof:mix('#758c86','#866263','#2d4060'),
    pillar:mix('#bd694d','#a15248','#533f5a'),
    leaves:[
      ['#276347','#5d963f','#142f38'],['#578f32','#bda837','#203f51'],['#85b536','#df9128','#2a5260'],
      ['#bdd957','#f8b743','#476c75'],['#3f833d','#9f673d','#23364c'],['#91bc48','#e7ae42','#315168']
    ].map(a=>mix(...a))
  };
}
function circle(c,x,y,r,fill){
  c.fillStyle=fill;c.beginPath();c.arc(x,y,r,0,tau);c.fill();
}
function backdrop(p,{night,progress}){
  const c=layer(560,490),rng=randomSource(1699);
  const sky=c.createLinearGradient(0,0,0,450);
  sky.addColorStop(0,p.upper);sky.addColorStop(.54,p.mid);sky.addColorStop(1,p.lower);
  c.fillStyle=sky;c.fillRect(0,0,560,490);
  const sx=night>.62?352:175+progress*246,sy=night>.62?175:303-170*sin(PI*progress);
  const glow=c.createRadialGradient(sx,sy,4,sx,sy,155);
  glow.addColorStop(0,p.sun+'ae');glow.addColorStop(.36,p.sun+'4c');glow.addColorStop(1,p.sun+'00');
  c.fillStyle=glow;c.fillRect(0,0,560,490);
  if(night>.2){
    for(let i=0;i<128;i++){
      c.globalAlpha=night*(.22+rng()*.66);
      circle(c,560*rng(),290*rng(),.3+rng()*1.1,'#fff5ce');
    }
    c.globalAlpha=bound((night-.58)*3);circle(c,352,175,20,p.sun);
  }else{c.globalAlpha=.75;circle(c,sx,sy,19,p.sun)}
  c.globalAlpha=1;
  // A deliberately soft silhouette, well behind the branches and the sill.
  const distant=layer(560,490);
  for(let i=0;i<150;i++){
    const x=rng()*560,y=311+sin(x/47)*23+rng()*105;
    distant.globalAlpha=.24+rng()*.52;
    circle(distant,x,y,14+rng()*42,blend(p.far,p.roof,rng()));
  }
  distant.globalAlpha=.95;distant.fillStyle=p.pillar;
  for(const x of [244,268,327,350])distant.fillRect(x,299,7,78);
  distant.fillRect(237,310,128,9);distant.fillRect(231,353,138,7);
  distant.fillStyle=p.roof;
  distant.fill(new Path2D('M203 285 Q251 301 298 248 Q338 298 393 285 L370 305 Q303 312 227 305Z'));
  distant.fillRect(295,239,6,20);
  distant.fillStyle=night>.5?'#ffd887aa':'#fff9da6b';distant.fillRect(246,318,106,23);
  distant.fillStyle=p.far;distant.fillRect(0,372,560,118);
  for(let i=0;i<48;i++)circle(distant,rng()*560,363+rng()*43,rng()*30+7,blend(p.far,p.roof,rng()));
  c.save();c.filter='blur(4px)';c.globalAlpha=.46;c.drawImage(distant.canvas,0,0);
  // Defocused crowns cast speckles of backlit foliage at the edge of the sky.
  c.globalAlpha=.18;
  for(let i=0;i<125;i++){
    const x=rng()*560;
    circle(c,x,120*rng()+48*cos(x/105),3+rng()*19,rng()>.75?p.sun:p.leaves[i%6]);
  }
  c.restore();
  return c.canvas;
}
function leaf(color,p){
  const c=layer(90,54);c.translate(4,27);
  const side=c.createLinearGradient(0,-19,0,19);
  side.addColorStop(0,blend(color,p.sun,.41));side.addColorStop(.44,color);
  side.addColorStop(.55,blend(color,p.shadow,.21));side.addColorStop(1,blend(color,p.shadow,.55));
  c.fillStyle=side;
  const shape=new Path2D('M8 0 C24 -25 44 -20 80 -5 Q73 -3 67 3 C44 29 22 14 8 0Z');
  c.fill(shape);c.lineWidth=1.2;c.strokeStyle=blend(color,p.sun,.4);
  c.stroke(new Path2D('M-3 0Q38 -2 76 -5 M26 -1Q31 -4 39 -12 M37 -3Q47 4 52 6 M9 -1Q31 -30 78 -5'));
  return c.canvas;
}
function makeTree(){
  const next=randomSource(101),joints=[],leaves=[];
  function join(from,x,y,w,flex){
    const dx=x-(from?.x??x),dy=y-(from?.y??y);
    const j={from,x,y,w,dx,dy,flex,phase:x*.014+y*.005+next()*.93,bend:(next()-.5)*.21};
    joints.push(j);return j;
  }
  function sprig(base,x,y,scale=1){
    const vx=x-base.x,vy=y-base.y;
    let stem=base;
    for(let k=1;k<=4;k++){
      const f=k/4;
      stem=join(stem,base.x+vx*f+sin(PI*f)*5,base.y+vy*f-8*sin(PI*f),scale*(2.4-f*1.85),.026+f*.019);
      for(let i=0;i<(k===4?3:2);i++){
        let angle=Math.atan2(vy,vx)+(i===2?0:(i===0?1:-1)*(.68+next()*.74));
        angle+=.38*cos(angle);
        leaves.push({stem,angle,len:(23+next()*22)*scale,c:Math.floor(next()*6),phase:next()*tau,rate:1.7+next()*1.6});
      }
    }
  }
  function fan(base,x,y,width=4,scale=1){
    const limb=join(base,x,y,width,.028);
    const a=Math.atan2(y-base.y,x-base.x);
    for(const turn of [-1.02,-.24,.56]){
      const t=a+turn+next()*.38,r=(44+next()*40)*scale;
      sprig(limb,x+cos(t)*r,y+sin(t)*r+16*scale,scale);
    }
    return limb;
  }
  const root=join(null,-30,189,27,0);
  const b=join(root,54,133,20,.016),c=join(b,139,81,14,.021),d=join(c,230,57,10,.018);
  const e=join(d,299,24,7,.021),f=join(e,414,-14,3.6,.03);
  fan(b,30,55,7,.9);fan(c,118,17,5,.83);fan(d,224,-7,5,.8);
  const low=join(b,92,157,7,.041);fan(low,141,198,4,.92);fan(low,67,213,3,.8);
  const middle=join(c,192,125,7,.045);
  fan(middle,274,147,3.4,.93);fan(middle,217,191,3.1,.78);
  const high=join(e,338,66,5,.04);fan(high,386,94,3.3,.76);fan(high,309,92,2,.76);
  fan(f,429,27,2,.84);
  const right=join(null,535,194,14,0);
  const fork=join(right,484,208,8,.032);
  fan(fork,418,233,3,.94);fan(fork,460,168,3,.88);
  // Short interior shoots soften the forks without obscuring the view.
  sprig(b,114,104,.74);sprig(c,167,55,.83);sprig(low,48,185,.75);
  sprig(high,302,49,.74);sprig(fork,447,188,.73);
  return {joints,leaves};
}
function bough(c,a,b,x,y,p){
  // Follow the curve with a tapered silhouette and a fine glint on the sky side.
  const dx=b.cx-a.cx,dy=b.cy-a.cy,length=Math.hypot(dx,dy)||1;
  const nx=dy/length*Math.sign(dx||1),ny=-Math.abs(dx)/length;
  const r=Math.min(a.w,b.w*1.28)*.51,s=b.w*.41,m=(r+s)*.5;
  c.beginPath();c.moveTo(a.cx+nx*r,a.cy+ny*r);
  c.quadraticCurveTo(x+nx*m,y+ny*m,b.cx+nx*s,b.cy+ny*s);
  c.lineTo(b.cx-nx*s,b.cy-ny*s);
  c.quadraticCurveTo(x-nx*m,y-ny*m,a.cx-nx*r,a.cy-ny*r);
  c.closePath();c.fillStyle=p.bark;c.fill();
  circle(c,b.cx,b.cy,s,p.bark);
  for(const edge of [.74,-.81]){
    c.strokeStyle=edge>0?p.edge:p.shadow;c.lineWidth=b.w*(edge>0?.097:.15);
    c.beginPath();c.moveTo(a.cx+nx*r*edge,a.cy+ny*r*edge);
    c.quadraticCurveTo(x+nx*m*edge,y+ny*m*edge,b.cx+nx*s*edge,b.cy+ny*s*edge);c.stroke();
  }
}
function wind(c,tree,images,p,t){
  const gust=.52*sin(.97*t)+.36*sin(1.56*t+3.9)+.24*sin(2.71*t+.34);
  c.lineCap='round';
  for(const j of tree.joints){
    const a=j.from;
    if(!a){j.cx=j.x;j.cy=j.y;j.turn=0;continue}
    j.turn=a.turn+j.flex*(gust*1.45+.57*sin(t*1.84+j.phase));
    j.cx=a.cx+j.dx*cos(j.turn)-j.dy*sin(j.turn);
    j.cy=a.cy+j.dx*sin(j.turn)+j.dy*cos(j.turn);
    const x=(a.cx+j.cx)*.5-j.dy*j.bend,y=(a.cy+j.cy)*.5+j.dx*j.bend;
    if(j.w>2){bough(c,a,j,x,y,p);continue}
    c.beginPath();c.moveTo(a.cx,a.cy);c.quadraticCurveTo(x,y,j.cx,j.cy);
    c.strokeStyle=p.bark;c.lineWidth=j.w;c.stroke();
  }
  for(const l of tree.leaves){
    const a=l.stem,wave=sin(t*l.rate+l.phase);
    const angle=l.angle+a.turn+.23*gust+.16*wave+.05*sin(t*5.1+l.phase);
    const h=l.len*(.48+.16*wave+.06*gust);
    c.save();c.translate(a.cx,a.cy);c.rotate(angle);
    c.drawImage(images[l.c],-1,-h*.5,l.len,h);c.restore();
  }
}

// Preserve the foreground camera, flowers and mascot where they cross the
// glass. Sample the original matte only once, never on the animation loop.
function silhouette(art,rect){
  const [, ,w,h]=rect,mask=layer(w,h);
  try{
    mask.drawImage(art,...rect,0,0,w,h);
    const data=mask.getImageData(0,0,w,h),pixels=data.data;
    for(let i=0;i<pixels.length;i+=4){
      const r=pixels[i],g=pixels[i+1],b=pixels[i+2];
      pixels[i+3]=255*bound((b-r-4)/12)*bound((b-158)/49)*bound((g-128)/37);
    }
    mask.putImageData(data,0,0);
    return mask.canvas;
  }catch{
    // Some local file previews prohibit reading pixels even from a sibling.
    const safe=layer(w,h);
    safe.fillRect(0,0,w,h*.49);
    safe.fillRect(w*.47,h*.49,w*.30,h*.19);
    return safe.canvas;
  }
}
export function openWindow(root,layout,reduce){
  const canvas=root.querySelector('.room-window'),art=root.querySelector('.room-art');
  const c=canvas.getContext('2d'),tree=makeTree();
  let sky,mask,colors,images,raf=0,last=-100,px=0,py=0,stopped=false;
  function draw(time){
    if(!c||!mask||!sky||!canvas.width||!canvas.height)return;
    c.save();
    c.setTransform(canvas.width/500,0,0,canvas.height/450,0,0);
    c.drawImage(sky,-30+px*13,-20+py*9);
    c.save();c.translate(5*px,4*py);
    wind(c,tree,images,colors,reduce.matches?0:time/1000);
    c.restore();
    c.globalCompositeOperation='destination-in';c.drawImage(mask,0,0,500,450);
    c.restore();
  }
  function animate(t){
    raf=0;
    if(document.hidden||reduce.matches||stopped||!mask)return;
    if(t-last>=32){draw(t);last=t}
    raf=requestAnimationFrame(animate);
  }
  function restart(){
    if(raf)cancelAnimationFrame(raf);
    raf=0;draw(performance.now());
    if(!document.hidden&&!reduce.matches&&!stopped&&mask)raf=requestAnimationFrame(animate);
  }
  function update(){
    // The middle button restores Beijing daylight, independent of the
    // device's light/dark preference used by the rest of the interface.
    const phase=daylight(new Date(),document.documentElement.dataset.appearance);
    colors=palette(phase);
    root.style.setProperty('--night',phase.night.toFixed(3));
    root.style.setProperty('--dusk',phase.dusk.toFixed(3));
    root.querySelector('.room-transom').style.background=colors.upper;
    if(!c)return;
    images=colors.leaves.map(l=>leaf(l,colors));sky=backdrop(colors,phase);
    restart();
  }
  function resize(){
    const d=Math.min(2,window.devicePixelRatio||1);
    const width=Math.min(1000,Math.round(canvas.clientWidth*d)),height=Math.min(900,Math.round(canvas.clientHeight*d));
    if(width!==canvas.width||height!==canvas.height){
      canvas.width=width;canvas.height=height;draw(performance.now());
    }
  }
  function load(){
    if(!c||!art.naturalWidth||stopped)return;
    mask=silhouette(art,layout.glass);restart();
  }
  update();resize();
  if(art.complete)load();else art.addEventListener('load',load,{once:true});
  const appearance=new MutationObserver(update);
  appearance.observe(document.documentElement,{attributes:true,attributeFilter:['data-appearance']});
  const timer=setInterval(()=>{if(!document.hidden&&document.documentElement.dataset.appearance==='system')update()},60000);
  document.addEventListener('visibilitychange',update);
  reduce.addEventListener('change',restart);
  return {
    point(x,y){px=x;py=y},resize,
    stop(){
      stopped=true;appearance.disconnect();clearInterval(timer);cancelAnimationFrame(raf);
      art.removeEventListener('load',load);
      document.removeEventListener('visibilitychange',update);
      reduce.removeEventListener('change',restart);
    }
  };
}
