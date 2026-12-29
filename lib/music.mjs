import { $, getDialog, notify } from './ui.mjs';

// Only the tab holding this lock drives the audio element. Other tabs control
// the same performance and can take over when the playing document closes.
const audio = $('#score');
const group = '101id-next-frame-score-v2';
const tab = crypto.randomUUID?.() || String(Math.random());
const trailers = new Set();
let channel, pending, release;
const preference = '101id-next-frame-autoplay';
let mode = 'starting',autoStart=true;
// A deliberate pause applies to the next visit. A browser policy block,
// a trailer, a lost Web Lock and a page going away never change this choice.
try { if(localStorage.getItem(preference)==='off'){mode='paused';autoStart=false} } catch {}
function remember(enabled) {
  autoStart=enabled;
  for(const option of document.querySelectorAll('[data-autoplay]'))option.checked=enabled;
  try { localStorage.setItem(preference, enabled?'on':'off'); } catch {}
}
let lastPosition = 0, measuredAt = 0, duration = 0;
let attempt = 0;
audio.volume = .42;

export const musicPreference=()=>autoStart;
document.addEventListener('change',event=>{
  if(event.target.matches?.('[data-autoplay]'))command(event.target.checked);
});
const wantsMusic = () => mode !== 'paused' && mode !== 'failed';
const post = (type, data = {}) => channel?.postMessage({ type, tab, ...data });
export function syncMusicButton() {
  const button = $('[data-action="music"]');
  if (!button) return;
  const on = wantsMusic() && mode !== 'blocked';
  const caption = (on ? '暂停' : '播放') + '背景音乐《光落幕起》';
  button.title = caption;
  button.setAttribute('aria-label', caption);
  button.setAttribute('aria-pressed', String(on));
  button.classList.toggle('playing', mode === 'playing');
}

// Give the system media controls back to the video during the trailer.
function mediaControls(active) {
  const media = navigator.mediaSession;
  if (!media) return;
  try {
    media.metadata = active ? new MediaMetadata({
      title:'光落幕起', artist:'北京一零一中国际部第二届微电影节', album:'下一帧',
      artwork:[{ src:new URL('./assets/lotus.webp', location.href).href, sizes:'384x384', type:'image/webp' }]
    }) : null;
    media.playbackState = active ? mode === 'playing' ? 'playing' : 'paused' : 'none';
    for (const key of ['play','pause','stop']) {
      media.setActionHandler(key, active ? () => command(key === 'play') : null);
    }
  } catch { /* Optional actions vary by browser and operating system. */ }
}

function publish() {
  if (!release) return;
  lastPosition = audio.currentTime;
  measuredAt = Date.now();
  duration = audio.duration || duration;
  post('state', { mode, lastPosition, measuredAt, duration });
}

function update(modeName) {
  mode = modeName;
  syncMusicButton();
  mediaControls(mode === 'playing' || mode === 'paused');
  publish();
}

function relinquish() {
  attempt++;
  release?.();
  release = null;
  audio.autoplay = false;
  audio.pause();
  mediaControls(false);
}

function failed(error) {
  if (!release || !wantsMusic() || trailers.size) return;
  if (error?.name === 'NotAllowedError') {
    update('blocked');
    // The first interaction might happen in another tab. Let it start there.
    if (channel) relinquish();
  } else {
    update('failed');
    notify('暂时无法播放《光落幕起》，请再次点击音符重试。', 'info');
  }
}

function play() {
  if (!release) return;
  const id = ++attempt;
  if (!wantsMusic() || trailers.size) {
    audio.autoplay = false;
    audio.pause();
    update(wantsMusic() ? 'trailer' : 'paused');
    return;
  }
  if (!audio.paused) {
    if (mode!=='playing' && audio.readyState>=3) update('playing');
    return;
  }
  if (audio.error) audio.load();
  update('starting');
  audio.autoplay = true;
  audio.play().catch(error => { if (id === attempt) failed(error); });
}

function takeOver(unlock) {
  release = unlock;
  // Estimate elapsed audio time from the last announcement, never from a
  // background timer. The actual media clock keeps running in hidden tabs.
  const elapsed = mode === 'playing' ? Math.max(0, Date.now() - measuredAt) / 1000 : 0;
  if (duration) audio.currentTime = (lastPosition + elapsed) % duration;
  play();
}

