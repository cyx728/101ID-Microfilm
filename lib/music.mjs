import { $, getDialog, notify } from './ui.mjs';

// This player stays outside #main, so changing stages never restarts the score.
const audio = $('#score');
let enabled = true;
let needsGesture = false;
let attempt = 0;
let programmaticPause = false;
audio.volume = .42;

export function syncMusicButton() {
  const button = $('[data-action="music"]');
  if (!button) return;
  const on = enabled && !needsGesture;
  const caption = (on ? '暂停' : '播放') + '背景音乐《光落幕起》';
  button.title = caption;
  button.setAttribute('aria-label', caption);
  button.setAttribute('aria-pressed', String(on));
  button.classList.toggle('playing', on && !audio.paused);
}

function interrupted() {
  return document.hidden || getDialog().matches('[open].trailer-dialog');
}

function playFailed() {
  if (!enabled) return;
  enabled = false;
  needsGesture = false;
  syncMusicButton();
  notify('暂时无法播放《光落幕起》，请再次点击音符重试。', 'info');
}

export function suspendMusic() {
  attempt++;
  if (!audio.paused) {
    programmaticPause = true;
    audio.pause();
  }
  syncMusicButton();
}

function updatePlayback() {
  if (!enabled || interrupted()) return suspendMusic();
  if (!audio.paused) return;
  const current = ++attempt;
  if (audio.error) audio.load();
  needsGesture = false;
  audio.play().catch(error => {
    if (current !== attempt || !enabled || interrupted()) return;
    if (error.name === 'NotAllowedError') {
      // A browser may require a real interaction before allowing audible playback.
      needsGesture = true;
      syncMusicButton();
    } else if (error.name !== 'AbortError') playFailed();
  });
  syncMusicButton();
}

export function toggleMusic() {
  enabled = !enabled || needsGesture;
  needsGesture = false;
  updatePlayback();
}

function onGesture(event) {
  if (!needsGesture || !enabled || interrupted() || !event.isTrusted) return;
  if (event.target.closest('[data-action="music"],[data-action="trailer"]')) return;
  if (event.type === 'keydown' && (event.repeat || event.ctrlKey || event.metaKey || event.altKey || event.key === 'Escape')) return;
  updatePlayback();
}
document.addEventListener('click', onGesture, true);
document.addEventListener('keydown', onGesture, true);
audio.addEventListener('playing', syncMusicButton);
audio.addEventListener('pause', () => {
  if (!programmaticPause && audio.paused && !interrupted()) enabled = false;
  programmaticPause = false;
  syncMusicButton();
});
audio.addEventListener('error', playFailed);
getDialog().addEventListener('close', updatePlayback);
document.addEventListener('visibilitychange', updatePlayback);
window.addEventListener('pageshow', event => { if (event.persisted) updatePlayback(); });
updatePlayback();
