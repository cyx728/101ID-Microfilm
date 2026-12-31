import {CLIENT, TENANT, PUBLIC_URL, SCOPE, Graph, GraphError, ensure, guid, memberMail, digest, readJSON} from './graph.mjs';
import {MAIN_INBOX,cleanAddresses,compactPolicy,expandPolicy,distribution} from './mail-policy.mjs';

// Legacy contact.json.inbox, its pin and OFFICE_ID identify the storage
// owner only. Notification delivery uses a separate fixed festival mailbox.
export const OFFICE_ID='7676f219-6974-4ab3-83ae-9998b20dd7d0';
export const OFFICE_DRIVE='b!8_4SdgDl0Ua7LYti9gF4ax8aH8xbCJtJoc4Fl1d30DV-h9ne0ReTR4zN8uo7Vxdc';
const CONTACT_ID='01SIBEKO3BSRHV6S3KS5G2N2TX2NSU62FG';
const CONTACT_LIMIT=8192;
const PIN='fdb940c2973680fc7ae0152ea67a8582fff973a24bd800b46ba6e5352f88ea5a';
export const isOfficeAddress=async mail=>memberMail(mail)&&(await digest('101id:address:'+mail.toLowerCase()))===PIN;
async function contactConfig(graph){
  let item;
  try{item=await graph.get({drive:OFFICE_DRIVE,id:CONTACT_ID})}
  catch(e){if([403,404].includes(e.status))return null;throw e}
  ensure(!item.remoteItem&&item.id===CONTACT_ID&&item.name==='contact.json'&&item.createdBy?.user?.id===OFFICE_ID&&item.parentReference?.driveId===OFFICE_DRIVE,
    '收件配置来源异常，已暂停投递。');
  const config=await readJSON(item,CONTACT_LIMIT);
  ensure(config.version===1&&config.festival==='101ID Microfilm 2nd'&&await isOfficeAddress(config.inbox),'收件信息不匹配，已暂停投递。');
  return {item,config};
}
export async function officeAddress(graph){
  const record=await contactConfig(graph);
  return record?.config.inbox.toLowerCase()||'';
}
export const contactGrades=Object.freeze({10:'高一',11:'高二',12:'高三',teacher:'教师'});

