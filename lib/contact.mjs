import { $, button, esc, icon, link, notify } from './ui.mjs';
import { pageHeading } from './shell.mjs';
import { state, canParticipate, paperMode } from './data.mjs';
import { committeeEmails } from './school.mjs';
import { PUBLIC_URL, SCOPE } from './graph.mjs';

const connected = () => state.cloud && canParticipate() && state.studio && !state.studio.closed;

export function contactPage() {
  const intro = state.cloud
    ? button(paperMode() ? '连接 OneDrive' : '校内登录', paperMode() ? 'ms-login' : 'login', 'user')
    : link('前往电影节官网', PUBLIC_URL + '#/contact', 'primary', 'upRight');
  return pageHeading('联系我们', '北京一零一中国际部第二届微电影节组委会', 'contact-head') + `
    <div class="wrap page-body contact-page">
      <section aria-labelledby="contact-title">
        <h2 id="contact-title">组委会成员</h2>
        <p class="contact-intro">报名、投稿或回执有问题？请在邮件中写明片名和所处阶段。如有回执，请附上回执号。</p>
        ${connected() ? '<div id="contact-list" aria-live="polite"></div>' : `
          <div class="panel contact-access">
            <img src="./assets/alpaca/envelope.webp" alt="">
            <div><h3>查看组委会邮箱</h3>
              <p>请在电影节官网使用学校账号登录，查看各位成员的校内邮箱。</p>
              ${intro}
            </div>
          </div>`}
      </section>
    </div>`;
}

export function contactList(emails) {
  return `<ul class="panel contact-list">${emails.map((mail,index) => `
    <li>
      ${index===0 ? '<strong>组委会收件邮箱</strong>' : ''}
      <a href="mailto:${esc(mail)}" translate="no">${icon('mail',20)}<span>${esc(mail)}</span></a>
      <button type="button" class="plain" data-action="contact-copy" title="复制邮箱" aria-label="复制邮箱" aria-description="${esc(mail)}">${icon('copy',17)}</button>
    </li>`).join('')}</ul>`;
}

export async function loadContacts() {
  const target = $('#contact-list');
  if (!target || !connected()) return;
  const studio = state.studio;
  target.textContent = '正在读取组委会邮箱…';
  let emails = [], permission = false;
  try {
    emails = await committeeEmails(studio.shared);
  } catch (error) {
    permission = error.status === 401 && error.code === SCOPE.share;
  }
  if (!target.isConnected || studio !== state.studio || !connected()) return;
  if (emails.length) {
    target.innerHTML = contactList(emails);
    return;
  }
  target.innerHTML = `<div class="panel contact-help">${permission
    ? `<p>查看邮箱需要学校 OneDrive 的文件读写权限。本页只读取组委会的联系信息。</p>
       <button type="button" class="btn primary" data-action="ms-permit" data-scope="${SCOPE.share}">连接 OneDrive</button>`
    : `<p>暂时无法读取邮箱，请稍后重试，或通过校内通知中的邮箱联系组委会。</p>
       ${button('重新连接','contact-retry','','secondary')}`}</div>`;
}

export async function copyContact(el) {
  const mail = $('a span', el.closest('li')).textContent;
  try {
    await navigator.clipboard.writeText(mail);
    notify('邮箱已复制。');
  } catch {
    notify('请直接选中邮箱地址并复制。', 'info');
  }
}
