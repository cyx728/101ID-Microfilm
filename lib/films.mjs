import { infoTip } from './info.mjs';
import {crewTable} from './crew-form.mjs';
import {crewText} from './crew.mjs';
// One row per film and submitting account. No reads from a student's private Studio.
import {filmName,languageFields} from './rules.mjs';
import {rich} from './markdown.mjs';
import { TRACKS, ROUNDS, STAGE_IDS, TASK_IDS } from './rules.mjs';
import { STAGES } from './content.mjs';
import { reviewLabel, stageLabel } from './envelope.mjs';
import { $, esc, icon, option, fmtTime, downloadBlob } from './ui.mjs';
import { downloadRegistration } from './form-pdf.mjs';

const TOTAL=STAGE_IDS.reduce((sum,k)=>sum+TASK_IDS[k].length,0);
const stageName={launch:'启幕',prepare:'准备',priority:'首轮',regular:'第二轮',awards:'颁奖'};
const eventTime=r=>r.uploadedAt||r.submittedAt||r.queuedAt||r.receivedAt;
const count=(k,n)=>Number.isInteger(n)&&n>=0&&n<=TASK_IDS[k].length?n:0;
const cleanCounts=values=>Object.fromEntries(STAGE_IDS.map(k=>[k,count(k,values?.[k])]));
const byTime=(a,b)=>eventTime(b).localeCompare(eventTime(a))||b.revision-a.revision||0;
const compact=text=>String(text??'').normalize('NFKC').trim().toLowerCase();
const day=iso=>new Date(Date.parse(iso)+8*3600000).toISOString().slice(0,10);
const category=r=>r.queuedAt?'待归档':reviewLabel[r.review]||'已收到';
function makeRow(p,events,counts,complete){
  const latest=Object.fromEntries([...events].reverse().map(e=>[e.stage,e]));
  const priority=!!latest.priority,regular=!!latest.regular;
  const received=priority||regular;
  const pending=events.filter(r=>r.queuedAt).length;
  const revise=Object.values(latest).some(e=>e.review==='revise');
  const intent=!!latest.registration||p.snapshot.purpose==='intent';
  const done=Object.values(counts).reduce((a,b)=>a+b,0);
  const stage=priority&&regular?'两轮均已交片':regular?'第二轮已交片':priority?'首轮已交片':intent?'意向报名':'未交成片';
  const history=events.flatMap(r=>[r.id,filmName(r.snapshot),r.snapshot?.leader,r.snapshot?.team,crewText(r.snapshot?.crew)]);
  const fields=[filmName(p.snapshot),p.snapshot.leader,p.snapshot.genre,p.snapshot.team,p.snapshot.contact,p.snapshot.members,
    crewText(p.snapshot.crew),TRACKS[p.snapshot.track].title,p.owner,p.mail,p.id,p.ownerId,...history];
  return {...p,events,latest,counts,done,complete,stage,intent,priority,regular,received,pending,revise,
    key:p.ownerId+'.'+p.id,search:compact(fields.join(' '))};
}
export function cloudFilms(data){
  const groups=new Map();
  for(const r of [...data.entries,...(data.pending||[])]){
    const key=r.author.id+'.'+r.project;
    if(!groups.has(key))groups.set(key,[]);
    groups.get(key).push(r);
  }
  return [...groups.values()].map(events=>{
    events.sort(byTime);
    const last=events[0];
    const info=events.reduce((best,r)=>(r.revision||0)>(best.revision||0)?r:best,last);
    let totals=cleanCounts(),complete=false;
    for(const item of [...events].reverse()){
      if(item.taskCounts){totals=cleanCounts(item.taskCounts);complete=true}
      if(STAGE_IDS.includes(item.stage)&&Number.isInteger(item.stageDone))totals[item.stage]=count(item.stage,item.stageDone);
      if(STAGE_IDS.includes(item.stage)&&Array.isArray(item.checked))
        totals[item.stage]=TASK_IDS[item.stage].filter(k=>item.checked.includes(k)).length;
    }
    return makeRow({id:last.project,ownerId:last.author.id,owner:last.author.name||'',mail:last.author.mail,
      snapshot:info.snapshot,updatedAt:eventTime(last)},events,totals,complete);
  });
}
export function localFilms(projects){
  return projects.map(p=>makeRow({id:p.id,ownerId:p.ownerId,owner:p.owner,mail:'',
    snapshot:p,updatedAt:p.updatedAt},[...p.receipts].sort(byTime),cleanCounts(p.taskCounts),true));
}

