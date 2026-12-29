let localAssets, assetsPromise;
export function setLocalPrintAssets(face, logo, readStill) {
  localAssets = { face, logo, readStill };
}
async function resource(path) {
  const response = await fetch('./assets/' + path);
  if (!response.ok) throw new Error('无法读取PDF 排版资源，请刷新后重试。');
  return new Uint8Array(await response.arrayBuffer());
}
function engine() {
  if (globalThis.PDFLib && globalThis.fontkit) return Promise.resolve();
  return new Promise((resolve, reject) => {
    const tag = document.createElement('script');
    tag.src = './assets/pdf/engine.js';
    tag.onload = () => globalThis.PDFLib && globalThis.fontkit ? resolve() : tag.onerror();
    tag.onerror = () => reject(new Error('未能载入PDF 生成工具，请刷新后重试。'));
    document.head.append(tag);
  });
}

// Expand the known, bundled WOFF 1 font once. Subsetting the resulting TrueType
// face avoids re-inflating the large CJK glyph table for each character.
async function unpackFont(data) {
  const src = new DataView(data.buffer, data.byteOffset, data.byteLength);
  if (src.getUint32(0) !== 0x774f4646) throw new Error('PDF 字体加载不完整。');
  if (typeof DecompressionStream !== 'function') return data;
  const count = src.getUint16(12), size = src.getUint32(16);
  const font = new Uint8Array(size);
  const dest = new DataView(font.buffer);
  const exponent = Math.floor(Math.log2(count)), range = 16 * 2 ** exponent;
  dest.setUint32(0, src.getUint32(4));
  dest.setUint16(4, count);
  dest.setUint16(6, range);
  dest.setUint16(8, exponent);
  dest.setUint16(10, count * 16 - range);
  let offset = 12 + count * 16;
  for (let i = 0; i < count; i++) {
    const a = 44 + i * 20, b = 12 + i * 16;
    const from = src.getUint32(a+4), packed = src.getUint32(a+8), length = src.getUint32(a+12);
    dest.setUint32(b, src.getUint32(a));
    dest.setUint32(b+4, src.getUint32(a+16));
    dest.setUint32(b+8, offset);
    dest.setUint32(b+12, length);
    let part = data.subarray(from, from+packed);
    if (packed < length) {
      const stream = new Blob([part]).stream().pipeThrough(new DecompressionStream('deflate'));
      part = new Uint8Array(await new Response(stream).arrayBuffer());
    }
    if (part.length !== length) throw new Error('PDF 字体加载不完整。');
    font.set(part, offset);
    offset += (length + 3) & ~3;
  }
  return font;
}
function printAssets() {
  if (!assetsPromise) assetsPromise = (async () => {
    const [face, logo] = await Promise.all([
      localAssets ? Uint8Array.from(atob(localAssets.face.split(',')[1]), c => c.charCodeAt(0)) : resource('pdf/registration.woff'),
      localAssets?.logo || resource('resources/school-dark.png'), engine()
    ]);
    return { ttf: await unpackFont(face), logo };
  })().catch(error => { assetsPromise = undefined; throw error; });
  return assetsPromise;
}

const width = 595.28, height = 841.89, left = 43, right = width - left, bottom = 767;
const festival = '北京一零一中国际部第二届微电影节';
export const clean = value => String(value ?? '').replace(/\r\n?/g, '\n').replace(/\t/g, '    ')
  .replace(/[\u0000-\u0009\u000b-\u001f\u007f\u202a-\u202e\u2066-\u2069]/gu, '').trim();

