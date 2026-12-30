import {directors,defaults,entryFile,toolsUsed,interventions,methods,aspects,pledges} from './entry-form.mjs';
import {read,store} from './browser.mjs';
import {showDialog,closeDialog,getDialog,esc,input,option,icon,downloadBlob,notify,working} from './ui.mjs';
import {filmName,TRACKS} from './rules.mjs';
import {accountKey} from './data.mjs';

export function entryMarkup(p,d,attach){
  const field=(name,label,max=100,required=true,extra='')=>input({name,label,max,required,value:d[name],extra});
  const box=(name,title,max,required=true)=>`<label class="field"><span>${title}${required?' <b>*</b>':''}</span>
    <textarea name="${name}" rows="3" maxlength="${max}" ${required?'required':''}>${esc(d[name])}</textarea></label>`;
  const select=(name,label,items)=>`<label class="field"><span>${label} <b>*</b></span><select name="${name}" required>
      <option value="">请选择</option>${items.map(v=>option(v,v,d[name])).join('')}</select></label>`;
  const duration=(name,label,max)=>field(name,label,max,true,`inputmode="numeric" pattern="${max===2?'[0-5]?[0-9]':'[0-9]{1,4}'}"`);
  return `<div class="modal-content">
    <h2 id="dialog-title">作品登记表</h2>
    <p class="entry-heading"><strong translate="no">${esc(filmName(p))}</strong><span>${TRACKS[p.track].title}</span></p>
    <form class="stack-form" id="entry-form" autocomplete="off">
      <div class="entry-time">${duration('minutes','分钟',4)}${duration('seconds','秒',2)}${select('aspect','作品画幅',aspects)}</div>
      ${box('summary','作品简介 / 创作理念（150 字以内）',150)}
      <h3>团队成员信息</h3>
      <p class="help">自动带入作品成员，导演排在首行。这里的联系方式只填入本表，不用于绑定账号。</p>
      <div class="two-fields">
        <label class="field"><span>导演 <b>*</b></span><select name="director" required><option value="">请选择</option>
          ${directors(p).map((r,i)=>`<option translate="no" value="${i}" ${d.director===String(i)?'selected':''}>${esc([r.name,r.className,r.role].filter(Boolean).join(' / '))}</option>`).join('')}
        </select></label>
        ${field('directorClass','年级与班级',40)}
      </div>
      ${field('directorContact','导演联系方式（选填）',160,false)}
      ${p.track==='ai'?`<h3>AI 影像单元专项说明</h3>
        <div class="two-fields">${select('method','创作方式',methods)}${field('mainTools','主要工具',160)}</div>
        <p class="help">在使用 AI 的环节填写工具名称，未使用的留空。投稿时另附《AI 创作过程说明》。</p>
        <div class="two-fields">${toolsUsed.map((label,i)=>field('tool'+i,label,120,false)).join('')}</div>
        <div class="two-fields">${box('prompt','提示词示例',600)}${box('effect','期望效果',300)}</div>
        <fieldset class="entry-work"><legend>人工干预与再创作环节</legend>
        ${interventions.map((v,i)=>`<label class="choice-line"><input type="checkbox" name="step${i}" ${d['step'+i]?'checked':''}><span>${v}</span></label>`).join('')}
        ${field('other','其他（请说明）',100,false)}</fieldset>
        ${box('intervention','人工干预与再创作简述（100 字以内）',100)}
        ${box('sources','素材来源与授权说明',600)}
      `:''}
      <h3>承诺与授权</h3>
      <ol>${pledges.map(s=>'<li>'+s+'</li>').join('')}</ol>
      <p class="help">请全体成员核对并本人签名。也可下载后手写签名，再上传签名版 PDF。</p>
      ${box('signatures','团队全体成员签名',2000,false)}
      ${input({name:'date',type:'date',label:'登记表提交日期',value:d.date})}
      <div class="actions">
        <button type="submit" value="download" class="btn ${attach?'secondary':'primary'}">${icon('download',16)}下载登记表 PDF</button>
        ${attach?`<button type="submit" value="attach" class="btn primary">${icon('file',16)}生成并添加 PDF</button>`:''}
      </div>
    </form></div>`;
}

// Keep unfinished entries in this tab only. Signatures must be entered afresh.
export function openEntry(p,stage,{attach,afterDownload}={}){
  const account=accountKey();
  const key=account+':entry:'+JSON.stringify([p.id||filmName(p),p.track,stage]);
  const roster=JSON.stringify([p.crew,p.leader,p.contact]),prior=read(key,null,true);
  const d={...defaults(p),...(prior?.roster===roster?prior.fields:{}),signatures:''};
  showDialog(entryMarkup(p,d,!!attach),'entry-dialog');
  const form=getDialog().querySelector('#entry-form');
  const values=()=>Object.fromEntries(Array.from(new FormData(form),([k,v])=>[k,v.trim()]));
  form.addEventListener('input',e=>{
    if(e.target.name==='director'){
      const row=directors(p)[e.target.value];
      form.elements.directorClass.value=row?.className||'';
      form.elements.directorContact.value=row?.email||(row?.name===p.leader?p.contact:'')||'';
    }
    const fields=values();
    delete fields.signatures;
    store(key,{roster,fields},true);
  });
  form.addEventListener('submit',async e=>{
    e.preventDefault();
    if(form.inert||accountKey()!==account)return;
    const data=values(),adding=e.submitter?.value==='attach';
    if(adding&&(!data.signatures||!data.date)){
      form.elements[data.signatures?'date':'signatures'].focus();
      return notify('请填写签名和提交日期，或下载后签名再上传。','error');
    }
    working(e.submitter);form.inert=true;
    try{
      const file=await entryFile(p,data);
      if(!form.isConnected||!getDialog().open||accountKey()!==account)return;
      if(adding){
        closeDialog();
        await attach(file);
      }else{
        downloadBlob(file,file.name);
        afterDownload?.();
      }
    }catch(error){notify(error.message,'error')}
    finally{form.inert=false;working(e.submitter,false)}
  });
}
