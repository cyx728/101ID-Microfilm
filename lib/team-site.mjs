import {ROOT,SCOPE,ensure,now,pointer,matchItem,safeUrl,readJSON,uuid,guid,GraphError,publicError} from './graph.mjs';
import {OFFICE_ID} from './school.mjs';

export const TEAM_GROUP='3bfb4e08-86ff-4c62-9572-334856d509a1';
export const TEAM_SITE='https://beijing101.sharepoint.com/sites/101IDMicrofilm2nd';
const channel=TEAM_SITE+'/Shared Documents/General';
export function teamPath(item,parts=[]){
  try{
    const u=new URL(safeUrl(item.webUrl));
    return !item.remoteItem&&u.origin+decodeURIComponent(u.pathname)===channel+'/'+[ROOT,...parts].join('/');
  }catch{return false}
}
async function channelFolder(graph){
  const viaGroup='/groups/'+TEAM_GROUP+'/drive';
  const share='u!'+btoa(encodeURI(channel)).replaceAll('/','_').replaceAll('+','-').replace(/=+$/,'');
  const attempts=[
    ['团队',()=>graph.call(viaGroup+'/root:/General')],
    ['文档库',async()=>{const drive=await graph.call(viaGroup);return graph.call('/drives/'+encodeURIComponent(drive.id)+'/root:/General')}],
    ['文件夹',()=>graph.call('/shares/'+share+'/driveItem')]
  ];
  const errors=[];
  for(const [label,fetch] of attempts){
    try{
      const dir=await fetch(),u=new URL(safeUrl(dir.webUrl));
      ensure(dir.folder&&!dir.remoteItem&&dir.name==='General'&&u.origin+decodeURIComponent(u.pathname)===channel,'文档库位置与活动团队不一致。');
      return pointer(dir);
    }catch(e){
      if(![400,403,404,405].includes(e.status))throw e;
      errors.push(label+' '+e.status+' '+(e.code||''));
    }
  }
  throw new GraphError('无法定位 Teams 文档库。'+errors.join(' · '),403);
}
export async function checkTeam(o,update=()=>{}){
  o.guard();ensure(!o.seat&&o.studio.identity.id===OFFICE_ID);
  const graph=o.studio.graph.as(SCOPE.team);
  let step='';
  const stage=s=>{step=s;update(s+'…')};
  try{
    stage('正在定位团队文档库');
    const parent=await channelFolder(graph);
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
