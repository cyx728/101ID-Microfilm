import { $, $$, icon, getDialog, showDialog } from './ui.mjs';

// The first item is the default every time the viewer opens.
export const TRAILERS = [
  { key:'trailer', title:'本届宣传片', duration:'00:18' },
  { key:'first-teaser', title:'首届预热片', duration:'03:10' },
  { key:'first-closing', title:'首届闭幕式混剪', duration:'03:27' }
];

// A file: page needs same-origin blob URLs for its bundled text tracks.
const localTracks = new Map();
export function setLocalTrailerTracks(read) {
  for (const {key} of TRAILERS) {
    for (const name of [key, key + '-en']) {
      const blob = new Blob([read(name)], {type:'text/vtt'});
      localTracks.set(name, URL.createObjectURL(blob));
    }
  }
}

export function screeningMarkup() {
  return `<h2 class="sr-only" id="dialog-title">电影节宣传片</h2>
    <div class="trailer-screen">
      <video controls playsinline preload="metadata" id="festival-player"></video>
      <div class="trailer-error" role="alert" hidden>
        <span>影片加载失败</span><button type="button">重新加载</button>
        <a target="_blank" rel="noopener">单独打开影片</a>
      </div>
    </div>
    <div class="trailer-list" role="group" aria-label="选择影片">
      ${TRAILERS.map(({key,title,duration},i)=>`<button class="trailer-choice" type="button"
          aria-controls="festival-player" aria-pressed="${i === 0}">
        <span class="trailer-still"><img src="./assets/${key}.webp" alt="" width="128" height="72"></span>
        <span class="trailer-title">${title}</span>
        <span class="trailer-time">${icon('play',13)}${duration}</span>
      </button>`).join('')}
    </div>`;
}

export function openScreening() {
  showDialog(screeningMarkup(), 'trailer-dialog');
  const dialog = getDialog();
  const video = $('video', dialog);
  const error = $('.trailer-error', dialog);
  const choices = $$('.trailer-choice', dialog);
  let current;
  function select(clip) {
    if (clip !== current || video.error) {
      const language = Array.from(video.textTracks).find(track => track.mode === 'showing')?.language;
      video.pause();
      current = clip;
      error.hidden = true;
      choices.forEach((button, i) => button.setAttribute('aria-pressed', String(TRAILERS[i] === clip)));
      video.setAttribute('aria-label', clip.title);
      video.poster = './assets/' + clip.key + '.webp';
      // Only the active film gets a media source. Switching aborts the previous request.
      video.src = './assets/' + clip.key + '.mp4';
      $('a', error).href = video.src;
      video.replaceChildren(...['zh','en'].map(lang => {
        const track = document.createElement('track');
        const name = clip.key + (lang === 'en' ? '-en' : '');
        track.kind = 'captions';
        track.srclang = lang;
        track.label = lang === 'en' ? 'English (visual descriptions)' : '中文（画面说明）';
        track.src = localTracks.get(name) || './assets/' + name + '.vtt';
        track.default = language === lang;
        return track;
      }));
    }
    // If autoplay is blocked the native controls remain available.
    video.play().catch(() => {});
  }
  choices.forEach((button, i) => button.addEventListener('click', () => select(TRAILERS[i])));
  video.addEventListener('error', () => { if (video.error) error.hidden = false; });
  $('button', error).addEventListener('click', () => select(current));
  dialog.addEventListener('close', () => {
    video.pause();
    video.removeAttribute('src');
    video.load();
  }, {once:true});
  select(TRAILERS[0]);
}
