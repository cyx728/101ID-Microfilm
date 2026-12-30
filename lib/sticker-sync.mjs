import {GRAPH,ensure,guid,memberMail,now,pointer,readJSON,matchItem,validId} from './graph.mjs';
import {OFFICE_ID,OFFICE_DRIVE} from './school.mjs';
import {stickerHistory} from './receipt.mjs';
import {findArtwork} from './alpaca.mjs';

const report='MF2Album2027',awards='MF2Prize2027';
const file=(prefix,id)=>prefix+'-'+id+'.json';
const validTime=t=>typeof t==='string'&&Number.isFinite(Date.parse(t));
const validGift=g=>guid(g?.id)&&!!findArtwork(g.key)&&validTime(g.at)&&Number.isInteger(g.count)&&g.count>=1&&g.count<=999&&typeof g.reason==='string'&&g.reason.length<=120;
function trusted(item,author){
  ensure(item.file&&!item.remoteItem&&item.createdBy?.user?.id===author&&
    (!item.lastModifiedBy?.user?.id||item.lastModifiedBy.user.id===author));
}
async function sharedFiles(studio,prefix,accept){
  const path="/me/drive/search(q='"+prefix+"')";
  let next=path+'?$top=100&$select=id,name,parentReference,remoteItem';
  const seen=new Set();
  while(next&&!studio.closed){
    const response=await studio.shared.call(next);
    for(const hit of response.value){
      const r=hit.remoteItem||hit,name=r.name||hit.name;
      if(!name?.startsWith(prefix+'-')||!guid(name.slice(prefix.length+1,-5)))continue;
      const ref={id:r.id,drive:r.parentReference?.driveId};
      if(!validId(ref.id)||!validId(ref.drive)||seen.has(ref.id))continue;
      seen.add(ref.id);
      try{await accept(ref,name)}catch(e){if(e.status===401||e.status===429)throw e}
    }
    const link=response['@odata.nextLink'];
    ensure(!link||link.startsWith(GRAPH+path+'?'));
    next=link?.slice(GRAPH.length);
  }
}
// Share only a dedicated JSON file, never the Studio directory or portfolio.
async function saveShared(s,name,target,build){
  const own=s.identity.id;
  ensure(!s.closed&&guid(target));
  let item=await s.graph.find(s.base,name);
  if(!item)item=await s.graph.write(s.base,name,{pending:true});
  matchItem(item,s.base,name);
  trusted(item,own);
  const ref=pointer(item);
  if(target!==own){
    const permission=await s.shared.readGrant(ref,own,target);
    if(!permission)await s.shared.invite(ref,target,'read');
  }
  item=matchItem(await s.graph.get(ref),s.base,name);
  trusted(item,own);
  const previous=await readJSON(item);
  const value=build(previous.pending?null:previous);
  ensure(!s.closed);
  if(value)await s.graph.write(s.base,name,value,item);
}
function checkGifts(d,id){
  ensure(d?.schema===awards&&d.owner===id&&Array.isArray(d.events)&&d.events.every(validGift));
  return d.events;
}
export async function loadGifts(s){
  const id=s.identity.id,name=file(awards,id);
  let events=[];
  if(id===OFFICE_ID){
    const item=await s.graph.find(s.base,name);
    if(item){trusted(item,OFFICE_ID);const d=await readJSON(item);if(!d.pending)events=checkGifts(d,id)}
  }else{
    await sharedFiles(s,awards,async(ref,n)=>{
      if(ref.drive!==OFFICE_DRIVE||n!==name)return;
      const item=await s.shared.get(ref);
      trusted(item,OFFICE_ID);ensure(item.name===name);
      events=checkGifts(await readJSON(item),id);
    });
  }
  if(!s.closed&&events.length)s.grant={...s.grant,owner:id,events};
}
export function syncAlbum(s){
  if(!s.albumSync||s.closed||s.identity.id===OFFICE_ID)return;
  const {id,name,schoolEmail:mail}=s.identity;
  const history=stickerHistory(s.data.projects,s.data.checkins);
  const signature=JSON.stringify(history);
  if(s.albumSignature===signature)return;
  s.albumSignature=signature;
  s.albumWrites=(s.albumWrites||Promise.resolve()).then(()=>saveShared(s,file(report,id),OFFICE_ID,prev=>{
    if(prev?.owner===id&&prev.mail===mail&&prev.name===name&&JSON.stringify(prev.history)===signature)return;
    return {schema:report,owner:id,name,mail,history,updated:now()};
  })).catch(()=>{s.albumSignature=null});
}
export async function stickerAccounts(o){
  o.guard();ensure(!o.seat);
  const s=o.studio,rows=new Map();
  for(const a of [...o.data.accounts,...o.data.pending.map(p=>p.author)])rows.set(a.id,{id:a.id,name:a.name,mail:a.mail});
  const me=s.identity;
  rows.set(me.id,{id:me.id,name:me.name,mail:me.schoolEmail,updated:now(),history:stickerHistory(s.data.projects,s.data.checkins,s.grant)});
  let partial=false;
  try{
    await sharedFiles(s,report,async(ref,name)=>{
      const id=name.slice(report.length+1,-5);
      if(id===OFFICE_ID||name!==file(report,id))return;
      const item=await s.shared.get(ref);
      trusted(item,id);ensure(item.name===name);
      const d=await readJSON(item);
      ensure(d.schema===report&&d.owner===id&&validTime(d.updated)&&memberMail(d.mail)&&
        Array.isArray(d.history)&&d.history.every(h=>validTime(h?.at)&&findArtwork(h.key)));
      if(rows.get(id)?.updated>=d.updated)return;
      rows.set(id,{id,name:rows.get(id)?.name||item.createdBy.user.displayName||id,
        mail:rows.get(id)?.mail||item.createdBy.user.email||'',updated:d.updated,
        history:d.history.map(({key,at,source,task,receipt,file,bonus})=>({key,at,source,task,receipt,file,bonus}))});
    });
  }catch{partial=true}
  const files=(await s.graph.list(s.base)).filter(m=>m.name.startsWith(awards+'-'));
  for(const meta of files){
    const id=meta.name.slice(awards.length+1,-5);
    if(!guid(id)||meta.name!==file(awards,id))continue;
    const item=await s.graph.get(pointer(meta));trusted(item,OFFICE_ID);
    const d=await readJSON(item);if(d.pending)continue;
    const row=rows.get(id)||{id,name:d.name,mail:d.mail};
    row.gifts=checkGifts(d,id);rows.set(id,row);
  }
  o.guard();
  return {rows:[...rows.values()],partial};
}
export async function awardSticker(o,row,g){
  o.guard();ensure(!o.seat&&o.studio.identity.id===OFFICE_ID&&guid(row.id));
  const s=o.studio,owner=row.id;
  const at=now(),batch=(Array.isArray(g)?g:[g]).map(({id,key,count,reason})=>({id,key,count,reason,at}));
  ensure(batch.length&&batch.every(validGift)&&new Set(batch.map(e=>e.key)).size===batch.length&&new Set(batch.map(e=>e.id)).size===batch.length);
  let events;
  await saveShared(s,file(awards,owner),owner,prev=>{
    o.guard();
    events=prev?checkGifts(prev,owner):[];
    const saved=new Map(events.map(e=>[e.id,e]));
    const fresh=batch.filter(e=>{
      const old=saved.get(e.id);
      ensure(!old||(old.key===e.key&&old.count===e.count&&old.reason===e.reason),'赠送记录已变化。');
      return !old;
    });
    if(!fresh.length)return;
    events.unshift(...fresh);
    return {schema:awards,owner,name:row.name,mail:row.mail,events};
  });
  if(owner===OFFICE_ID)s.grant={...s.grant,owner,events};
}
