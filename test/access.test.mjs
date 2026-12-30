import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

// Exercise the actual route renderers in Node. No network or real user data.
const stub={addEventListener(){},matches(){return false},paused:false};
globalThis.document={
  baseURI:'https://example.invalid/festival/',
  addEventListener(){},
  querySelector(selector){
    if(selector==='#modal'||selector==='#score') return stub;
    if(selector.startsWith('meta[')) return {content:'static'};
    return null;
  }
};
globalThis.location=new URL(document.baseURI+'#/register');
globalThis.window=stub;
let attempts=0;
globalThis.fetch=async()=>{attempts++;throw Error('unexpected network request')};
globalThis.sessionStorage={getItem(){return '"guest"'}};
globalThis.localStorage={getItem(){return '{"guest":{"profile":{"kind":"guest","id":"guest"}}}'}};
const data=await import('../lib/data.mjs');
const {state,canParticipate}=data;
const pages=await import('../lib/pages.mjs');
const {contactPage, contactList, loadContacts}=await import('../lib/contact.mjs');
const {infoTip}=await import('../lib/info.mjs');
const {STAGES,RESOURCES,calendarUrl}=await import('../lib/content.mjs');
const {announcements,community,invitation}=await import('../lib/notices.mjs');
const {profilePage,profilePanel}=await import('../lib/profile.mjs');
const {layouts}=await import('../lib/workroom.mjs');
const {renderHeader,pageHeading}=await import('../lib/shell.mjs');
const {chalkboard}=await import('../lib/room-board.mjs');
const {adminPage}=await import('../lib/admin.mjs');
const {home}=await import('../lib/home.mjs');
const {previewImport}=await import('../lib/transfer.mjs');
const forbidden=/<form[ >]|<input[ >]|<textarea[ >]|data-action="(?:example|simulate|import-guest|attach-registration|save-progress|registration-pdf)"|用示例体验|校外注册|访客登录|模拟投稿|获取验证码|data-auth="external"/;

