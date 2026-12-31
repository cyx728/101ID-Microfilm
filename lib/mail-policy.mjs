// This shared module contains policy only. Roster and Graph session data are supplied at run time.
export const MAIN_INBOX='microfilm@beijing101id.com';
export const MAILBOX_ID='08c98cc0-d6a1-4066-b6bc-1dd0e2fd1d67';
export const MAIL_PREFIX='[101ID-MF2] ';
export const LOCAL_PREFIX='[101ID-MF2-LOCAL] ';
export const TEST_PREFIX='[101ID-MF2-QA] ';
export const isSchoolMail=s=>typeof s==='string'&&s.length<=254&&/^[a-z0-9_+-]+(?:\.[a-z0-9_+-]+)*@beijing101id\.com$/i.test(s);
export const stages={registration:'意向报名',launch:'电影节启幕',prepare:'初期报名与工作坊',priority:'首轮 Priority',regular:'第二轮常规投稿',awards:'金荷奖红毯与颁奖典礼'};
export const categories=[
  ['registration','意向报名','Registration'],
  ['launch','任务一 / 启幕','Task 1 / Launch'],
  ['prepare','任务二 / 初期准备','Task 2 / Preparation'],
  ['priority','优先轮投稿','Priority round'],
  ['regular','标准轮投稿','Standard round'],
  ['awards','展映与颁奖','Screening and awards']
].map(([key,zh,en])=>({key,zh,en}));
export const cleanAddresses=list=>[...new Set(list.filter(isSchoolMail).map(x=>x.toLowerCase()).filter(x=>x!==MAIN_INBOX))].sort();
export const address=address=>({emailAddress:{address}});
export function withInbox(rows){
  return [{mail:MAIN_INBOX,name:'微电影节组委会',grade:'',inbox:true},...rows.filter(x=>x.mail.toLowerCase()!==MAIN_INBOX).map(x=>({...x,inbox:false}))];
}
export function defaultPolicy(){
  return {enabled:true,routes:Object.fromEntries(categories.map(({key})=>[key,{mode:'all',members:[]}]))};
}
export class RoutingError extends Error{}
function validate(ok,message){if(!ok)throw new RoutingError(message)}
export function policyFor(value,roster){
  validate(typeof value?.enabled==='boolean'&&value.routes&&Object.keys(value.routes).length===categories.length,'请核对所有回执阶段。');
  const allowed=cleanAddresses(roster),routes={};
  for(const {key} of categories){
    const route=value.routes[key];
    validate(['all','some','none'].includes(route?.mode)&&Array.isArray(route.members),'请核对回执收件设置。');
    const {mode}=route,members=cleanAddresses(route.members);
    validate(mode==='some'?members.length>0&&members.length===route.members.length&&members.every(m=>allowed.includes(m)):
      !route.members.length,'只能勾选当前在册成员。主邮箱不接收备份。');
    routes[key]={mode,members};
  }
  return {enabled:value.enabled,routes};
}
export function effectivePolicy(value,roster){
  if(!value)return defaultPolicy();
  const valid=cleanAddresses(roster),p=structuredClone(value);
  for(const {key} of categories){
    const row=p?.routes?.[key];
    if(row?.mode!=='some')continue;
    row.members=cleanAddresses(Array.isArray(row.members)?row.members:[]).filter(m=>valid.includes(m));
    if(!row.members.length)row.mode='none';
  }
  return policyFor(p,valid);
}
export function targets(policy,stage,roster){
  if(!policy.enabled||!Object.hasOwn(stages,stage))return [];
  const route=policy.routes[stage],allowed=cleanAddresses(roster);
  return route.mode==='all'?allowed:route.mode==='some'?allowed.filter(m=>route.members.includes(m)):[];
}
// Only a verified submitter is the direct recipient. Staff never see each other's addresses.
export function distribution(policy,roster,{stage,sender}){
  validate(Object.hasOwn(stages,stage)&&isSchoolMail(sender),'缺少有效的提交阶段或提交人校内邮箱。');
  const to=sender.toLowerCase();
  return {to,bcc:targets(policy,stage,roster).filter(mail=>mail!==to)};
}
export function compactPolicy(value,roster){
  const p=policyFor(value,roster),rows={};
  for(const [key,r] of Object.entries(p.routes))if(r.mode!=='all')rows[key]=[r.mode,r.members];
  return {v:1,enabled:p.enabled,rows};
}
export function expandPolicy(value,roster){
  if(value==null)return defaultPolicy();
  validate(value.v===1&&typeof value.enabled==='boolean'&&value.rows&&typeof value.rows==='object','回执设置版本无效。');
  const p=defaultPolicy();p.enabled=value.enabled;
  for(const [key,row] of Object.entries(value.rows)){
    validate(Object.hasOwn(p.routes,key)&&Array.isArray(row)&&row.length===2,'回执阶段无效。');
    const [mode,members]=row;
    p.routes[key]={mode,members};
  }
  return effectivePolicy(p,roster);
}
export function receiptMessage(receipt,{local=false,office='',works=''}={}){
  const {receipt:id,stageId:stage,submittedAtBeijing,submittedAt,bilingual:{zh,en}}=receipt;
  validate(Object.hasOwn(stages,stage)&&/^[a-f0-9-]{36}$/i.test(id),'回执编号或提交阶段无效。');
  const when=submittedAtBeijing||new Date(Date.parse(submittedAt)+28800000).toISOString().slice(0,19)+'+08:00';
  const subject=(local?LOCAL_PREFIX:MAIL_PREFIX)+(stage==='registration'?'报名回执 / Registration':'提交回执 / Submission')+' – '+id;
  const text=[zh.festival,en.festival,'',
    '随信附上本次'+(stage==='registration'?'报名':'提交')+'的 PDF 和 JSON 回执备份，请保留原始材料。',
    'Your PDF and JSON receipts are attached. Please keep the original materials.','',
    '阶段 / Stage    '+zh.stage+' / '+en.stage,
    '提交时间 / Submitted    '+when,
    '回执号 / Receipt ID    '+id,
    '文件数量 / Files    '+receipt.files.length,'',
    '本回执不代表评审结果。','This receipt is not a judging result.',
    ...(works?['','我的作品 / My films',works]:[]),
    ...(office?['','组委会核验入口（限授权成员） / Committee review (authorized members only)',office,receipt.delivery.ticket]:[])
  ].join('\n');
  return {subject,text};
}
