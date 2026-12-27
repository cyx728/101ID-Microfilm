import { state, auth, guestWorks, guestForm, RequestError } from './data.mjs';
import { connectionLost } from './shell.mjs';
import { $, $$, esc, icon, input, button, showDialog, closeDialog, getDialog, notify, formData, working } from './ui.mjs';

const schoolLabel = '本校学生 / 教职工';
let view = 'login', kind = 'school', ticket = '', role = '', after;
let timer, countdownUntil = 0;
const pass = creating => input({ name:'password', label:'密码', type:'password', max:128, required:true,
  placeholder: creating ? '至少 8 个字符' : '输入密码', extra:'minlength="8" autocomplete="' + (state.isDemo ? 'off' : creating ? 'new-password' : 'current-password') + '"' });
const email = (required = false) => input({ name:'email', label:required ? '邮箱' : '邮箱（选填）', type:'email',
  placeholder:state.isDemo ? 'demo@example.com' : 'name@example.com', max:254, required, extra:'autocomplete="' + (state.isDemo ? 'off' : 'email') + '"' });
const phone = () => input({ name:'phone', label:'手机号（选填）', placeholder:'用于联系你', max:28,
  type:'tel', extra:'autocomplete="' + (state.isDemo ? 'off' : 'tel') + '"' });

