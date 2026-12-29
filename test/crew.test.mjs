import test from 'node:test';
import assert from 'node:assert/strict';
import {crewFields,crewIssue,crewAddresses,crewSummary,schoolAddress} from '../lib/crew.mjs';
import {parseCrew} from '../lib/crew-import.mjs';
import {crewTable} from '../lib/crew-form.mjs';
import {formChangeTime,formWarning} from '../lib/rules.mjs';
import {cleanDetails} from '../lib/envelope.mjs';
import {receiptRecord} from '../lib/receipt.mjs';
import {cloudFilms,filterFilms,exportFilms} from '../lib/films.mjs';

const film={title:'窗',leader:'导演',track:'main',genre:'剧情片',round:'priority',purpose:'direct'};
const first={name:'同学',className:'高二 1 班',email:'mock@beijing101id.com'};
const other={name:first.name,className:'高一 2 班',email:''};
const before='2026-12-29T01:00:00.000Z',after='2026-12-29T01:00:01.000Z';

test('Excel, delimited text and spaced names preserve whole classes and optional blank emails',()=>{
  const sheet='\uFEFF姓名\t班级\t学校邮箱（选填）\r\n同学\t高二 1 班\tMOCK@BEIJING101ID.COM\r\n同学\t高一 2 班\t\r\n';
  assert.deepEqual(parseCrew(sheet),{rows:[first,other],issues:[],skipped:0});
  assert.deepEqual(parseCrew('同学 高二 1 班 mock@beijing101id.com\n同学，高一 2 班').rows,[first,other]);
  assert.deepEqual(parseCrew('Name,Class,Email\n"Lee, May",G10-2,\nAlex Jones Grade 11 B\n张三|高一1班').rows,[
    {name:'Lee, May',className:'G10-2',email:''},{name:'Alex Jones',className:'Grade 11 B',email:''},
    {name:'张三',className:'高一1班',email:''}
  ]);
  assert.deepEqual(parseCrew('\n\t\t\n').rows,[]);
});
test('optional roles import with or without an email, including reordered tables and multiple jobs',()=>{
  const role='导演、编剧';
  const expected=[{...first,role},{...other,role:'摄影'}];
  for(const input of [
    '姓名\t班级\t职位（选填）\t学校邮箱（选填）\n同学\t高二 1 班\t导演、编剧\tmock@beijing101id.com\n同学\t高一 2 班\t摄影\t',
    'Name,Email,Class,Role\n同学,mock@beijing101id.com,高二 1 班,导演、编剧\n同学,,高一 2 班,摄影',
    '同学，高二 1 班，导演、编剧，mock@beijing101id.com\n同学，高一 2 班，摄影',
    '同学 高二 1 班 导演、编剧 mock@beijing101id.com\n同学 高一 2 班 摄影',
    '同学,高二 1 班,mock@beijing101id.com,导演、编剧\n同学,高一 2 班,摄影'
  ])assert.deepEqual(parseCrew(input),{rows:expected,issues:[],skipped:0});
  assert.deepEqual(parseCrew('Alex Jones G11-2 Camera assistant').rows,[{name:'Alex Jones',className:'G11-2',role:'Camera assistant',email:''}]);
  assert.equal(crewIssue([{...other,role:'x'.repeat(61)}]).field,'role');
  assert.throws(()=>crewFields([{...other,role:{}}]));
  assert.deepEqual(crewFields([{...other,role:'  '}]).crew,[other]);
  assert.equal(formChangeTime({...film,crew:[first]}, {...film,crew:[expected[0]]},after),after);
  assert.ok(crewTable(expected).includes(role));
});
test('bulk preview keeps source line numbers, skips exact repeats and flags a conflicting address',()=>{
  const result=parseCrew('姓名,班级,邮箱\n同学,高二 1 班,MOCK@beijing101id.com\n\n甲,1,mock@beijing101id.com\n乙\t\t\n丙,2,outside@example.invalid\n丁,G12\n丁,G12\n"甲,2,3\n甲,1,2,3',[first]);
  assert.equal(result.skipped,2);
  assert.deepEqual(result.rows,[{name:'丁',className:'G12',email:''}]);
  assert.deepEqual(result.issues.map(i=>i.line),[4,5,6,9,10]);
  assert.match(result.issues[0].error,/重复/);
  assert.match(result.issues[1].error,/班级/);
  assert.match(result.issues[2].error,/@beijing101id/);
  const many=Array.from({length:101},(_,i)=>i+',G10').join('\n');
  assert.equal(parseCrew(many).rows.length,100);
  assert.equal(parseCrew(many).issues[0].line,101);
});
test('name and class are required on filled rows and only school addresses can identify a recipient',()=>{
  assert.equal(crewIssue([]),null);
  assert.equal(crewIssue([first,other]),null);
  for(const [key,value] of [['name',' '],['className',''],['email','a@example.org'],['name','x'.repeat(61)],['className','a'.repeat(41)]]){
    assert.equal(crewIssue([{...first,[key]:value}]).field,key);
  }
  for(const bad of ['ab..b@beijing101id.com','name@beijing101id.com.bad','a@b@beijing101id.com','x y@beijing101id.com','@beijing101id.com'])
    assert.equal(schoolAddress(bad),false);
  for(const data of [null,{},true,[[]],[1],[{...first,name:'x\ny'}],[{...first,email:123}],Array(101).fill(other)])
    assert.throws(()=>crewFields(data));
  assert.throws(()=>cleanDetails({...film,crew:[first,{...first,email:first.email.toUpperCase()}]}),/重复/);
  const info=cleanDetails({...film,crew:[{...first,email:' '+first.email.toUpperCase()+' ',extra:true},{name:other.name,className:other.className}]});
  assert.deepEqual(info.crew,[first,other]);
  assert.deepEqual(crewAddresses(info,{upn:first.email.toUpperCase()}),[]);
  assert.deepEqual(crewAddresses(info,{email:first.email}),[first.email]);
  assert.deepEqual(crewAddresses({...film,members:first.email,contact:first.email},{}),[]);
});
test('current registrations omit retired fields without rewriting the contents of old envelopes',()=>{
  const previous={...film,crew:[first],members:'old notes',rightsNote:'old rights',fileFormat:'MOV',
    filmMinutes:'2',filmSeconds:'51',frameWidth:'1920',frameHeight:'1080'};
  const old=cleanDetails(previous);
  const current=cleanDetails(previous,{registration:true});
  const saved=cleanDetails({...film,crew:[first]});
  assert.deepEqual(current,saved);
  assert.deepEqual(cleanDetails(old),old);
  assert.equal(formChangeTime({...old,createdAt:before},current,after),before);
  for(const key of ['members','rightsNote','fileFormat','filmMinutes','filmSeconds','frameWidth','frameHeight']){
    assert.equal(Object.hasOwn(saved,key),false);
    assert.equal(old[key],previous[key]);
  }
  assert.deepEqual(current.crew,[first]);
});
test('legacy receipts keep their original keys while team edits require a new registration PDF',()=>{
  const legacy=cleanDetails({...film,members:'旧分工说明'});
  assert.equal(Object.hasOwn(legacy,'crew'),false);
  const row={id:'submitted',stage:'priority',submittedAt:before,fileIds:[],snapshot:legacy};
  assert.equal(Object.hasOwn(receiptRecord('p',row,[]).snapshot,'crew'),false);
  const updated={...legacy,crew:[first,other]};
  const oldPDF={name:'registration.pdf',createdAt:before};
  assert.equal(formChangeTime({...legacy,createdAt:before},{...legacy,crew:[]},after),before);
  assert.equal(formChangeTime({...legacy,createdAt:before},updated,after),after);
  assert.ok(formWarning({...updated,formUpdatedAt:after},oldPDF));
  const snapshot=receiptRecord('p',{...row,snapshot:updated},[]).snapshot;
  updated.crew.pop();
  assert.deepEqual(snapshot.crew,[first,other]);
  assert.equal(snapshot.members,legacy.members);
});
test('organizer search and export include the team but the read-only film omits all private details',()=>{
  const info={...film,titleZh:film.title,titleEn:'Window',team:'A',crew:[{...first,role:'摄影'},other],members:'private',contact:'private'};
  const record={id:'event',project:'p',author:{id:'a',name:'a',mail:'owner@example.invalid'},stage:'priority',submittedAt:before,revision:2,snapshot:info};
  const entries=[record,{...record,revision:1,stage:'registration',snapshot:{...info,crew:[{...other,name:'旧成员'}]}}];
  const rows=cloudFilms({entries,pending:[]});
  for(const word of [first.email.toUpperCase(),first.className,'摄影','旧成员'])
    assert.equal(filterFilms(rows,{word}).length,1);
  assert.deepEqual(exportFilms(rows).films[0].crew,info.crew);
  const card=crewSummary({...info,receipts:[record,{...record,stage:'regular',delivery:{state:'queued'}}]});
  assert.deepEqual(card,{title:'窗 / Window',leader:film.leader,track:'main',genre:'剧情片',team:'A',stages:{priority:before}});
  assert.doesNotMatch(crewTable([{name:'<script>',className:'<img>',email:'a&b'}]),/<script>|<img>|a&b/);
});