function queue() {
  if (pending || release) return;
  if (!channel) return takeOver(() => {});
  const request = pending = new AbortController();
  navigator.locks.request(group, { signal: request.signal }, () => {
    if (pending !== request) return;
    pending = null;
    return new Promise(takeOver);
  }).catch(() => {
    if (pending !== request) return;
    pending = null;
    channel?.close();
    channel = null;
    queue();
  });
}

function command(enabled,explicit=true) {
  if(explicit)remember(enabled);
  if (release) {
    if (enabled && !audio.paused && mode === 'playing') return;
    mode = enabled ? 'starting' : 'paused';
    play();
  } else if (mode === 'blocked' && enabled) queue();
  else if (!channel) { mode=enabled?'starting':'paused';queue(); }
  else post('control', { enabled });
}
export function toggleMusic() {
  command(!wantsMusic() || mode === 'blocked');
}

function trailer(id, active) {
  const hadTrailer = trailers.size > 0;
  if (active) trailers.add(id);
  else trailers.delete(id);
  if (hadTrailer === (trailers.size > 0)) return;
  if (release) play();
  else if (!trailers.size && mode === 'blocked' && id === tab) queue();
}
export function suspendMusic() {
  trailer(tab, true);
  post('trailer', { active:true });
}
getDialog().addEventListener('close', () => {
  if (!trailers.has(tab) || getDialog().matches('[open].trailer-dialog')) return;
  trailer(tab, false);
  post('trailer', { active:false });
});

function receive({ data }) {
  if (!data || data.tab === tab) return;
  if (data.type === 'hello') {
    publish();
    if (trailers.has(tab)) post('trailer', { active:true });
  } else if (data.type === 'state' && !release) {
    ({ mode, lastPosition, measuredAt, duration } = data);
    syncMusicButton();
    if (mode === 'playing' || mode === 'paused') queue();
  } else if (data.type === 'control' && release) command(data.enabled);
  else if (data.type === 'trailer') trailer(data.tab, data.active);
}

function connect() {
  try {
    if (navigator.locks && window.BroadcastChannel) {
      channel = new BroadcastChannel(group);
      channel.onmessage = receive;
      post('hello');
    }
  } catch { channel = null; }
  if (getDialog().matches('[open].trailer-dialog')) suspendMusic();
  queue();
}

function onGesture(event) {
  if (mode !== 'blocked' || trailers.size || !event.isTrusted) return;
  if (event.target.closest?.('[data-action="music"],[data-action="trailer"]')) return;
  if (event.type === 'keydown' && (event.repeat || event.ctrlKey || event.metaKey || event.altKey || event.key === 'Escape')) return;
  command(true,false);
}
for (const type of ['pointerdown','touchend','click','keydown']) {
  document.addEventListener(type, onGesture, { capture:true, passive:true });
}
audio.addEventListener('playing', () => {
  if (!release || !wantsMusic() || trailers.size) return audio.pause();
  update('playing');
});
audio.addEventListener('pause', () => {
  if (release && audio.paused && mode === 'playing' && !trailers.size) update('paused');
});
audio.addEventListener('error', failed);
audio.addEventListener('seeked', publish);
audio.addEventListener('timeupdate', () => { if (Date.now() - measuredAt > 5000) publish(); });

// Hiding or minimizing a tab is not a navigation. Only release on a real exit.
window.addEventListener('pagehide', () => {
  if (trailers.has(tab)) post('trailer', { active:false });
  trailers.clear();
  publish();
  pending?.abort();
  pending = null;
  relinquish();
  channel?.close();
  channel = null;
});
window.addEventListener('pageshow',event=>{
  if(!event.persisted)return;
  try{autoStart=localStorage.getItem(preference)!=='off'}catch{}
  mode=autoStart?'starting':'paused';
  for(const option of document.querySelectorAll('[data-autoplay]'))option.checked=autoStart;
  connect();
});
window.addEventListener('storage',event=>{
  if(event.key!==preference||!['on','off'].includes(event.newValue))return;
  const enabled=event.newValue==='on';
  autoStart=enabled;
  for(const option of document.querySelectorAll('[data-autoplay]'))option.checked=enabled;
  if(release)command(enabled,false);
  else if(!enabled){mode='paused';syncMusicButton()}
});
connect();
