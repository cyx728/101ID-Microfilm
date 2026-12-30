import {filmName,languageFields} from './rules.mjs';
import {crewTable} from './crew-form.mjs';
import {rich} from './markdown.mjs';
import { localFilms, mountFilms, filmBoardState } from './films.mjs';
import { state, request } from './data.mjs';
import { $, esc, icon, link, button, fmtTime, fmtSize, showDialog, closeDialog, notify, working } from './ui.mjs';
import { stageById } from './content.mjs';
import { TRACKS, FILES, ROUNDS } from './rules.mjs';
import { editProfileDialog } from './profile.mjs';
import { pageHeading } from './shell.mjs';
import { downloadReceipt } from './pages.mjs';
import { downloadRegistration } from './form-pdf.mjs';

import {mountStickers} from './sticker-admin.mjs';
const pages={overview:'管理概览',films:'片子报名管理',accounts:'账户管理',stickers:'贴纸管理',submissions:'报名与投稿',logs:'运行日志'};
const descriptions={stickers:'查看各账号的获取记录，按款式和数量赠送贴纸。',films:'按作品查询负责人、任务进度和各轮投稿记录。',overview:'查看本机收件情况、投稿轮次与最近动态。',accounts:'查找已注册账号，维护联系方式与登录状态。',
  submissions:'核对作品资料和每次提交的版本，下载对应材料。',logs:'本次服务启动以来的最近 160 条操作记录，每 3 秒更新。'};
