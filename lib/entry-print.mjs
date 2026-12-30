import {DOCUMENTS,siteName} from './content.mjs';
import {clean,entryAssets,pageText} from './print.mjs';
import {inkBounds,strokePath} from './ink.mjs';

// Measured on the committee's Word export (in points, from the top left).
// The supplied PDF retains the original table, all printed text and footers.
const width=595.32,height=841.92,margin=68.064,right=521.74;
const checkboxes={main:175.64,ai:256.31,showcase:342.37};
const rowBaselines=[504.8,521.8,538.7,555.5,572.5,589.4,606.2,623.1];
const columns=[102.86,176.54,272.93,443.14,521.5];
const headers=['姓名','年级与班级 / 身份','在本作品中的分工','联系方式'];
const values=r=>[r.name,r.className,r.role,r.email].map(clean);
const compact=s=>clean(s).replace(/\s*\n\s*/g,' ');

// tools/prepare-entry-template.py splits the Word drawing stream at the three
// expandable rows. Unwrapped entries use the original two pages unchanged.
function expandRows(doc,page,gaps){
  const {PDFArray,rgb,grayscale}=globalThis.PDFLib;
  const content=page.node.Contents();
  if(!(content instanceof PDFArray)||content.size()!==4)throw new Error('请刷新页面以更新作品登记表模板。');
  if(!gaps.some(Boolean))return;
  const operator=s=>doc.context.register(doc.context.flateStream(s+'\n'));
  // Translate later Word commands only. The page footer is in the first stream.
  for(let i=2;i>=0;i--)if(gaps[i])content.insert(i+1,operator('1 0 0 1 0 -'+gaps[i]+' cm'));
  content.insert(0,operator('q'));
  content.push(operator('Q'));
  let offset=0;
  for(const [i,gap] of gaps.entries()){
    if(!gap)continue;
    offset+=gap;
    const bottom=[533.71,485.11,450.79][i]-offset;
    page.drawRectangle({x:68.304,y:bottom,width:101.52,height:gap,color:rgb(.961,.969,.98)});
    // The closing border and its vertical segments belong to the final stream.
    for(const x of [67.824,169.82,521.5]){
      page.drawRectangle({x,y:bottom,width:.48,height:gap+(i===2?15.96:0),color:grayscale(.651)});
    }
  }
}