const cases={
  all:()=>true,intent:p=>p.intent,direct:p=>!p.intent,waiting:p=>!p.received,
  priority:p=>p.priority,regular:p=>p.regular,both:p=>p.priority&&p.regular,
  pending:p=>p.pending>0,revise:p=>p.revise,unmailed:p=>p.events.some(e=>!e.queuedAt&&e.ack?.state!=='sent')
};
const sorters={
  recent:(a,b)=>b.updatedAt.localeCompare(a.updatedAt),
  title:(a,b)=>a.snapshot.title.localeCompare(b.snapshot.title,'zh-CN'),
  leader:(a,b)=>a.snapshot.leader.localeCompare(b.snapshot.leader,'zh-CN'),
  least:(a,b)=>a.done-b.done,most:(a,b)=>b.done-a.done
};
export function filterFilms(rows,q={}){
  const words=compact(q.word).split(/\s+/).filter(Boolean);
  const test=Object.hasOwn(cases,q.kind)?cases[q.kind]:cases.all;
  const sort=Object.hasOwn(sorters,q.order)?sorters[q.order]:sorters.recent;
  return rows.filter(p=>{
    if(!test(p)||q.unit&&q.unit!==p.snapshot.track||q.phase&&!p.latest[q.phase])return false;
    if(q.done==='empty'&&p.done||q.done==='partial'&&(!p.done||p.done===TOTAL)||q.done==='all'&&p.done!==TOTAL)return false;
    if(q.from&&day(p.updatedAt)<q.from||q.until&&day(p.updatedAt)>q.until)return false;
    return words.every(k=>p.search.includes(k));
  }).sort((a,b)=>sort(a,b)||sorters.recent(a,b)||a.key.localeCompare(b.key));
}
export function exportFilms(rows){
  return {schema:'101id-film-register/v1',exportedAt:new Date().toISOString(),total:rows.length,
    films:rows.map(p=>({project:p.id,title:p.snapshot.title,titleZh:languageFields(p.snapshot).zh,titleEn:languageFields(p.snapshot).en,leader:p.snapshot.leader,team:p.snapshot.team||'',
      track:p.snapshot.track,genre:p.snapshot.genre,owner:p.owner,mail:p.mail,registration:p.intent?'intent':'direct',
      ...(p.snapshot.crew?.length?{crew:p.snapshot.crew}:{}),
      round:p.snapshot.round,progress:{done:p.done,total:TOTAL,counts:p.counts,hasSnapshot:p.complete},updatedAt:p.updatedAt,
      status:p.stage,pending:p.pending,needsRevision:p.revise,
      records:p.events.map(r=>({id:r.id,stage:r.stage,at:eventTime(r),status:category(r),ack:r.ack?.state||null}))}))};
}

