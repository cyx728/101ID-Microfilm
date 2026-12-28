import {ROOT,SCOPE,ensure,now,pointer,matchItem,safeUrl,readJSON,uuid,guid,GraphError,publicError} from './graph.mjs';
import {OFFICE_ID} from './school.mjs';

export const TEAM_GROUP='3bfb4e08-86ff-4c62-9572-334856d509a1';
export const TEAM_SITE='https://beijing101.sharepoint.com/sites/101IDMicrofilm2nd';
export const TEAM_ROOT=Object.freeze({
  drive:'b!6IBHC67vnUaz9FICCzXCjNFT8CFG4JxEp9M1ZIqMxH0AN75IeBh6TJugLFiJ3qO5',
  id:'01WG3SWSDLW3AKWEY2MZGLX5RTFQ4J7DZR'
});
const library=TEAM_SITE+'/Shared Documents';
export function teamPath(item,parts=[]){
  try{
    const u=new URL(safeUrl(item.webUrl));
    return !item.remoteItem&&['Apps','应用','應用程式'].some(dir=>u.origin+decodeURIComponent(u.pathname)===library+'/'+[dir,'101ID Microfilm 2nd',ROOT,...parts].join('/'));
  }catch{return false}
}
async function appFolder(graph,librarySite){
  const viaGroup='/groups/'+TEAM_GROUP+'/drive';
  const site='/sites/beijing101.sharepoint.com:/sites/101IDMicrofilm2nd:';
  const attempts=librarySite?[
    ['站点文档库',()=>graph.call('/sites/'+librarySite+'/drive/special/approot')]
  ]:[
    ['团队应用文件夹',()=>graph.call(viaGroup+'/special/approot')],
    ['站点应用文件夹',()=>graph.call(site+'/drive/special/approot')],
    ['文档库应用文件夹',async()=>{
      const drive=await graph.call(viaGroup+'?$select=id,webUrl',{scope:SCOPE.identity});
      ensure(decodeURIComponent(safeUrl(drive.webUrl))===library,'返回的文档库并非电影节团队。');
      return graph.call('/drives/'+encodeURIComponent(drive.id)+'/special/approot');
    }]
  ];
  const errors=[];
  for(const [label,fetch] of attempts){
    try{
      const dir=await fetch(),u=new URL(safeUrl(dir.webUrl));
      ensure(dir.folder&&!dir.remoteItem&&dir.name==='101ID Microfilm 2nd'&&
        ['Apps','应用','應用程式'].some(d=>u.origin+decodeURIComponent(u.pathname)===library+'/'+d+'/'+dir.name),'文档库位置与应用不一致。');
      return pointer(dir);
    }catch(e){
      if(![400,403,404,405].includes(e.status))throw e;
      errors.push(label+' '+e.status+' '+(e.code||''));
    }
  }
  throw new GraphError('无法打开团队应用文件夹。'+errors.join(' · '),403);
}
export function siteId(value){
  const raw=String(value||'').trim();
  if(!raw)return '';
  const params=new URLSearchParams(raw);
  const id=key=>(params.get(key)||'').replace(/[{}]/g,'').toLowerCase();
  ensure(guid(id('siteId'))&&guid(id('webId'))&&params.get('webUrl')?.replace(/\/$/,'').toLowerCase()===TEAM_SITE.toLowerCase(),'请选择本届电影节团队文档库。');
  return 'beijing101.sharepoint.com,'+id('siteId')+','+id('webId');
}
export async function checkTeam(o,update=()=>{},libraryId=''){
  o.guard();ensure(!o.seat&&o.studio.identity.id===OFFICE_ID);
  const graph=o.studio.graph;
  let step='';
  const stage=s=>{step=s;update(s+'…')};
  try{
    stage('正在定位团队文档库');
    const parent=await appFolder(graph,siteId(libraryId));
    stage('正在核对活动文件夹');
    const dir=await graph.folder(parent,ROOT);
    ensure(teamPath(dir),'活动目录不匹配。');
    const root=pointer(dir),name='team-check.json',schema='101id-team-check/v1';
    stage('正在核对检测文件');
    const old=await graph.find(root,name);
    if(old){
      matchItem(old,root,name);
      const previous=await readJSON(old,1024);
      ensure(previous.schema===schema&&guid(previous.check)&&old.createdBy?.user?.id===OFFICE_ID,'已存在其他同名文件。');
    }
    stage('正在写入随机检测编号');
    const payload={schema,at:now(),check:uuid()};
    const result=await graph.write(root,name,payload,old,1024);
    stage('正在回读核验');
    const item=matchItem(await graph.get(pointer(result)),root,name);
    const value=await readJSON(item,1024);
    ensure(teamPath(item,[name])&&value.check===payload.check&&value.schema===schema&&value.at===payload.at,'回读结果不一致。');
    return {root,owner:item.createdBy?.user?.id===OFFICE_ID,link:safeUrl(dir.webUrl)};
  }catch(e){
    if(e.status===401)throw e;
    throw new GraphError(step+'时失败。'+publicError(e)+' '+(e.status||'')+' '+(e.code||''),e.status);
  }
}
