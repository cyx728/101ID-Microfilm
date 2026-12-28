// One-time owner operation. No source record or permission is removed by the copy.
import {ensure,matchItem,pointer,guid,readJSON,archiveCopy,fileHash,now,validId,address,publicError,GraphError,safeUrl} from './graph.mjs';
import {OFFICE_DRIVE,OFFICE_ID} from './school.mjs';
import {storedName,sameRef} from './envelope.mjs';
import {TEAM_ROOT,teamPath} from './team-site.mjs';
import {canonicalPath,catalog} from './committee.mjs';
import {joinName,emptyJoin} from './member-status.mjs';

const sameJSON=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
async function putChecked(graph,parent,name,body,limit=2*1024*1024){
  let file=await graph.find(parent,name);
  if(!file)file=await graph.write(parent,name,body,null,limit);
  const meta=matchItem(await graph.get(pointer(file)),parent,name);
  ensure(meta.createdBy?.user?.id===OFFICE_ID&&sameJSON(await readJSON(meta,limit),body),
    '目标已有其他版本的 '+name.replace(/^(legacy|seat|joined)-.+/,'成员记录')+'，没有覆盖。');
  return meta;
}

async function copyArchive(o,archive,notify){
  const db=structuredClone(o.data),files=new Map(),folders=new Map(),receipts=[];
  const retired=db.boxes||[];
  db.sources=db.sources.filter(src=>!retired.some(box=>sameRef(src,box)));
  delete db.boxes;
  for(const [i,row] of db.entries.entries()){
    notify('正在核验归档 '+(i+1)+' / '+db.entries.length);
    const from=pointer(matchItem(await o.local.get({drive:o.archive.drive,id:row.folderId}),o.archive,row.id,true));
    const dest=pointer(await o.share.folder(archive,row.id));
    ensure(!folders.has(row.id),'归档编号重复。');
    folders.set(row.id,dest);
    const original=await readJSON(matchItem(await o.local.find(from,'receipt.json'),from,'receipt.json'),128*1024);
    ensure(original.schema==='101id-archive/v1'&&original.id===row.id&&original.author?.id===row.author.id&&
      original.fingerprint===row.fingerprint&&original.folderId===row.folderId,'源回执与总表不符。');
    receipts.push(original);
    for(const f of row.files){
      if((f.archiveReceipt||row.id)!==row.id)continue;
      const name=storedName(f);
      const src=matchItem(await o.local.get({drive:from.drive,id:f.archiveId}),from,name);
      ensure(src.size===f.size&&fileHash(src)&&(!f.hash||f.hash===fileHash(src)),'材料与源总表不一致。');
      const existing=await o.share.find(dest,name);
      const ext=name.split('.').at(-1);
      const status=msg=>notify(ext+' · '+src.size+' B / '+(existing?.size??0)+' B · '+msg);
      status('正在核对材料');
      const target=await archiveCopy(o.local,src,o.share,dest,name,status);
      ensure(fileHash(target)===fileHash(src)&&target.size===src.size,'材料副本回读失败。');
      files.set(f.archiveId,{id:target.id,dir:row.id,size:target.size,name,stored:target.name});
    }
  }
  // Reused versions point at the original submission, independent of row order.
  function update(row){
    row.folderId=folders.get(row.id).id;
    for(const f of row.files){
      const it=files.get(f.archiveId);
      ensure(it&&it.dir===(f.archiveReceipt||row.id)&&it.size===f.size&&it.name===storedName(f),'沿用材料的文件标识不一致。');
      f.archiveId=it.id;
      if(it.stored!==it.name){
        f.originalBytes=true;
        f.archivePath='Archive/'+it.dir+'/'+it.stored;
      }
    }
  }
  for(const row of db.entries)update(row);
  for(const [i,record] of receipts.entries()){
    notify('正在核对 JSON 回执 '+(i+1)+' / '+receipts.length);
    update(record);
    await putChecked(o.share,folders.get(record.id),'receipt.json',record,128*1024);
  }
  return {db,files:files.size};
}