function recordRow(r,cloud,access){
  const ack={sent:'邮件已受理',sending:'发信待确认',unknown:'发信待确认',failed:'发信失败'}[r.ack?.state];
  return `<li><div><strong>${stageLabel[r.stage]}</strong>
    <small>${fmtTime(eventTime(r))} – ${category(r)}${cloud&&access==='admin'&&!r.queuedAt?' – '+(ack||'未发归档邮件'):''}</small></div>
    <code title="${esc(r.id)}">${esc(r.id.slice(0,8))}</code>
    ${cloud&&r.queuedAt&&access!=='admin'?'':cloud?`<button type="button" class="text-link" data-action="ms-${r.queuedAt?'pending':'review'}" data-id="${esc(r.id)}">${r.queuedAt?'核验原件':access==='viewer'?'查看详情':'查看与修改'} ${icon('next',14)}</button>`:
      `<span class="receipt-formats"><button type="button" class="text-link" data-format="pdf" data-office-receipt="${esc(r.id)}">下载 PDF 回执</button> <button type="button" class="text-link" data-office-receipt="${esc(r.id)}">下载 JSON 回执</button></span>`}</li>`;
}
function filmRow(p,cloud,access){
  const s=p.snapshot;
  const fields=[['学校账号',[p.owner,p.mail].filter(Boolean).join(' – ')],['团队',s.team],['联系方式',s.contact],
    ['计划轮次',ROUNDS[s.round]],['分工',s.members],['中文简介',languageFields(s,'description').zh],['英文简介',languageFields(s,'description').en],['作品编号',p.id]];
  return `<details class="film-reg" data-film-key="${esc(p.key)}" data-office-project="${esc(p.id)}">
    <summary>
      <span class="reg-title"><strong translate="no">${esc(filmName(s))}</strong><small>${TRACKS[s.track].title} – ${esc(s.genre)}</small></span>
      <span class="reg-owner"><strong translate="no">${esc(s.leader)}</strong><small ${s.team||p.owner||p.mail?'translate="no"':''}>${esc(s.team||p.owner||p.mail||'个人参赛')}</small></span>
      <span class="reg-progress"><span>${p.done} / ${TOTAL} 项</span><progress max="${TOTAL}" value="${p.done}" aria-label="${esc(filmName(s))}的任务进度">${p.done} / ${TOTAL}</progress></span>
      <span class="reg-status"><strong>${p.stage}</strong><small class="${p.pending||p.revise?'attention':''}">${[p.pending?p.pending+' 条待归档':'',p.revise?'待修改':''].filter(Boolean).join(' – ')||p.events.length+' 条记录'}</small></span>
      <time class="reg-date" datetime="${esc(p.updatedAt)}">${fmtTime(p.updatedAt).replace(' ','<br>')}</time>${icon('down',16)}
    </summary>
    <div class="reg-detail">
      ${access==='progress'?`<div class="reg-meta"><strong>${p.intent?'意向报名':'直接投稿'}</strong><small>${p.events.length} 条收件记录</small></div>`:`
      <div class="reg-meta"><dl>${fields.filter(([,v])=>v).map(([k,v])=>`<div><dt>${k}</dt><dd ${['学校账号','团队','联系方式'].includes(k)?'translate="no"':''}>${['分工','中文简介','英文简介'].includes(k)?rich(v):esc(v)}</dd></div>`).join('')}</dl>
        ${crewTable(s.crew)}
        <button type="button" class="text-link" data-reg-pdf>${icon('download',16)} 下载报名表 PDF</button></div>`}
      <div>
        <div class="reg-checks">${STAGES.map(st=>`<span title="${st.title}">${stageName[st.id]}<b>${p.counts[st.id]} / ${st.tasks.length}</b></span>`).join('')}</div>
        ${!p.complete?'<p class="help">旧版记录没有完整进度，只统计已提交的清单。</p>':''}
        ${access==='progress'?'':`<ol>${p.events.map(r=>recordRow(r,cloud,access)).join('')||'<li>尚无阶段回执</li>'}</ol>`}
      </div>
    </div></details>`;
}
const select=(name,title,items)=>`<label class="field"><span>${title}</span><select name="${name}">${items.map(([k,v])=>option(k,v,'')).join('')}</select></label>`;
const options=[['all','全部状态'],['intent','意向报名'],['direct','直接投稿'],['waiting','尚未交片'],['priority','已投首轮'],['regular','已投第二轮'],['both','已投两轮']];
const extra=[['pending','待归档'],['revise','待修改'],['unmailed','有归档未发信']];
const pageSize=25;
function controls(rows,cloud,access){
  const summary=[['all','全部作品'],['intent','意向报名'],['waiting','尚未交片'],['priority','首轮交片'],['regular','第二轮交片'],...(cloud?[['pending','待归档']]:[])];
  return `<section class="panel profile-card film-board">
    <div class="reg-top"><h2>报名作品${infoTip(cloud?'汇总已归档和待归档的作品。进度取自投稿时的任务数量，未提交的个人修改和单独的 Forms 答复不会出现在这里。':'按每部作品最近保存的勾选数量计算进度。未提交的草稿说明与文件不显示。')}</h2><div>
      <button class="text-link" type="button" data-reg-refresh>刷新</button>
      <button class="btn small secondary" type="button" data-reg-export>${icon('download',16)} 导出筛选结果 JSON</button>
    </div></div>
    <div class="reg-figures">${summary.map(([kind,name])=>`<button type="button" data-reg-kind="${kind}" aria-pressed="${kind==='all'}">
      <span>${name}</span><strong>${rows.filter(cases[kind]).length}</strong></button>`).join('')}</div>
    <div class="reg-filters">
      <label class="field"><span>查找作品</span><input type="search" name="word" autocomplete="off" placeholder="片名、负责人、团队、账号或编号"></label>
      ${select('unit','参赛单元',[['','全部单元'],...Object.entries(TRACKS).map(([k,t])=>[k,t.title])])}
      ${select('kind','报名与收件',cloud?[...options,...extra.slice(0,access==='admin'?3:access==='progress'?1:2)]:options)}
      ${select('order','排序',[['recent','最近更新'],['least','进度从低到高'],['most','进度从高到低'],['title','按片名'],['leader','按负责人']])}
    </div>
    <details class="reg-more"><summary>更多筛选 ${icon('down',14)}</summary>
      <div class="reg-filters advanced">
        ${select('phase','有记录的进程',[['','全部进程'],...STAGES.map(s=>[s.id,s.short])])}
        ${select('done','任务进度',[['','不限进度'],['empty','尚未勾选'],['partial','进行中'],['all','任务已勾完']])}
        <label class="field"><span>最近更新自</span><input type="date" name="from"></label>
        <label class="field"><span>截至（北京时间）</span><input type="date" name="until"></label>
      </div></details>
    <div class="reg-count"><span role="status" aria-live="polite"></span><button class="text-link" type="button" data-reg-clear>清空条件</button></div>
    <div class="reg-columns" aria-hidden="true"><span>片名与单元</span><span>负责人</span><span>任务进度</span><span>报名与投稿</span><span>最近更新</span><span></span></div>
    <div class="reg-results"></div><div class="reg-pages"></div>
  </section>`;
}

