import './print-node.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import {writeFileSync,readFileSync} from 'node:fs';
import {join} from 'node:path';
import {randomUUID,createHash} from 'node:crypto';
import {entryFile,entryIssue,defaults,entryCrew,entryName,entryOrder,pledges} from '../lib/entry-form.mjs';
import {inkBounds,strokePath} from '../lib/ink.mjs';
import {materialFile,processDefaults} from '../lib/material-form.mjs';
import {TRACKS,validateFile,submissionTimes,submissionBlock,validateMaterials,pullFromPriority,slots} from '../lib/rules.mjs';
import {RESOURCES,STAGES,DOCUMENTS,resourceName,resourceUrl} from '../lib/content.mjs';
import {EVENT,readEnvelope} from '../lib/envelope.mjs';
import {read,store} from '../lib/browser.mjs';

const film={title:'雨后的荷塘',titleZh:'雨后的荷塘',titleEn:'After the Rain',track:'main',genre:TRACKS.main.genres[0],
  leader:'小叶',contact:'',purpose:'direct',round:'priority',description:'记录雨后校园里一只蜻蜓的旅程。',
  crew:[{name:'小叶',className:'高一 1 班',role:'录音',email:''},{name:'小荷',className:'高二 2 班',role:'导演、编剧',email:''}]};
const fields={...defaults(film),minutes:'5',seconds:'08',date:'2027-03-28'};
const ai={...film,track:'ai',genre:TRACKS.ai.genres[0]};
const details={...fields,method:'人机协同主导',mainTools:'工具 A',directorClass:'教师'};
const marks=new Map([[0,{strokes:[[[33,50],[98,120],[400,28]]]}],[1,{strokes:[[[77,29],[250,80],[360,98]]]}]]);
test('signature identity follows the source row even with duplicate names and reordered credits',()=>{
  const same={...film,crew:film.crew.map(r=>({...r,name:film.leader}))};
  assert.deepEqual(entryOrder(same,'1'),[1,0]);
  assert.deepEqual(entryOrder(same,'0'),[0,1]);
  assert.deepEqual(entryOrder(same,''),[]);
  assert.deepEqual(entryOrder(same,'9'),[]);
  assert.deepEqual(entryOrder({...film,leader:'小雨'},'2'),[2,0,1]);
  assert.deepEqual(entryOrder({...film,crew:[]},'0'),[0]);
  assert.equal(inkBounds([]),null);
  assert.equal(inkBounds([[[1,1],[2,3]]]),null);
  assert.equal(inkBounds([[[0,0],[NaN,10]]]),null);
  assert.deepEqual(inkBounds(marks.get(0).strokes),{left:33,top:28,width:367,height:92});
  assert.match(strokePath(marks.get(0).strokes[0]),/^M33 50C.*L400 28$/);
  assert.equal(strokePath([[2,2],[77,44]]),'M2 2L77 44');
});

