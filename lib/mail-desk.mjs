import {esc,icon} from './ui.mjs';
import {MAIN_INBOX,defaultPolicy,policyFor,categories,targets} from './mail-policy.mjs';

const english=()=>document.documentElement.lang==='en';
const tr=(zh,en)=>english()?en:zh;
const label=cat=>cat?tr(cat.zh,cat.en):'';
const nameOf=key=>label(categories.find(c=>c.key===key));
const when=date=>date?new Intl.DateTimeFormat(english()?'en-GB':'zh-CN',{timeZone:'Asia/Shanghai',month:'short',day:'numeric',hour:'2-digit',minute:'2-digit',hour12:false}).format(new Date(date)):'—';
const pressed=state=>`aria-pressed="${!!state}"`;
const button=(job,text,kind='secondary',disabled=false,extra='')=>`<button type="button" class="btn small ${kind}" data-mail-job="${job}" ${disabled?'disabled':''} ${extra}>${text}</button>`;
const kindLabel=mode=>({all:tr('全体成员','Everyone'),some:tr('指定成员','Selected'),none:tr('仅提交人','Submitter only')})[mode];
const modes=['all','some','none'];
const states=()=>({queued:tr('待发送','Queued'),sending:tr('正在发送','Sending'),accepted:tr('微软已接受','Accepted by Microsoft'),
  failed:tr('发送失败','Failed'),uncertain:tr('待核实','Unconfirmed'),cancelled:tr('已取消','Cancelled')});
const actionLabels=()=>({connect:tr('连接发信账号','Connect sender'),refresh:tr('刷新名单','Refresh members'),test:tr('向原负责人发送测试回执','Test receipt to owner'),
  draft:tr('保存草稿','Save draft'),discard:tr('放弃草稿','Discard draft'),disconnect:tr('断开连接','Disconnect'),
  publish:tr('应用设置','Apply changes'),cancel:tr('取消备份','Cancel backup'),retry:tr('重新发送','Retry'),view:tr('刷新状态','Refresh status')});
const changed=(a,b)=>JSON.stringify(a)!==JSON.stringify(b);