test('public entry ignores old browser identities, including registration deep links',async()=>{
  await data.initialize();
  assert.equal(state.user,null);
  assert.equal(state.available,false);
  for(const html of [home(),pages.registration(new URLSearchParams('mode=direct&track=ai&edit=old')),pages.worksPage(),profilePage(),adminPage(),pages.downloads()]) {
    assert.doesNotMatch(html,forbidden);
    assert.doesNotMatch(html,/class="eyebrow|my profile/i);
    assert.doesNotMatch(html,/undefined|\[object Object\]/);
  }
  assert.match(pages.registration(new URLSearchParams()),/报名须知/);
  assert.match(pages.downloads(),/download=/);
  assert.match(home(),/class="still-gallery"/);
  assert.match(home(),/上一张小羊驼插画/);
  assert.match(home(),/下一张小羊驼插画/);
  assert.match(home(),/下一帧/);
  assert.doesNotMatch(home()+pages.downloads(),/THE NEXT FRAME|Main Competition|Screening Plaza|AI Cinema|<span>Registration<\/span>|rule-star|hero-english/);
  assert.equal(attempts,0);
});
test('all public stage pages keep their task lists, dates, and five-step navigation',()=>{
  for(const stage of STAGES) {
    const html=pages.stagePage(stage);
    assert.ok(html.includes(stage.date));
    assert.ok(html.includes(stage.body));
    for(const task of stage.tasks) {
      assert.ok(html.includes(task.title));
      assert.ok(html.includes('aria-description="'+task.detail+'"'));
    }
    assert.equal((html.match(/class="time-item/g)||[]).length,5);
    assert.doesNotMatch(html,forbidden);
  }
});
test('heading tips are non-submitting controls with escaped, translatable descriptions',()=>{
  assert.equal(infoTip(''),'');
  const tip=infoTip('说明 "a" <b> & c');
  assert.match(tip,/^<button type="button" class="info-trigger"/);
  assert.match(tip,/aria-description="说明 &quot;a&quot; &lt;b&gt; &amp; c"/);
  for(const page of [home(),contactPage(),pages.registration(new URLSearchParams()),pages.downloads(),pages.worksPage()]){
    assert.match(page,/<h[12][^>]*>[^<]+<button type="button" class="info-trigger"/);
  }
});
test('committee contacts stay out of the public preview and require a school session',async()=>{
  const previous={...state};
  try{
    Object.assign(state,{cloud:false,user:null,studio:null,available:false});
    assert.match(contactPage(),/https:\/\/cyx728\.github\.io\/101ID-Microfilm\/#\/contact/);
    Object.assign(state,{cloud:true,available:true});
    assert.match(contactPage(),/data-action="login"/);
    assert.doesNotMatch(contactPage(),/mailto:|@beijing101id\.com|teams\.microsoft\.com|id="contact-list"/);
    await loadContacts();
    assert.equal(attempts,0);
    state.paper={kind:'school'};
    assert.match(contactPage(),/data-action="ms-login"/);
    state.paper=null;
    state.user={kind:'school',id:'verified'};
    state.studio={closed:false};
    assert.match(contactPage(),/id="contact-list"/);
  }finally{Object.assign(state,previous)}
});
test('each contact has its own name, grade or teacher label, email, Teams chat and disabled WeChat button',()=>{
  const people=[
    {mail:'one+test@example.invalid',name:'学生<测试>',grade:'10',inbox:true},
    {mail:'two@example.invalid',name:'测试老师',grade:'teacher',inbox:false}
  ];
  const list=contactList(people);
  const rows=list.match(/<tr>\s*<th scope="row">[\s\S]*?<\/tr>/g);
  assert.equal(rows.length,people.length);
  assert.match(rows[0],/学生&lt;测试&gt;[\s\S]+组委会收件邮箱[\s\S]+高一/);
  assert.match(rows[1],/测试老师[\s\S]+教师/);
  assert.doesNotMatch(rows[1],/组委会收件邮箱/);
  for(const [i,row] of rows.entries()){
    const {mail}=people[i];
    assert.ok(row.includes('href="mailto:'+mail+'"'));
    assert.match(row,/data-action="contact-copy"/);
    assert.ok(row.includes('href="https://teams.microsoft.com/l/chat/0/0?users='+encodeURIComponent(mail)+'"'));
    assert.match(row,/<button [^>]*disabled[^>]*>[\s\S]*?微信（预留）<\/button>/);
  }
  assert.match(contactList([{mail:'legacy@example.invalid'}]),/未填写/);
});
test('static, unsigned, external, guest, admin and temporary accounts cannot invoke participation',async()=>{
  for(const [available,user] of [[false,{kind:'school'}],[true,null],[true,{kind:'external'}],[true,{kind:'guest'}],[true,{kind:'admin'}],[true,{kind:'school',mustChange:true}]]){
    Object.assign(state,{available,user});
    assert.equal(canParticipate(),false);
    await assert.rejects(data.checkIn(),e=>e.status===403);
    assert.doesNotMatch(pages.registration(new URLSearchParams()),forbidden);
    assert.doesNotMatch(pages.stagePage(STAGES[2]),forbidden);
    for(const run of [()=>data.saveProject({}),()=>data.uploadFile(),()=>data.saveStage(),()=>data.pullPriority(),()=>data.removeDraft(),()=>previewImport(),()=>data.auth('code',{}),()=>data.auth('register',{kind:'external'})]){
      await assert.rejects(run,e=>e.status===403);
    }
  }
  assert.equal(attempts,0);
});
test('verified school participant receives form, PDF generation and file controls',()=>{
  Object.assign(state,{available:true,user:{id:'verified',name:'测试',kind:'school'},projects:[]});
  globalThis.sessionStorage={getItem(){return null}};
  assert.equal(canParticipate(),true);
  const registration=pages.registration(new URLSearchParams());
  assert.match(registration,/id="register-form"/);
  assert.match(registration,/data-action="registration-pdf"/);
  assert.match(registration,/class="info-trigger" id="track-text"/);
  assert.doesNotMatch(registration,/type="file"/);
  state.projects=[{id:'film',title:'合成示例',revision:1,track:'main',receipts:[],steps:{},files:[],
    members:'old free text',rightsNote:'old permissions',filmMinutes:'8',fileFormat:'MOV',
    crew:[{name:'测试',className:'G11',role:'导演',email:''}]}];
  const edit=pages.registration(new URLSearchParams('edit=film'));
  for(const html of [registration,edit]){
    assert.doesNotMatch(html,/成员与分工|分工说明|成片与授权|old free text|old permissions|name="(?:members|rightsNote|filmMinutes|filmSeconds|fileFormat|frameWidth|frameHeight)"/);
    for(const k of ['name','className','role','email'])assert.ok(html.includes('data-crew-field="'+k+'"'));
    assert.match(html,/data-action="crew-import"/);
  }
  assert.match(edit,/value="导演"/);
  const tasks=pages.stagePage(STAGES[1]);
  for(const task of STAGES[1].tasks){
    assert.ok(tasks.includes('id="task-'+task.key+'" name="checked"'));
    assert.ok(tasks.includes('<label for="task-'+task.key+'"><strong>'+task.title+'</strong></label>'+infoTip(task.detail)));
  }
  assert.match(pages.stagePage(STAGES[2]),/type="file"/);
  assert.match(pages.stagePage(STAGES[3]),/data-action="attach-registration"/);
  for(const stage of [STAGES[2],STAGES[3]])assert.match(pages.stagePage(stage),/name="confirmed" required/);
  assert.equal(attempts,0);
});
test('studio renders one continuous light and lamp pass above the moving tabletop',()=>{
  const html=profilePage();
  for(const layer of ['room-light','room-lamplight','desk-depth','room-window'])
    assert.equal(html.split('class="'+layer+'"').length,2);
  assert.ok(html.indexOf('class="desk-depth"')<html.indexOf('class="room-light"'));
});
test('the coffee cup is the only check-in control and the film opens the public trailer',()=>{
  const before={...state};
  try{
    Object.assign(state,{available:true,user:null,paper:null,projects:[],checkins:[],cloud:false});
    const guest=profilePage();
    assert.match(guest,/data-action="login"[^>]*data-object="coffee"/);
    assert.doesNotMatch(guest,/data-action="album-checkin"/);
    assert.match(guest,/data-action="trailer"[^>]*data-object="film"[^>]*aria-label="观看宣传片"/);
    assert.match(profilePanel('guide'),/咖啡杯[\s\S]*胶片/);
    for(const {coffee,film,size} of Object.values(layouts)){
      for(const [x,y,w,h,path] of [coffee,film]){
        assert.ok(x>=0&&y>=0&&x+w<=size[0]&&y+h<=size[1]&&path.endsWith('Z'));
      }
    }
    state.user={kind:'school',id:'test',name:'测试'};
    const active=profilePage();
    assert.equal(active.match(/data-action="album-checkin"/g)?.length,1);
    assert.match(active,/class="room-desk"[\s\S]*data-action="album-checkin"[^>]*data-object="coffee"[^>]*aria-label="每日签到"/);
    assert.doesNotMatch(active.split('class="room-controls"')[1],/签到/);
    state.serverClock={ms:Date.parse('2026-12-29T16:01:00Z'),t:performance.now()};
    state.checkins=[{key:'slate',at:'2026-12-29T16:00:05.000Z',day:'2026-12-30'}];
    assert.match(profilePage(),/data-object="coffee"[^>]*aria-label="今日已签到"[^>]*data-claimed="true"/);
    state.available=false;state.user=null;
    assert.doesNotMatch(profilePage(),/data-object="coffee"/);
    assert.match(profilePage(),/data-action="trailer"/);
  }finally{Object.assign(state,before)}
});
test('notices and community have separate active navigation entries and title-only headings',t=>{
  const head={classList:{toggle(){}},innerHTML:''};
  const original=document.documentElement;
  document.documentElement={dataset:{},lang:'zh-CN'};
  t.mock.method(document,'querySelector',selector=>selector==='#header'?head:null);
  try{
    for(const [key,title] of [['announcements','公告'],['community','社区']]){
      renderHeader(key);
      assert.ok(head.innerHTML.includes('href="#/'+key+'" aria-current="page">'+title+'</a>'));
      assert.equal(head.innerHTML.match(/aria-current="page"/g).length,1);
      const heading=pageHeading(title,'',key+'-head');
      assert.ok(heading.includes('<h1>'+title+'</h1>'));
      assert.doesNotMatch(heading,/info-trigger|page-intro/);
    }
  }finally{document.documentElement=original}
});
test('the opening announcement and community have public guidance and no private contacts',()=>{
  const article=announcements(),group=community();
  for(const scene of [article,group]){
    assert.doesNotMatch(scene,forbidden);
    assert.doesNotMatch(scene,/@|mailto:|sharepoint\.com|undefined|<iframe|data-action="ms-/);
    assert.ok(scene.includes('#/downloads?type=guides'));
  }
  assert.ok(article.includes('第二届微电影节正式启幕'));
  for(const id of ['main','ai','showcase'])assert.ok(article.includes('#/register?track='+id));
  for(const stage of STAGES.slice(2,4))assert.ok(article.includes(stage.compact));
  for(const page of [article,home(),pages.downloads()])assert.ok(page.includes(calendarUrl));
  assert.ok(article.includes('#/community'));
  assert.ok(group.includes('#/contact'));
  assert.ok(group.includes('data-action="copy-crew-post"'));
  for(const language of [false,true]){
    const text=invitation(language);
    assert.ok(text.includes('https://cyx728.github.io/101ID-Microfilm/#/announcements'));
    assert.doesNotMatch(text,/project=|login\.microsoft|@|access_token/i);
    for(const stage of STAGES.slice(2,4))assert.ok(text.includes(stage.compact));
    assert.match(text,language?/Golden Lotus/:/金荷奖/);
  }
});
test('writing shortcuts only link to the matching film materials',()=>{
  const before={...state};
  try{
    state.available=true;state.user=null;
    for(const [i,kind] of ['rules','form','outline','process'].entries()){
      const preview=pages.previewResource(RESOURCES.filter(r=>r.theme==='guide')[i]);
      if(kind==='rules')assert.doesNotMatch(preview,/template=/);
      else assert.ok(preview.includes('?track='+(kind==='process'?'ai':'main')+'&amp;template='+kind));
    }
    const visit=pages.registration(new URLSearchParams('template=form&track=main'));
    assert.doesNotMatch(visit,forbidden);
    assert.doesNotMatch(visit,/data-action="draft-material"/);
  }finally{Object.assign(state,before)}
});
test('offline bundle contains no previous login methods',()=>{
  const bundle=readFileSync(new URL('../assets/offline.js',import.meta.url),'utf8');
  assert.doesNotMatch(bundle,/访客登录|校外用户|获取验证码|模拟投稿|体验账号/);
  assert.match(bundle,/报名须知/);
});

test('all works stack in one list with independent progress, stage links, files and receipts',()=>{
  const time='2026-12-28T02:20:00Z';
  const film=(id,checked)=>({id,title:'片子 '+id,leader:'测试',genre:'剧情片',purpose:'direct',revision:1,track:'main',
    files:[{id:'file-'+id,name:id+'.txt',stage:'prepare',kind:'outline',size:50,createdAt:time}],
    receipts:[{id:'receipt-'+id,stage:'prepare',submittedAt:time,fileIds:[]}],registrations:[],steps:{launch:{checked}}});
  Object.assign(state,{available:true,user:{kind:'school',id:'school'},selected:'B',projects:[film('A',['rules','direction']),film('B',[])]});
  const html=pages.worksPage();
  assert.doesNotMatch(html,/data-select-project|work-selector|class="panel work-progress"/);
  const cards=html.match(/<article class="panel works-layout"[\s\S]*?<\/article>/g);
  assert.equal(cards.length,2);
  for(const [i,id,n] of [[0,'A',2],[1,'B',0]]){
    const card=cards[i];
    assert.ok(card.includes('data-work-id="'+id+'"')&&card.includes('片子 '+id)&&card.includes('<progress value="'+n+'" max="15"'));
    for(const s of STAGES)assert.ok(card.includes('#/stage/'+s.id+'?project='+id+'"'));
    assert.ok(card.includes('#/register?edit='+id+'"')&&card.includes('data-action="registration-pdf"'));
    assert.ok(card.includes('data-id="receipt-'+id+'"')&&card.includes('data-id="file-'+id+'"'));
    assert.ok(!card.includes('receipt-'+(i?'A':'B')));
    assert.match(card,/<\/section>\s*<div class="film-progress">[\s\S]+?<div class="work-records">[\s\S]+?<footer class="next-step">[\s\S]+?查看表单<\/a>\s*<\/div><\/footer>\s*<\/article>/);
    assert.match(card.match(/<footer[\s\S]*?<\/footer>/)[0],new RegExp('href="#/stage/(?:priority|regular)\\?project='+id+'"'));
  }
  assert.equal(state.selected,'B');
});

test('each film keeps its upload link below the history and carries the correct film and round',t=>{
  t.mock.method(Date,'now',()=>Date.parse('2027-03-28T12:00:00+08:00'));
  const p={id:'A',title:'第一部作品',leader:'测试',genre:'剧情片',purpose:'direct',revision:1,track:'main',
    files:[{id:'outline',name:'大纲.txt',stage:'prepare',kind:'outline',size:50,createdAt:'2026-12-28T02:20:00Z'}],
    receipts:[{id:'first',stage:'prepare',submittedAt:'2026-12-28T02:20:00Z',fileIds:[]}],registrations:[],steps:{}};
  const selected='B';
  Object.assign(state,{available:true,user:{kind:'school',id:'school'},selected,projects:[p,{...p,id:'B',title:'第二部作品',files:[],receipts:[]}]});
  const page=()=>pages.worksPage().match(/<article [\s\S]*?<\/article>/)[0];
  const footer=()=>page().match(/<footer[\s\S]*?<\/footer>/)[0];
  p.round='priority';
  assert.ok(footer().includes('#/stage/priority?project=A'));
  p.receipts.unshift({id:'r1',stage:'priority',submittedAt:'2027-03-27T08:00:00Z',fileIds:[]});
  assert.match(footer(),/核对回执[\s\S]*#\/stage\/regular\?project=A/);
  assert.ok(page().includes('更多回执'));
  p.files.unshift({id:'new-file',name:'新版.mp4',stage:'priority',kind:'film',size:1024,createdAt:'2027-03-28T08:00:00Z'});
  assert.ok(footer().includes('#/stage/priority?project=A'));
  assert.ok(page().includes('更多文件'));
  assert.equal(state.selected,selected);
});

test('submission controls stay visible and follow per-film delivered receipts and Beijing time',t=>{
  const at=iso=>Date.parse(iso+'+08:00');
  let time=at('2026-12-29T00:00:00');
  t.mock.method(Date,'now',()=>time);
  const film=id=>({id,title:'片子 '+id,track:'main',genre:'剧情片',steps:{launch:{checked:['rules'],updatedAt:'2026-12-28T01:00:00Z'}},
    files:[],registrations:[],receipts:[],purpose:'direct',round:'priority'});
  const a=film('A'),b=film('B');
  Object.assign(state,{cloud:false,available:true,user:{kind:'school',id:'s'},selected:'A',projects:[a,b]});
  const check=(index,locked)=>{
    const html=pages.stagePage(STAGES[index]);
    assert.match(html,/id="stage-form"/);
    const matches=html.match(/<input type="file"[^>]*>|<button[^>]*(?:type="submit"|data-action="attach-registration")[^>]*>/g);
    assert.ok(matches?.length);
    for(const tag of matches)assert.equal(/\bdisabled\b/.test(tag),locked,tag);
    assert.doesNotMatch(html,/data-action="save-progress"[^>]*disabled/);
    if(index===4)assert.match(html,/<select name="answer"/);
    if(index===2||index===3)assert.match(html,/data-action="attach-registration"/);
    return html;
  };
  check(0,false);check(1,false);check(2,true);check(3,true);check(4,true);
  a.receipts.push({stage:'prepare',delivery:{state:'mailed'}},{stage:'launch',delivery:{state:'queued'}});
  assert.match(check(2,true),/请先提交本片的任务 1（创作计划）/);
  a.receipts[1].delivery.state='deposited';
  check(2,false);check(3,true);
  state.selected='B';check(2,true);check(3,true);
  state.selected='A';
  time=at('2027-03-29T23:59:59.999');check(2,false);check(3,true);
  time++;check(2,true);check(3,false);check(4,true);
  time=at('2027-05-15T00:00:00.000');check(3,false);
  time=at('2027-05-21T23:59:59.999');check(3,false);
  time++;check(2,true);check(3,true);check(4,true);
  check(0,false);check(1,false);
});

test('profile lists every film with its own progress, detail link and most recent stage',()=>{
  const film=(id,track,steps)=>({id,title:'同名<影片>',track,steps,files:[],receipts:[],updatedAt:'2026-12-28T02:20:00Z'});
  Object.assign(state,{available:true,user:{kind:'school',name:'测试用户',id:'school'},selected:'B',projects:[]});
  assert.match(profilePage(),/片场工作室/);
  assert.match(profilePanel('projects'),/从第一部作品开始/);
  state.projects=[
    film('A','main',{launch:{updatedAt:'2026-12-20',checked:['rules','direction']},prepare:{updatedAt:'2026-12-21',checked:[]}}),
    film('B','ai',{regular:{updatedAt:'2026-12-22',checked:[]}}),
    film('C','showcase',{})
  ];
  const cards=profilePanel('projects').match(/<article class="resume-project"[\s\S]*?<\/article>/g);
  assert.equal(cards.length,3);
  for(const [i,id] of ['A','B','C'].entries()){
    assert.ok(cards[i].includes('同名&lt;影片&gt;'));
    assert.ok(cards[i].includes('href="#/works?project='+id+'"'));
    assert.ok(cards[i].includes('<progress value="'+(i===0?2:0)+'" max="15"'));
    assert.equal(cards[i].includes('当前作品'),id==='B');
  }
  assert.ok(cards[0].includes('#/stage/prepare?project=A'));
  assert.ok(cards[1].includes('#/stage/regular?project=B'));
  assert.match(cards[2],/#\/stage\/\w+\?project=C/);
  assert.equal(state.selected,'B');
});

test('studio stacks all film timelines in one scrollable list with independent tasks and deliveries',()=>{
  const film=id=>({id,title:'作品 <'+id+'>',steps:{launch:{checked:['rules','team','direction']}},files:[],receipts:[]});
  Object.assign(state,{available:true,user:{kind:'school',id:'test',name:'测试'},selected:'B',projects:[]});
  const empty=chalkboard();
  assert.doesNotMatch(empty,/class="chalk-lines" tabindex/);
  assert.match(empty,/首轮准备[\s\S]*第二轮准备/);
  assert.match(empty,/03\.29[\s\S]*05\.21/);
  assert.ok(empty.includes('#/stage/regular?task=finalcut'));
  const films=['A','B','C','D','E'].map(film);
  films[0].receipts.push({stage:'prepare',delivery:{state:'queued'}});
  films[1].receipts.push({stage:'regular',delivery:{state:'deposited'}});
  state.projects=films;
  const first=chalkboard();
  assert.match(first,/chalk-started[^>]*launch\?project=A/);
  assert.match(first,/chalk-queued[^>]*prepare\?project=A/);
  assert.match(first,/chalk-sent[^>]*regular\?project=B/);
  assert.match(first,/class="chalk-lines" tabindex="0" role="region"/);
  assert.doesNotMatch(first,/room-page|chalk-pager|data-page|data-jump/);
  assert.deepEqual([...first.matchAll(/data-film="([^"]+)"/g)].map(m=>m[1]),films.map(f=>f.id));
  assert.equal(state.selected,'B');
  films[4].receipts=[{stage:'regular',delivery:{state:'archived'}}];
  const all=profilePanel('board');
  for(const {id} of films){
    assert.ok(all.includes('作品 &lt;'+id+'&gt;'));
    for(const view of [first,all]){
      assert.ok(view.includes('#/works?project='+id+'"'));
      for(const stage of STAGES)assert.ok(view.includes('#/stage/'+stage.id+'?project='+id+'"'));
    }
  }
  state.projects=films.slice(-2);
  assert.doesNotMatch(chalkboard(),/class="chalk-lines" tabindex/);
  state.projects=films.slice(-1);
  assert.match(chalkboard(),/展映准备[\s\S]*awards\?project=E&amp;task=screening/);
  state.projects=films;
  state.user=null;
  assert.doesNotMatch(profilePanel('board')+profilePage(),/project=|作品 &lt;/);
});
