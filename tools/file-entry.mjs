/*! Generated preview for file URLs. See README.md to refresh after editing lib/. */
import face from '../assets/title.woff';
import captions from '../assets/trailer.vtt';
import printFace from '../assets/pdf/registration.woff';
import { setLocalPrintAssets } from '../lib/form-pdf.mjs';
import outline from '../assets/resources/outline-guide.docx';
import ai from '../assets/resources/ai-guide.docx';
import dates from '../assets/resources/festival.ics';
import lotus from '../assets/resources/golden-lotus.png';
import schoolDark from '../assets/resources/school-dark.png';
import schoolLight from '../assets/resources/school-light.png';
import iecDark from '../assets/resources/iec-dark.png';
import iecLight from '../assets/resources/iec-light.png';
import poster from '../assets/resources/the-next-frame.jpg';

// A file URL is an opaque origin in Chromium, so its download attribute may be ignored.
// Create a blob only when the user asks to save an explicitly listed public resource.
const library = new Map([
  ['outline-guide.docx',outline], ['ai-guide.docx',ai],
  ['festival.ics',dates], ['golden-lotus.png',lotus], ['the-next-frame.jpg',poster],
  ['school-dark.png',schoolDark], ['school-light.png',schoolLight],
  ['iec-dark.png',iecDark], ['iec-light.png',iecLight]
]);
document.addEventListener('click', event => {
  const source = event.target.closest('a[download]');
  if (!source || source.protocol !== 'file:') return;
  const bytes = library.get(source.pathname.split('/').at(-1));
  if (!bytes) return;
  event.preventDefault();
  const copy = document.createElement('a');
  copy.href = URL.createObjectURL(new Blob([bytes], { type:'application/octet-stream' }));
  copy.download = source.download;
  copy.click();
  setTimeout(() => URL.revokeObjectURL(copy.href), 60000);
});

const root = document.documentElement;
setLocalPrintAssets(printFace,schoolDark);
const font = new FontFace('Frame File', `url(${face})`, { weight:'200 900', display:'swap' });
document.fonts.add(font);
for (const key of ['--serif','--latin']) {
  root.style.setProperty(key, getComputedStyle(root).getPropertyValue(key).replace('Frame Serif','Frame File'));
}
const marker = document.querySelector('meta[name="festival-service"]');
marker.content = 'static';
marker.dataset.captions = URL.createObjectURL(new Blob([captions], { type:'text/vtt' }));
import('../lib/app.mjs');
