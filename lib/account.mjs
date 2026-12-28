import { state, auth, RequestError, hasGuestData } from './data.mjs';
import { connectionLost, aboutMode } from './shell.mjs';
import { $, $$, esc, icon, button, input, showDialog, closeDialog, getDialog, notify, formData, working } from './ui.mjs';

export function openAccount(onSuccess, requested='school') {
  if (!state.available) return showDialog(aboutMode());
  if (state.cloud) return showDialog(`<div class="modal-content ms-login">
    <p class="eyebrow">School account</p>
    <h2 id="dialog-title">校内登录</h2>
    <p>请选择北京一零一中的工作或学校账号。网站将核对你的成员身份，并在学校 OneDrive 的应用文件夹中保存个人作品与进度。</p>
    <p>首次投递时会单独说明共享和发信范围。浏览赛程、查看要求和下载公开资源无需登录。</p>
    <div class="actions"><button type="button" class="btn primary ms-login-button" data-action="ms-login"><span aria-hidden="true"></span>使用 Microsoft 登录</button>
    ${button('继续浏览','close','','secondary')}</div>
    <details class="ms-resubmit"><summary>无法使用学校 OneDrive？</summary>
      <p>仅验证学校身份后，可在网页填写报名表、下载 PDF 并去校内 Microsoft Forms 补交。此模式不申请云盘或邮箱权限。</p>
      ${button('仅验证身份并填表','ms-paper-login','','secondary small')}</details></div>`);
  let ticket='', role='';
  function draw(view) {
    const admin=view==='admin', verify=view==='verify', setting=view==='settings';
    const title=admin?'管理员登录':verify?'验证校内身份':setting?'设置校内账号':'校内登录';
    const action=admin?'登录管理后台':verify?'验证身份':setting?'完成注册并登录':'登录';
    const account=admin
      ? input({name:'account',label:'管理员账号',value:'admin',required:true,max:60,extra:'autocomplete="username"'})
      : input({name:'account',label:'校内姓名',required:true,max:80,placeholder:'请输入本人姓名',extra:'autocomplete="username"'});
    const password=input({name:'password',label:'密码',type:'password',max:128,required:true,
      placeholder:setting?'至少 8 个字符':'输入密码',extra:'minlength="8" autocomplete="'+(setting?'new-password':'current-password')+'"'});
    const fields=verify
      ? `<p class="account-explain">仅限本校学生与教职工。请填写本人和另外三位校内成员的姓名，四人须各不相同。</p>
         ${input({name:'name',label:'本人姓名',placeholder:'与校内名单一致',required:true,max:80,extra:'autocomplete="off"'})}
         <fieldset class="witnesses"><legend>另外三位校内成员 <b>*</b></legend>
          ${[1,2,3].map(n=>`<input required name="other${n}" aria-label="第${n}位校内成员姓名" maxlength="80" placeholder="姓名 ${n}" autocomplete="off">`).join('')}
         </fieldset>`
      : setting
      ? `<p class="account-explain checked">${icon('success',17)} ${esc(role)}身份验证通过。请设置登录密码。</p>
         ${input({name:'email',label:'邮箱（选填）',type:'email',max:254,extra:'autocomplete="email"'})}
         ${input({name:'phone',label:'手机号（选填）',type:'tel',max:28,extra:'autocomplete="tel"'})}${password}`
      : (admin?'<p class="account-explain">第一次登录请使用本机控制台显示的临时密码。</p>':'<p class="account-explain">仅限北京一零一中学生和教职工。访客可直接浏览赛程与公开资料。</p>')+account+password;
    const blocked=!admin&&!state.schoolReady;
    showDialog(`<div class="modal-content auth-modal"><p class="eyebrow">The Next Frame</p><h2 id="dialog-title">${title}</h2>
      <form id="account-form" class="stack-form">
        ${fields}
        ${!admin&&!verify&&hasGuestData()?'<label class="choice-line visitor-option"><input type="checkbox" name="transferGuest"><span>登录后查看旧版访客草稿，确认后转入</span></label>':''}
        ${blocked?'<p class="demo-warning">校内名单尚未载入，请联系组委会。</p>':''}
        <button type="submit" class="btn primary full" ${blocked?'disabled':''}>${action} ${icon('right',16)}</button>
      </form>
      <p class="account-switch">${view==='login'?'第一次使用？<button type="button" class="text-link" data-auth="verify">首次注册</button><button type="button" class="text-link admin-login" data-auth="admin">管理员登录</button>':'<button type="button" class="text-link" data-auth="login">返回校内登录</button>'}</p>
    </div>`,'account-dialog');
    const form=$('#account-form');
    $$('[data-auth]',getDialog()).forEach(el=>el.addEventListener('click',()=>{
      if (!form.dataset.saving) { ticket=role=''; draw(el.dataset.auth); }
    }));
    form.addEventListener('submit',async event=>{
      event.preventDefault();
      if (form.dataset.saving||blocked) return;
      form.dataset.saving='yes';
      const control=$('button[type=submit]',form);
      working(control);
      try {
        const data=formData(form);
        if (verify) {
          const result=await auth('school',{name:data.name,others:[data.other1,data.other2,data.other3]});
          if (!form.isConnected) return;
          ticket=result.ticket; role=result.role;
          draw('settings');
          return;
        }
        const review=!!data.transferGuest;
        delete data.transferGuest;
        await auth(setting?'register':'login',{...data,kind:admin?'admin':'school',ticket});
        closeDialog();
        onSuccess?.(review);
        notify(setting?'注册成功，已登录。':'已登录。');
      } catch(error) {
        if (error instanceof RequestError && !error.status) connectionLost();
        notify(error.message,'error');
      } finally {
        delete form.dataset.saving;
        working(control,false);
      }
    });
  }
  draw(requested==='admin'?'admin':'login');
}
