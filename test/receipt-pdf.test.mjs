import './print-node.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {Graph} from '../lib/graph.mjs';
import {receiptPdf} from '../lib/receipt-pdf.mjs';
import {bilingualReceipt,receiptCopy,receiptEmail,feedbackText,stages} from '../lib/receipt-copy.mjs';
import {STILLS,MOTIONS,receiptStill} from '../lib/alpaca.mjs';
import {registrationFile} from '../lib/form-pdf.mjs';
import {materialParts,portion,progressPercent} from '../lib/operation-progress.mjs';

const receipt='00000000-0000-4000-8000-000000000001';
const notice={schema:'101id-microfilm/ack/v1',receipt,illustration:STILLS[46].key,stage:'regular',title:'虚构样例 – 风吹过放映室',
  submittedAt:'2027-05-13T15:48:12.000Z',receivedAt:'2027-05-13T16:05:26.000Z',verifiedAt:'2027-05-14T01:05:31.000Z',
  status:'待修改',comment:'请补全片尾的音乐授权信息，并重新导出成片。\n保留原片名，在第二轮常规投稿页提交新版本即可。',
  fingerprint:'0123456789abcdef'.repeat(4),files:[
    {kind:'film',name:'风吹过放映室.mp4',size:1450232102},
    {kind:'form',name:'参赛报名表.pdf',size:259821},
    {kind:'outline',name:'作品大纲.docx',size:28939}]};
const save=(name,data)=>{if(process.env.MF_PREVIEW)writeFileSync(join(process.env.MF_PREVIEW,name+'.pdf'),data)};
const asset=path=>readFileSync(new URL('../'+path,import.meta.url));
const expectedImage=asset(receiptStill(notice).thumb);

test('every illustrated receipt has a gallery image and its own small print file',()=>{
  assert.equal(STILLS.length,205);
  assert.equal(new Set(STILLS.map(art=>art.key)).size,STILLS.length);
  const photos=new Set();
  for (const art of STILLS) {
    assert.ok(art.en&&/[a-z]/i.test(art.en));
    assert.equal(asset(art.src).toString('ascii',8,12),'WEBP');
    const jpg=asset(art.thumb);
    assert.equal(jpg.readUInt16BE(0),0xffd8);
    assert.ok(jpg.length<102400);
    photos.add(jpg.toString('base64'));
  }
  assert.equal(photos.size,STILLS.length);
  assert.equal(receiptStill({receipt,receivedAt:notice.receivedAt}),undefined);
  assert.equal(receiptCopy({...notice,illustration:undefined}).zh.artwork,undefined);
});

test('bilingual archive receipts preserve the original fields, artwork, notes and time zone',async()=>{
  const data=bilingualReceipt({...notice,illustration:'instant',trackTitle:'主竞赛单元',review:'revise',
    title:'风吹过放映室 / A Breeze in the Screening Room',
    comment:'请补全片尾音乐授权信息，重新导出成片。',commentEn:'Please add music licensing details to the credits and export the film again.'});
  const {zh,en}=data.bilingual;
  assert.equal(en.heading,'Committee archive receipt');
  assert.equal(en.stage,'Regular submission');assert.equal(en.track,'Main Competition');
  assert.equal(zh.status,data.status);assert.equal(en.status,'Changes requested');
  assert.deepEqual(en.fileTypes,['Film','Entry form','Film outline']);
  assert.equal(zh.artwork.slice(0,4),en.artwork.slice(0,4));
  const email=receiptEmail(data,'https://cyx728.github.io/101ID-Microfilm/#/works');
  assert.match(email.subject,/归档回执 .*Archive receipt.*待修改.*Changes requested/);
  assert.match(email.text,/2027-05-14 00:05:26 \(UTC\+8\)/);
  for(const s of [data.title,data.comment,data.commentEn,zh.stage,en.stage,zh.status,en.status,data.receipt])assert.ok(email.text.includes(s));
  const pdf=await receiptPdf(data);save('bilingual-receipt',pdf);
  const doc=await PDFLib.PDFDocument.load(pdf);
  assert.ok(doc.getTitle().includes(zh.heading+' / '+en.heading));assert.equal(doc.getPageCount(),1);
  if(process.env.MF_PREVIEW){
    writeFileSync(join(process.env.MF_PREVIEW,'bilingual-receipt.json'),JSON.stringify(data,null,2)+'\n');
    writeFileSync(join(process.env.MF_PREVIEW,'bilingual-receipt.txt'),email.subject+'\n\n'+email.text+'\n');
  }
  assert.equal(feedbackText({commentEn:'**English only**'}),'English only');
  assert.equal(feedbackText({comment:'仅中文'}),'仅中文');
  assert.equal(receiptCopy(notice,{inspection:true}).en.status,'Awaiting archiving');
  assert.equal(receiptCopy({stage:'awards',answer:'计划出席'}).en.attendance,'Planning to attend');
  for(const [stageId,stage] of Object.entries(stages)){
    const legacy=receiptCopy({stage});
    assert.equal(legacy.en.stage,receiptCopy({stageId}).en.stage);
    assert.doesNotMatch(legacy.en.stage,/\p{Script=Han}/u);
  }
});

