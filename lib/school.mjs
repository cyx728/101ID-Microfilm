import {CLIENT, TENANT, PUBLIC_URL, SCOPE, Graph, GraphError, ensure, guid, memberMail, digest, readJSON} from './graph.mjs';

// Public directory and document identifiers. Permissions are checked by Microsoft.
export const OFFICE_ID='7676f219-6974-4ab3-83ae-9998b20dd7d0';
export const OFFICE_DRIVE='b!8_4SdgDl0Ua7LYti9gF4ax8aH8xbCJtJoc4Fl1d30DV-h9ne0ReTR4zN8uo7Vxdc';
const CONTACT_ID='01SIBEKO3BSRHV6S3KS5G2N2TX2NSU62FG';
const PIN='fdb940c2973680fc7ae0152ea67a8582fff973a24bd800b46ba6e5352f88ea5a';
export const isOfficeAddress=async mail=>memberMail(mail)&&(await digest('101id:address:'+mail.toLowerCase()))===PIN;
export async function officeAddress(graph){
  let item;
  try{item=await graph.get({drive:OFFICE_DRIVE,id:CONTACT_ID})}
  catch(e){if([403,404].includes(e.status))return '';throw e}
  ensure(!item.remoteItem&&item.id===CONTACT_ID&&item.name==='contact.json'&&item.createdBy?.user?.id===OFFICE_ID&&item.parentReference?.driveId===OFFICE_DRIVE,
    '收件配置来源异常，已暂停投递。');
  const config=await readJSON(item,500);
  ensure(config.version===1&&config.festival==='101ID Microfilm 2nd'&&await isOfficeAddress(config.inbox),'收件信息不匹配，已暂停投递。');
  return config.inbox.toLowerCase();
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
const returnRoute=hash=>typeof hash==='string'&&/^#\/(?:$|(?:profile|register|stage|works|admin|downloads)(?:[/?][A-Za-z0-9.!_~%&=?/-]*)?$)/.test(hash)&&hash.length<900?hash:'#/profile';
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
    ensure([SCOPE.mail,SCOPE.share,SCOPE.team,SCOPE.own].includes(scope));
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
    catch{throw new GraphError(scope===SCOPE.team?'请授权访问电影节团队 SharePoint。':scope===SCOPE.share?'需要你的 OneDrive 定向共享授权。':scope===SCOPE.mail?'需要你的 Outlook 发信授权。':'登录会话已过期，请重新验证学校账号。',401,scope)}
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
