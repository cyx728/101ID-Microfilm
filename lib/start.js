// Browsers only allow native local modules over HTTP(S). The file preview has no API.
if (location.protocol === 'file:') {
  const script = document.createElement('script');
  script.src = './assets/offline.js';
  document.head.append(script);
} else {
  const font = document.createElement('link');
  Object.assign(font, { rel:'preload', as:'font', type:'font/woff', crossOrigin:'anonymous', href:'./assets/title.woff' });
  document.head.append(font);
  import('./app.mjs');
}