test('receipt mail carries the original JSON and a readable PDF, never a partial acknowledgement',async()=>{
  const pdf=await receiptPdf({...notice,memo:'私有备注请勿输出'});save('sample',pdf);
  assert.ok(Buffer.from(pdf).includes(expectedImage));
  const graph=new Graph(()=>{}),sent=[];
  graph.call=async(path,init)=>{sent.push(init.body.message);return {status:202}};
  const args=['example@beijing101id.com','[101ID-MF2] 测试','测试回执',notice];
  await assert.rejects(graph.mail(...args));
  await graph.mail(...args,pdf);
  assert.equal(sent.length,1);
  const [json,doc]=sent[0].attachments;
  assert.equal(doc.name,'receipt.pdf');assert.equal(doc.contentType,'application/pdf');
  assert.deepEqual(JSON.parse(Buffer.from(json.contentBytes,'base64').toString()),notice);
  assert.deepEqual(Buffer.from(doc.contentBytes,'base64'),Buffer.from(pdf));
  assert.equal((await PDFLib.PDFDocument.load(pdf)).getPageCount(),1);
  const longer=await receiptPdf({...notice,title:notice.title.repeat(8),comment:'请核对片尾的授权信息。\n'.repeat(70)+'最后一行'});
  assert.ok((await PDFLib.PDFDocument.load(longer)).getPageCount()>1);save('long',longer);
});
test('registration, pending, historical receipt and form exports remain distinct',async()=>{
  const snapshot={track:'main',title:'虚构样例',leader:'测试',genre:'剧情片',purpose:'intent',round:'priority'};
  const data={snapshot,submittedAt:notice.submittedAt,receipt,illustration:notice.illustration,stage:'registration',delivery:{state:'queued'},files:[]};
  const pdf=await receiptPdf(data,{status:'已保存，待投递'});save('signup',pdf);
  assert.ok(Buffer.from(pdf).includes(expectedImage));
  assert.match((await PDFLib.PDFDocument.load(pdf)).getTitle(),/意向报名回执/);
  const old=await receiptPdf({...data,stage:'首轮 Priority 提交',stageId:'priority',delivery:undefined,
    files:[{kind:'film',originalName:'旧版影片.mp4',bytes:1290000}]});save('old',old);
  assert.match((await PDFLib.PDFDocument.load(old)).getTitle(),/阶段提交回执/);
  const form=await registrationFile(snapshot);
  assert.ok(!Buffer.from(await form.arrayBuffer()).includes(expectedImage));
  assert.match((await PDFLib.PDFDocument.load(await form.arrayBuffer())).getTitle(),/参赛报名表/);
});
test('both entry languages and a newly earned cover reach form and receipt PDFs',async()=>{
  const snapshot={title:'春日',titleZh:'春日',titleEn:'Spring Light',genre:'剧情片',track:'main',round:'regular',
    descriptionZh:'## 开头\n**海棠**随风摇动。',descriptionEn:'A **blossom** by the lake.',purpose:'intent',leader:'田同学'};
  const form=await registrationFile(snapshot);
  const bytes=new Uint8Array(await form.arrayBuffer());save('bilingual',bytes);
  assert.ok((await PDFLib.PDFDocument.load(bytes)).getPageCount()>=1);
  const pdf=await receiptPdf({...notice,illustration:'instant',snapshot,comment:'**已确认**'});save('new-cover',pdf);
  assert.ok(Buffer.from(pdf).includes(asset('./assets/frames/instant.jpg')));
  assert.match((await PDFLib.PDFDocument.load(pdf)).getTitle(),/春日 \/ Spring Light/);
});

test('an all-motion receipt prints the actual first animated sticker as a still frame',async()=>{
  const art=MOTIONS[10];
  const r={...notice,illustration:art.key};
  const copy=receiptCopy(r);
  assert.equal(copy.zh.artwork,'#A011 – '+art.title);
  assert.equal(copy.en.artwork,'#A011 – '+art.en);
  const pdf=await receiptPdf(r);
  assert.ok(Buffer.from(pdf).includes(asset(art.thumb)));
  assert.ok(!Buffer.from(pdf).includes(expectedImage));
  save('animated-cover',pdf);
});
test('nested operations use file weights, keep progress monotonic and reserve completion',()=>{
  const amounts=[];
  const [movie,form]=materialParts(portion((msg,n)=>amounts.push(progressPercent(n)),.1,.9),[{size:900},{size:100}]);
  movie('开始',0);movie('复制',.5);movie('等待确认');movie('重试',.4);movie('已核验',1);form('已核验',1);
  assert.deepEqual(amounts,[10,46,46,46,82,90]);
  assert.equal(progressPercent(.99999999999),99);assert.equal(progressPercent(1),100);
});
