import { esc, icon } from './ui.mjs';

// aria-description follows the same language switch as the page, even when
// the explanation is closed. Never interpret its contents as HTML.
export function infoTip(text, id = '') {
  if (!text) return '';
  return `<button type="button" class="info-trigger"${id?' id="'+esc(id)+'"':''} aria-label="查看说明" aria-description="${esc(text)}">${icon('info',18)}</button>`;
}

let current, popup, timer, pinned;
export function closeInfo() {
  clearTimeout(timer);
  current?.removeAttribute('aria-describedby');
  popup?.remove();
  current = popup = null;
  pinned = false;
}

function place() {
  if (!current) return;
  const box = current.getBoundingClientRect();
  const width = document.documentElement.clientWidth, height = window.innerHeight;
  if (!box.width || box.bottom < 0 || box.top > height || !popup.isConnected) return closeInfo();
  const center = box.left + box.width / 2;
  const x = Math.max(12, Math.min(center - popup.offsetWidth / 2, width - popup.offsetWidth - 12));
  const above = box.top - 12, below = height - box.bottom - 12;
  const up = above > below;
  popup.firstElementChild.style.maxHeight = Math.max(40, (up ? above : below) - 18) + 'px';
  popup.classList.toggle('above', up);
  popup.style.setProperty('--pointer', Math.min(popup.offsetWidth - 18, Math.max(18,center - x)) + 'px');
  popup.style.left = Math.round(x) + 'px';
  popup.style.top = Math.round(up ? box.top - popup.offsetHeight : box.bottom) + 'px';
}
function show(trigger) {
  clearTimeout(timer);
  if (current === trigger) return;
  closeInfo();
  current = trigger;
  popup = document.createElement('div');
  popup.id = 'info-popup';
  popup.setAttribute('role','tooltip');
  popup.setAttribute('translate','no');
  const copy = document.createElement('div');
  copy.textContent = trigger.getAttribute('aria-description');
  popup.append(copy);
  // Render outside clipped headers and within the active modal, if any.
  (trigger.closest('dialog') || document.body).append(popup);
  trigger.setAttribute('aria-describedby',popup.id);
  place();
}
export function setupInfo() {
  const trigger = event => event.target.closest('.info-trigger');
  document.addEventListener('pointerover', event => {
    if (event.pointerType === 'touch') return;
    const target = trigger(event);
    if (target) show(target);
    else if (popup?.contains(event.target)) clearTimeout(timer);
  });
  document.addEventListener('pointerout', event => {
    if (!current || pinned || event.pointerType === 'touch') return;
    if (current.contains(event.target) || popup.contains(event.target)) {
      clearTimeout(timer);
      timer = setTimeout(closeInfo, 160);
    }
  });
  document.addEventListener('focusin', event => {
    const target = trigger(event);
    if (target?.matches(':focus-visible')) show(target);
    else if (current && target !== current && !popup.contains(event.target)) closeInfo();
  });
  document.addEventListener('focusout', event => {
    if (event.target === current && !popup.contains(event.relatedTarget)) closeInfo();
  });
  document.addEventListener('click', event => {
    const target = trigger(event);
    if (!target) {
      if (!popup?.contains(event.target)) closeInfo();
    } else if (current === target && pinned) closeInfo();
    else {
      show(target);
      pinned = true;
    }
  });
  document.addEventListener('keydown', event => {
    if (current && event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      closeInfo();
    }
  }, true);
  window.addEventListener('resize', place);
  window.addEventListener('scroll', place, { capture:true, passive:true });
  window.addEventListener('blur', closeInfo);
  document.addEventListener('close', closeInfo, true);
}
