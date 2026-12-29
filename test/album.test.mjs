import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID as uuid} from 'node:crypto';
import {ARTWORK,STILLS,MOTIONS,drawIllustrations,receiptStill,validDraws} from '../lib/alpaca.mjs';
import {readFileSync} from 'node:fs';
import {collectionOf,canFeature,illustrateReceipt,receiptRecord} from '../lib/receipt.mjs';
import {makeEnvelope,readEnvelope,cleanDetails,cleanStep} from '../lib/envelope.mjs';
import {validateProject,filmName,formChangeTime,languageFields,projectDetails,sameTitle} from '../lib/rules.mjs';
import {daylight} from '../lib/window.mjs';
import {translate} from '../lib/i18n.mjs';
import {STAGES,RESOURCES} from '../lib/content.mjs';
import {markdown,markdownText} from '../lib/markdown.mjs';
import {changeSelection} from '../lib/editor.mjs';

globalThis.location=new URL('https://example.invalid/#/profile');
const stub={addEventListener(){},matches(){return false}};
globalThis.window=stub;
globalThis.document={baseURI:location.href,querySelector:()=>stub,addEventListener(){}};
const {albumDetail,albumSpread,rewardPanel}=await import('../lib/album.mjs');

const base={track:'main',genre:'剧情片',leader:'林同学',purpose:'intent',round:'priority'};
const work=()=>({id:uuid(),registrations:[],receipts:[]});
const record=(checked=[],state='mailed')=>({id:uuid(),revision:1,stage:'launch',checked,submittedAt:new Date().toISOString(),
  snapshot:{...base,title:'水面'},answer:'',note:'**镜头**',fileIds:[],delivery:{state}});