const principal=p=>p.grantedToV2?.user||p.grantedTo?.user;
const subjectMatches=(p,m)=>principal(p)?.id?principal(p).id===m.oid:
  String(principal(p)?.email||p.grantedToV2?.siteUser?.email||p.invitation?.email||'').toLowerCase()===m.mail;
async function grantOnce(graph,ref,m,access,notify){
  const path=address(ref)+'/permissions';
  notify('读取授权范围');
  const listing=await graph.call(path);
  ensure(Array.isArray(listing.value)&&!listing['@odata.nextLink'],'无法完整核对权限。');
  const existing=listing.value.find(p=>!p.link&&subjectMatches(p,m));
  let permission=existing?.id;
  if(!existing){
    notify('恢复原定向授权');
    const grant=await graph.invite(ref,m.mail,access);
    ensure(grant.user?.id===m.oid||(!grant.user?.id&&grant.mail?.toLowerCase()===m.mail),'原管理员身份匹配失败。');
    permission=grant.permission;
  }
  ensure(permission&&/^[\w!.=+:-]{3,512}$/.test(permission)&&!permission.includes('..'));
  notify('核对微软授权结果');
  const p=await graph.call(path+'/'+encodeURIComponent(permission));
  ensure(subjectMatches(p,m)&&!p.link&&!p.inheritedFrom&&p.roles?.length===1&&p.roles[0]===access,'无法核对目标授权。');
  return {...ref,access,permission};
}
async function readSourceMembers(o){
  await o.team.load(true);
  const source=structuredClone(o.team.data);
  for(const m of source.members){
    ensure(['active','disabled'].includes(m.status)&&!m.inFlight&&validId(m.seat),'原成员有未完成操作。请处理后再迁移。');
    const name='seat-'+m.key+'.json';
    const file=matchItem(await o.local.get({drive:OFFICE_DRIVE,id:m.seat}),o.folder,name);
    ensure(canonicalPath(file,['Office',name]));
    const permit=await readJSON(file,4096);
    ensure(permit.schema==='101id-member/v1'&&permit.key===m.key&&permit.mail===m.mail&&permit.role===m.role&&
      permit.enabled===(m.status==='active')&&sameRef(permit.folder,o.folder),'旧链接与授权记录不一致，未迁移。');
    if(m.status==='active')ensure(guid(m.oid)&&permit.oid===m.oid&&m.oid!==OFFICE_ID,'原成员身份无法核实。');
    if(m.status==='active'&&m.role==='admin'){
      ensure([o.folder,o.archive].every(r=>m.grants.some(g=>sameRef(g,r)&&g.access==='write')),'原管理员授权不完整。');
    }
  }
  return source;
}
async function transferMembers(o,graph,target,source,notify){
  const {folder,archive,meta,db}=target;
  const next=structuredClone(source);
  let index;
  if(source.members.some(m=>m.role==='progress'&&m.status==='active')){
    index=pointer(await putChecked(graph,folder,'film-index.json',await catalog(db),24*1024*1024));
  }
  for(const [i,m] of next.members.entries()){
    notify('正在迁移成员权限 '+(i+1)+' / '+next.members.length);
    const active=m.status==='active',name='legacy-'+m.seat+'.json';
    m.legacySeat=m.seat;
    m.grants=[];
    delete m.join;delete m.index;
    if(active&&m.role==='progress')m.index=index;
    if(active&&m.role!=='admin')m.join=pointer(await putChecked(graph,folder,joinName(m.key),emptyJoin(m.key)));
    const prior=o.team.states?.get(m.key);
    if(prior?.state==='joined')m.firstJoin=prior.at;
    const card={schema:'101id-member/v1',key:m.key,mail:m.mail,role:m.role,oid:m.oid,
      enabled:active,folder,legacySeat:m.legacySeat,...(m.role==='progress'?{index:m.index}:{db:pointer(meta),archive}),
      ...(m.join?{join:m.join}:{})};
    const binding=await putChecked(graph,folder,name,card,4096);
    ensure(teamPath(binding,['Office',name]),'旧链接对应的授权文件位置不正确。');
    m.seat=binding.id;
    if(!active)continue;
    const plan=m.role==='admin'?[[archive,'write'],[folder,'write']]:
      [...(m.role==='progress'?[[index,'read']]:[[pointer(meta),m.role==='reviewer'?'write':'read'],[archive,'read']]),
        [pointer(binding),'read'],[m.join,'write']];
    for(const [ref,access] of plan){
      const step=label=>notify('成员 '+(i+1)+' / '+next.members.length+' · '+label);
      try{m.grants.push(await grantOnce(graph,ref,m,access,step))}
      catch(err){
        if(err.status!==403)throw err;
        m.grants.push(await grantOnce(o.share,ref,m,access,label=>step('定向共享 · '+label)));
      }
    }
  }
  return next;
}