export async function printEntry(data){
  const edition=DOCUMENTS.form.version;
  const {template,zh,en}=await entryAssets(edition);
  const {PDFDocument,rgb,LineCapStyle}=globalThis.PDFLib;
  const doc=await PDFDocument.load(template,{updateMetadata:false});
  if(doc.getSubject()!==edition||doc.getPageCount()!==2)throw new Error('请刷新页面以更新作品登记表模板。');
  doc.registerFontkit(globalThis.fontkit);
  doc.setTitle('作品登记表 – '+clean(data.title));
  doc.setAuthor(siteName);
  doc.setSubject(siteName);
  doc.setLanguage('zh-CN');
  const [face,latin]=await Promise.all([
    doc.embedFont(zh,{subset:true,customName:'NotoSerifSC-Regular'}),
    doc.embedFont(en,{subset:true,customName:'NotoSerif-Regular'})
  ]);
  const ink=rgb(.045,.045,.055),border=rgb(.651,.651,.651);
  let page=doc.getPage(0);
  const {text,measure,wrap,writeRow}=pageText(doc,()=>page,{face,latin,ink,height,
    family:'64px "Noto Serif", "Noto Serif SC", serif'});
  const centered=(value,x,y,w,size)=>{
    const actual=Math.min(size,w/measure(value,1));
    text(value,x+(w-measure(value,actual))/2,y,actual);
  };
  const check=(x,y)=>{
    page.drawSvgPath('M0 3.5 L2.4 6 L7.6 0',{x:x-3.35,y:height-y+3.7,
      borderColor:ink,borderWidth:1.14,borderLineCap:LineCapStyle.Round});
  };
  const extra=[];
  function continued(label,value){
    extra.push([label,value]);
    return '见续表';
  }
  // Keep the form on its original pages. Use the available space above the
  // first footer for wrapped answers. Preserve exceptional lengths in full.
  let available=34;
  function info(label,raw,x,lines=1){
    let value=compact(raw);
    const first=right-x-2;
    for(const size of [9.48,9,8.5,8,7.5,7]){
      const step=size*1.22;
      const rows=wrap(value,348,size,first);
      const gap=Math.ceil(Math.max(0,rows.length-lines)*step);
      if(gap>available)continue;
      if(rows.some((r,i)=>measure(r.join(''),size)>(i?348:first)+.2))continue;
      // Avoid shifting later sections just to fit the last one or two letters.
      if(gap&&size>8.5&&wrap(value,348,8.5,first).length<=lines)continue;
      available-=gap;
      return {rows,size,step,gap,x};
    }
    return {rows:[Array.from(continued(label,value))],size:9.48,step:11,gap:0,x};
  }
  const summary=info('作品简介 / 创作理念',data.summary,238.6);
  const title=info('作品名称',data.title,172.2);
  const tools=info('主要工具',data.track==='ai'?data.mainTools:'',395.8,2);
  expandRows(doc,page,[title.gap,tools.gap,summary.gap]);
  async function answer(block,baseline){
    for(const [i,row] of block.rows.entries()){
      if(row.length)await writeRow(row,i?172.2:block.x,baseline+block.step*i,block.size,ink);
    }
  }
  await answer(title,302);
  check(checkboxes[data.track],315.2+title.gap);
  if(data.track==='ai'){
    check([175.64,261.59][data.methodIndex],339.35+title.gap);
    await answer(tools,341.7+title.gap);
  }
  const offset=title.gap+tools.gap;
  centered(data.minutes,171,366.7+offset,18.7,9.48);
  centered(data.seconds,209,366.7+offset,18.7,9.48);
  check([265.91,339.95][data.aspectIndex],363.65+offset);
  await answer(summary,383.25+offset);

  async function memberCell(raw,col,n){
    let value=raw,x=columns[col]+.7;
    if(!n&&col===2){
      // The original first row already contains the director credit.
      value=value.replace(/(^|[、，,/ &])导演(?=$|[、，,/ &])/,'').replace(/^[、，,/ &]+/,'');
      if(value)value='、'+value;
      x=292;
    }
    if(!value)return;
    const w=columns[col+1]-x-2;
    const y=rowBaselines[n]+offset+summary.gap;
    for(const size of [9.48,9,8.5,8,7.5,7,6.6]){
      const rows=wrap(value,w,size);
      if(rows.length>(size<=6.6?2:1)||rows.some(r=>measure(r.join(''),size)>w+.2))continue;
      const base=y-(9.48-size)*.36-(rows.length-1)*3.8;
      for(const [j,row] of rows.entries())await writeRow(row,x,base+j*7.55,size,ink);
      return;
    }
    text((!n&&col===2?'、':'')+continued('成员 '+(n+1)+' / '+headers[col],raw),x,y,9);
  }
  for(const [i,member] of data.crew.slice(0,8).entries()){
    for(const [col,value] of values(member).entries())await memberCell(value,col,i);
  }

  page=doc.getPage(1);
  if(/^\d{4}-\d\d-\d\d$/.test(data.date)){
    const [year,month,day]=data.date.split('-');
    centered(year,414.8,276.65,42,10.56);
    centered(month,478,276.65,20.8,10.56);
    // The day really does wrap onto the next line in the Word document.
    centered(day,68.1,295.25,21,10.56);
  }
  async function signature(mark,x,top,w,h){
    if(!mark)return;
    if(mark.text){
      const name=compact(mark.text);
      const size=Math.min(10.56,(w-2)/measure(name,1));
      await writeRow(Array.from(name),x+(w-measure(name,size))/2,top+h/2+size*.33,size,ink);
      return;
    }
    const box=inkBounds(mark.strokes);
    if(!box)return;
    const scale=Math.min((w-2)/box.width,(h-1.4)/box.height);
    const left=x+(w-box.width*scale)/2-box.left*scale;
    const y=height-top-(h-box.height*scale)/2+box.top*scale;
    page.drawSvgPath(mark.strokes.map(strokePath).join(' '),{
      x:left,y,scale,borderWidth:Math.min(1,Math.max(.52,3.8*scale))/scale,
      borderColor:ink,borderLineCap:LineCapStyle.Round
    });
  }
  // Keep unsigned positions empty, including partly signed downloads.
  const count=Math.min(8,data.crew.length);
  const step=168/Math.min(4,count);
  for(let i=0;i<count;i++){
    await signature(data.signatures[i],162.7+i%4*step,262.6+Math.floor(i/4)*18.5,step-1,15.8);
  }

  // Only extra rows go in the unused area under the original instructions.
  // Additional sheets repeat column headings and number from the Word footer.
  let cursor=375;
  const tableWidth=right-margin;
  function nextPage(){
    page=doc.addPage([width,height]);
    centered('第 '+doc.getPageCount()+' 页',0,794.25,width,10.56);
    cursor=68;
  }
  function rect(x,top,w,h,fill){
    page.drawRectangle({x,y:height-top-h,width:w,height:h,borderColor:border,borderWidth:.48,color:fill});
  }
  for(const [label,value] of extra){
    const rows=wrap(value,tableWidth-122,9);
    const h=Math.max(22,rows.length*12+8);
    if(cursor+h>758)nextPage();
    rect(margin,cursor,112,h,rgb(.961,.969,.98));
    rect(margin+112,cursor,tableWidth-112,h);
    text(label,margin+3,cursor+14,8.5);
    for(const [i,row] of rows.entries())await writeRow(row,margin+116,cursor+14+i*12,9,ink);
    cursor+=h;
  }
  const edges=[margin,96,163,239,335,452,right];
  for(let n=8;n<data.crew.length;n++){
    const cells=[String(n+1),...values(data.crew[n])].map((v,i)=>wrap(v,edges[i+1]-edges[i]-6,8.5));
    const h=Math.max(26,...cells.map(lines=>lines.length*11+7));
    if(n===8||cursor+h>758){
      if(cursor+60+h>758)nextPage();
      text('团队成员信息（续）',margin,cursor+15,13);
      cursor+=27;
      for(const [j,label] of ['序号',...headers,'签名'].entries()){
        const w=edges[j+1]-edges[j];
        rect(edges[j],cursor,w,20,rgb(.91,.929,.953));
        centered(label,edges[j]+2,cursor+13,w-4,8.5);
      }
      cursor+=20;
    }
    for(let j=0;j<6;j++){
      rect(edges[j],cursor,edges[j+1]-edges[j],h);
      const lines=cells[j]||[];
      const y=cursor+(h-lines.length*11)/2+8.5;
      for(const [k,line] of lines.entries())await writeRow(line,edges[j]+3,y+k*11,8.5,ink);
    }
    await signature(data.signatures[n],454,cursor+(h-20)/2,right-456,20);
    cursor+=h;
  }
  return doc.save();
}