test('one persistent illustration per newly submitted task, distinct across films and retries',()=>{
  const a=work(),b=work(),all=[a,b];
  const queued=illustrateReceipt(all,a.id,record(['rules','team','direction'],'queued'));
  assert.ok(validDraws(queued));assert.equal(queued.illustrations.length,3);
  a.receipts.push(queued);
  assert.equal(collectionOf(all).length,0);
  assert.equal(canFeature(all,queued.illustrations[0].key),false);
  queued.delivery.state='linked';assert.equal(collectionOf(all).length,0);
  queued.delivery.state='mailed';
  assert.deepEqual(illustrateReceipt(all,a.id,queued).illustrations,queued.illustrations);
  assert.equal(collectionOf(all).length,4);
  assert.ok(canFeature(all,queued.illustrations[1].key));
  assert.equal(canFeature([b],queued.illustrations[1].key),false);
  assert.equal(illustrateReceipt(all,a.id,record(['team'])).illustrations.length,1);
  const other=illustrateReceipt(all,b.id,record(['rules','team']));
  b.receipts.push(other);
  assert.equal(collectionOf(all).length,7);
  assert.equal(receiptStill(receiptRecord(a.id,queued,[])).key,queued.illustrations[0].key);
  a.receipts.push(queued);
  assert.equal(collectionOf(all).length,7);
  assert.equal(canFeature(all,'../other.svg'),false);
  assert.equal(validDraws({...queued,illustrations:[queued.illustrations[0],queued.illustrations[0]]}),false);
});
test('complete a collection without repetitions, then keep new draws within a batch distinct',()=>{
  const history=[];
  for(let i=0;i<104;i++){
    const r=record();
    const illustrations=drawIllustrations(history,r);
    history.push({...r,illustrations});
  }
  assert.equal(new Set(history.map(r=>receiptStill(r).key)).size,104);
  const next=drawIllustrations(history,record(['direction','team','rules']));
  assert.equal(new Set(next.map(d=>d.key)).size,3);
  const legacy=record();
  assert.equal(receiptStill(legacy),undefined);
  const old=collectionOf([{receipts:[legacy]}]);
  assert.equal(old.length,1);
  assert.equal(old[0].art,collectionOf([{receipts:[legacy]}])[0].art);
});
test('three files and three new tasks award nine stills, one motion and a permanent first cover',()=>{
  const p=work(),files=[uuid(),uuid(),uuid()],checked=['film','form','outline'];
  const raw={...record(checked),stage:'priority',fileIds:files};
  const first=illustrateReceipt([p],p.id,raw);
  assert.equal(first.illustrations.length,9);
  assert.deepEqual(first.illustrations.slice(0,6).map(i=>i.fileId),files.flatMap(f=>[f,f]));
  assert.deepEqual(first.illustrations.slice(6).map(i=>i.task),checked);
  assert.equal(first.illustration,first.illustrations[0].key);
  assert.equal(receiptStill({...first,illustration:first.illustrations[1].key}).key,first.illustration);
  assert.ok(validDraws(first));
  for(const bad of [{animation:'./hack.gif'},{animation:[first.animation]},{fileIds:files.slice().reverse()},
      {illustrations:first.illustrations.slice(1)},{illustration:first.illustrations[1].key}])
    assert.equal(validDraws({...first,...bad}),false);
  assert.equal(new Set(first.illustrations.map(a=>a.key)).size,9);
  p.receipts.push(first);
  assert.equal(collectionOf([p]).length,10);
  assert.equal(collectionOf([p]).filter(c=>c.art.animated).length,1);
  assert.ok(canFeature([p],first.animation));
  assert.deepEqual(illustrateReceipt([p],p.id,raw),first);
  const panel=rewardPanel(first);
  assert.equal((panel.match(/data-action="album-look"/g)||[]).length,10);
  assert.match(panel,/静态贴画 9 张 \/ 动态贴画 1 张/);
  const second=illustrateReceipt([p],p.id,{...raw,id:uuid()});
  assert.equal(second.illustrations.length,6);
  assert.notEqual(second.animation,first.animation);
  assert.ok(validDraws(second));
  p.receipts.push(second);
  assert.equal(collectionOf([p]).length,17);
});
test('the 20 animated stickers are collected once before repeats, with 18 places per spread and GIF downloads',()=>{
  const p=work();
  for(let i=0;i<21;i++)p.receipts.push(illustrateReceipt([p],p.id,record()));
  const cards=collectionOf([p]),movies=cards.filter(c=>c.art.animated);
  assert.equal(MOTIONS.length,20);assert.equal(ARTWORK.length,124);
  assert.equal(movies.length,20);assert.equal(movies.reduce((n,c)=>n+c.count,0),21);
  assert.equal(new Set(ARTWORK.map(a=>a.index)).size,124);
  assert.equal(new Set(ARTWORK.map(a=>a.key)).size,124);
  const movie=movies[0];
  assert.match(albumDetail(movies,movie.art.key,''),/href="\.\/assets\/stickers\/gif\/[a-z]+\.gif" download="[^"]+\.gif"/);
  assert.match(albumDetail(cards,cards[0].art.key,''),/download="[^"]+\.webp"/);
  assert.equal((albumSpread(cards,'',6).match(/data-action="album-look"/g)||[]).length,18);
  assert.equal((albumSpread(cards,'',6,1).match(/data-action="album-look"/g)||[]).length,2);
  assert.match(albumDetail(movies,movies[19].art.key,'',6),/data-page="1"/);
});
test('each motion has an independent transparent GIF, a looping web preview and a reduced-motion still',()=>{
  const read=url=>readFileSync(new URL('../'+url,import.meta.url));
  const files=new Set();
  for(const art of MOTIONS){
    const gif=read(art.gif),preview=read(art.src),poster=read(art.thumb);
    assert.equal(gif.toString('ascii',0,6),'GIF89a',art.key);
    assert.equal(gif.readUInt16LE(6),512);assert.equal(gif.readUInt16LE(8),512);
    assert.ok(gif.includes('NETSCAPE2.0')&&gif.at(-1)===0x3b);
    const control=gif.indexOf(Buffer.from([0x21,0xf9,0x04]));
    assert.ok(control>0&&(gif[control+3]&1));
    assert.equal(preview.toString('ascii',8,12),'WEBP');
    assert.ok(preview.includes('ANIM')&&preview.includes('ANMF'));
    assert.equal(poster.toString('ascii',8,12),'WEBP');
    assert.ok(!poster.includes('ANIM'));
    files.add(art.gif);files.add(art.thumb);files.add(art.src);
  }
  assert.equal(files.size,60);
});
test('committee receives a validated cover, no personal collection or other profile metadata',()=>{
  const user={id:uuid(),schoolEmail:'example@beijing101id.com'};
  const principal={id:user.id,email:user.schoolEmail,displayName:'测试'};
  const r=illustrateReceipt([],uuid(),record(['team','rules']));
  const msg=makeEnvelope(user,work(),r,[]);
  assert.equal(msg.illustration,r.illustrations[0].key);assert.equal(msg.illustrations,undefined);
  assert.equal(readEnvelope(msg,principal).illustration,msg.illustration);
  assert.throws(()=>readEnvelope({...msg,illustration:'https://example.org/a.png'},principal));
  assert.equal(Object.hasOwn(msg.snapshot,'titleEn'),false);
  delete msg.illustration;
  assert.equal(Object.hasOwn(readEnvelope(msg,principal),'illustration'),false);
});
test('language pairs are independent and compatible with historical single-language records',()=>{
  const info=cleanDetails({...base,titleEn:'Into Spring',descriptionZh:'**海棠** 第一次开花。'});
  assert.equal(info.title,'Into Spring');
  assert.equal(info.description,'**海棠** 第一次开花。');
  assert.deepEqual(languageFields(info),{zh:'',en:'Into Spring'});
  assert.ok(!validateProject(info));
  assert.throws(()=>cleanDetails({...base,titleZh:' ',titleEn:''}));
  assert.throws(()=>cleanDetails({...base,titleEn:'a'.repeat(101)}));
  const pair=cleanDetails({...base,titleEn:'Into Spring',titleZh:'春日',descriptionZh:'树影',descriptionEn:'Shade'});
  assert.equal(filmName(pair),'春日 / Into Spring');assert.ok(sameTitle(pair,info));
  assert.equal(filmName({title:'旧版片名'}),'旧版片名');
  assert.equal(filmName({title:'Legacy title'}),'Legacy title');
  assert.equal(formChangeTime({...pair,createdAt:'old'},{...pair,descriptionEn:'Sunset'},'edit'),'edit');
  assert.equal(formChangeTime({...base,title:'旧版片名',createdAt:'then'},projectDetails({...base,titleZh:'旧版片名'}),'now'),'then');
  assert.equal(cleanStep('launch',{checked:['rules'],note:'**all**'}).note,'**all**');
});
test('safe Markdown is rendered without HTML injection or remote embeds, text exports stay readable',()=>{
  const source='## 片头\n> **早春** *校园*\n- 安排摄影\n- ~~待定~~\n[来源](https://example.org/a?q=1&v=2)';
  const html=markdown(source);
  for(const bit of ['<h4>片头','<blockquote>','<strong>早春</strong>','<em>校园</em>','<del>待定</del>','<li>安排摄影','<a href="https://example.org/a?q=1&amp;v=2"','noopener noreferrer'])assert.ok(html.includes(bit),bit);
  const attack='<img src=x onerror=alert(1)>\n[click](javascript:alert(1))\n<svg/onload=run>\n![oops](data:image/svg+xml,test)';
  assert.doesNotMatch(markdown(attack),/<(?:img|svg|a |script|iframe)/i);
  assert.equal(markdownText('**剪辑** and `camera`'),'剪辑 and camera');
  assert.match(markdownText(source),/早春 校园/);
  assert.equal(markdownText('cut_01_take.mov'),'cut_01_take.mov');
  assert.equal(changeSelection('test',0,4,'bold').replacement,'**test**');
  assert.equal(changeSelection('**test**',2,6,'bold').replacement,'test');
  assert.equal(changeSelection('a\nb',0,3,'list').replacement,'- a\n- b');
});
test('translations cover the public timeline, every collectible, downloads and mixed progress text',()=>{
  const values=STAGES.flatMap(s=>[s.title,s.short,s.intro,s.date,s.action,s.body,...s.tasks.flatMap(t=>[t.title,t.detail])]);
  for(const s of [...values,...ARTWORK.flatMap(s=>[s.title,s.alt]),...RESOURCES.map(r=>r.name),
     '已集齐 9 / 104 张','已自动保存 – 2027.05.14 11:00','播放背景音乐《光落幕起》','作品已提交 3 次','共 9 项资源']){
    assert.doesNotMatch(translate(s),/[\p{Script=Han}]/u,s);
  }
  assert.equal(translate('A user title'),'A user title');
  assert.equal(translate('校内登录'),'School sign-in');
});
test('sky follows the Beijing clock regardless of browser timezone and adapts to daylight length',()=>{
  assert.equal(daylight(new Date('2027-01-01T04:00:00Z')).night,0);
  assert.equal(daylight(new Date('2027-01-01T16:00:00Z')).night,1);
  assert.ok(daylight(new Date('2027-01-01T09:00:00Z')).dusk>.7);
  assert.ok(daylight(new Date('2027-06-21T10:00:00Z')).night<daylight(new Date('2027-12-21T10:00:00Z')).night);
});
