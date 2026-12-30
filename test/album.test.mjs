import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID as uuid} from 'node:crypto';
import {ARTWORK,STILLS,MOTIONS,receiptStill,validDraws,validCheckins} from '../lib/alpaca.mjs';
import {readFileSync} from 'node:fs';
import {collectionOf,canFeature,illustrateReceipt,receiptRecord,dailyReward} from '../lib/receipt.mjs';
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
test('gift cards have their own source, download and frame actions without creating a receipt',()=>{
  const grant={keys:['banting',MOTIONS[0].key],at:'2026-12-29T23:42:48.000Z'};
  const cards=collectionOf([],{grant});
  assert.deepEqual(cards.map(c=>c.art.serial),['125','A001']);
  assert.ok(canFeature([],'banting',[],grant));
  assert.ok(!canFeature([],'banting'));
  const detail=albumDetail(cards,'banting','');
  assert.match(detail,/特别赠送/);
  assert.doesNotMatch(detail,/活动回执|每日签到/);
  assert.match(detail,/download="小羊驼-125-新同学你好.webp"/);
  assert.match(albumDetail(cards,MOTIONS[0].key,''),/\.gif"/);
  assert.equal(translate('特别赠送'),'Special gift');
  const next=illustrateReceipt([],uuid(),record(),{grant:{...grant,keys:STILLS.map(s=>s.key)}});
  assert.deepEqual([next.stickerUnits,next.illustrations.length,next.bonusAnimations.length],[14,0,7]);
});
test('a Beijing calendar day grants one still, including after the album is complete',()=>{
  const t=Date.parse('2026-12-31T15:59:59.999Z');
  const first=dailyReward([],[],t);
  const checkins=[first];
  assert.equal(first.day,'2026-12-31');
  assert.deepEqual(dailyReward([],checkins,t-12000),first);
  for(let i=0;i<STILLS.length;i++)checkins.push(dailyReward([],checkins,t+1+i*86400000));
  assert.equal(checkins[1].day,'2027-01-01');
  assert.equal(validCheckins(checkins),true);
  assert.equal(validCheckins([first,first]),false);
  assert.equal(validCheckins([{...first,day:'2027-01-01'}]),false);
  assert.equal(validCheckins([{...first,key:MOTIONS[0].key}]),false);
  assert.equal(validCheckins([{...first,at:'invalid'}]),false);
  assert.equal(validCheckins([null]),false);
  assert.equal(new Set(checkins.slice(0,STILLS.length).map(c=>c.key)).size,STILLS.length);
  const cards=collectionOf([],{checkins,recent:true});
  assert.equal(cards.length,STILLS.length);
  assert.ok(cards.every(c=>c.daily&&!c.art.animated&&!c.receipt));
  assert.equal(cards[0].count,2);
  assert.equal(cards[0].art.key,checkins.at(-1).key);
  assert.ok(canFeature([],first.key,checkins));
  assert.ok(!canFeature([],MOTIONS[0].key,checkins));
  assert.match(albumDetail(cards,first.key,''),/每日签到/);
  assert.doesNotMatch(albumDetail(cards,first.key,''),/活动回执|播放贴画/);
  assert.equal(translate('每日签到'),'Daily check-in');
  assert.equal(translate('今日已签到'),'Checked in today');
});
test('check-ins and receipt draws avoid each other without consuming film budgets',()=>{
  const p=work(),all=[p];
  const daily=dailyReward(all,[],Date.now()),checkins=[daily];
  const queued=illustrateReceipt(all,p.id,record(['rules'],'queued'),{checkins});
  assert.equal(queued.stickerUnits,14);
  assert.equal(queued.illustrations.length,14);
  assert.ok(queued.illustrations.every(c=>c.key!==daily.key));
  p.receipts.push(queued);
  const second=dailyReward(all,checkins,Date.now()+86400000);
  assert.ok(queued.illustrations.every(c=>c.key!==second.key));
  assert.equal(collectionOf(all,{checkins}).length,1);
  queued.delivery.state='mailed';
  assert.equal(collectionOf(all,{checkins}).length,16);
  const third=dailyReward(all,checkins,Date.now()+2*86400000);
  assert.ok(queued.illustrations.every(c=>c.key!==third.key));
  const retry=illustrateReceipt(all,p.id,queued,{beforeDelivery:true,checkins});
  assert.deepEqual(retry,queued);
});
test('only confirmed receipts unlock submission stickers and retries preserve both pools',()=>{
  const a=work(),b=work(),all=[a,b];
  const queued=illustrateReceipt(all,a.id,record(['rules','team','direction'],'queued'));
  assert.ok(validDraws(queued));assert.equal(queued.illustrations.length,14);
  a.receipts.push(queued);
  assert.equal(collectionOf(all).length,0);
  assert.equal(canFeature(all,queued.illustrations[0].key),false);
  queued.delivery.state='linked';assert.equal(collectionOf(all).length,0);
  queued.delivery.state='mailed';
  assert.deepEqual(illustrateReceipt(all,a.id,queued).illustrations,queued.illustrations);
  assert.equal(collectionOf(all).length,15);
  assert.ok(canFeature(all,queued.illustrations[1].key));
  assert.equal(canFeature([b],queued.illustrations[1].key),false);
  assert.equal(illustrateReceipt(all,a.id,record(['team'])).illustrations.length,0);
  const other=illustrateReceipt(all,b.id,record(['rules','team']));
  b.receipts.push(other);
  assert.equal(collectionOf(all).length,30);
  assert.equal(receiptStill(receiptRecord(a.id,queued,[])).key,queued.illustrations[0].key);
  a.receipts.push(queued);
  assert.equal(collectionOf(all).length,30);
  assert.equal(canFeature(all,'../other.svg'),false);
  assert.equal(validDraws({...queued,illustrations:[queued.illustrations[0],queued.illustrations[0]]}),false);
});
test('legacy ownership stays intact without inventing historical archive covers',()=>{
  const legacy=record();
  assert.equal(receiptStill(legacy),undefined);
  const old=collectionOf([{receipts:[legacy]}]);
  assert.equal(old.length,1);
  assert.equal(old[0].art,collectionOf([{receipts:[legacy]}])[0].art);
});
const submit=(all,p,stage,fileCount=0,checked=[])=>{
  const raw={...record(checked),stage,fileIds:Array.from({length:fileCount},()=>uuid())};
  const r=illustrateReceipt(all,p.id,raw);
  assert.ok(validDraws(r),stage+' failed validation');
  (stage==='registration'?p.registrations:p.receipts).push(r);
  assert.deepEqual(illustrateReceipt(all,p.id,raw),r);
  return r;
};
const collected=all=>collectionOf(all).filter(c=>!c.art.animated);
test('each film earns 52 credits and the fourth fills the 205-still album before conversion',()=>{
  for(const intent of [false,true])for(const firstStage of ['launch','prepare'])for(const fileCount of [1,2,3,4]){
    const all=[work(),work()];
    for(const [n,p] of all.entries()){
      if(intent)assert.equal(submit(all,p,'registration').illustrations.length,1);
      const order=firstStage==='launch'?['launch','prepare']:['prepare','launch'];
      for(const stage of order){
        const tasks=STAGES.find(s=>s.id===stage).tasks.map(t=>t.key);
        const r=submit(all,p,stage,stage==='prepare'&&n===1?1:0,tasks);
        assert.equal(r.illustrations.length,stage==='launch'&&intent?13:14);
        assert.equal(r.bonusAnimations.length,0);
      }
      assert.equal(collected(all).length,52*n+28);
      const r=submit(all,p,n?'regular':'priority',fileCount,['rights','quality','credits']);
      assert.equal(r.illustrations.length,24);
      assert.deepEqual(r.illustrations.filter(i=>i.fileId).map(i=>i.fileId),r.fileIds.flatMap(id=>[id,id]));
      assert.equal(r.illustration,r.illustrations[0].key);
      assert.equal(new Set(r.illustrations.map(i=>i.key)).size,24);
      assert.equal(collected(all).length,52*(n+1));
      assert.ok(collected(all).every(c=>c.count===1));
      assert.match(rewardPanel(r),/静态贴画 24 张 \/ 动态贴画 1 张/);
      if(!n)assert.equal(submit(all,p,'regular',fileCount).illustrations.length,0);
    }
    assert.equal(collected(all).length,104);
    for(const round of ['priority','regular']){
      const film=work();all.push(film);
      submit(all,film,'launch');
      submit(all,film,'prepare');
      const final=submit(all,film,round,fileCount);
      assert.equal(final.illustrations.length,round==='priority'?24:21);
      assert.equal(final.bonusAnimations.length,round==='priority'?0:1);
      assert.equal(final.carry,round==='priority'?0:1);
    }
    assert.deepEqual(collected(all).map(c=>c.art.index),STILLS.map(a=>a.index));
    const indices=collectionOf(all).map(c=>c.art.index);
    assert.deepEqual(indices,[...indices].sort((a,b)=>a-b));
    const extra=work();all.push(extra);
    const reg=submit(all,extra,'registration');
    assert.deepEqual([reg.stickerUnits,reg.illustrations.length,reg.bonusAnimations.length,reg.carry],[1,0,1,0]);
    assert.equal(receiptStill(reg).key,reg.animation);
    const first=submit(all,extra,'launch');
    assert.deepEqual([first.stickerUnits,first.illustrations.length,first.bonusAnimations.length,first.carry],[13,0,6,1]);
    assert.match(rewardPanel(first),/静态贴画 0 张 \/ 动态贴画 7 张/);
    const next=submit(all,extra,'prepare',1);
    assert.equal(next.bonusAnimations.length,7);
    const movie=submit(all,extra,'regular',3);
    assert.equal(movie.bonusAnimations.length,12);
    assert.equal(new Set([movie.animation,...movie.bonusAnimations]).size,13);
    assert.equal(collected(all).length,STILLS.length);
    assert.equal(collectionOf(all).filter(c=>c.art.animated).length,20);
    assert.equal(submit(all,extra,'priority',3).stickerUnits,0);
  }
});
test('collectors of the previous 204 stills receive #125 before any further exchanges',()=>{
  const extra=work(),other=work(),all=[extra,other];
  const checkins=STILLS.filter(a=>a.serial!=='125').map(({key},i)=>{
    const at=new Date(Date.UTC(2026,0,1+i)).toISOString();
    return {key,at,day:at.slice(0,10)};
  });
  assert.ok(validCheckins(checkins));
  assert.equal(dailyReward(all,checkins,Date.UTC(2027,0,1)).key,'banting');
  const r=illustrateReceipt(all,extra.id,{...record(['roles']),stage:'prepare',fileIds:[uuid()]},{checkins});
  extra.receipts.push(r);
  assert.ok(validDraws(r));
  assert.deepEqual(r.illustrations.map(a=>a.key),['banting']);assert.equal(receiptStill(r).serial,'125');
  assert.equal(r.bonusAnimations.length,6);assert.equal(r.carry,1);
  assert.equal(collectionOf(all,{checkins}).filter(c=>!c.art.animated).length,STILLS.length);
  const signup=illustrateReceipt(all,other.id,{...record(),stage:'registration'},{checkins});
  assert.equal(signup.bonusAnimations.length,1);assert.equal(signup.carry,0);
  assert.equal(validDraws({...r,bonusAnimations:['../../unknown']}),false);
  assert.equal(validDraws({...r,illustration:r.animation}),false);
  assert.equal(validDraws({...r,carry:8}),false);
  assert.equal(validDraws({...r,fileIds:[uuid()]}),false);
});
test('queued registrations do not consume a stage and can reconcile with later successful deliveries',()=>{
  const p=work(),all=[p];
  const pending=illustrateReceipt(all,p.id,{...record([],'queued'),stage:'registration'});
  p.registrations.push(pending);
  const a=submit(all,p,'launch');
  assert.equal(a.stickerUnits,14);
  const adjusted=illustrateReceipt(all,p.id,pending,{beforeDelivery:true});
  assert.equal(adjusted.illustrations.length,0);
  assert.equal(adjusted.animation,pending.animation);
  const anchored=illustrateReceipt(all,p.id,a,{beforeDelivery:true});
  assert.deepEqual(anchored,a);
});
test('the 20 animated stickers are collected once before repeats, with 18 places per spread and GIF downloads',()=>{
  const p=work();
  for(let i=0;i<21;i++)p.receipts.push(illustrateReceipt([p],p.id,record()));
  const cards=collectionOf([p]),movies=cards.filter(c=>c.art.animated);
  assert.equal(MOTIONS.length,20);assert.equal(ARTWORK.length,225);
  assert.equal(movies.length,20);assert.equal(movies.reduce((n,c)=>n+c.count,0),21);
  assert.equal(new Set(ARTWORK.map(a=>a.index)).size,ARTWORK.length);
  assert.equal(new Set(ARTWORK.map(a=>a.key)).size,ARTWORK.length);
  assert.equal(new Set(ARTWORK.map(a=>a.serial)).size,ARTWORK.length);
  assert.deepEqual(STILLS.map(a=>a.serial),Array.from({length:205},(_,i)=>String(i+1).padStart(3,'0')));
  assert.deepEqual(movies.map(c=>c.art.serial),Array.from({length:20},(_,i)=>'A'+String(i+1).padStart(3,'0')));
  const movie=movies[0];
  assert.match(albumSpread(cards,'',6),/#A001/);
  assert.match(albumSpread(cards,'',6,1),/#A020/);
  assert.match(albumDetail(movies,movie.art.key,''),/download="小羊驼-A001-挥蹄问好.gif"/);
  assert.match(rewardPanel({...record([],'deposited'),illustration:movie.art.key,animation:movie.art.key}),/#A001/);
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
    const gif=read(art.gif),preview=read(art.src),poster=read(art.poster);
    assert.equal(read(art.thumb).readUInt16BE(0),0xffd8);
    assert.equal(gif.toString('ascii',0,6),'GIF89a',art.key);
    assert.equal(gif.readUInt16LE(6),512);assert.equal(gif.readUInt16LE(8),512);
    assert.ok(gif.includes('NETSCAPE2.0')&&gif.at(-1)===0x3b);
    const control=gif.indexOf(Buffer.from([0x21,0xf9,0x04]));
    assert.ok(control>0&&(gif[control+3]&1));
    assert.equal(preview.toString('ascii',8,12),'WEBP');
    assert.ok(preview.includes('ANIM')&&preview.includes('ANMF'));
    assert.equal(poster.toString('ascii',8,12),'WEBP');
    assert.ok(!poster.includes('ANIM'));
    files.add(art.gif);files.add(art.poster);files.add(art.src);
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
     '已集齐 9 / 225 张','已自动保存 – 2027.05.14 11:00','播放背景音乐《光落幕起》','作品已提交 3 次','共 9 项资源']){
    assert.doesNotMatch(translate(s),/[\p{Script=Han}]/u,s);
  }
  assert.equal(translate('A user title'),'A user title');
  assert.equal(translate('校内登录'),'School sign-in');
});
test('manual studio lighting overrides the clock and auto restores Beijing sunrise and sunset',()=>{
  const midday=new Date('2027-01-01T04:00:00Z'),midnight=new Date('2027-01-01T16:00:00Z');
  for(const date of [midday,midnight,new Date('2027-01-01T09:00:00Z'),new Date('2027-01-01T23:30:00Z')]){
    assert.equal(daylight(date,'light').night,0);
    assert.equal(daylight(date,'light').dusk,0);
    assert.equal(daylight(date,'dark').night,1);
    assert.equal(daylight(date,'dark').dusk,0);
    assert.deepEqual(daylight(date,'system'),daylight(date));
  }
  assert.ok(daylight(new Date('2027-01-01T23:30:00Z'),'system').dusk>.7);
});
test('sky follows the Beijing clock regardless of browser timezone and adapts to daylight length',()=>{
  assert.equal(daylight(new Date('2027-01-01T04:00:00Z')).night,0);
  assert.equal(daylight(new Date('2027-01-01T16:00:00Z')).night,1);
  assert.ok(daylight(new Date('2027-01-01T09:00:00Z')).dusk>.7);
  assert.ok(daylight(new Date('2027-06-21T10:00:00Z')).night<daylight(new Date('2027-12-21T10:00:00Z')).night);
});