const streams=(doc,page)=>{
  const content=doc.getPage(page).node.Contents();
  return content.asArray?content.asArray().map(ref=>doc.context.lookup(ref)):[content];
};
const overlay=(doc,page)=>Buffer.from(PDFLib.decodePDFRawStream(streams(doc,page).at(-1)).decode()).toString();
test('the original Word pages are preserved, with real vector strokes in director-first order',async()=>{
  const original=await PDFLib.PDFDocument.load(readFileSync(new URL('../assets/pdf/entry-form.pdf',import.meta.url)));
  assert.equal(original.getSubject(),DOCUMENTS.form.version);
  assert.equal(original.getPageCount(),2);
  assert.equal(streams(original,0).length,4);
  const signed=await PDFLib.PDFDocument.load(await (await entryFile(ai,details,marks)).arrayBuffer());
  assert.equal(signed.getPageCount(),2);
  for(const page of [0,1]){
    assert.deepEqual(signed.getPage(page).getSize(),{width:595.32,height:841.92});
    const word=streams(original,page);
    const output=streams(signed,page);
    assert.equal(output.length,word.length+3);
    for(const [i,s] of word.entries())assert.equal(Buffer.compare(output[i+1].getContents(),s.getContents()),0);
  }
  assert.match(overlay(signed,1),/77 29 m[\s\S]*360 98 l[\s\S]*33 50 m[\s\S]*400 28 l/);
  const partFile=await entryFile(film,fields,new Map([[0,marks.get(0)]]));
  const partial=await PDFLib.PDFDocument.load(await partFile.arrayBuffer());
  assert.match(overlay(partial,1),/33 50 m/);
  assert.doesNotMatch(overlay(partial,1),/77 29 m/);
});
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
  assert.equal(entryCrew(ai,{...details,'contact-0':'校内分机 101'})[1].email,'校内分机 101');
  assert.equal(entryCrew(ai,details)[0].className,'教师');
  assert.match(pledges[3],/学生或教师/);
  for(const [k,v] of Object.entries({method:'',mainTools:'',summary:'  '})){
    assert.ok(entryIssue(ai,{...details,[k]:v}),k);
  }
});
test('main, AI and extended crew entry forms print as PDFs with suitable names',async()=>{
  const many={...film,crew:[...film.crew,...Array.from({length:27},(_,i)=>({name:'成员'+(i+3),className:'高一 1 班',role:'演员',email:''}))]};
  for(const [k,p,d] of [['main',film,fields],['ai',ai,details],['extended',many,fields]]){
    const file=await entryFile(p,d,k==='ai'?marks:new Map());
    assert.equal(validateFile('priority',p.track,'form',file.name,file.size),'');
    assert.equal(file.type,'application/pdf');
    const bytes=new Uint8Array(await file.arrayBuffer());
    const doc=await PDFLib.PDFDocument.load(bytes);
    assert.match(doc.getTitle(),/作品登记表/);
    if(k==='extended')assert.ok(doc.getPageCount()>2);
    else assert.equal(doc.getPageCount(),2);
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
  assert.equal(submissionTimes.regularStart,Date.parse('2027-03-30T00:00:00+08:00'));
  assert.equal(RESOURCES.filter(r=>r.theme==='guide').length,4);
  assert.equal(RESOURCES.find(r=>r.entry).name,'作品登记表');
  const offline=readFileSync(new URL('../tools/file-entry.mjs',import.meta.url),'utf8');
  for(const doc of Object.values(DOCUMENTS)){
    const bytes=readFileSync(new URL('../assets/resources/'+doc.path,import.meta.url));
    assert.equal(bytes.toString('ascii',0,2),'PK');
    assert.equal((bytes.length/1024).toFixed(1)+' KB',doc.weight);
    assert.ok(resourceUrl(doc).endsWith('?v='+createHash('sha256').update(bytes).digest('hex').slice(0,10)));
    assert.ok(offline.includes("['"+doc.path+"'"));
    assert.ok(resourceName(doc).endsWith('.docx'));
  }
});
test('outline and repeatable AI scene records download as separate submission-ready PDFs',async()=>{
  const legacy=processDefaults(ai,{prompt:'雨水落在新荷上',mainTools:'工具 A',tool1:'工具 A',intervention:'补画倒影'});
  assert.equal(legacy.clips[0].input,'雨水落在新荷上');
  assert.equal(legacy.tools,'工具 A');
  const scene={position:'00:12',purpose:'呈现清晨的光影',input:'雨水落在新荷上',selection:'选用了第二版。',
    changes:'调整分镜节奏，重绘荷叶边缘。',result:'镜头衔接更自然。'};
  const processData={author:'剧组',intent:'**雨后**的校园',tools:'工具 A 用于分镜',clips:[scene,{...scene,position:'00:32',result:'第二个镜头'}],
    sources:'团队拍摄的参考图和原创录音。',credits:'小荷导演，小叶负责录音。'};
  const outline={duration:'6 分',logline:'蜻蜓落到荷叶上。',motivation:'校园观察',setting:'清晨的荷塘',opening:'先听到雨声。',
    development:'跟随蜻蜓飞往荷塘。',ending:'停在叶片上。',design:'以环境声为主。',plan:'小叶采集雨声。'};
  for(const [kind,p,data] of [['process',ai,processData],['outline',film,outline]]){
    const file=await materialFile(p,kind,data);
    assert.equal(file.type,'application/pdf');
    assert.equal(validateFile('regular',p.track,kind,file.name,file.size),'');
    const bytes=new Uint8Array(await file.arrayBuffer());
    const doc=await PDFLib.PDFDocument.load(bytes);
    assert.match(doc.getTitle(),kind==='process'?/AI 创作过程说明/:/作品大纲/);
    if(process.env.MF_PREVIEW)writeFileSync(join(process.env.MF_PREVIEW,kind+'.pdf'),bytes);
  }
  await assert.rejects(materialFile(film,'outline',{duration:'2 分钟'}),/创作内容/);
  await assert.rejects(materialFile(film,'process',processData),/不接收/);
});
test('registration drafts follow the new film ID within the same account without copying signatures',async t=>{
  globalThis.location=new URL('https://example.invalid/');
  globalThis.document={baseURI:location.href,querySelector:()=>null};
  t.after(()=>{delete globalThis.location;delete globalThis.document});
  const {bindTemplateDrafts,templateKey}=await import('../lib/progress.mjs');
  const {state}=await import('../lib/data.mjs');
  state.user={id:randomUUID()};
  t.after(()=>{state.user=null});
  const id=randomUUID(),saved={...ai,id};
  const initial=templateKey(ai,'form','priority');
  store(initial,{fields:{minutes:'5',signatures:'private'}},true);
  store(templateKey(ai,'outline'),{logline:'A wet summer day'},true);
  store(templateKey(ai,'process'),{clips:[{position:'00:15'}]},true);
  const user=state.user;
  state.user={id:randomUUID()};
  bindTemplateDrafts(ai,id);
  assert.equal(read(templateKey(saved,'outline'),null,true),null);
  state.user=user;
  bindTemplateDrafts(ai,id);
  assert.equal(read(initial,null,true),null);
  assert.deepEqual(read(templateKey(saved,'form','priority'),null,true).fields,{minutes:'5'});
  assert.equal(read(templateKey(saved,'form','regular'),null,true),null);
  assert.equal(read(templateKey(saved,'outline'),null,true).logline,'A wet summer day');
  assert.equal(read(templateKey(saved,'process'),null,true).clips[0].position,'00:15');
});
test('both rounds keep the outline optional, preserve the AI requirement and accept four-file deliveries',()=>{
  const now='2027-03-27T08:00:00.000Z',principal={id:randomUUID(),email:'director@beijing101id.com'};
  for(const p of [film,ai]){
    const files=slots('priority',p.track).map(({kind})=>({kind,id:randomUUID(),item:randomUUID(),stage:'priority',createdAt:now,
      name:kind+(kind==='film'?'.mp4':'.pdf'),size:500,hash:'mock'}));
    const core=files.filter(f=>f.kind!=='outline');
    const receipt={stage:'priority',id:randomUUID(),fileIds:core.map(f=>f.id)};
    const project={...p,steps:{},files,receipts:[receipt]};
    for(const selected of [core,files]){
      const body={fileIds:selected.map(f=>f.id),confirmed:true};
      assert.equal(validateMaterials(project,'priority',body),'');
      const msg={schema:EVENT,id:randomUUID(),project:randomUUID(),submittedAt:now,revision:1,stage:'priority',
        author:{id:principal.id,mail:principal.email},snapshot:p,checked:[],confirmed:true,files:selected};
      assert.equal(readEnvelope(msg,principal).files.length,selected.length);
    }
    const {refs}=pullFromPriority(project,receipt.id,false,now);
    assert.equal(refs.outline,undefined);
    assert.equal(validateMaterials({...project,regularRefs:refs},'regular',{fileIds:receipt.fileIds,confirmed:true}),'');
    if(p.track==='ai'){
      assert.equal(files.length,4);
      const missing=files.filter(f=>f.kind!=='process');
      assert.match(validateMaterials({...project,files:missing},'priority',{fileIds:missing.map(f=>f.id),confirmed:true}),/AI 创作过程说明/);
    }
  }
});
