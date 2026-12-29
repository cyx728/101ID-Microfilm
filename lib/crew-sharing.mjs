import {GraphError,GRAPH,PUBLIC_URL,SCOPE,ensure,guid,uuid,validId,matchItem,pointer,address,readJSON,digest} from './graph.mjs';
import {crewSummary,crewAddresses,schoolAddress} from './crew.mjs';
import {TRACKS,STAGE_IDS} from './rules.mjs';
import {ISO} from './envelope.mjs';

// Each invite addresses one small file. Never grant access to Studio, Assets,
// the office outbox, other credits, draft text, contact details or receipts.
const schema='101id-film-credit/v1', prefix='MF2Crew2027', limit=8192;
const refKey=ref=>ref.drive+'.'+ref.id;
const isRef=ref=>validId(ref?.drive)&&validId(ref?.id);
const ownItem=(item,id)=>item.createdBy?.user?.id===id&&(!item.lastModifiedBy?.user?.id||item.lastModifiedBy.user.id===id);
const fileName=async(project,email)=>prefix+'-'+project+'-'+(await digest(email)).slice(0,32)+'.json';
const looksLikeCard=name=>/^MF2Crew2027-[a-f0-9-]{36}-[a-f0-9]{32}\.json$/i.test(name);
export const creditUrl=ref=>isRef(ref)?PUBLIC_URL+'#/works?credit='+encodeURIComponent(refKey(ref)):'';