// The original members field was an array of addresses. In the directory
// each school address owns its own [display name, grade] pair, independent of order.
export function directoryRows(config,active){
  const inbox=config.inbox.toLowerCase();
  const raw=config.members;
  const legacy=Array.isArray(raw);
  const pairs=legacy ? raw.map(mail=>[mail,[]]) : Object.entries(raw||{});
  const profiles=new Map(pairs.filter(([mail])=>memberMail(mail)).map(([mail,pair])=>[mail.toLowerCase(),pair]));
  const mails=new Set([inbox,...(active??profiles.keys())]);
  return [...mails].map(mail=>{
    const pair=profiles.get(mail);
    const [name,grade]=Array.isArray(pair)?pair:[];
    return {mail,name:typeof name==='string'?name.trim().slice(0,60):'',
      grade:typeof grade==='string'&&Object.hasOwn(contactGrades,grade)?grade:'',inbox:mail===inbox};
  });
}
export async function committeeContacts(graph){
  const config=(await contactConfig(graph))?.config;
  return config?directoryRows(config):[];
}
// Readers use the pinned school directory only. Missing access must not
// block a submission or redirect a notice to an unverified destination.
export async function webDistribution(graph,message){
  try{
    const config=(await contactConfig(graph))?.config;
    if(!config)return;
    const people=cleanAddresses(directoryRows(config).map(row=>row.mail));
    const policy=expandPolicy(config.mailPolicy,people);
    return distribution(policy,people,message);
  }catch{return undefined}
}
const policyVersion=(teamTag,contactTag)=>JSON.stringify([teamTag,contactTag]);
export async function mailDirectory(office){
  office.guard('admin');
  const readOnly=!!office.seat||office.studio.identity.id!==OFFICE_ID;
  const [record]=await Promise.all([contactConfig(readOnly?office.share:office.local),office.team.load()]);
  ensure(record?.item.eTag,'无法读取校内联系页，请连接 OneDrive 后重试。');
  const {item,config}=record;
  const people=directoryRows(config,activeEmails(office.team.data.members)).filter(r=>r.mail!==MAIN_INBOX);
  const roster=cleanAddresses(people.map(p=>p.mail));
  const previous=cleanAddresses(directoryRows(config).map(p=>p.mail));
  const drift=!config.members||JSON.stringify(previous)!==JSON.stringify(roster);
  const owner=config.inbox.toLowerCase();
  return {owner,people,readOnly,drift,published:expandPolicy(config.mailPolicy,roster),
    version:policyVersion(office.team.meta?.eTag||'',item.eTag),syncedAt:config.mailUpdatedAt||null};
}
async function writeDistribution(office,record,policy){
  const {item,config,rows}=record;
  const roster=cleanAddresses(rows.map(r=>r.mail));
  const members=Object.fromEntries(rows.map(({mail,name,grade})=>[mail,[name,grade]]));
  const next={...config,members,mailPolicy:compactPolicy(policy,roster),mailUpdatedAt:new Date().toISOString()};
  office.guard('admin');
  await office.local.write({drive:OFFICE_DRIVE,id:item.parentReference.id},item.name,next,item,CONTACT_LIMIT,0);
}
export async function publishDistribution(office,policy,version){
  const record=await currentDirectory(office);
  ensure(version===policyVersion(record.version,record.item.eTag),'成员或收件设置已变化，请刷新后重新核对。');
  await writeDistribution(office,record,policy);
  const fresh=await mailDirectory(office);
  const roster=fresh.people.map(r=>r.mail);
  ensure(!fresh.drift&&JSON.stringify(compactPolicy(fresh.published,roster))===JSON.stringify(compactPolicy(policy,roster)),
    '未能核对已保存的名单，请刷新查看。');
  return fresh;
}
export async function syncDistribution(office){
  if(office.seat)return false;
  const record=await currentDirectory(office);
  const roster=cleanAddresses(record.rows.map(r=>r.mail));
  const before=cleanAddresses(directoryRows(record.config).map(r=>r.mail));
  if(JSON.stringify(roster)!==JSON.stringify(before)){
    await writeDistribution(office,record,expandPolicy(record.config.mailPolicy,roster));
  }
  return true;
}
async function currentDirectory(office){
  office.guard('admin');
  ensure(!office.seat&&office.studio.identity.id===OFFICE_ID);
  const {team,local}=office;
  const [record]=await Promise.all([contactConfig(local),team.load(true)]);
  ensure(record?.item.eTag&&team.meta?.eTag,'无法读取组委会收件配置。');
  const {item,config}=record;
  const rows=directoryRows(config,activeEmails(team.data.members));
  return {item,config,rows,version:team.meta.eTag};
}
export async function contactDraft(office){
  const {rows,version,item}=await currentDirectory(office);
  return {rows,version,contactVersion:item.eTag};
}
// Re-read both versions and derive addresses from the current roster. The
// editable name/grade fields can never change a recipient or add a member.
export async function updateCommitteeContacts(office,draft){
  const {item,config,rows,version}=await currentDirectory(office);
  ensure(version===draft.version&&item.eTag===draft.contactVersion&&rows.length===draft.rows.length,
    '成员名单已更新，请重新核对邮箱。');
  const next=rows.map(({mail,inbox},i)=>{
    const edit=draft.rows[i];
    const name=edit.name.trim();
    ensure(mail===edit.mail&&name&&name.length<=60&&Object.hasOwn(contactGrades,edit.grade),'请核对成员姓名和年级。');
    return {mail,name,grade:edit.grade,inbox};
  });
  const members=Object.fromEntries(next.map(({mail,name,grade})=>[mail,[name,grade]]));
  if(JSON.stringify(config.members)===JSON.stringify(members))return;
  office.guard('admin');
  const value={...config,members};
  if(config.mailPolicy){
    const roster=Object.keys(members);
    value.mailPolicy=compactPolicy(expandPolicy(config.mailPolicy,roster),roster);
  }
  await office.local.write({drive:OFFICE_DRIVE,id:item.parentReference.id},item.name,value,item,CONTACT_LIMIT,0);
  const saved=await committeeContacts(office.local);
  ensure(JSON.stringify(saved)===JSON.stringify(next),'未能核对联系页，请重新查看。');
}
export function activeEmails(rows){
  return [...new Set(rows.filter(m=>m.status==='active'&&memberMail(m.mail)).map(m=>m.mail.toLowerCase()))].sort();
}
export function validSite(url){
  return url.origin===new URL(PUBLIC_URL).origin&&['/101ID-Microfilm/','/101ID-Microfilm/index.html'].includes(url.pathname);
}
export function verifySchool(account,me){
  const c=account?.idTokenClaims;
  ensure(c?.tid===TENANT&&c.aud===CLIENT&&account.tenantId===TENANT&&
    c.oid===account.localAccountId&&guid(c.oid)&&c.oid===me?.id&&me.userType==='Member'&&
    memberMail(me.userPrincipalName)&&(!c.acct||String(c.acct)==='0'),
    '只接受本校学生及教职工的 Microsoft 365 成员账号。其他访客可以浏览公开内容。');
  const upn=me.userPrincipalName.toLowerCase();
  return {id:me.id,kind:'school',name:me.displayName?.trim()||upn.split('@')[0],
    role:me.id===OFFICE_ID?'组委会':'学校成员',upn,schoolEmail:memberMail(me.mail)?me.mail.toLowerCase():upn,
    organizer:me.id===OFFICE_ID};
}
const AUTH='101id-2027:ms:';
const returnRoute=hash=>typeof hash==='string'&&/^#\/(?:$|(?:profile|register|stage|works|admin|downloads|announcements|community|contact)(?:[/?][A-Za-z0-9.!_~%&=?/-]*)?$)/.test(hash)&&hash.length<900?hash:'#/profile';
const returnKey=AUTH+'route',sessionKey=AUTH+'active',paperKey=AUTH+'paper';
let clientPromise,active;
function msClient(){
  if(!clientPromise)clientPromise=(async()=>{
    ensure(validSite(location)&&window.top===window.self,'请在电影节官网的独立标签页中登录。');
    if(!window.msal)await new Promise((resolve,reject)=>{
      const s=document.createElement('script');
      s.src='./assets/msal/msal-browser.min.js';
      s.integrity='sha256-K1gBZQZKak7AQevUSDIpkXJoiiOkLDuB1lMUeZ26BOs=';
      s.addEventListener('load',resolve);
      s.addEventListener('error',()=>reject(new GraphError('登录组件未加载，请刷新页面。')));
      document.head.append(s);
    });
    const pca=new window.msal.PublicClientApplication({auth:{clientId:CLIENT,
      authority:'https://login.microsoftonline.com/'+TENANT,redirectUri:PUBLIC_URL,navigateToLoginRequestUrl:false},
      cache:{cacheLocation:'sessionStorage'},system:{loggerOptions:{piiLoggingEnabled:false,loggerCallback:()=>{}}}});
    await pca.initialize();
    return pca;
  })().catch(err=>{clientPromise=null;throw err});
  return clientPromise;
}
const initial=[SCOPE.identity,SCOPE.own];
export async function signIn(scope=null){
  const pca=await msClient();
  if(scope===SCOPE.identity){
    sessionStorage.setItem(paperKey,'requested');
    sessionStorage.setItem(returnKey,'#/register');
    return pca.loginRedirect({scopes:[SCOPE.identity],prompt:'select_account'});
  }
  sessionStorage.removeItem(paperKey);
  sessionStorage.setItem(returnKey,returnRoute(!location.hash||location.hash==='#/'?'#/profile':location.hash));
  if(scope&&active){
    ensure([SCOPE.mail,SCOPE.share,SCOPE.own].includes(scope));
    return pca.acquireTokenRedirect({scopes:[scope],account:active});
  }
  return pca.loginRedirect({scopes:initial,prompt:'select_account'});
}
export async function disconnect(){
  const pca=await msClient();
  const old=active;
  active=null;
  sessionStorage.removeItem(sessionKey);sessionStorage.removeItem(returnKey);sessionStorage.removeItem(paperKey);
  if(old)await pca.clearCache({account:old});
  else await pca.clearCache();
}
export const callback=hash=>/^#(?:code|state|error|client_info)=/.test(hash);
export async function restoreSession(){
  const redirect=callback(location.hash);
  if(!redirect&&!sessionStorage.getItem(sessionKey))return null;
  const pca=await msClient();
  let res,denied=false;
  try{res=await pca.handleRedirectPromise()}catch{denied=true}
  if(redirect){
    const hash=returnRoute(sessionStorage.getItem(returnKey));
    sessionStorage.removeItem(returnKey);
    history.replaceState(null,'',PUBLIC_URL+hash);
  }
  active=res?.account||pca.getActiveAccount();
  const errorText='未能完成微软授权。可继续浏览，或使用本校成员账号重试。';
  if(!active||active.tenantId!==TENANT||!redirect&&active.localAccountId!==sessionStorage.getItem(sessionKey)){
    await disconnect();throw new GraphError(errorText,401);
  }
  pca.setActiveAccount(active);
  const account=active;
  const graph=new Graph(async scope=>{
    ensure(account===active,'账号已退出，请重新登录。');
    let result;
    try {result=await pca.acquireTokenSilent({account,scopes:[scope]})}
    catch{throw new GraphError(scope===SCOPE.share?'需要你的 OneDrive 定向共享授权。':scope===SCOPE.mail?'需要你的 Outlook 发信授权。':'登录会话已过期，请重新验证学校账号。',401,scope)}
    ensure(account===active&&result.account?.localAccountId===account.localAccountId&&result.tenantId===TENANT&&result.accessToken,
      '账号已变化，请重新验证。');
    return result.accessToken;
  });
  const me=await graph.call('/me?$select=id,displayName,userType,userPrincipalName,mail',{scope:SCOPE.identity});
  let user;
  try{user=verifySchool(active,me)}catch(e){await disconnect();throw e}
  sessionStorage.setItem(sessionKey,user.id);
  const mode=sessionStorage.getItem(paperKey);
  const paper=mode===user.id||!!res?.account&&mode==='requested';
  if(paper)sessionStorage.setItem(paperKey,user.id);
  else sessionStorage.removeItem(paperKey);
  return {user,graph,denied,redirect,paper};
}
