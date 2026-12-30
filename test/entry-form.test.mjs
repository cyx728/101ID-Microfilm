import './print-node.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import {writeFileSync,readFileSync} from 'node:fs';
import {join} from 'node:path';
import {entryFile,entryIssue,defaults,entryCrew,entryName} from '../lib/entry-form.mjs';
import {TRACKS,validateFile,submissionTimes,submissionBlock} from '../lib/rules.mjs';
import {RESOURCES,STAGES} from '../lib/content.mjs';

const film={title:'雨后的荷塘',titleZh:'雨后的荷塘',titleEn:'After the Rain',track:'main',genre:TRACKS.main.genres[0],
  leader:'小叶',contact:'',purpose:'direct',round:'priority',description:'记录雨后校园里一只蜻蜓的旅程。',
  crew:[{name:'小叶',className:'高一 1 班',role:'录音',email:''},{name:'小荷',className:'高二 2 班',role:'导演、编剧',email:''}]};
const fields={...defaults(film),minutes:'5',seconds:'08',date:'2027-03-28'};
const ai={...film,track:'ai',genre:TRACKS.ai.genres[0]};
const details={...fields,method:'人机协同主导',mainTools:'工具 A',tool1:'工具 A',prompt:'雨水落在新荷上',effect:'呈现清晨的光影',
  step1:'on',intervention:'调整分镜节奏，重绘荷叶边缘。',sources:'团队拍摄的参考图和原创录音。',signatures:'小叶、小荷'};
test('formal entries list the director first without modifying the original project, crew or access',()=>{
  const copy=structuredClone(film);
  assert.equal(fields.director,'1');
  assert.equal(entryIssue(film,fields),'');
  assert.equal(entryCrew(film,fields)[0].name,'小荷');
  assert.equal(entryCrew(film,fields)[0].role,'导演、编剧');
  const solo={...film,crew:[]};
  assert.equal(defaults(solo).director,'0');
  assert.ok(entryIssue(solo,{...fields,director:'0',directorClass:''}));
  assert.equal(entryCrew(solo,{...fields,director:'0'})[0].name,solo.leader);
  assert.equal(entryName(film,fields),'《雨后的荷塘 - After the Rain》作品登记表_小荷.pdf');
  assert.deepEqual(film,copy);
  for(const [k,v] of Object.entries({minutes:'-1',seconds:'60',aspect:'4:3',summary:'字'.repeat(151),director:'7'})){
    assert.ok(entryIssue(film,{...fields,[k]:v}),k);
  }
  assert.ok(entryIssue(ai,fields));
  assert.equal(entryIssue(ai,details),'');
  for(const [k,v] of Object.entries({method:'',mainTools:'',tool1:'',prompt:'',effect:'',sources:'',intervention:'字'.repeat(101)})){
    assert.ok(entryIssue(ai,{...details,[k]:v}),k);
  }
});
test('new form, AI statement and extended crew print as PDFs with suitable names',async()=>{
  const many={...film,crew:[...film.crew,...Array.from({length:27},(_,i)=>({name:'成员'+(i+3),className:'高一 1 班',role:'演员',email:''}))]};
  for(const [k,p,d] of [['main',film,fields],['ai',ai,details],['extended',many,fields]]){
    const file=await entryFile(p,d);
    assert.equal(validateFile('priority',p.track,'form',file.name,file.size),'');
    assert.equal(file.type,'application/pdf');
    const bytes=new Uint8Array(await file.arrayBuffer());
    const doc=await PDFLib.PDFDocument.load(bytes);
    assert.match(doc.getTitle(),/作品登记表/);
    if(k==='extended')assert.ok(doc.getPageCount()>1);
    if(process.env.MF_PREVIEW)writeFileSync(join(process.env.MF_PREVIEW,'entry-'+k+'.pdf'),bytes);
  }
});
test('Beijing deadline, calendar and Word resource agree with the revised registration document',()=>{
  const p={receipts:[{stage:'launch'},{stage:'prepare'}]};
  const deadline=Date.parse('2027-05-22T00:00:00+08:00');
  assert.equal(submissionTimes.regularEnd,deadline);
  assert.equal(submissionBlock(p,'regular',deadline-1),'');
  assert.match(submissionBlock(p,'regular',deadline),/5 月 21 日/);
  assert.equal(STAGES[3].compact,'2027.05.21');
  const calendar=readFileSync(new URL('../assets/resources/festival.ics',import.meta.url),'utf8');
  assert.match(calendar,/DTSTART;VALUE=DATE:20270521\r?\nDTEND;VALUE=DATE:20270522/);
  const entry=RESOURCES.find(r=>r.entry);
  assert.equal(readFileSync(new URL('../assets/resources/'+entry.path,import.meta.url)).toString('ascii',0,2),'PK');
});
