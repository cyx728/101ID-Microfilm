import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,readdirSync} from 'node:fs';
import './print-node.mjs';
import {clean,printDocument} from '../lib/print.mjs';

const read=(name,encoding='utf8')=>readFileSync(new URL('../'+name,import.meta.url),encoding);
const names=folder=>readdirSync(new URL('../'+folder,import.meta.url));
test('site uses four local families, gives Latin priority and covers fixed public copy offline',()=>{
  const css=read('styles/fonts.css'),base=read('styles/base.css');
  const families=[...new Set(Array.from(css.matchAll(/font-family:"([^"]+)"/g),m=>m[1]))].sort();
  assert.deepEqual(families,['Noto Sans','Noto Sans SC','Noto Serif','Noto Serif SC']);
  assert.match(base,/--sans:\s*"Noto Sans","Noto Sans SC",sans-serif/);
  assert.match(base,/--serif:\s*"Noto Serif","Noto Serif SC",serif/);
  const copy=['index.html',...names('assets').filter(f=>f.endsWith('.vtt')).map(f=>'assets/'+f),
    ...names('lib').map(f=>'lib/'+f),...names('styles').map(f=>'styles/'+f)]
    .map(f=>read(f)).join('\n');
  assert.doesNotMatch(copy,/\u3000|&#(?:12288|[xX]3000);|\u00b7|&middot;|&#183;|\b(?:Georgia|KaiTi|Consolas|monospace|Helvetica|system-ui)\b/);
  const han=new Set(copy.match(/\p{Script=Han}/gu));
  for(const face of ['sans','serif']){
    const all=new Set();
    for(const rule of css.split('@font-face').filter(v=>v.includes('zh-'+face+'-'))){
      const [_,file]=rule.match(/url\(\.\.\/([^)]+)\)/);
      assert.equal(read(file,null).toString('ascii',0,4),'wOF2');
      const subset=new Set();
      for(const [,from,to] of rule.matchAll(/U\+([0-9A-F]+)(?:-([0-9A-F]+))?/g)){
        for(let cp=parseInt(from,16);cp<=parseInt(to||from,16);cp++){
          assert.ok(cp>0x7f&&!all.has(cp),'Latin or duplicate U+'+cp.toString(16));
          all.add(cp);subset.add(cp);
        }
      }
      if(file.endsWith('-ui.woff2'))for(const glyph of han)assert.ok(subset.has(glyph.codePointAt(0)),file+' missing '+glyph);
    }
    assert.ok(all.size>25000);
  }
  for(const [,file] of css.matchAll(/url\(\.\.\/(assets\/fonts\/[^)]+)\)/g)){
    assert.equal(read(file,null).toString('ascii',0,4),'wOF2');
  }
});

test('PDF text changes each ideographic space to one regular space without collapsing alignment',()=>{
  assert.equal(clean('影片\u3000Title\u3000\u3000A  B\n下一行'),'影片 Title  A  B\n下一行');
});

test('mixed-language PDFs use embedded Noto faces for Latin and Chinese',async()=>{
  const bytes=await printDocument({heading:'短片 PDF',title:'初夏 / Café',caption:'TEST 2027',footer:'第一轮 / Priority'},async({field})=>{
    await field(['作品名称','Title'],'初夏 101 / Café.mp4');
  });
  const {PDFDocument,PDFName}=globalThis.PDFLib;
  const doc=await PDFDocument.load(bytes);
  const fonts=doc.getPage(0).node.Resources().lookup(PDFName.of('Font'));
  const faces=new Set(fonts.keys().map(key=>fonts.lookup(key).lookup(PDFName.of('BaseFont')).decodeText()));
  assert.deepEqual(faces,new Set(['NotoSans-Regular','NotoSans-Bold','NotoSansSC-Regular']));
  assert.ok(!doc.getTitle().includes('\u00b7'));
});
