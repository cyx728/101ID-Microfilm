// Browsers only allow native local modules over HTTP(S). The file preview has no API.
if (location.protocol === 'file:') {
  document.getElementById('site-fonts')?.remove();
  const script = document.createElement('script');
  script.src = './assets/offline.js';
  document.head.append(script);
} else {
  for (const name of ['en-sans-regular','zh-sans-ui','zh-serif-ui']) {
    const font = document.createElement('link');
    Object.assign(font,{rel:'preload',as:'font',type:'font/woff2',crossOrigin:'anonymous',href:'./assets/fonts/'+name+'.woff2'});
    document.head.append(font);
  }
  // Use a single versioned module on Pages so a cached dependency cannot
  // accidentally mix two storage layouts during a deployment.
  const release = document.currentScript.dataset.release;
  if (location.origin === 'https://cyx728.github.io' && release) {
    import('../assets/web.mjs?v=' + encodeURIComponent(release));
  } else {
    import('./app.mjs');
  }
}