export async function printDocument({heading, title, caption, footer, still, english}, render) {
  const { ttf, logo } = await printAssets();
  const { PDFDocument, rgb, StandardFonts } = globalThis.PDFLib;
  const doc = await PDFDocument.create();
  doc.registerFontkit(globalThis.fontkit);
  doc.setTitle(heading + (english ? ' / '+english.heading : '') + ' · ' + clean(title));
  doc.setSubject(festival + (english ? ' / '+english.festival : ''));
  doc.setAuthor(festival + ' · 下一帧');
  doc.setLanguage('zh-CN');
  const face = await doc.embedFont(ttf, { subset: true });
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  const school = await doc.embedPng(logo);
  let picture;
  if (still && /^[a-z]+$/.test(still.key)) {
    // A missing decorative file must never block submission, archival or mail.
    try {
      const path='frames/'+still.key+'.jpg';
      const bytes=localAssets ? await localAssets.readStill?.(path) : await resource(path);
      if(bytes) picture=await doc.embedJpg(bytes);
    } catch { /* The normal title strip remains available. */ }
  }
  const ink = rgb(.12,.11,.11), wine = rgb(.53,.10,.13), gray = rgb(.37,.35,.34);
  const border = rgb(.86,.84,.81), light = rgb(.974,.961,.94), gold = rgb(.65,.46,.20);
  const chars = new Set(face.getCharacterSet()), widths = new Map(), alternates = new Map();
  const segmenter = typeof Intl.Segmenter === 'function' ? new Intl.Segmenter('zh', {granularity:'grapheme'}) : null;
  const split = text => segmenter ? Array.from(segmenter.segment(text), i => i.segment) : Array.from(text);
  const supported = c => Array.from(c).every(symbol => chars.has(symbol.codePointAt(0)));
  function advance(c) {
    if (!widths.has(c)) widths.set(c, supported(c) ? face.widthOfTextAtSize(c, 1) : 1.1);
    return widths.get(c);
  }
  // Retain system-only glyphs (for example emoji) without rasterizing the rest of the page.
  async function fallback(symbol) {
    if (alternates.has(symbol)) return alternates.get(symbol);
    const canvas = document.createElement('canvas');
    canvas.width = 88; canvas.height = 96;
    const context = canvas.getContext('2d');
    context.font = '64px system-ui, sans-serif';
    context.textAlign = 'center';
    context.fillStyle = '#201d1c';
    context.fillText(symbol, 44, 69, 76);
    const glyph = await doc.embedPng(canvas.toDataURL('image/png'));
    alternates.set(symbol, glyph);
    return glyph;
  }
  let page, top;
  function text(value, x, y, size = 10, color = ink, font = face) {
    page.drawText(value, { x, y:height-y, size, color, font });
  }
  function end(value, y, size, color, font) {
    text(value, right - font.widthOfTextAtSize(value,size), y, size, color, font);
  }
  function line(y, color = border, thickness = .55) {
    page.drawLine({ start:{x:left,y:height-y}, end:{x:right,y:height-y}, thickness, color });
  }
  function sheet() {
    const first = !page;
    page = doc.addPage([width,height]);
    page.drawImage(school, {x:left, y:height-63, width:113, height:113*school.height/school.width});
    if(english){
      end(festival,43,10.5,wine,face);
      end(english.festival,60,9,gray,face);
    }else{
      end('THE NEXT FRAME     /     02', 43, 9.5, wine, bold);
      end(festival, 60, 9, gray, face);
    }
    line(76, wine, 1.25);
    if (first && picture) {
      // The little film frame belongs only on the cover, never over the rows.
      const w=124, h=w*picture.height/picture.width, x=right-w-9, y=height-87-h;
      text(heading,left,english?109:129,english?21:23,wine);
      if(english)text(english.heading,left,129,12.5,wine,bold);
      const artwork=(english?'插画 / Artwork ':'插画 ')+'#'+String(still.index+1).padStart(3,'0')+' · '+still.title+(english?' / '+still.en:'');
      text(artwork,left,149,9.5,gray);
      page.drawRectangle({x:x-9,y:y-1,width:w+18,height:h+2,color:ink});
      page.drawImage(picture,{x,y,width:w,height:h});
      for(const side of [x-6.7,x+w+2.2]) for(let i=0;i<8;i++){
        page.drawRectangle({x:side,y:y+(i+.5)*h/8-1.6,width:4.5,height:3.2,color:light});
      }
      top=92+h;
    } else {
      text(first ? heading : heading + '  ·  续页', left, 111, first ? 23 : 17, wine);
      end(english?english.heading+(first?'':' · Continued'):caption, 109, english?10.5:9, gold, bold);
      top = 129;
    }
  }
  function wrap(value, max, size) {
    const rows = [];
    for (const block of value.split('\n')) {
      let row = [], span = 0;
      for (const c of split(block)) {
        const w = advance(c)*size;
        if (row.length && span+w > max) {
          let cut = row.length;
          if (/[，。；、！？：）】”’》…,.!?;:)\]]/u.test(c) || /[（【“‘《(\[]/u.test(row.at(-1))) cut--;
          else if (/[a-zA-Z0-9]/.test(c)) {
            let word = cut;
            while (word && /[a-zA-Z0-9]/.test(row[word-1])) word--;
            if (cut-word < 18 && word) cut = word;
          }
          const rest = row.splice(Math.max(cut,1));
          rows.push(row);
          row = rest;
          span = rest.reduce((sum,char) => sum+advance(char)*size, 0);
        }
        row.push(c);
        span += w;
      }
      rows.push(row);
    }
    return rows;
  }
  async function writeRow(row,x,y,size,color) {
    let chunk = '';
    const flush = () => {
      if (!chunk) return;
      text(chunk,x,y,size,color);
      x += face.widthOfTextAtSize(chunk,size);
      chunk = '';
    };
    for (const c of row) {
      if (supported(c)) { chunk += c; continue; }
      flush();
      if (typeof document === 'undefined') {
        text('U+' + c.codePointAt(0).toString(16).toUpperCase(),x,y,size*.34,gray,bold);
        x += advance(c)*size;
        continue;
      }
      const glyph = await fallback(c);
      page.drawImage(glyph,{x:x-size*.14,y:height-y-size*.42,width:size*1.375,height:size*1.5});
      x += advance(c)*size;
    }
    flush();
  }
  function section(n, label) {
    if (top+78>bottom) sheet();
    top += 6;
    page.drawRectangle({x:left, y:height-top-27,width:right-left,height:27,color:light});
    text(n,left+10,top+17.7,9.8,gold,bold);
    if(Array.isArray(label)){
      text(label[0],left+36,top+18.1,11.5,wine);
      text(label[1],left+48+face.widthOfTextAtSize(label[0],11.5),top+17.6,10,gray,face);
    }else text(label,left+36,top+18.1,11.5,wine);
    top += 27;
  }
  async function field(label, value, highlight = false) {
    const paired=Array.isArray(label);
    const size = paired ? (highlight ? 12 : /^[0-9a-f]{64}$/i.test(value) ? 9 : 10.25) : highlight ? 13 : 10.5;
    const step = paired ? (highlight ? 17.5 : 15.5) : highlight ? 20 : 16.4;
    const x = left+(paired?125:107);
    const rows = wrap(clean(value) || (paired?'未填写 / Not provided':'未填写'), right-x-10, size);
    const pad=paired?13:16,minimum=paired?35:0;
    let start = 0;
    while (start < rows.length) {
      if (top+Math.max(minimum,step+pad) > bottom) sheet();
      let count = Math.min(rows.length-start, Math.floor((bottom-top-pad)/step));
      if (rows.length-start-count===1 && count>2) count--;
      if(paired){
        text(label[0]+(start?'（续）':''),left+10,top+14,9.7,ink);
        text(label[1]+(start?' (cont.)':''),left+10,top+26,8.7,gray);
      }else text(label + (start ? '（续）' : ''),left+10,top+(highlight?22:19.2),start ? 8.9 : 9.7,gray);
      const baseline=paired?(count===1?21.5:17.6):(highlight?22:19.6);
      for (let i=0; i<count; i++)
        await writeRow(rows[start+i],x,top+baseline+i*step,size,value?ink:gray);
      start += count;
      top += Math.max(minimum,count*step+(paired?13:14));
      line(top);
      if (start < rows.length) sheet();
    }
  }
  sheet();
  await render({section,field});
  const pages = doc.getPages();
  pages.forEach((sheet,i) => {
    page = sheet;
    line(784,wine,.85);
    text(footer,left,english?799:803,8.5,gray);
    if(english)text(english.notice,left,814,8.5,gray);
    end(`${i+1}    /    ${pages.length}`,803,9,wine,bold);
  });
  return doc.save();
}