export function mountMail(view,{run,connect,local=false,gate=false}){
  let data,policy,original,chosen='registration',screen='routes',query='',banner='',failure='',busy='',pending=null;
  const alive=()=>view.isConnected&&!abort.signal.aborted;
  const abort=new AbortController();
  const $=s=>view.querySelector(s);
  const active=()=>categories.find(c=>c.key===chosen);
  const roster=()=>data.people.map(p=>p.mail);
  const person=m=>data.people.find(p=>p.mail===m);
  const names=list=>list.map(m=>person(m)?.name||m).join(tr('、',', '));
  const recipients=key=>targets({...policy,enabled:true},key,roster());
  const dirty=()=>policy&&changed(policy,original);
  const initialOption=()=>local&&!data?.connected?`<label class="md-enable"><input id="md-setup" type="checkbox" ${data?.testStatus==='accepted'?'':'checked'}>${tr('连接后仅向原负责人发送一份虚构的 PDF 和 JSON 测试回执。','After connecting, send a sample PDF and JSON receipt to the original owner only.')}</label>`:'';
  const alertBeforeLeave=event=>{if(dirty()){event.preventDefault();event.returnValue=''}};
  function bar(){
    const act=actionLabels();
    const status=data.published?.enabled?tr('组委会备份已开启','Staff copies on'):tr('仅提交人','Submitter only');
    return `<section class="panel md-status">
      <div class="md-split"><div class="md-address"><span>${icon('mail',28)}</span><div><h2>${tr('报名与提交回执','Registration and submission receipts')}</h2>
      <p>${local?tr('发信账号','Sender'):tr('回复地址','Reply to')} / <span translate="no">${MAIN_INBOX}</span></p></div></div>
      <div class="md-tags"><span class="md-tag good">${status}</span>${local?`<span class="md-tag ${data.connected?'good':''}">${data.connected?tr('发信已连接','Sender connected'):tr('发信待连接','Sender offline')}</span>`:''}</div></div>
      <p>${tr('每次新报名或正式提交后，PDF 和 JSON 回执发给提交人验证过的校内邮箱，按阶段密送给所选组委会成员。主邮箱不另收副本。','Each new registration or submission sends a PDF and JSON receipt to the verified submitter, with selected committee members on BCC by stage. No extra copy goes to the festival mailbox.')}</p>
      <div class="md-facts"><div>${tr('在册成员','Members')} <b>${data.people.length}</b></div><div>${tr('回执阶段','Stages')} <b>${categories.length}</b></div>
      <div>${tr('设置更新','Updated')} <b>${data.syncedAt?when(data.syncedAt):tr('默认设置','Defaults')}</b></div>
      ${local?`<div>${tr('待发回执','Queued')} <b>${data.counts.queued||0}</b></div>`:''}</div>
      ${initialOption()}<div class="actions">
        ${local?button('connect',data.connected?tr('重新连接','Reconnect'):act.connect,data.connected?'secondary':'primary'):''}
        ${button('refresh',act.refresh)}
        ${local&&data.connected?button('disconnect',act.disconnect)+button('test',act.test):''}
      </div>
      <p class="md-note">${local?tr('断开连接、授权过期或服务重启后，新回执保留在本机队列。重新连接后继续发送。此处名单仅用于本机。','After disconnection, expiry or a restart, pending receipts stay in this computer’s queue. Reconnect to resume. This list applies to the local site.'):
        tr('官网使用提交人的学校账号发送回执。原负责人可在这里更新官网名单，设置保存在校内联系页。','Online receipts use the submitter’s school account. The original owner can update the roster stored in the school directory.')}</p>
      ${data.live?.drift?`<p class="md-warn">${tr('校内联系页与当前在册成员不同。请由原负责人核对并应用设置，同步官网名单。','The school directory differs from the active roster. Ask the original owner to review and publish the current list.')}</p>`:''}
      ${data.readOnly?`<p class="md-warn">${tr('仅原归档账号可更新官网的收件名单。','Only the original archive account can publish the online roster.')}</p>`:''}
      ${data.connected&&data.expiresAt&&!data.renewable?`<p class="md-note">${tr('本机发信授权有效至','Local sending authorization until')} ${when(data.expiresAt)} ${tr('（北京时间），服务重启后需重新连接。','(Beijing). Reconnect after restarting the service.')}</p>`:''}
      ${data.testAt?`<p class="md-note">${tr('最近自测','Last test')} ${when(data.testAt)} / ${states()[data.testStatus]||'—'}</p>`:''}
      ${data.hasDraft?`<p class="md-note">${tr('正在编辑已保存的草稿，应用后生效。','Editing a saved draft. Apply to activate it.')}</p>`:''}
    </section>`;
  }
  function nav(){
    const items=[['routes',tr('按阶段设置','By stage')],['members',tr('按成员查看','By member')],...(local?[['queue',tr('回执与记录','Queue and history')]]:[])];
    return `<div class="md-split md-tabs"><div class="md-switch">${items.map(([key,title])=>`<button type="button" data-screen="${key}" ${pressed(screen===key)}>${title}</button>`).join('')}</div>
      ${screen==='queue'?'':`<div class="md-tools"><button type="button" data-mail-job="jump">${tr('前往保存与发布','Save and publish options')} ↓</button>
      <label class="md-enable"><input type="checkbox" role="switch" id="md-enable" ${policy.enabled?'checked':''}>${tr('向组委会密送备份','BCC staff copies')}</label></div>`}</div>`;
  }
  function settings(){
    const cat=active(),route=policy.routes[chosen],selected=recipients(chosen);
    return `<div class="md-main"><div class="panel md-list" role="group" aria-label="${tr('邮件阶段','Mail categories')}">
      ${categories.map(c=>`<button type="button" data-category="${c.key}" ${pressed(chosen===c.key)}><span>${label(c)}</span><span>${recipients(c.key).length}</span></button>`).join('')}
      </div><div class="panel md-editor">
      <div class="md-split"><h2>${label(cat)}</h2><span class="md-tag">${selected.length} / ${data.people.length}</span></div>
      <p>${tr('此阶段回执密送给','Send a blind copy of these receipts to')}</p>
      <div class="md-switch md-modes">${modes.map(m=>`<button type="button" data-mode="${m}" ${pressed(route.mode===m)}>${kindLabel(m)}</button>`).join('')}</div>
      <div class="md-team">${data.people.map(({mail,name},i)=>`<label class="md-person ${selected.includes(mail)?'is-on':''}"><input type="checkbox" data-person="${i}" ${selected.includes(mail)?'checked':''}>
        <span><strong>${esc(name||mail.split('@')[0])}</strong><small>${esc(mail)}</small></span></label>`).join('')||`<p>${tr('未找到在册成员，请先更新成员名单。','Update the committee list first.')}</p>`}</div>
      <p class="md-note">${route.mode==='all'?tr('全体模式按生效的在册名单发送。','Everyone follows the active published roster.'):
        route.mode==='none'?tr('本阶段仅提交人收到回执。','Only the submitter receives this receipt.'):tr('勾选成员调整密送名单。提交人始终收到回执。','Check members to adjust this list. The submitter always gets a copy.')}</p>
      ${!policy.enabled?`<p class="md-warn">${tr('组委会密送已关闭。所有阶段都只发给提交人。','Staff copies are off. Only the submitter receives each receipt.')}</p>`:''}
      <div class="actions">${button('reset-one',tr('还原本类','Reset category'))}${button('apply-all',tr('将此名单用于所有阶段','Use this list for all categories'))}</div>
      </div></div>`;
  }
  function matrix(){
    return `<section class="panel md-matrix"><div class="md-split"><h2>${tr('成员订阅','Member subscriptions')}</h2>
      <input type="search" id="md-query" placeholder="${tr('按姓名或邮箱筛选','Filter by name or email')}" value="${esc(query)}" aria-label="${tr('筛选成员','Filter members')}"></div>
      <p>${tr('勾选或取消可直接修改该成员收到的邮件类别。','Change the categories delivered to each member.')}</p>
      <div class="md-scroll"><table><thead><tr><th>${tr('组委会成员','Committee member')}</th>${categories.map(c=>`<th scope="col">${label(c)}</th>`).join('')}</tr></thead>
      <tbody>${data.people.map(({name,mail},i)=>`<tr data-row="${i}"><th scope="row">${esc(name||mail)}<small>${esc(mail)}</small></th>
        ${categories.map(c=>`<td><input type="checkbox" data-member="${i}" data-key="${c.key}" aria-label="${esc(name||mail)} / ${label(c)}" ${recipients(c.key).includes(mail)?'checked':''}></td>`).join('')}</tr>`).join('')}</tbody></table></div></section>`;
  }
  function history(){
    const counts=data.counts,labels=states();
    return `<section class="panel md-history"><div class="md-split"><h2>${tr('本机回执备份','Local receipts')}</h2>${button('view',actionLabels().view)}</div>
      <p>${tr('新报名与正式提交均附带 PDF 和 JSON 回执。草稿与历史导入不会发信。微软接受发信请求后，实际送达情况以收件箱为准。','New registrations and submissions include PDF and JSON receipts. Drafts and historical imports stay silent. Microsoft acceptance does not guarantee delivery.')}</p>
      <div class="md-tags">${Object.keys(labels).map(s=>`<span class="md-tag">${labels[s]} ${counts[s]||0}</span>`).join('')}</div>
      ${data.recent.map((r,i)=>`<div class="md-record"><div><strong>${nameOf(r.stage)}</strong><small>${esc(r.receipt)}</small></div><div>${labels[r.status]} ${esc(r.detail)} <small>${when(r.at)} / ${tr('尝试','Attempts')} ${r.attempts} / ${tr('密送','BCC')} ${r.recipients}</small></div>
        <div class="actions">${['failed','uncertain'].includes(r.status)?button('retry',actionLabels().retry,'secondary',false,'data-index="'+i+'"'):''}
        ${['failed','uncertain','queued'].includes(r.status)?button('cancel',actionLabels().cancel,'secondary',false,'data-index="'+i+'"'):''}</div></div>`).join('')||
        `<p>${tr('还没有新回执。','No new notifications yet.')}</p>`}
      </section><section class="panel md-history"><h2>${tr('近期设置记录','Recent settings history')}</h2>
      ${data.history.map(r=>`<div class="md-record"><strong>${actionLabels()[r.operation]||esc(r.operation)}</strong><span>${esc(r.actor)}</span><span>${when(r.at)}</span></div>`).join('')||'—'}</section>`;
  }
  function footer(){
    const act=actionLabels();
    return `<div class="panel md-footer" data-dirty="${!!dirty()}"><div class="md-split">
      <span id="md-change">${changeLabel()}</span><div class="actions">
      ${button('reset',tr('恢复默认','Reset defaults'))}${data.hasDraft||dirty()?button('discard',tr('撤销更改','Discard changes')):''}
      ${button('draft',act.draft,'secondary',false)}${button('publish',act.publish,'primary',data.readOnly||!data.people.length)}</div></div>
      <p class="md-note">${local?tr('草稿保存在本机，发布后才会改变密送名单。','Drafts stay on this computer. Publish to change BCC.'):tr('草稿仅保留在当前浏览器标签页，发布后才会改变密送名单。','Drafts stay in this browser tab only. Publish to change BCC.')}</p>
      <div id="md-error" role="alert"></div></div>`;
  }
  function changeLabel(){
    return !policy.enabled?tr('应用后仅发给提交人','Only the submitter will receive receipts'):
      dirty()?tr('有未保存的更改','Unsaved changes'):data.hasDraft?tr('草稿尚未发布','Draft not published'):
        data.live?.synced?tr('当前名单已生效','Current recipients active'):tr('发布前请核对收件人','Check recipients before publishing');
  }
  function modal(){
    if(!pending)return '';
    const {job}=pending;
    const publish=job==='publish';
    const prompts={publish:tr('核对密送名单','Review recipients'),test:tr('仅向原负责人发送测试邮件？','Send a test only to the original owner?'),
      reset:tr('恢复所有阶段向全体成员密送？','Restore all staff for every stage?'),discard:tr('放弃当前草稿和修改？','Discard this draft and changes?'),
      'apply-all':tr('将当前收件名单应用到所有阶段？','Use these recipients for every stage?'),
      disconnect:tr('断开发信账号？后续回执会在本机排队。','Disconnect? New local receipts will queue.'),
      retry:tr('请先核对已发送邮件，确定需要重发？','Check Sent Items first. Resend the receipt?'),
      cancel:tr('取消发送这份回执备份？原回执与投稿不受影响。','Cancel this email? The original receipt and submission will remain.')};
    return `<dialog class="md-review" aria-labelledby="md-heading"><h2 id="md-heading">${prompts[job]}</h2>
      ${publish?`<p>${tr('提交人始终收到回执。请核对各阶段额外收到 PDF 和 JSON 的组委会成员。','The submitter always receives the receipt. Review the additional staff recipients for each stage.')}</p>
      ${categories.map(c=>`<div class="md-review-row"><strong>${label(c)}</strong><span>${esc(names(targets(policy,c.key,roster())))||tr('仅提交人','Submitter only')}</span></div>`).join('')}`:''}
      ${job==='test'?`<p>${tr('只向原负责人验证过的校内邮箱发送虚构的 PDF 和 JSON 测试回执。','The test goes only to the verified school address of the original owner. Only fictional PDF and JSON receipts are attached.')}</p>`:''}
      <div class="actions">${button('dismiss',tr('返回','Back'))}${button('confirm',publish?tr('确认发布','Publish rules'):tr('确认','Confirm'),'primary')}</div></dialog>`;
  }
  function draw(focus=''){
    if(!alive())return;
    view.setAttribute('translate','no');
    const act=actionLabels();
    const message=busy?tr('正在处理，请稍候…','Working…'):failure||banner||data?.lastIssue||'';
    view.innerHTML=`<div class="mail-desk" aria-busy="${!!busy}"><div role="status" tabindex="-1" id="md-message" class="${failure?'md-warn':''}">${esc(message)}</div>
      <fieldset ${busy?'disabled':''}>${gate?`<div class="panel md-status"><h2>${tr('连接组委会主邮箱','Connect the committee mailbox')}</h2>
        <p>${MAIN_INBOX}</p><p>${tr('请使用上述学校账号授权发信。此入口仅用于发送回执备份，不授予作品或文件管理权限。','Connect this school account for receipt delivery. This does not grant access to films or files.')}</p>${initialOption()}<div class="actions">${button('connect',act.connect,'primary')}</div></div>`:
        data?bar()+nav()+(screen==='queue'?history():(screen==='members'?matrix():settings())+footer()):busy?'':button('view',tr('重试','Try again'))}
      </fieldset>${modal()}</div>`;
    if(screen==='members')filter();
    const dialog=$('.md-review');
    if(dialog){dialog.addEventListener('cancel',()=>{pending=null});dialog.showModal()}
    if(focus)$(focus)?.focus({preventScroll:true});
  }
  function filter(){
    view.querySelectorAll('[data-row]').forEach(el=>{
      const m=data.people[Number(el.dataset.row)];
      el.hidden=!(m.mail+' '+m.name).toLowerCase().includes(query.toLowerCase().trim());
    });
  }
  function validate(){
    try{policy=policyFor(policy,roster());return true}
    catch(e){failure=e.message;const out=$('#md-error');if(out){out.textContent=failure;out.scrollIntoView({block:'nearest'})}return false}
  }
  function select(key,mail,checked){
    const list=new Set(recipients(key));
    if(checked)list.add(mail);else list.delete(mail);
    const route=policy.routes[key];
    route.mode=list.size?'some':'none';route.members=[...list].sort();
  }
  async function execute(job,extra={}){
    if(busy)return;
    const keep=dirty()&&!['publish','draft','discard'].includes(job);
    if(['publish','draft'].includes(job)&&!validate())return;
    const setup=$('#md-setup')?.checked===true;
    failure=banner='';busy=job;draw();
    try{
      if(job==='connect'&&local){await connect(setup);return}
      const response=await run(job,{revision:data?.revision,version:data?.version,...(['draft','publish'].includes(job)?{policy}:{}),...extra});
      if(!alive())return;
      data=response;
      if(!keep){policy=structuredClone(data.policy);original=structuredClone(policy)}
      banner=({draft:tr('草稿已保存，收件名单尚未变更。','Draft saved. Recipients have not changed.'),
        publish:tr('密送名单已更新。','BCC recipients updated.'),
        test:tr('微软已接受发给原负责人的测试邮件。','Microsoft accepted the owner-only test.'),connect:tr('主邮箱已连接。','Connected the sender.'),
        refresh:tr('已刷新收件名单。','Recipients refreshed.')})[job]||'';
    }catch(e){failure=e.message||tr('邮件操作未完成。','Could not complete this action.')}
    finally{busy='';draw();if(failure||banner)$('#md-message')?.scrollIntoView({block:'nearest'})}
  }
  view.addEventListener('input',e=>{
    const field=e.target;
    if(field.id==='md-query'){query=field.value;filter()}
  },{signal:abort.signal});
  view.addEventListener('change',e=>{
    const {id,dataset,checked}=e.target;
    if(id==='md-enable')policy.enabled=checked;
    else if(dataset.person!=null)select(chosen,data.people[dataset.person].mail,checked);
    else if(dataset.member!=null)select(dataset.key,data.people[dataset.member].mail,checked);
    else return;
    const place=$('.md-scroll')?.scrollLeft;
    draw(id==='md-enable'?'#md-enable':dataset.person!=null?'[data-person="'+dataset.person+'"]':'[data-member="'+dataset.member+'"][data-key="'+dataset.key+'"]');
    if(place&&$('.md-scroll'))$('.md-scroll').scrollLeft=place;
  },{signal:abort.signal});
  view.addEventListener('click',e=>{
    const el=e.target.closest('button');
    if(!el||busy||el.disabled)return;
    const {screen:next,category,mode,mailJob:job,index}=el.dataset;
    if(next){screen=next;draw('[data-screen="'+next+'"]');return}
    if(category){chosen=category;draw('[data-category="'+category+'"]');return}
    if(mode){
      const route=policy.routes[chosen];
      route.members=mode==='some'?recipients(chosen):[];route.mode=mode;
      draw('[data-mode="'+mode+'"]');return;
    }
    if(!job)return;
    if(job==='jump'){$('.md-footer')?.scrollIntoView({block:'nearest'});$('[data-mail-job="draft"]')?.focus({preventScroll:true});return}
    if(job==='dismiss'){pending=null;draw();return}
    if(job==='reset-one'){policy.routes[chosen]=defaultPolicy().routes[chosen];draw();return}
    if(job==='confirm'&&pending){
      const item=pending;pending=null;
      if(item.job==='reset'){policy=defaultPolicy();draw();return}
      if(item.job==='apply-all'){
        const route=policy.routes[chosen];
        for(const r of Object.values(policy.routes)){r.mode=route.mode;r.members=[...route.members]}
        draw();return;
      }
      execute(item.job,item.extra);return;
    }
    if(['publish','disconnect','test','reset','discard','apply-all','retry','cancel'].includes(job)){
      if(job==='publish'&&!validate())return;
      pending={job,extra:index==null?{}:{receipt:data.recent[index].receipt,confirm:true}};
      draw();return;
    }
    if(job==='connect'&&local&&dirty()){failure=tr('请先保存草稿，再连接邮箱。','Save the draft before connecting.');draw();return}
    execute(job);
  },{signal:abort.signal});
  const observer=new MutationObserver(()=>draw());
  observer.observe(document.documentElement,{attributes:true,attributeFilter:['lang']});
  window.addEventListener('beforeunload',alertBeforeLeave,{signal:abort.signal});
  if(gate)draw();else execute('view');
  return ()=>{abort.abort();observer.disconnect()};
}
