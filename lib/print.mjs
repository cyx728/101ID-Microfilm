let localAssets, assetsPromise, entryPromise;
export function setLocalPrintAssets(fonts, logo, readAsset) {
  localAssets = { fonts, logo, readAsset };
  assetsPromise = undefined;
  entryPromise = undefined;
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
// Load the official form only for this export. Ordinary receipts and the
// voluntary registration form continue to use their own layout and fonts.
export function entryAssets(edition) {
  if(!entryPromise)entryPromise=(async()=>{
    const read=path=>localAssets?localAssets.readAsset(path):resource(path+'?v='+edition);
    const [template,zh,en]=await Promise.all([
      read('pdf/entry-form.pdf'),
      Promise.resolve(read('pdf/zh-serif-regular.woff')).then(unpackFont),
      Promise.resolve(read('pdf/en-serif-regular.woff')).then(unpackFont),engine()
    ]);
    return {template,zh,en};
  })().catch(error=>{entryPromise=undefined;throw error});
  return entryPromise;
}

function printAssets() {
  if (!assetsPromise) assetsPromise = (async () => {
    const font = async (key,name) => unpackFont(localAssets?.fonts[key] || await resource('pdf/'+name+'.woff'));
    const [zh, en, bold, logo] = await Promise.all([
      font('zh','zh-sans-regular'),font('en','en-sans-regular'),font('bold','en-sans-bold'),
      localAssets?.logo || resource('resources/school-dark.png'), engine()
    ]);
    return { zh,en,bold,logo };
  })().catch(error => { assetsPromise = undefined; throw error; });
  return assetsPromise;
}

const width = 595.28, height = 841.89, left = 43, right = width - left, bottom = 767;
const festival = '北京一零一中国际部第二届微电影节';
export const clean = value => String(value ?? '').replace(/\u3000/g, ' ').replace(/\r\n?/g, '\n').replace(/\t/g, '    ')
  .replace(/[\u0000-\u0009\u000b-\u001f\u007f\u202a-\u202e\u2066-\u2069]/gu, '').trim();

export function pageText(doc, surface, {face, latin, bold=latin, height, ink, gray=ink,
  family='64px "Noto Sans", "Noto Sans SC", sans-serif'}) {
  const chars = new Set(face.getCharacterSet()), englishChars = new Set(latin.getCharacterSet());
  const widths = new Map(), alternates = new Map();
  const segmenter = typeof Intl.Segmenter === 'function' ? new Intl.Segmenter('zh', {granularity:'grapheme'}) : null;
  const split = text => segmenter ? Array.from(segmenter.segment(text), i => i.segment) : Array.from(text);
  // The SC font also has Latin glyphs. Prefer the Latin face for every run,
  // even inside Chinese headings, names, contact details and filenames.
  const covers = (set,c) => Array.from(c).every(ch=>set.has(ch.codePointAt(0)));
  const select = (c,style) => covers(englishChars,c) ? (style===bold?bold:latin) : covers(chars,c)?face:null;
  function runs(value,style) {
    const result=[];
    for(const c of split(value)){
      const font=select(c,style);
      if(font && result.at(-1)?.font===font) result.at(-1).value+=c;
      else result.push({font,value:c});
    }
    return result;
  }
  const measure = (value,size,style) => runs(value,style).reduce((total,run)=>
    total+(run.font?.widthOfTextAtSize(run.value,size)??1.1*size),0);
  function advance(c) {
    if (!widths.has(c)) widths.set(c, select(c)?.widthOfTextAtSize(c,1)??1.1);
    return widths.get(c);
  }
  // Retain system-only glyphs (for example emoji) without rasterizing the rest of the page.
  async function fallback(symbol) {
    if (alternates.has(symbol)) return alternates.get(symbol);
    const canvas = document.createElement('canvas');
    canvas.width = 88; canvas.height = 96;
    const context = canvas.getContext('2d');
    context.font = family;
    context.textAlign = 'center';
    context.fillStyle = '#201d1c';
    context.fillText(symbol, 44, 69, 76);
    const glyph = await doc.embedPng(canvas.toDataURL('image/png'));
    alternates.set(symbol, glyph);
    return glyph;
  }
  function draw(run,x,y,size,color) {
    surface().drawText(run.value,{x,y:height-y,size,color,font:run.font});
    return run.font.widthOfTextAtSize(run.value,size);
  }
  function text(value, x, y, size = 10, color = ink, style = face) {
    for(const run of runs(value,style)){
      if(run.font)x+=draw(run,x,y,size,color);
      else x+=draw({font:latin,value:'?'},x,y,size,color);
    }
  }
  function wrap(value, max, size, firstWidth=max) {
    const rows = [];
    for (const block of value.split('\n')) {
      let row = [], span = 0;
      for (const c of split(block)) {
        const w = advance(c)*size;
        if (row.length && span+w > (rows.length ? max : firstWidth)) {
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
    for (const run of runs(row.join(''))) {
      if (run.font) { x+=draw(run,x,y,size,color); continue; }
      const c=run.value;
      if (typeof document === 'undefined') {
        text('U+' + c.codePointAt(0).toString(16).toUpperCase(),x,y,size*.34,gray,bold);
        x += advance(c)*size;
        continue;
      }
      const glyph = await fallback(c);
      surface().drawImage(glyph,{x:x-size*.14,y:height-y-size*.42,width:size*1.375,height:size*1.5});
      x += advance(c)*size;
    }
  }
  return {text,measure,wrap,writeRow};
}

export async function printDocument({heading, title, caption, footer, still, english, requireCover=false}, render) {
  const fonts = await printAssets();
  const { PDFDocument, rgb } = globalThis.PDFLib;
  const doc = await PDFDocument.create();
  doc.registerFontkit(globalThis.fontkit);
  doc.setTitle(heading + (english ? ' / '+english.heading : '') + ' – ' + clean(title));
  doc.setSubject(festival + (english ? ' / '+english.festival : ''));
  doc.setAuthor(festival + ' – 下一帧');
  doc.setLanguage('zh-CN');
  const embed=(bytes,customName)=>doc.embedFont(bytes,{subset:true,customName});
  const [face,latin,bold,school] = await Promise.all([
    embed(fonts.zh,'NotoSansSC-Regular'),embed(fonts.en,'NotoSans-Regular'),
    embed(fonts.bold,'NotoSans-Bold'),doc.embedPng(fonts.logo)
  ]);
  let picture;
  if (still && /^(?:anim-)?[a-z]+$/.test(still.key)) {
    // An archive can keep its immutable JSON even if a print asset is offline.
    try {
      const path='frames/'+still.key+'.jpg';
      const bytes=localAssets ? await localAssets.readAsset?.(path) : await resource(path);
      if(bytes) picture=await doc.embedJpg(bytes);
    } catch { /* The normal title strip remains available. */ }
  }
  if (still && requireCover && !picture) throw new Error('无法读取PDF 排版资源，请刷新后重试。');
  const ink = rgb(.12,.11,.11), wine = rgb(.53,.10,.13), gray = rgb(.37,.35,.34);
  const border = rgb(.86,.84,.81), light = rgb(.974,.961,.94), gold = rgb(.65,.46,.20);
  let page, top;
  const {text,measure,wrap,writeRow}=pageText(doc,()=>page,{face,latin,bold,height,ink,gray});
  function end(value, y, size, color, font) {
    text(value, right - measure(value,size,font), y, size, color, font);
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
      const artwork=(english?'插画 / Artwork ':'插画 ')+'#'+still.serial+' – '+still.title+(english?' / '+still.en:'');
      text(artwork,left,149,9.5,gray);
      page.drawRectangle({x:x-9,y:y-1,width:w+18,height:h+2,color:ink});
      page.drawImage(picture,{x,y,width:w,height:h});
      for(const side of [x-6.7,x+w+2.2]) for(let i=0;i<8;i++){
        page.drawRectangle({x:side,y:y+(i+.5)*h/8-1.6,width:4.5,height:3.2,color:light});
      }
      top=92+h;
    } else {
      text(first ? heading : heading + '（续页）', left, 111, first ? 23 : 17, wine);
      end(english?english.heading+(first?'':' (continued)'):caption, 109, english?10.5:9, gold, bold);
      top = 129;
    }
  }
  function section(n, label) {
    if (top+78>bottom) sheet();
    top += 6;
    page.drawRectangle({x:left, y:height-top-27,width:right-left,height:27,color:light});
    text(n,left+10,top+17.7,9.8,gold,bold);
    if(Array.isArray(label)){
      text(label[0],left+36,top+18.1,11.5,wine);
      text(label[1],left+48+measure(label[0],11.5),top+17.6,10,gray,face);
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
  async function table(headers,rows,stops=[94,176,290]) {
    const columns=[left,...stops.map(x=>left+x),right],size=9.8;
    function header(){
      for(const [i,h] of headers.entries())text(h,columns[i]+10,top+16,9.5,wine);
      top+=23;line(top);
    }
    let first=true;
    for(const row of rows){
      const cells=row.map((value,i)=>wrap(clean(value),columns[i+1]-columns[i]-20,size));
      const h=Math.max(...cells.map(lines=>lines.length))*14+12;
      if(top+h+(first?23:0)>bottom){sheet();first=true}
      if(first){header();first=false}
      for(const [i,lines] of cells.entries()){
        for(const [j,chars] of lines.entries())await writeRow(chars,columns[i]+10,top+16+j*14,size,ink);
      }
      top+=h;line(top);
    }
  }
  sheet();
  await render({section,field,table,keep:space=>{if(top+space>bottom)sheet()}});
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
