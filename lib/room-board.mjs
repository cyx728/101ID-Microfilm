import { STAGES, currentStage, projectProgress, stagePath } from './content.mjs';
import { filmName } from './rules.mjs';
import { sent } from './receipt.mjs';
import { state, canParticipate } from './data.mjs';
import { esc, icon } from './ui.mjs';

const dates=['12.28','12 – 02','03.29','05.14','05 – 06'];
const labels=[['启幕','Start'],['筹备','Prep'],['首轮','Priority'],['二轮','Regular'],['颁奖','Awards']];
const checks={
  priority:[['授权来源','Rights'],['画质声音','Picture & sound'],['署名材料','Credits']],
  regular:[['最终剪辑','Final cut'],['展映许可','Clearance'],['片尾署名','Credits']],
  awards:[['入选通知','Notices'],['展映素材','Stills'],['主创致谢','Credits']]
};
const roundTitle={priority:'首轮准备',regular:'第二轮准备',awards:'展映准备'};
const deadline={priority:'Due Mar 29',regular:'Due May 14',awards:'May – Jun'};
const perPage=2;
const ownFilms=()=>canParticipate()?state.projects:[];
const target=(stage,p,task)=>{
  if(state.user?.kind==='admin')return '#/admin/films';
  const params=new URLSearchParams();
  if(p)params.set('project',p.id);
  if(task)params.set('task',task);
  return stagePath(stage.id)+(params.size?'?'+esc(params.toString()):'');
};

function schedule(){
  const now=currentStage();
  return `<nav class="chalk-schedule chalk-track" aria-label="电影节时间线">${STAGES.map((s,i)=>`
    <a href="${target(s)}" title="${s.date}" aria-label="${s.title}，${s.date}" ${now===s.id?'aria-current="step"':''}>
      <span data-en="${labels[i][1]}">${labels[i][0]}</span><i aria-hidden="true"></i><time>${dates[i]}</time>
    </a>`).join('')}</nav>`;
}

// An empty studio shows the two actual delivery checklists. With one film,
// the remaining line follows its next submission, including saved checks.
function checklist(stage,p){
  const checked=p?.steps[stage.id]?.checked||[];
  return `<section class="chalk-lane chalk-prep">
    <a class="chalk-name" href="${target(stage,p)}">${icon('camera',16)}
      <strong>${roundTitle[stage.id]}</strong><time data-en="${deadline[stage.id]}">${dates[stage.index]}${stage.id==='awards'?'':' 截止'}</time>
    </a>
    <nav class="chalk-track" aria-label="${stage.title}">${stage.tasks.map((task,i)=>`
      <a href="${target(stage,p,task.key)}" title="${task.title}" aria-label="${task.title}${checked.includes(task.key)?'，已勾选':''}" ${checked.includes(task.key)?'class="checked"':''}>
        <i aria-hidden="true">${checked.includes(task.key)?'✓':''}</i><span data-en="${checks[stage.id][i][1]}">${checks[stage.id][i][0]}</span>
      </a>`).join('')}
    </nav>
  </section>`;
}

function filmLine(p,expanded){
  const {steps,done,total}=projectProgress(p);
  const title=esc(filmName(p));
  return `<section class="chalk-lane chalk-film" data-film="${esc(p.id)}">
    <a class="chalk-name" href="#/works?project=${encodeURIComponent(p.id)}">${icon('film',16)}
      <strong translate="no" title="${title}">${title}</strong>
      <span class="chalk-count" aria-label="已完成 ${done} / ${total} 项">${done} / ${total}</span>
    </a>
    <nav class="chalk-track" aria-label="作品提交时间线">${steps.map(({stage,count})=>{
      // Use the latest receipt for this film and stage. Checked tasks alone
      // must never mark a stage as delivered.
      const last=p.receipts.find(r=>r.stage===stage.id);
      const mode=sent(last)?'sent':last?'queued':count?'started':'todo';
      const status={sent:'已提交',queued:'待投递',started:'进行中',todo:'待提交'}[mode];
      const amount=count+' / '+stage.tasks.length;
      const label=stage.short+'，'+status+'，'+amount+' 项完成';
      const marker=mode==='sent'?'✓':mode==='queued'?icon('clock',16):count?count+'/'+stage.tasks.length:'';
      return `<a class="chalk-${mode}" href="${target(stage,p)}" aria-label="${label}" title="${label}">
        <i aria-hidden="true">${marker}</i>${expanded?`<span>${status}</span>`:''}
      </a>`;
    }).join('')}</nav>
  </section>`;
}

function timelines(films,expanded=false){
  const first=STAGES.find(s=>s.id==='priority'),last=STAGES.find(s=>s.id==='regular');
  if(!films.length)return checklist(first)+checklist(last);
  const lines=films.map(p=>filmLine(p,expanded)).join('');
  if(films.length>1)return lines;
  const [p]=films;
  const latest=id=>p.receipts.find(r=>r.stage===id);
  if(sent(latest('regular')))return lines+checklist(STAGES.find(s=>s.id==='awards'),p);
  const regular=p.round==='regular'||latest('regular')||sent(latest('priority'))||['regular','awards'].includes(currentStage());
  return lines+checklist(regular?last:first,p);
}

export function chalkboard(page){
  const films=ownFilms(),pages=Math.max(1,Math.ceil(films.length/perPage));
  const selected=Math.max(0,films.findIndex(p=>p.id===state.selected));
  const index=page===undefined?Math.floor(selected/perPage):(page+pages)%pages;
  const start=perPage*index;
  // The last page of an odd set can have one film. Keep its height steady.
  const visible=films.slice(start,start+perPage);
  const pager=pages>1?`<div class="chalk-pager">
    <button type="button" data-action="room-page" data-jump="-1" aria-label="上一组作品">${icon('prev',18)}</button>
    <span aria-live="polite" aria-atomic="true">${index+1} / ${pages}</span>
    <button type="button" data-action="room-page" data-jump="1" aria-label="下一组作品">${icon('next',18)}</button>
  </div>`:'';
  return `<div class="chalk-title" data-page="${index}"><h2>${films.length?'拍摄进度':'片场日程'}</h2>
    ${pager}
    <button class="chalk-zoom" type="button" data-action="room-panel" data-object="board" aria-label="放大黑板" title="放大黑板">
      <span>放大</span>${icon('expand',18)}
    </button></div>
    ${schedule()}<div class="chalk-lines">${timelines(visible)}</div>`;
}

export function turnBoard(button){
  const board=button.closest('.room-chalk'),step=Number(button.dataset.jump);
  const page=Number(board.querySelector('[data-page]').dataset.page);
  board.innerHTML=chalkboard(page+step);
  board.querySelector('[data-jump="'+step+'"]')?.focus({preventScroll:true});
}

export function expandedBoard(){
  const films=ownFilms();
  return `<div class="room-blackboard">
    <div class="full-chalk-head"><h2 id="dialog-title">${films.length?'作品时间线':'片场日程'}</h2>
      <span>2026.12 – 2027.06</span>
    </div>
    ${schedule()}
    <div class="chalk-all">${timelines(films,true)}</div>
    <footer>${films.length?'点击片名查看作品，点击节点继续该阶段。进度数字表示已勾选的任务数。':'点击日期查看阶段安排，点击任务查看具体要求。'}
      <a href="${state.user?.kind==='admin'?'#/admin/films':films.length?'#/works':'#/register'}">${state.user?.kind==='admin'?'片子报名管理':films.length?'我的作品':state.available?'参赛报名':'报名须知'} ${icon('right',16)}</a>
    </footer>
  </div>`;
}
