// Free-form credits and the editable profile contact never grant film access.
export const crewLimit=100;
export const schoolAddress=v=>typeof v==='string' && v.length<=254 &&
  /^[a-z0-9_+-]+(?:\.[a-z0-9_+-]+)*@beijing101id\.com$/i.test(v);
const trim=v=>typeof v==='string'?v.trim():'';
export const cleanRow=row=>({
  name:trim(row?.name),className:trim(row?.className),
  ...(trim(row?.role)?{role:trim(row.role)}:{}),email:trim(row?.email).toLowerCase()
});
export const filled=row=>!!(row.name||row.className||row.role||row.email);
export function crewIssue(rows) {
  if(rows===undefined)return null;
  if(!Array.isArray(rows)||rows.length>crewLimit)return {error:'团队成员表格无效或超过 100 行。'};
  const emails=new Set();
  for(const [index,row] of rows.entries()){
    const issue=(field,error)=>({index,field,error});
    if(!row||typeof row!=='object'||Array.isArray(row)||
      ['name','className','role','email'].some(k=>row[k]!==undefined&&
        (typeof row[k]!=='string'||/[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/u.test(row[k]))))
      return issue('name','请检查团队成员资料，不能包含换行或控制字符。');
    const {name,className,role,email}=cleanRow(row);
    if(!name||name.length>60)return issue('name','请填写成员姓名，最多 60 个字符。');
    if(!className||className.length>40)return issue('className','请填写年级与班级或身份，最多 40 个字符。');
    if(role?.length>60)return issue('role','职位最多 60 个字符。');
    if(email&&!schoolAddress(email))return issue('email','请填写 @beijing101id.com 学校邮箱，或留空。');
    if(email&&emails.has(email))return issue('email','学校邮箱重复，每个邮箱只需填写一次。');
    if(email)emails.add(email);
  }
  return null;
}
export function crewFields(rows) {
  // Keep the exact field set of previously fingerprinted deliveries.
  if(rows===undefined)return {};
  const error=crewIssue(rows)?.error;
  if(error)throw new Error(error);
  return {crew:rows.map(cleanRow)};
}
export function crewText(rows=[]) {
  return rows.map(({name,className,role,email})=>[name,className,role,email].filter(Boolean).join(' – ')).join('\n');
}
export function crewAddresses(project,identity) {
  const own=[identity.schoolEmail,identity.upn].map(v=>trim(v).toLowerCase());
  return [...new Set((project.crew||[]).map(row=>cleanRow(row).email).filter(v=>schoolAddress(v)&&!own.includes(v)))];
}

export function crewSummary(p,recipient) {
  const stages={};
  const role=schoolAddress(recipient)?p.crew?.find(r=>r.email===recipient.toLowerCase())?.role:'';
  for(const r of [...(p.registrations||[]),...(p.receipts||[])]) {
    if(r.delivery&&!['mailed','deposited','archived'].includes(r.delivery.state))continue;
    if(!Object.hasOwn(stages,r.stage)||stages[r.stage]<r.submittedAt)stages[r.stage]=r.submittedAt;
  }
  return {title:[...new Set([p.titleZh||p.title,p.titleEn].filter(Boolean))].join(' / '),
    leader:p.leader,team:p.team||'',track:p.track,genre:p.genre,...(role?{role}:{}),stages};
}
