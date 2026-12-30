import {cleanRow,crewIssue,crewLimit,filled} from './crew.mjs';

// Keep blank Excel cells intact. In whitespace mode, recognize common class
// labels so a name and a job title can each contain several words.
function columns(line,keys) {
  if(line.includes('\t'))return line.split('\t');
  if(!/[,，|]/.test(line)){
    const parts=line.trim().split(/\s+/u);
    if(parts[0]==='姓名'||/^name$/i.test(parts[0]))return parts;
    if(keys&&(keys[0]!=='name'||keys[1]!=='className'))return parts;
    const email=parts.at(-1)?.includes('@')?parts.pop():'';
    const cells=(name,className,role='')=>{
      if(!keys)return [name,className,role,email];
      if((role&&!keys.includes('role'))||(email&&!keys.includes('email')))return null;
      const values={name,className,role,email};
      return keys.map(key=>values[key]);
    };
    const match=parts.join(' ').match(/^(.+?)\s+((?:[初高][一二三123]|[七八九十][一二]?年级)(?:\s*[0-9一二三四五六七八九十]+(?:\s*班)?)?|(?:Grade\s*|G)\d+(?:[-.]\w+| [a-z0-9])?|\d+班)(?:\s+(.+))?$/i);
    if(match)return cells(match[1],match[2],match[3]);
    if(parts.length>=3&&/\p{Script=Han}/u.test(parts[0]))return cells(parts[0],parts[1],parts.slice(2).join(' '));
    return cells(parts.slice(0,-1).join(' '),parts.at(-1)||'');
  }
  const fields=[];
  let quoted=false,cell='';
  for(let i=0;i<line.length;i++){
    const c=line[i];
    if(c==='"'&&(quoted||!cell.trim())){
      if(quoted&&line[i+1]==='"'){cell+='"';i++}
      else quoted=!quoted;
    }else if(!quoted&&/[,，|]/.test(c)){fields.push(cell);cell=''}
    else cell+=c;
  }
  return quoted?null:[...fields,cell];
}

function heading(label) {
  const name=label.toLowerCase().replace(/\s*[(（](?:选填|可选|optional|必填)[)）]$/,'').trim();
  if(/^(?:成员)?姓名$|^(?:full )?name$/.test(name))return 'name';
  if(/^(?:(?:年级与)?班级(?:\s*[/／]\s*身份)?|身份|class(?: name)?|grade and class\s*\/\s*role)$/.test(name))return 'className';
  if(/^(?:职位|职务|分工|在本作品中的分工|岗位|role|position|job title)$/.test(name))return 'role';
  if(/^(?:(?:学校|校内)?邮箱|邮件地址|(?:school )?e-?mail(?: address)?)$/.test(name))return 'email';
}
const formatError='请按姓名、班级、职位、学校邮箱填写，职位和邮箱可以留空。';

export function parseCrew(text,current=[]) {
  const rows=[],issues=[],existing=current.map(cleanRow).filter(filled);
  const emails=new Set(existing.map(r=>r.email).filter(Boolean));
  const seen=new Set(existing.map(r=>JSON.stringify(r)));
  let skipped=0,header=true,keys;
  const lines=text.replace(/^\uFEFF/,'').split(/\r\n?|\n|[；;]/);
  for(const [i,line] of lines.entries()){
    if(!line.trim())continue;
    const cells=columns(line,keys)?.map(s=>s.trim());
    const issue=error=>issues.push({line:i+1,error});
    if(header&&cells){
      const labels=cells.map(heading);
      if(labels.includes('name')&&labels.includes('className')){
        if(labels.includes(undefined)||new Set(labels).size!==labels.length){issue(formatError);break}
        keys=labels;header=false;continue;
      }
    }
    header=false;
    if(!cells||cells.length<2||cells.length>(keys?.length||4)){issue(formatError);continue;}
    // Older sheets use email as the third column. Explicit column headers
    // always win. Never treat a misplaced address as a public-facing role.
    const order=keys||(cells[2]?.includes('@')?['name','className','email','role']:['name','className','role','email']);
    const row=cleanRow(Object.fromEntries(order.map((name,j)=>[name,cells[j]])));
    if(row.role?.includes('@')){issue(formatError);continue;}
    const problem=crewIssue([row]);
    if(problem){issue(problem.error);continue;}
    if(seen.has(JSON.stringify(row))){skipped++;continue;}
    if(row.email&&emails.has(row.email)){issue('学校邮箱重复，每个邮箱只需填写一次。');continue;}
    if(rows.length+existing.length>=crewLimit){issue('团队成员表格无效或超过 100 行。');break;}
    if(row.email)emails.add(row.email);
    rows.push(row);seen.add(JSON.stringify(row));
  }
  return {rows,issues,skipped};
}
