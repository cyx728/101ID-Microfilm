import { $, button, esc, icon, link, notify } from './ui.mjs';
import { pageHeading } from './shell.mjs';
import { infoTip } from './info.mjs';
import { state, canParticipate, paperMode } from './data.mjs';
import { committeeContacts, contactGrades } from './school.mjs';
import {withInbox} from './mail-policy.mjs';
import { PUBLIC_URL, SCOPE } from './graph.mjs';

const connected = () => state.cloud && canParticipate() && state.studio && !state.studio.closed;

export function contactPage() {
  const intro = state.cloud
    ? button(paperMode() ? '连接 OneDrive' : '校内登录', paperMode() ? 'ms-login' : 'login', 'user')
    : link('前往电影节官网', PUBLIC_URL + '#/contact', 'primary', 'upRight');
  return pageHeading('联系我们', '北京一零一中国际部第二届微电影节组委会', 'contact-head') + `
    <div class="wrap page-body contact-page">
      <section aria-labelledby="contact-title">
        <h2 id="contact-title">组委会成员${infoTip('报名、投稿或回执有问题？请通过邮件或 Teams 联系组委会，写明片名和所处阶段。如有回执，请附上回执号。')}</h2>
        ${connected() ? '<div id="contact-list" aria-live="polite"></div>' : `
          <div class="panel contact-access">
            <img src="./assets/alpaca/envelope.webp" alt="">
            <div><h3>查看组委会成员</h3>
              <p>使用学校账号登录后，可查看成员姓名、年级和校内邮箱，或直接打开 Teams 聊天。</p>
              ${intro}
            </div>
          </div>`}
      </section>
    </div>`;
}

export function contactList(contacts) {
  return `<div class="panel contact-list"><table aria-labelledby="contact-title">
    <thead><tr><th scope="col">姓名</th><th scope="col">年级</th><th scope="col">校内邮箱</th><th scope="col">快捷联系</th></tr></thead>
    <tbody>${contacts.map(({mail,name,grade,inbox},index) => {
      const person='contact-name-'+index;
      const chat='https://teams.microsoft.com/l/chat/0/0?users='+encodeURIComponent(mail);
      return `<tr>
        <th scope="row"><span id="${person}" ${name?'translate="no"':''}>${name?esc(name):'未填写'}</span>
          ${inbox?'<small>组委会收件邮箱</small>':''}</th>
        <td class="contact-grade">${contactGrades[grade]||(inbox?'—':'未填写')}</td>
        <td><div class="contact-mail">
          <a href="mailto:${esc(mail)}" translate="no">${esc(mail)}</a>
          <button type="button" class="plain" data-action="contact-copy" title="复制邮箱" aria-label="复制邮箱" aria-describedby="${person}">${icon('copy',16)}</button>
        </div></td>
        <td><div class="contact-actions">
          <a class="btn small" href="${esc(chat)}" target="_blank" rel="noopener noreferrer" aria-describedby="${person}" title="打开 Teams 聊天">${icon('chat',16)} Teams ${icon('upRight',13)}</a>
          <button type="button" class="btn small" disabled title="微信暂未开放" aria-describedby="${person}">${icon('messages',17)} 微信（预留）</button>
        </div></td>
      </tr>`;
    }).join('')}</tbody></table></div>`;
}

export async function loadContacts() {
  const target = $('#contact-list');
  if (!target || !connected()) return;
  const studio = state.studio;
  target.textContent = '正在读取组委会成员…';
  let contacts = [], permission = false;
  try {
    contacts = await committeeContacts(studio.shared);
  } catch (error) {
    permission = error.status === 401 && error.code === SCOPE.share;
  }
  if (!target.isConnected || studio !== state.studio || !connected()) return;
  if (contacts.length) {
    target.innerHTML = contactList(withInbox(contacts));
    return;
  }
  target.innerHTML = contactList(withInbox([]))+`<div class="panel contact-help">${permission
    ? `<p>查看其他成员需连接学校 OneDrive。主邮箱可直接使用。</p>
       <button type="button" class="btn primary" data-action="ms-permit" data-scope="${SCOPE.share}">连接 OneDrive</button>`
    : `<p>暂时无法读取其他成员，仍可通过主邮箱联系组委会。</p>
       ${button('重新连接','contact-retry','','secondary')}`}</div>`;
}

export async function copyContact(el) {
  const mail = $('a', el.closest('.contact-mail')).textContent;
  try {
    await navigator.clipboard.writeText(mail);
    notify('邮箱已复制。');
  } catch {
    notify('请直接选中邮箱地址并复制。', 'info');
  }
}
