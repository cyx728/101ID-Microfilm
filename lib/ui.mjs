const paths = {
  chat: '<path d="M8 19H6a3 3 0 0 1-3-3V6a3 3 0 0 1 3-3h12a3 3 0 0 1 3 3v10a3 3 0 0 1-3 3h-5l-5 3zM7 9h10M7 13h6"/>',
  messages: '<path d="M8 15.5a7 7 0 0 1-1.7-.5L3 16l1-3a5.6 5.6 0 0 1-2-4c0-3.4 3.5-6 7.7-6 3.5 0 6.5 1.8 7.4 4.2"/><path d="M22 14.6a5 5 0 0 1-1.7 3.6l.8 2.8-3.1-1a8 8 0 0 1-2.6.4c-3.7 0-6.6-2.6-6.6-5.8s2.9-5.7 6.6-5.7S22 11.4 22 14.6zM13 14h.2m4-.1h.2M7 8h.2m4 0h.2"/>',
  mail: '<rect x="2.5" y="4.5" width="19" height="15" rx="3"/><path d="m3.5 6 8.5 7 8.5-7"/>',
  copy: '<rect x="8" y="8" width="13" height="13" rx="2.5"/><path d="M15 5.5A2.5 2.5 0 0 0 12.5 3h-7A2.5 2.5 0 0 0 3 5.5v7A2.5 2.5 0 0 0 5.5 15"/>',
  expand: '<path d="M9 4H4v5m11-5h5v5M4 15v5h5m11-5v5h-5"/>',
  right: '<path d="M4 12h16m-7-7 7 7-7 7"/>',
  left: '<path d="M20 12H4m7 7-7-7 7-7"/>',
  upRight: '<path d="M5 19 19 5M6 5h13v13"/>',
  next: '<path d="m9 5 7 7-7 7"/>',
  prev: '<path d="m15 5-7 7 7 7"/>',
  down: '<path d="m5 9 7 7 7-7"/>',
  close: '<path d="M5 5l14 14M5 19 19 5"/>',
  menu: '<path d="M3 7h18M3 17h18"/>',
  sun: '<circle cx="12" cy="12" r="4.5"/><path d="M12 1.5V4m0 16v2.5M1.5 12H4m16 0h2.5M4.6 4.6l1.8 1.8m11.2 11.2 1.8 1.8M4.6 19.4l1.8-1.8M17.6 6.4l1.8-1.8"/>',
  system: '<rect x="2" y="4" width="20" height="13.5" rx="2.4"/><path d="M8 21h8m-4-3.5V21"/>',
  moon: '<path d="M20.8 14.1A9.1 9.1 0 1 1 9.9 3.2a8.1 8.1 0 0 0 10.9 10.9Z"/>',
  music: '<path d="M9 17.5V6l11-2.5v12M9 9l11-2.5"/><ellipse cx="6" cy="18" rx="3" ry="2.5"/><ellipse cx="17" cy="15.5" rx="3" ry="2.5"/>',
  equalizer: '<path d="M3 9v6"/><path d="M7.5 5v14"/><path d="M12 8v8"/><path d="M16.5 3v18"/><path d="M21 9v6"/>',
  play: '<path fill="currentColor" stroke="none" d="M6.5 4.8c0-1.1 1.1-1.7 2-1.1l11.2 7.2c.9.6.9 1.6 0 2.2L8.5 20.3c-.9.6-2 0-2-1.1Z"/>',
  calendar: '<rect x="3" y="5" width="18" height="16" rx="3"/><path d="M7.5 3v4m9-4v4M3 10h18"/>',
  user: '<circle cx="12" cy="7.5" r="4"/><path d="M4.5 20c0-4 3.3-6.3 7.5-6.3s7.5 2.3 7.5 6.3"/>',
  users: '<circle cx="9" cy="7" r="3.8"/><path d="M2 20v-1.5c0-3 2.5-5 7-5s7 2 7 5V20M16 3.3a4 4 0 0 1 0 7.4M18 14c2.8.8 4 2.2 4 5v1"/>',
  check: '<path d="m4 12 5 5L20 6"/>',
  success: '<circle cx="12" cy="12" r="9.3"/><path d="m7.7 12.2 2.8 2.8 5.8-6"/>',
  info: '<circle cx="12" cy="12" r="9.4"/><path d="M12 11v5m0-9v.5"/>',
  offline: '<path d="m3 3 18 18M5.2 9A6 6 0 0 0 7 20h9m4-1.5A5 5 0 0 0 18 10 7 7 0 0 0 9 4"/>',
  file: '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8ZM14 2v6h6M8 13h8m-8 4h6"/>',
  download: '<path d="M12 3v12m-5-5 5 5 5-5M3 16v3a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-3"/>',
  upload: '<path d="M12 15V3m-5 5 5-5 5 5M3 16v3a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-3"/>',
  film: '<rect x="3" y="3" width="18" height="18" rx="2"/><path d="M7 3v18M17 3v18M3 8h4m-4 8h4m10-8h4m-4 8h4M7 12h10"/>',
  camera: '<rect x="2" y="6" width="14" height="12" rx="2"/><path d="M16 10l6-3v10l-6-3"/>',
  clock: '<circle cx="12" cy="12" r="9.5"/><path d="M12 6v6l4 2"/>',
  plus: '<path d="M4 12h16M12 4v16"/>',
  edit: '<path d="m15 5 4 4m-3-5 1.6-1.4a2 2 0 0 1 2.8 0l1 1a2 2 0 0 1 0 2.8L8 19.8 3 21l1.2-5L16 4Z"/>',
  logout: '<path d="M10 3H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h5M9 12h12m-5-5 5 5-5 5"/>',
  eye: '<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7Z"/><circle cx="12" cy="12" r="3"/>',
  hide: '<path d="M3 3l18 18M7 6.5A17 17 0 0 0 2 12s3.5 7 10 7c2 0 3.5-.5 5-1.5M10 5.2 12 5c6.5 0 10 7 10 7s-.7 1.5-2.3 3.2M10 10a3 3 0 0 0 4 4"/>',
  award: '<path d="M6 3h12v6a6 6 0 0 1-12 0ZM6 5H2v1q0 5 5 5M18 5h4v1q0 5-5 5m-5 4v5m-5 1h10"/>',
  folder: '<path d="M2 6a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2Z"/>'
};
export function icon(name, size = 20) {
  return `<svg aria-hidden="true" class="icon i-${name}" width="${size}" height="${size}" viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round" fill="none">${paths[name] || ''}</svg>`;
}
const entities = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
export const esc = value => String(value ?? '').replace(/[&<>"']/g, c => entities[c]);
export const $ = (selector, root = document) => root.querySelector(selector);
export const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];
export const fmtSize = bytes => {
  if (bytes < 1024) return bytes + ' B';
  const index = bytes < 1024 ** 2 ? 1 : bytes < 1024 ** 3 ? 2 : 3;
  return +(bytes / 1024 ** index).toFixed(1) + ' ' + ['B', 'KB', 'MB', 'GB'][index];
};
export const fmtTime = iso => new Intl.DateTimeFormat('zh-CN', {
  year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit',
  hour12: false, timeZone: 'Asia/Shanghai'
}).format(new Date(iso)).replaceAll('/', '.');
export const button = (label, action, ico = '', cls = 'primary') =>
  `<button type="button" class="btn ${cls}" data-action="${action}">${ico ? icon(ico, 17) : ''}${label}</button>`;
export const link = (label, path, cls = 'primary', arrow = 'right') =>
  `<a href="${esc(path)}" class="btn ${cls}">${label}${arrow ? icon(arrow, 17) : ''}</a>`;
export const getDialog = () => $('#modal');
export function showDialog(content, type = '') {
  const dialog = getDialog();
  dialog.className = type;
  dialog.innerHTML = `<button type="button" class="round modal-close" data-action="close" aria-label="关闭">${icon('close')}</button>${content}`;
  if (!dialog.open) dialog.showModal();
  dialog.scrollTop = 0;
  const focusTarget = $('[autofocus]', dialog) || $('input,select,textarea', dialog);
  if (focusTarget) focusTarget.focus({ preventScroll: true });
}
export function closeDialog() {
  const dialog = getDialog();
  if (dialog.open) dialog.close();
  dialog.replaceChildren();
}
let notification;
export function notify(text, type = 'good') {
  clearTimeout(notification);
  const messages = $('#messages');
  const modal = getDialog();
  // Native dialogs are in the top layer, so their messages must be inside the dialog.
  let target = messages;
  messages.replaceChildren();
  if (modal.open) {
    target = $('.dialog-feedback', modal);
    if (!target) {
      target = document.createElement('div');
      target.className = 'dialog-feedback';
      target.setAttribute('role', 'status');
      modal.append(target);
    }
  }
  const mode = type;
  target.innerHTML = `<div class="toast ${mode}">${icon(type === 'good' ? 'success' : 'info', 21)}<div>${esc(text)}</div><button type="button" class="plain" data-action="dismiss" aria-label="收起提示">${icon('close', 16)}</button></div>`;
  notification = setTimeout(() => target.replaceChildren(), type === 'error' ? 6700 : 4300);
}
export const formData = form => Object.fromEntries(new FormData(form));
export function downloadBlob(blob, filename) {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.append(anchor);
  anchor.click();
  anchor.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}
export function working(control, yes = true) {
  if (!control) return;
  control.disabled = yes;
  control.classList.toggle('busy', yes);
  control.setAttribute('aria-busy', String(yes));
}
export function option(value, label, selected) {
  return `<option value="${esc(value)}"${value === selected ? ' selected' : ''}>${esc(label)}</option>`;
}
export function input({ name, label, value = '', type = 'text', required = false, extra = '', hint = '', max = 100, placeholder = '' }) {
  const safe = esc(name);
  return `<label class="field"> <span>${esc(label)}${required ? '<b aria-hidden="true"> *</b>' : ''}</span>
    <span class="control"><input name="${safe}" type="${type}" value="${esc(value)}" maxlength="${max}" placeholder="${esc(placeholder)}" ${required ? 'required' : ''} ${extra}>
    ${type === 'password' ? '<button type="button" class="plain show-password" data-action="password" aria-label="显示密码">' + icon('eye', 19) + '</button>' : ''}</span>
    ${hint ? '<small>' + esc(hint) + '</small>' : ''}</label>`;
}