function authError(error) {
  if (!state.isDemo && error instanceof RequestError && error.status === 0) connectionLost();
  notify(error.message,'error',state.isDemo);
}
export function openAccount(onSuccess, requested='school') {
  after = onSuccess;
  kind = requested==='admin' && !state.isDemo ? 'admin' : 'school'; view = 'login'; ticket = role = '';
  draw();
}
function draw() {
  clearInterval(timer);
  const school = kind === 'school';
  const admin = kind === 'admin';
  const guests = admin ? 0 : guestWorks().length;
  const visitorData=admin?'':[guests?guests+' 部访客作品及材料':'',guestForm()?'未完成的报名草稿':''].filter(Boolean).join('和');
  const creating = view !== 'login';
  const setting = view === 'settings';
  const heading = admin ? '管理员登录' : setting ? '设置校内账号' : creating ? '首次注册' : '登录';
  let fields, label;
  if (admin) {
    fields = input({name:'account',label:'管理员账号',value:'admin',required:true,max:60,extra:'autocomplete="username"'}) +
      pass(false)+'<p class="account-explain">首次登录请查看本机后端控制台的临时密码。</p>';
    label='登录管理后台';
  } else if (!creating) {
    fields = input({ name:'account', label:school ? '校内姓名' : '邮箱', type:school ? 'text' : 'email',
      required:true, max:school ? 80 : 254, placeholder:school ? '请输入本人姓名' : '请输入注册邮箱',
      extra:'autocomplete="' + (state.isDemo ? 'off' : 'username') + '"' }) + pass(false);
    label = '登录';
  } else if (setting) {
    fields = `<p class="account-explain checked">${icon('success',17)} ${esc(role)}身份验证通过。请设置登录密码。</p>${email()}${phone()}${pass(true)}`;
    label = '完成注册并登录';
  } else if (school) {
    fields = `<p class="account-explain">填写你本人和另外三位校内学生或教职工的姓名。四人不能重复，仅在首次注册时核验。</p>
      ${input({ name:'name', label:'本人姓名', placeholder:state.isDemo ? '使用虚构姓名，例如小影' : '与校内名单一致', required:true, max:80, extra:'autocomplete="off"' })}
      <fieldset class="witnesses"><legend>另外三位校内成员 <b>*</b></legend>
        ${[1,2,3].map(n => `<input required name="other${n}" aria-label="第${n}位校内成员姓名" maxlength="80" placeholder="姓名 ${n}" autocomplete="off">`).join('')}
      </fieldset>`;
    label = '验证校内身份';
  } else {
    fields = `${email(true)}
      <div class="otp-row">${input({ name:'code', label:'邮箱验证码', required:true, placeholder:'6 位数字', max:6, extra:'inputmode="numeric" pattern="[0-9]{6}" autocomplete="one-time-code"' })}
        <button type="button" class="btn secondary" data-auth="code">获取验证码</button></div>
      <p id="otp-hint" class="account-explain">${state.isDemo ? '模拟验证码将在本页显示，请勿使用真实邮箱。' : '暂未接入邮件服务，验证码显示在本机后端控制台。'}</p>
      <div class="two-fields">${input({ name:'username', label:'用户名（选填）', max:48, placeholder:'你的昵称', extra:'autocomplete="off"' })}${phone()}</div>${pass(true)}`;
    label = '注册并登录';
  }
  showDialog(`<div class="modal-content auth-modal">
    <p class="eyebrow">The Next Frame</p><h2 id="dialog-title">${heading}</h2>
    ${state.isDemo ? '<div class="demo-warning">当前无后端。体验账号和访客材料保存在此浏览器，请使用虚构信息与临时密码。</div>' : ''}
    ${!setting && !admin ? `<div class="segmented" aria-label="身份类型">
      <button type="button" data-auth="school" aria-pressed="${school}">${schoolLabel}</button>
      <button type="button" data-auth="external" aria-pressed="${!school}">校外用户</button></div>` : ''}
    <form id="account-form" class="stack-form" ${state.isDemo ? 'autocomplete="off"' : ''}>
      ${fields}
      ${visitorData && (!creating||setting||!school) ? `<label class="choice-line visitor-option"><input type="checkbox" name="transferGuest" ${state.user?.kind==='guest' || !state.isDemo?'checked':''}><span>${state.isDemo?'将'+visitorData+'转入此体验账号':'登录后核对'+visitorData+'，确认后转入'}</span></label>` : ''}
      ${school && creating && !state.schoolReady ? '<p class="demo-warning">校内名单尚未载入，请联系组委会。</p>' : ''}
      <button type="submit" class="btn primary full" ${school && creating && !state.schoolReady ? 'disabled' : ''}>${label} ${icon('right',16)}</button>
    </form>
    ${!creating && state.isDemo && state.user?.kind!=='guest' ? `<button class="btn secondary full guest-login" data-auth="guest" type="button">${icon('user',17)}访客登录</button><p class="guest-help">无需注册，可保存进度、模拟投稿，之后可登录账号转移。</p>`:''}
    <p class="account-switch">${admin?'':creating ? '已有账号？' : '第一次使用？'}<button class="text-link" type="button" data-auth="${admin?'school':creating ? 'login' : 'register'}">${admin?'返回普通登录':creating ? '使用密码登录' : '首次注册'}</button>
    ${!admin && !creating && !state.isDemo ? '<button class="text-link admin-login" type="button" data-auth="admin">管理员登录</button>':''}</p>
  </div>`, 'account-dialog');
  const dialog = getDialog();
  const form = $('#account-form');
  $$('[data-auth]', dialog).forEach(el => el.addEventListener('click', () => {
    if (form.dataset.saving) return;
    const action = el.dataset.auth;
    if (action==='guest') {
      form.dataset.saving='yes';
      auth('guest',{}).then(()=>{
        closeDialog(); after?.();
        notify('已进入访客主页，资料仅保存在本浏览器。','good',true);
      }).catch(error=>{delete form.dataset.saving;authError(error);});
      return;
    }
    if (action === 'code') return getCode(form, el);
    if (['login','register'].includes(action)) view = action;
    else kind = action;
    draw();
  }));
  form.addEventListener('submit', async event => {
    event.preventDefault();
    if (form.dataset.saving) return;
    form.dataset.saving = 'yes';
    const control = $('button[type=submit]', form);
    working(control);
    try {
      const data = formData(form);
      if (creating && school && !setting) {
        const result = await auth('school', { name:data.name, others:[data.other1,data.other2,data.other3] });
        if (!form.isConnected) return;
        ticket = result.ticket;
        role = result.role;
        view = 'settings';
        draw();
        if (state.isDemo) notify('已完成姓名格式检查。','good',true);
        return;
      }
      const review=!state.isDemo && !!data.transferGuest;
      if(!state.isDemo) delete data.transferGuest;
      const result=await auth(creating ? 'register' : 'login', { ...data, kind, ticket });
      closeDialog();
      after?.(review);
      notify((creating ? '注册成功，已登录。' : '已登录。') + (result.transferred?' 已转移 '+result.transferred+' 部访客作品。':result.formTransferred?' 已转入报名草稿。':''),'good',state.isDemo);
    } catch (error) {
      authError(error);
    } finally {
      delete form.dataset.saving;
      working(control,false);
    }
  });
  if (!school && creating) tick($('[data-auth="code"]',dialog));
}
function tick(el) {
  clearInterval(timer);
  const update = () => {
    const seconds = Math.ceil((countdownUntil - Date.now()) / 1000);
    if (!el.isConnected || seconds <= 0) {
      clearInterval(timer);
      el.disabled = false;
      el.textContent = '获取验证码';
      return;
    }
    el.disabled = true;
    el.textContent = seconds + ' 秒后重试';
  };
  timer = setInterval(update,1000);
  update();
}
async function getCode(form, el) {
  if (!form.elements.email.reportValidity()) return;
  working(el);
  try {
    const data = await auth('code', { email:form.elements.email.value });
    if (!form.isConnected) return;
    const message = state.isDemo ? '模拟验证码为 ' + data.code + '，10 分钟内有效。' : '验证码已生成，请在本机后端控制台查看，10 分钟内有效。';
    $('#otp-hint').textContent = message;
    $('#otp-hint').classList.add('checked');
    notify(message,'good',state.isDemo);
    countdownUntil = Date.now() + (state.isDemo ? 5000 : 60000);
    form.elements.code.focus();
  } catch (error) {
    authError(error);
  } finally { working(el,false); tick(el); }
}
