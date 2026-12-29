import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID as uuid} from 'node:crypto';
import {STILLS,drawIllustrations,receiptStill,validDraws} from '../lib/alpaca.mjs';
import {collectionOf,canFeature,illustrateReceipt,receiptRecord} from '../lib/receipt.mjs';
import {makeEnvelope,readEnvelope,cleanDetails,cleanStep} from '../lib/envelope.mjs';
import {validateProject,filmName,formChangeTime,languageFields,projectDetails,sameTitle} from '../lib/rules.mjs';
import {daylight} from '../lib/window.mjs';
import {translate} from '../lib/i18n.mjs';
import {STAGES,RESOURCES} from '../lib/content.mjs';
import {markdown,markdownText} from '../lib/markdown.mjs';
import {changeSelection} from '../lib/editor.mjs';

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
  assert.equal(collectionOf(all).length,3);
  assert.ok(canFeature(all,queued.illustrations[1].key));
  assert.equal(canFeature([b],queued.illustrations[1].key),false);
  assert.equal(illustrateReceipt(all,a.id,record(['team'])).illustrations.length,1);
  const other=illustrateReceipt(all,b.id,record(['rules','team']));
  b.receipts.push(other);
  assert.equal(collectionOf(all).length,5);
  assert.equal(receiptStill(receiptRecord(a.id,queued,[])).key,queued.illustrations[0].key);
  a.receipts.push(queued);
  assert.equal(collectionOf(all).length,5);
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
  assert.equal(receiptStill(legacy),receiptStill(legacy.id));
  assert.equal(collectionOf([{receipts:[legacy]}])[0].art,receiptStill(legacy.id));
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
  for(const s of [...values,...STILLS.flatMap(s=>[s.title,s.alt]),...RESOURCES.map(r=>r.name),
     '已集齐 9 / 104 张','已自动保存 · 2027.05.14 11:00','播放背景音乐《光落幕起》','作品已提交 3 次','共 9 项资源']){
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