export function queueCredits(p,actor) {
  const emails=crewAddresses(p,actor);
  if(!emails.length&&!p.crewSync)return;
  // A durable generation makes an interrupted job retryable after consent,
  // a tab closing or a concurrent submission. Never trust stored removal paths.
  p.crewSync={version:uuid(),pending:true,links:(p.crewSync?.links||[]).filter(link=>emails.includes(link.email))};
}
async function audit(graph,ref,owner,email,known) {
  const items=await graph.call(address(ref)+'/permissions');
  ensure(Array.isArray(items?.value)&&!items['@odata.nextLink']);
  let found=null;
  for(const p of items.value){
    const grantee=p.grantedToV2||p.grantedTo;
    const who=grantee?.user||p.grantedTo?.user;
    if(who?.id===owner||p.roles?.includes('owner')&&!who?.id)continue;
    const mail=String(who?.email||grantee?.siteUser?.email||p.invitation?.email||'').toLowerCase();
    ensure(!p.link&&!grantee?.group&&!grantee?.siteGroup&&p.roles?.length===1&&p.roles[0]==='read'&&
      (mail===email||!mail&&guid(known)&&who?.id===known),'请核对团队作品的共享权限。');
    found={oid:who?.id||known};
  }
  return found;
}
// SharePoint sometimes returns only the application identity on a lookup by
// ID. A lookup of that exact child by name may provide its original author.
async function withAuthor(graph,item) {
  if(item.createdBy?.user?.id)return item;
  const dir={drive:item.parentReference.driveId,id:item.parentReference.id};
  ensure(validId(dir.drive)&&validId(dir.id));
  const exact=matchItem(await graph.find(dir,item.name),dir,item.name,!!item.folder);
  ensure(exact.id===item.id&&exact.createdBy?.user?.id&&
    (!item.lastModifiedBy?.user?.id||item.lastModifiedBy.user.id===exact.createdBy.user.id));
  return exact;
}
async function ownerCard(studio,dir,meta,project) {
  const item=await withAuthor(studio.graph,matchItem(await studio.graph.get(pointer(meta)),dir,meta.name));
  ensure(item.eTag&&ownItem(item,studio.identity.id));
  const value=await readJSON(item,limit);
  ensure(value?.schema===schema&&value.owner===studio.identity.id&&value.project===project);
  if(value.placeholder)ensure(value.placeholder===item.name&&!value.film&&!value.recipient);
  else ensure(schoolAddress(value.recipient)&&item.name===await fileName(project,value.recipient));
  return {item,value};
}
async function bindOne(studio,p,dir,meta,email,name,guard) {
  const owner=studio.identity.id;
  const base={schema,owner,project:p.id,recipient:email};
  const record={...base,film:crewSummary(p,email)};
  let item,value;
  if(meta)({item,value}=await ownerCard(studio,dir,meta,p.id));
  else {
    await guard();
    // No member address or film information until the grant is verified.
    item=await withAuthor(studio.graph,await studio.graph.write(dir,name,{schema,owner,project:p.id,placeholder:name},null,limit));
  }
  const ref=pointer(item);
  ensure(ref.drive===studio.base.drive&&ownItem(item,owner));
  const known=p.crewSync.links.find(l=>l.email===email&&l.id===item.id)?.oid;
  let grant=await audit(studio.shared,ref,owner,email,known);
  if(!grant){
    await guard();
    const result=await studio.shared.invite(ref,email,'read');
    const oid=result.user?.id;
    ensure((result.mail||'').toLowerCase()===email&&(!oid||guid(oid)&&oid!==owner));
    grant=await audit(studio.shared,ref,owner,email,oid);
    ensure(grant);
    // A new permission can change the item ETag.
    ({item,value}=await ownerCard(studio,dir,item,p.id));
  }
  if(JSON.stringify(record)!==JSON.stringify(value)){
    await guard();
    await studio.graph.write(dir,name,record,item,limit);
  }
  return {...ref,email,...(guid(grant.oid)?{oid:grant.oid}:{})};
}
async function parallel(list,capacity,action) {
  let index=0;
  await Promise.all(Array.from({length:Math.min(list.length,capacity)},async()=>{
    while(index<list.length)await action(list[index++]);
  }));
}
async function sync(studio,p,check,report) {
  const {graph,identity}=studio;
  // A stale tab must never restore a removed member. Check the owner's
  // portfolio before a grant, disclosure or removal, even on a manual retry.
  // Workers executing at the same time share the metadata request.
  let verifying;
  const guard=async()=>{
    check();
    verifying??=(async()=>{
      const before=studio.meta;
      const remote=matchItem(await graph.get(pointer(before)),studio.base,before.name);
      if(!remote.eTag||(remote.eTag!==before.eTag&&remote.eTag!==studio.meta.eTag)){
        const data=await readJSON(remote);
        if(data.owner!==identity.id||data.projects?.find(x=>x.id===p.id)?.crewSync?.version!==p.crewSync.version)
          throw new GraphError('作品信息已变化，请刷新后重试。',412);
      }
    })().finally(()=>{verifying=null});
    await verifying;
    check();
  };
  const emails=crewAddresses(p,identity);
  const desired=new Map(await Promise.all(emails.map(async email=>[await fileName(p.id,email),email])));
  check();
  await graph.getToken(SCOPE.share);
  await guard();
  const dirItem=await withAuthor(graph,await graph.folder(studio.base,'Crew-'+p.id));
  ensure(ownItem(dirItem,identity.id));
  const dir=pointer(dirItem);
  const files=(await graph.list(dir)).filter(f=>looksLikeCard(f.name)&&f.name.startsWith(prefix+'-'+p.id+'-'));
  const stale=files.filter(f=>!desired.has(f.name));
  let removals=0,permission=false;
  const linked=new Map(),failed=[];
  check();
  // Remove only generated membership files with verified content and owner.
  for(const meta of stale){
    try{
      const {item}=await ownerCard(studio,dir,meta,p.id);
      await guard();
      await graph.call(address(pointer(item)),{method:'DELETE',headers:{'If-Match':item.eTag}});
    }catch(e){if(e.status===412)throw e;if(e.status!==404){removals++;if(e.status===401)permission=true}}
  }
  check();
  await parallel([...desired],3,async([name,email])=>{
    try{
      check();
      const link=await bindOne(studio,p,dir,files.find(f=>f.name===name),email,name,guard);
      linked.set(email,link);
    }catch(e){
      if(e.status===401)permission=true;
      failed.push(email);
    }
    report({busy:true,total:emails.length,done:linked.size+failed.length});
  });
  check();
  const links=emails.map(mail=>linked.get(mail)).filter(Boolean);
  const pending=!!(failed.length||removals);
  await studio.update(data=>{
    const latest=data.projects.find(x=>x.id===p.id);
    ensure(latest?.crewSync?.version===p.crewSync.version);
    if(!emails.length&&!pending)delete latest.crewSync;
    else latest.crewSync={version:p.crewSync.version,pending,links,failed,removals};
  });
  return {permission,pending};
}