const operations={reset:'重置密码',logout:'强制退出',disable:'停用账号',enable:'启用账号',edit:'编辑资料'};
const guard=()=>state.available && state.user?.kind==='admin' && !state.user.mustChange;
const adminPath=key=>key==='overview'?'#/admin':'#/admin/'+key;
export function adminPage(segment) {
  const section=Object.hasOwn(pages,segment)?segment:'overview';
  if(!guard())return pageHeading('管理后台','本机收件服务 – 组委会专用','admin-head')+
    `<div class="wrap page-body"><div class="panel profile-card admin-gate"><h2>${!state.available?'请在本机后端进入管理后台':'需要管理员身份'}</h2>
    <p>${!state.available?'公开页面仅展示活动信息与资源。账户管理仅向组委会开放。':'使用专用管理员账号登录后，方可访问账户与收件记录。'}</p>
    <div class="actions">${!state.available?link('返回首页','#/'):button('管理员登录','admin-login','user')}</div></div></div>`;
  return pageHeading(pages[section],descriptions[section],'admin-head',link('个人主页','#/profile','gold','user'))+
    `<div class="wrap page-body admin-wrap">
      <nav aria-label="管理后台导航" class="office-nav">${Object.entries(pages).map(([k,title])=>`<a href="${adminPath(k)}" ${k===section?'aria-current="page"':''}>${title}</a>`).join('')}</nav>
      <section id="admin-view" data-section="${section}"><p class="help" role="status">正在读取本机资料…</p></section>
    </div>`;
}
function overview({counts:c,schoolCount,latest,began}) {
  const stats=[[c.users,'注册账号',c.disabled+' 个停用','accounts'],[c.projects,'登记作品',c.intents+' 部意向报名','films'],
    [c.submissions,'作品投稿',c.priority+' 次首轮 – '+c.regular+' 次二轮','submissions'],[fmtSize(c.bytes),'本机材料',c.files+' 份文件含草稿','submissions']];
  return `<div class="office-stats">${stats.map(([n,label,sub,target])=>`<a class="panel" href="${adminPath(target)}"><span>${label}${icon('upRight',17)}</span><strong>${n}</strong><small>${sub}</small></a>`).join('')}</div>
   <div class="admin-columns"><section class="panel profile-card"><div class="subheading"><h2>最近收件</h2>${link('全部投稿','#/admin/submissions','small secondary')}</div>
     ${latest.length?latest.map(r=>`<div class="office-recent"><div><strong translate="no">${esc(r.title)}</strong><small>${stageById(r.stage).short} – <span translate="no">${esc(r.owner)}</span></small></div><time>${fmtTime(r.submittedAt)}</time></div>`).join(''):'<p>暂无阶段回执。</p>'}</section>
   <section class="panel profile-card"><h2>服务状态</h2>
     <dl class="person-info"><div><dt>收件服务</dt><dd class="positive">运行中</dd></div><div><dt>名单载入</dt><dd>${schoolCount} 人</dd></div>
     <div><dt>启动时间</dt><dd>${fmtTime(began)}</dd></div><div><dt>投稿权限</dt><dd>仅限校内验证账号</dd></div></dl>
     ${link('查看运行日志','#/admin/logs','secondary small')}</section></div>`;
}
function accountCard(u) {
  return `<article class="office-record">
   <div class="office-person"><div class="person-top"><span class="person-avatar compact">${esc([...u.name][0])}</span>
    <div><h3 translate="no">${esc(u.name)}</h3><small>${esc(u.role)} – ${esc(u.id.slice(0,8))}</small></div></div>
    <div class="office-contact"><span>${esc(u.email||'未填邮箱')}</span><small>${esc(u.phone||'未填手机号')}</small></div>
    <div><span>${u.projects} 部作品 – ${u.sessions} 个会话</span><small>${u.lastLogin?'最近登录 '+fmtTime(u.lastLogin):'注册于 '+fmtTime(u.createdAt)}</small></div>
    <span class="state-tag ${u.disabled?'warn':''}">${u.disabled?'已停用':u.mustChange?'待改密':'正常'}</span>
   </div><div class="office-operations">${['edit','logout','reset',u.disabled?'enable':'disable'].map(op=>`<button class="text-link" type="button" data-account="${esc(u.id)}" data-op="${op}">${operations[op]}</button>`).join('')}</div></article>`;
}
function filmCard(p) {
  return `<details class="submission-record" data-office-project="${esc(p.id)}"><summary><div><h3 translate="no">${esc(filmName(p))}</h3>
    <small>${TRACKS[p.track].title} – <span translate="no">${esc(p.leader)}</span> – ${p.purpose==='intent'?'已意向报名':'直接投稿'} – ${fmtTime(p.updatedAt)}</small></div>
    <span>${p.receipts.length} 份回执 ${icon('down',16)}</span></summary><div class="record-body">
    <dl class="person-info">${[['登记账号',p.owner],['团队',p.team],['联系方式',p.contact],['类型',p.genre],['计划轮次',ROUNDS[p.round]],['中文简介',languageFields(p,'description').zh],['英文简介',languageFields(p,'description').en]].filter(([,v])=>v)
      .map(([label,value])=>`<div><dt>${label}</dt><dd ${['登记账号','团队','联系方式'].includes(label)?'translate="no"':''}>${['中文简介','英文简介'].includes(label)?rich(value):esc(value)}</dd></div>`).join('')}</dl>
    ${crewTable(p.crew)}
    <button type="button" class="btn secondary small" data-office-form>${icon('download',16)} 下载报名表 PDF</button>
    ${p.receipts.length?p.receipts.map(r=>`<section class="receipt-block"><div><strong>${stageById(r.stage).title}</strong> <small>${fmtTime(r.submittedAt)}</small></div>
       <small translate="no">${esc(r.title)} – ${esc(r.id)}</small>
       <span class="receipt-formats"><button class="text-link" type="button" data-format="pdf" data-office-receipt="${esc(r.id)}">${icon('download',16)} 下载 PDF 回执</button> <button class="text-link" type="button" data-office-receipt="${esc(r.id)}">${icon('download',16)} 下载 JSON 回执</button></span>
       ${r.answer?`<p>${esc(r.answer)}</p>`:''}${r.note?`${rich(r.note)}`:''}
       ${r.files.map(f=>`<a class="admin-download" href="./api/admin/files/${esc(f.id)}" download>${icon('download',17)}<span>${FILES[f.kind].label} – <span translate="no">${esc(f.name)}</span></span><small>${fmtSize(f.size)}</small></a>`).join('')}</section>`).join(''):'<p>尚无已提交的材料。</p>'}
   </div></details>`;
}
function logRows(data) {
  return data.events.map(row=>`<div class="log-line"><time>${esc(new Date(Date.parse(row.time)+8*3600000).toISOString().slice(11,19))}</time>
    <code>${esc(row.method)}</code><span class="state-tag ${row.status>=400?'warn':''}">${row.status||'开始'}</span>
    <span>${esc(row.label)}</span><small>${esc(row.actor)}</small><small>${row.ms} ms</small></div>`).join('')||'<p class="help">暂无请求。</p>';
}
const filters={accounts:[['all','全部状态'],['enabled','正常'],['disabled','已停用'],['password','待改密']],
  submissions:[['all','全部作品'],['priority','已投首轮'],['regular','已投第二轮'],['empty','尚无回执'],['intent','意向报名']]};