export async function transferOffice(o,root,progress=()=>{}){
  o.guard();
  ensure(!o.seat&&o.studio.identity.id===OFFICE_ID&&o.folder.drive===OFFICE_DRIVE&&root.drive!==OFFICE_DRIVE);
  ensure(sameRef(root,TEAM_ROOT));
  const graph=o.studio.graph;
  let step='';
  const notify=text=>{step=text;progress(text)};
  try{
    notify('正在读取最新总表和授权名单');
    await o.writes;await o.open();
    const source=await readSourceMembers(o);
    const snapshot=[o.meta,o.team.meta].filter(Boolean);
    const checkVersion=async()=>{
      for(const item of snapshot){
        ensure(item.eTag&&(await o.local.get(pointer(item))).eTag===item.eTag,'源总表或成员权限发生变化，已停止切换。');
      }
    };
    const location=await graph.get(root);
    ensure(location.folder&&teamPath(location)&&sameRef(pointer(location),root),'目标并非电影节团队目录。');
    const check=matchItem(await graph.find(root,'team-check.json'),root,'team-check.json');
    ensure(check.createdBy?.user?.id===OFFICE_ID&&(await readJSON(check,1024)).schema==='101id-team-check/v1','请先完成团队读写检测。');
    ensure(!await graph.find(root,'migration.json'),'团队库已迁移，请刷新工作台。');
    notify('正在准备团队目录');
    const [officeDir,archiveDir]=await Promise.all(['Office','Archive'].map(name=>graph.folder(root,name)));
    ensure(teamPath(officeDir,['Office'])&&teamPath(archiveDir,['Archive']));
    const folder=pointer(officeDir),archive=pointer(archiveDir);
    const {db,files}=await copyArchive({local:o.local,share:graph,data:o.data,archive:o.archive},archive,notify);
    notify('正在核验目标数据库');
    const meta=await putChecked(graph,folder,'database.json',db,48*1024*1024);
    await checkVersion();
    const next=await transferMembers(o,graph,{db,meta,folder,archive},source,notify);
    notify('正在回读成员名单并核对原版本');
    const team=await putChecked(graph,folder,'committee.json',next);
    await checkVersion();
    const summary={schema:'101id-team-migration/v1',at:now(),root,folder,archive,db:pointer(meta),roster:pointer(team),
      originals:db.entries.flatMap(r=>r.files).filter(f=>f.originalBytes).length,
      entries:db.entries.length,files,active:next.members.filter(m=>m.status==='active').length,
      disabled:next.members.filter(m=>m.status==='disabled').length};
    await putChecked(graph,root,'migration.json',summary);
    return {...summary,url:safeUrl(officeDir.webUrl)};
  }catch(e){
    if(e.status===401)throw e;
    throw new GraphError(step+'。'+publicError(e)+' '+(e.status||'')+' '+(e.code||''),e.status);
  }
}