export function filmBoardState(container){
  const board=container?.querySelector('.film-board');
  if(!board)return null;
  return {filters:Object.fromEntries([...board.querySelectorAll('[name]')].map(el=>[el.name,el.value])),
    page:Number(board.dataset.page||1),advanced:$('.reg-more',board).open,
    expanded:[...board.querySelectorAll('details[data-film-key][open]')].map(el=>el.dataset.filmKey)};
}
export function mountFilms(container,rows,{cloud=false,access='admin',refresh,error,guard,restore=null}){
  if(!guard())return;
  container.innerHTML=controls(rows,cloud,access);
  const board=$('.film-board',container),result=$('.reg-results',board);
  const field=name=>board.querySelector('[name="'+name+'"]');
  const inputs=[...board.querySelectorAll('[name]')];
  if(restore){
    for(const el of inputs)if(Object.hasOwn(restore.filters,el.name))el.value=restore.filters[el.name];
    $('.reg-more',board).open=restore.advanced;
  }
  let visible=[];
  function render(page=1){
    if(!guard()||!container.isConnected)return;
    const filters=Object.fromEntries(inputs.map(el=>[el.name,el.value]));
    const invalid=filters.from&&filters.until&&filters.from>filters.until;
    visible=invalid?[]:filterFilms(rows,filters);
    const pages=Math.max(1,Math.ceil(visible.length/pageSize));
    page=Math.max(1,Math.min(page,pages));
    board.dataset.page=String(page);
    for(const el of board.querySelectorAll('[data-reg-kind]'))el.setAttribute('aria-pressed',String(el.dataset.regKind===filters.kind));
    const n=visible.length;
    const hiddenFilters=!!(filters.from||filters.until||filters.phase||filters.done);
    $('.reg-more',board).classList.toggle('filtered',hiddenFilters);
    $('.reg-count span',board).textContent=invalid?'请检查起止日期。':'显示 '+n+' / '+rows.length+' 部作品'+(hiddenFilters?' – 已应用更多筛选':'');
    $('[data-reg-export]',board).disabled=!n;
    result.innerHTML=visible.slice((page-1)*pageSize,page*pageSize).map(r=>filmRow(r,cloud,access)).join('')||
      `<div class="empty-list">${icon('folder',30)}<p>${rows.length?'没有匹配的作品':'暂无报名作品'}</p><small>${rows.length?'换个关键词或清空筛选条件。':cloud?'核验收件编号，或同步已接入的目录后在这里查看。':'有新作品登记后会显示在这里。'}</small></div>`;
    $('.reg-pages',board).innerHTML=pages<2?'':`<button type="button" class="text-link" data-reg-page="${page-1}" ${page===1?'disabled':''}>上一页</button>
      <span>第 ${page} / ${pages} 页</span><button type="button" class="text-link" data-reg-page="${page+1}" ${page===pages?'disabled':''}>下一页</button>`;
  }
  board.oninput=e=>{if(e.target.name&&e.target.tagName==='INPUT')render()};
  board.onchange=e=>{if(e.target.name&&e.target.tagName==='SELECT')render()};
  board.onclick=async e=>{
    const el=e.target.closest('button');
    if(!el||!guard())return;
    try{
      if(el.hasAttribute('data-reg-kind')){field('kind').value=el.dataset.regKind;render()}
      if(el.hasAttribute('data-reg-page')){render(Number(el.dataset.regPage));$('.reg-count',board).scrollIntoView({block:'center'})}
      if(el.hasAttribute('data-reg-clear')){
        for(const input of inputs)if(input.tagName==='SELECT')input.selectedIndex=0;else input.value='';
        render();field('word').focus({preventScroll:true});
      }
      if(el.hasAttribute('data-reg-refresh')){el.disabled=true;try{await refresh()}finally{el.disabled=false}}
      if(el.hasAttribute('data-reg-export')&&visible.length){
        const content=JSON.stringify(exportFilms(visible),null,2)+'\n';
        downloadBlob(new Blob([content],{type:'application/json;charset=utf-8'}),'片子报名-'+day(new Date().toISOString())+'.json');
      }
      if(el.hasAttribute('data-reg-pdf')&&access!=='progress'){
        const row=rows.find(r=>r.key===el.closest('[data-film-key]').dataset.filmKey);
        if(row)await downloadRegistration(row.snapshot,el);
      }
    }catch(ex){error(ex)}
  };
  render(restore?.page||1);
  if(restore)for(const detail of result.querySelectorAll('[data-film-key]'))
    detail.open=restore.expanded.includes(detail.dataset.filmKey);
}
