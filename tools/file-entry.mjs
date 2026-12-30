/*! Generated preview for file URLs. See README.md to refresh after editing lib/. */
import fontRules from '../styles/fonts.css';
import sansUI from '../assets/fonts/zh-sans-ui.woff2';
import serifUI from '../assets/fonts/zh-serif-ui.woff2';
import captions from '../assets/trailer.vtt';
import zh from '../assets/pdf/zh-sans-regular.woff';
import en from '../assets/pdf/en-sans-regular.woff';
import bold from '../assets/pdf/en-sans-bold.woff';
import entryPage from '../assets/pdf/entry-form.pdf';
import entryLatin from '../assets/pdf/en-serif-regular.woff';
import entryChinese from '../assets/pdf/zh-serif-regular.woff';
import { setLocalPrintAssets } from '../lib/form-pdf.mjs';
import outline from '../assets/resources/outline-guide.docx';
import ai from '../assets/resources/ai-guide.docx';
import entry from '../assets/resources/entry-form.docx';
import rules from '../assets/resources/festival-rules.docx';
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
  ['outline-guide.docx',outline], ['ai-guide.docx',ai], ['entry-form.docx',entry],
  ['festival-rules.docx',rules],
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

const printFiles=new Map([
  ['pdf/entry-form.pdf',entryPage],['pdf/en-serif-regular.woff',entryLatin],['pdf/zh-serif-regular.woff',entryChinese]
]);
setLocalPrintAssets({zh,en,bold},schoolDark,path=>printFiles.get(path));
// file: has an opaque origin. Bundle exactly the same rules and slices as HTTP.
const fonts=document.createElement('style');
// The static preview cannot open a personal portfolio. Only embed the
// characters needed for the public pages, plus the full English styles.
const zhUI={'zh-sans-ui':sansUI,'zh-serif-ui':serifUI};
fonts.textContent=fontRules.replace(/@font-face\s*\{[^{}]*\}/g,rule=>{
  const [url,name]=rule.match(/\.\.\/assets\/fonts\/([\w-]+)\.woff2/);
  const source=name.startsWith('en-')?require('../assets/fonts/en-'+name.slice(3)+'.woff2'):zhUI[name];
  return source?rule.replace(url,source):'';
});
document.head.append(fonts);
const marker = document.querySelector('meta[name="festival-service"]');
marker.content = 'static';
marker.dataset.captions = URL.createObjectURL(new Blob([captions], { type:'text/vtt' }));
import('../lib/app.mjs');