// Do not let a sharing failure undo a saved film or fail a formal submission.
export function syncCredits(studio,id,force=false) {
  const current=()=>studio.data.projects.find(p=>p.id===id);
  const p=current(),version=p?.crewSync?.version;
  if(!version||(!force&&!p.crewSync.pending)||studio.closed)return;
  const previous=studio.creditJobs?.get(id);
  if(previous?.version===version)return previous.task;
  studio.creditJobs??=new Map();
  studio.creditState??=new Map();
  const running=()=>!studio.closed&&!studio.conflict&&current()?.crewSync?.version===version;
  const check=()=>ensure(running());
  const report=value=>{
    if(!running())return;
    studio.creditState.set(id,value);
    studio.onCredits?.();
  };
  const marker=Symbol();
  studio.inflight.add(marker);
  report({busy:true});
  const task=(studio.creditTail||Promise.resolve()).then(async()=>{
    try{
      check();
      report(await sync(studio,p,check,report));
    }catch(e){report({pending:true,permission:e.status===401,changed:e.status===412||studio.conflict})}
    finally{
      if(studio.creditJobs.get(id)?.version===version)studio.creditJobs.delete(id);
      studio.inflight.delete(marker);
      if(!current()?.crewSync&&!studio.closed){studio.creditState.delete(id);studio.onCredits?.()}
    }
  });
  studio.creditJobs.set(id,{version,task});
  studio.creditTail=task.catch(()=>{});
  return task;
}

function validFilm(f) {
  const text=(v,n)=>typeof v==='string'&&v.length<=n;
  return f&&text(f.title,203)&&!!f.title.trim()&&text(f.team,90)&&text(f.leader,60)&&
    (f.role===undefined||text(f.role,60))&&Object.hasOwn(TRACKS,f.track)&&TRACKS[f.track].genres.includes(f.genre)&&
    f.stages&&typeof f.stages==='object'&&!Array.isArray(f.stages)&&
    Object.entries(f.stages).every(([key,time])=>(key==='registration'||STAGE_IDS.includes(key))&&ISO(time));
}
async function readCredit(studio,ref) {
  const raw=await studio.shared.get(ref);
  ensure(raw?.file&&!raw.remoteItem&&looksLikeCard(raw.name)&&refKey(pointer(raw))===refKey(ref));
  const meta=await withAuthor(studio.shared,raw);
  const data=await readJSON(meta,limit);
  const actor=studio.identity;
  ensure(data?.schema===schema&&guid(data.owner)&&guid(data.project)&&data.owner!==actor.id&&
    ownItem(meta,data.owner)&&schoolAddress(data.recipient)&&[actor.schoolEmail,actor.upn].includes(data.recipient)&&
    meta.name===await fileName(data.project,data.recipient)&&validFilm(data.film));
  const {title,team,leader,track,genre,role,stages}=data.film;
  return {key:data.owner+'.'+data.project,title,team,leader,track,genre,role,stages};
}

// The drive-wide search includes remote items, unlike a search under /root.
// Direct links contain only a locator. The same Graph and recipient checks
// apply to links, explicitly remembered items and every search result.
export async function discoverCredits(studio,credit='') {
  await studio.graph.getToken(SCOPE.share);
  const refs=new Map(),films=new Map();
  const add=ref=>{if(isRef(ref)&&ref.drive!==studio.base.drive)refs.set(refKey(ref),ref)};
  if(credit){
    const [drive,id]=credit.split('.');
    if(credit===drive+'.'+id)add({drive,id});
  }
  for(const ref of studio.data.creditRefs||[])add(ref);
  const path="/me/drive/search(q='"+prefix+"')";
  let next=path+'?$top=100&$select=id,name,parentReference,remoteItem',incomplete=false;
  try{
    for(let batch=0;next&&batch<15;batch++){
      const result=await studio.shared.call(next);
      ensure(Array.isArray(result?.value));
      for(const item of result.value){
        const remote=item.remoteItem||item;
        if(looksLikeCard(remote.name||item.name))add({drive:remote.parentReference?.driveId,id:remote.id});
      }
      const link=result['@odata.nextLink'];
      ensure(!link||link.startsWith(GRAPH+path+'?'));
      next=link?.slice(GRAPH.length);
    }
    incomplete=!!next;
  }catch(error){if(error.status===401)throw error;incomplete=true}
  let accepted=false;
  await parallel([...refs.values()],4,async ref=>{
    if(studio.closed)return;
    try{
      const film=await readCredit(studio,ref);
      films.set(film.key,film);
      if(credit===refKey(ref))accepted=true;
    }catch(e){if(![403,404,422].includes(e.status))incomplete=true}
  });
  if(accepted&&!studio.closed&&!(studio.data.creditRefs||[]).some(r=>refKey(r)===credit)){
    try{await studio.update(data=>{data.creditRefs=[refs.get(credit),...(data.creditRefs||[])].slice(0,100)})}
    catch{incomplete=true}
  }
  return {films:[...films.values()].sort((a,b)=>a.title.localeCompare(b.title,'zh-CN')),incomplete,invalid:!!credit&&!accepted};
}
