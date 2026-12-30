// SVG and PDF share a fixed writing surface measured in user units. Only the
// coordinates are retained. The device, timestamps and pressure are discarded.
export const penWidth=600,penHeight=210;
const fixed=n=>Math.round(n*10)/10;
const pair=([x,y])=>fixed(x)+' '+fixed(y);
export function strokePath(points){
  if(!points.length)return '';
  let path='M'+pair(points[0]);
  if(points.length===1)return path+'l0.1 0';
  // Midpoint spline, expressed as cubic curves for the browser and pdf-lib.
  let start=points[0];
  for(let i=1;i<points.length-1;i++){
    const pivot=points[i],next=points[i+1];
    const end=[(pivot[0]+next[0])/2,(pivot[1]+next[1])/2];
    const control=p=>[(2*pivot[0]+p[0])/3,(2*pivot[1]+p[1])/3];
    path+='C'+pair(control(start))+' '+pair(control(end))+' '+pair(end);
    start=end;
  }
  return path+'L'+pair(points.at(-1));
}

export function inkBounds(strokes){
  let left=Infinity,top=Infinity,right=-Infinity,bottom=-Infinity;
  for(const line of strokes)for(const [x,y] of line){
    if(!Number.isFinite(x)||!Number.isFinite(y))return null;
    left=Math.min(left,x);right=Math.max(right,x);
    top=Math.min(top,y);bottom=Math.max(bottom,y);
  }
  if(Math.max(right-left,bottom-top)<5)return null;
  return {left,top,width:right-left,height:bottom-top};
}

// The capture belongs to a single active pointer. A second finger, a
// cancelled gesture or a resize cannot transfer a stroke to another signer.
export function bindPen(svg,initial,changed){
  const lines=initial.slice();
  let active=null,preview,points;
  function path(){
    const p=document.createElementNS('http://www.w3.org/2000/svg','path');
    svg.append(p);
    return p;
  }
  for(const line of lines)path().setAttribute('d',strokePath(line));
  function sample(event){
    const r=svg.getBoundingClientRect();
    if(!r.width||!r.height)return;
    const coords=(pos,start,span,max)=>fixed(Math.min(max-2,Math.max(2,(pos-start)*max/span)));
    const coalesced=event.getCoalescedEvents?.()||[];
    for(const e of coalesced.length?coalesced:[event]){
      const x=coords(e.clientX,r.left,r.width,penWidth),y=coords(e.clientY,r.top,r.height,penHeight);
      const last=points.at(-1);
      if(!last||Math.hypot(x-last[0],y-last[1])>1)points.push([x,y]);
    }
    preview.setAttribute('d',strokePath(points));
  }
  function end(event){
    if(active!==event.pointerId)return;
    if(event.type==='pointerup'){
      sample(event);
      if(points.length)lines.push(points);
    }else preview.remove();
    active=null;
    changed();
  }
  svg.addEventListener('pointerdown',event=>{
    if(event.button!==0||active!==null||!event.isPrimary)return;
    event.preventDefault();
    svg.setPointerCapture(event.pointerId);
    active=event.pointerId;
    points=[];preview=path();
    sample(event);
  });
  svg.addEventListener('pointermove',event=>{if(active===event.pointerId)sample(event)});
  for(const type of ['pointerup','pointercancel','lostpointercapture'])svg.addEventListener(type,end);
  svg.addEventListener('contextmenu',event=>event.preventDefault());
  return {
    lines,
    undo(){if(active===null&&lines.pop()){svg.lastElementChild.remove();changed()}},
    clear(){if(active===null){lines.length=0;svg.replaceChildren();changed()}}
  };
}