export function mountAdmin(showError) {
  const view=$('#admin-view');
  if (!view||!guard())return;
  const key=view.dataset.section;
  if(key==='stickers'){
    mountStickers(view,{guard,load:async()=>({rows:await request('admin/stickers')}),
      give:(row,g)=>request('admin/stickers','POST',{owner:row.id,gifts:Array.isArray(g)?g:[g]})});
    return;
  }
  let data, destroyed=false, timer, pending=false;
  function showList() {
    const query=$('#office-search',view).value.trim().toLowerCase();
    const choice=$('#office-filter',view).value;
    const people=key==='accounts';
    const results=(people?data.accounts:data.projects).filter(p=>{
      const text=people?[p.id,p.name,p.role,p.email,p.phone]:[filmName(p),p.leader,p.team,p.owner,p.id,p.contact,...p.receipts.map(r=>r.id)];
      if (!text.join(' ').toLowerCase().includes(query))return false;
      if(choice==='all')return true;
      if(people)return choice==='disabled'?p.disabled:choice==='password'?p.mustChange:!p.disabled&&!p.mustChange;
      return choice==='intent'?p.purpose==='intent':choice==='empty'?!p.receipts.length:p.receipts.some(r=>r.stage===choice);
    });
    $('#office-count',view).textContent=results.length+(people?' 个账号':' 部作品');
    $('#office-list',view).innerHTML=results.map(people?accountCard:filmCard).join('')||'<p class="empty-list">没有匹配的记录。</p>';
  }
  async function update() {
    if (destroyed||pending||!guard()) return;
    pending=true;
    try{
      data=await request('admin/'+key);
      if (destroyed||!view.isConnected||!guard())return;
      if (key==='overview')view.innerHTML=overview(data);
      else if(key==='films'){
        const restore=filmBoardState(view);
        mountFilms(view,localFilms(data.projects),{guard,refresh:update,error:showError,restore});
      }
      else if (key==='logs') {
        if(!$('#log-list',view))view.innerHTML='<div class="panel profile-card"><div class="subheading"><h2>请求记录</h2><span class="positive" id="log-clock"></span></div><div id="log-list"></div></div>';
        $('#log-clock',view).textContent='更新于 '+new Date().toLocaleTimeString('zh-CN',{hour12:false});
        $('#log-list',view).innerHTML=logRows(data);
      } else {
        if (!$('#office-list',view)) {
          view.innerHTML=`<div class="panel office-list-panel"><div class="office-tools"><input type="search" id="office-search" aria-label="搜索记录" placeholder="${key==='accounts'?'搜索姓名、邮箱或手机号':'搜索片名、负责人或回执号'}">
            <select id="office-filter" aria-label="筛选记录">${filters[key].map(([v,label])=>`<option value="${v}">${label}</option>`).join('')}</select>
            <span id="office-count" class="help" aria-live="polite"></span><button type="button" class="text-link" data-refresh>刷新</button></div><div id="office-list"></div></div>`;
          $('#office-search',view).oninput=showList;
          $('#office-filter',view).onchange=showList;
          $('[data-refresh]',view).onclick=update;
        }
        showList();
      }
    } catch(e) {
      if(!destroyed) {
        clearInterval(timer);
        view.innerHTML=`<div class="panel profile-card"><p>无法读取管理资料，请重新连接。</p>${button('重试','retry')}</div>`;
        showError(e);
      }
    } finally {pending=false;}
  }
  view.onclick=e=>{
    const exportButton=e.target.closest('[data-office-form],[data-office-receipt]');
    if (exportButton && guard()) {
      const id=exportButton.closest('[data-office-project]').dataset.officeProject;
      const p=data.projects.find(item=>item.id===id);
      if(!p) return;
      if (exportButton.hasAttribute('data-office-form')) downloadRegistration(p,exportButton).catch(showError);
      else {
        downloadReceipt(exportButton.dataset.officeReceipt,p,exportButton.dataset.format==='pdf'?exportButton:null).catch(showError);
      }
      return;
    }
    const action=e.target.closest('[data-account]');
    if(!action || !guard())return;
    const u=data.accounts.find(u=>u.id===action.dataset.account);
    const op=action.dataset.op;
    const run=async (el,payload={})=>{
      working(el);
      try {
        await request('admin/accounts/'+u.id,'PATCH',{...payload,action:op});
        if(destroyed)return;
        closeDialog();
        notify(op==='reset'?'临时密码已显示在后端控制台，该账号须重新登录并修改密码。':'已完成'+operations[op]+'。');
        await update();
      } catch(error){showError(error);}finally{working(el,false);}
    };
    if(op==='edit') {
      showDialog(editProfileDialog(u,true));
      $('#admin-edit').onsubmit=event=>{event.preventDefault();run(event.submitter,Object.fromEntries(new FormData(event.target)));};
      return;
    }
    const hint={disable:'立即撤销此账号的全部会话，作品和回执会保留。',enable:'允许此账号重新登录。',logout:'该账号需要在所有设备重新登录。',reset:'现有密码和会话将失效。临时密码仅显示在后端控制台，请核实身份后交给本人。'};
    showDialog(`<div class="modal-content"><h2 id="dialog-title">${operations[op]}？</h2><p>${esc(u.name)} – ${esc(u.id.slice(0,8))}</p><p>${hint[op]}</p>
    <div class="actions">${button('取消','close','','secondary')}<button type="button" id="office-confirm" class="btn primary">确认${operations[op]}</button></div></div>`);
    $('#office-confirm').onclick=e=>run(e.currentTarget);
  };
  update();
  if (key==='logs') timer=setInterval(()=>{if(!document.hidden)update();},3000);
  return ()=>{destroyed=true;clearInterval(timer);};
}
