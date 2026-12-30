import {directors,defaults,entryFile,entryIntro,materialNotes,methods,aspects,pledges} from './entry-form.mjs';
import {signatureFields,setupSignatures} from './entry-signatures.mjs';
import {editor} from './editor.mjs';
import {DOCUMENTS,resourceName,resourceUrl} from './content.mjs';
import {read,store} from './browser.mjs';
import {showDialog,closeDialog,getDialog,esc,input,option,icon,downloadBlob,notify,working} from './ui.mjs';
import {filmName,TRACKS} from './rules.mjs';
import {accountKey} from './data.mjs';
import {templateKey} from './progress.mjs';

export function entryMarkup(p,d,attach){
  const field=(name,label,max=100,required=true,extra='')=>input({name,label,max,required,value:d[name],extra});
  const select=(name,label,items)=>`<label class="field"><span>${label} <b>*</b></span><select name="${name}" required>
      <option value="">请选择</option>${items.map(v=>option(v,v,d[name])).join('')}</select></label>`;
  const duration=(name,label,max)=>field(name,label,max,true,`inputmode="numeric" pattern="${max===2?'[0-5]?[0-9]':'[0-9]{1,4}'}"`);
  return `<div class="modal-content">
    <h2 id="dialog-title">作品登记表</h2>
    <p class="entry-heading"><strong translate="no">${esc(filmName(p))}</strong><span>${TRACKS[p.track].title}</span></p>
    <p class="help">${entryIntro}</p>
    <form class="stack-form" id="entry-form" autocomplete="off">
      <h3>作品信息</h3>
      ${p.track==='ai'?`<div class="two-fields">${select('method','创作方式',methods)}${field('mainTools','主要工具',160)}</div>`:''}
      <div class="entry-time">${duration('minutes','分钟',4)}${duration('seconds','秒',2)}${select('aspect','作品画幅',aspects)}</div>
      ${editor('summary','作品简介 / 创作理念（150 字以内） *',d.summary,'',150)}
      <h3>团队成员信息</h3>
      <p class="help">自动带入作品成员，导演排在首行。这里的联系方式只填入本表，不用于绑定账号。</p>
      <div class="two-fields">
        <label class="field"><span>导演 <b>*</b></span><select name="director" required><option value="">请选择</option>
          ${directors(p).map((r,i)=>`<option translate="no" value="${i}" ${d.director===String(i)?'selected':''}>${esc([r.name,r.className,r.role].filter(Boolean).join(' / '))}</option>`).join('')}
        </select></label>
        ${field('directorClass','年级与班级 / 身份',40)}
      </div>
      ${field('directorContact','导演联系方式（选填）',254,false)}
      ${p.crew?.length?`<details class="entry-contacts"><summary>核对其他成员的分工和联系方式</summary>
        ${p.crew.map((r,i)=>`<label class="field" data-member="${i}" ${d.director===String(i)?'hidden':''}>
          <span translate="no">${esc([r.name,r.className,r.role].filter(Boolean).join(' / '))}</span>
          <input name="contact-${i}" type="text" maxlength="254" value="${esc(d['contact-'+i]??r.email)}" placeholder="联系方式（选填）">
        </label>`).join('')}</details>`:''}
      <h3>附加材料提示</h3>
      <ol>${materialNotes.map(s=>'<li>'+s+'</li>').join('')}</ol>
      <div class="actions">${(p.track==='ai'?['process','outline']:['outline']).map(key=>`<a class="text-link" href="${resourceUrl(DOCUMENTS[key])}" download="${resourceName(DOCUMENTS[key])}">${icon('download',15)} ${DOCUMENTS[key].name}</a>`).join('')}</div>
      <h3>承诺与授权</h3>
      <ol>${pledges.map(s=>'<li>'+s+'</li>').join('')}</ol>
      ${signatureFields()}
      ${input({name:'date',type:'date',label:'登记表提交日期',value:d.date})}
      <p class="help">可先下载登记表，线下签名后再上传。在线添加 PDF 前，请全员签名并填写提交日期。</p>
      <div class="actions">
        <button type="submit" value="download" class="btn ${attach?'secondary':'primary'}">${icon('download',16)}下载登记表 PDF</button>
        ${attach?`<button type="submit" value="attach" class="btn primary">${icon('file',16)}生成并添加 PDF</button>`:''}
      </div>
    </form>
    <div class="entry-job" role="status" hidden>
      <div><span data-building>正在生成登记表 PDF</span><span data-uploading hidden>正在添加登记表 PDF</span> <span data-percent></span></div>
      <progress max="100"></progress>
    </div></div>`;
}

// Keep unfinished entries in this tab only. Signatures must be entered afresh.
export function openEntry(p,stage,{attach,afterDownload}={}){
  const account=accountKey();
  const key=templateKey(p,'form',stage);
  const roster=JSON.stringify([p.crew,p.leader,p.contact]),prior=read(key,null,true);
  const saved=prior?.roster===roster?prior.fields:{};
  const d={...defaults(p),...saved};
  showDialog(entryMarkup(p,d,!!attach),'entry-dialog');
  const form=getDialog().querySelector('#entry-form');
  const job=getDialog().querySelector('.entry-job');
  function progress(percent){
    const uploading=Number.isFinite(percent);
    job.querySelector('[data-building]').hidden=uploading;
    job.querySelector('[data-uploading]').hidden=!uploading;
    job.querySelector('[data-percent]').textContent=uploading?percent+'%':'';
    const bar=job.querySelector('progress');
    if(uploading)bar.value=percent;
    else bar.removeAttribute('value');
  }
  const signatures=setupSignatures(form,p);
  const contacts=form.querySelector('.entry-contacts');
  function refreshContacts(){
    if(!contacts)return;
    for(const field of contacts.querySelectorAll('[data-member]'))field.hidden=field.dataset.member===form.elements.director.value;
    contacts.hidden=!contacts.querySelector('[data-member]:not([hidden])');
  }
  refreshContacts();
  const values=()=>Object.fromEntries(Array.from(new FormData(form),([k,v])=>[k,v.trim()]));
  form.addEventListener('input',e=>{
    if(e.target.closest('.entry-signatures'))return;
    if(e.target.name==='director'){
      const row=directors(p)[e.target.value];
      form.elements.directorClass.value=row?.className||'';
      form.elements.directorContact.value=form.elements['contact-'+e.target.value]?.value||(row?.name===p.leader?p.contact:'')||'';
      refreshContacts();
    }
    if(['director','directorClass'].includes(e.target.name))signatures.render();
    // Retain legacy AI notes until the separate process editor has read them.
    const draft={...saved,...values()};
    delete draft.signatures;
    store(key,{roster,fields:draft},true);
  });
  form.addEventListener('submit',async e=>{
    e.preventDefault();
    if(form.inert||accountKey()!==account)return;
    const data=values(),adding=e.submitter?.value==='attach';
    const marks=signatures.collect(adding);
    if(!marks)return;
    if(adding&&!data.date){
      form.elements.date.focus();
      return notify('请填写登记表提交日期。','error');
    }
    working(e.submitter);form.inert=true;
    progress();job.hidden=false;job.scrollIntoView({block:'nearest'});
    try{
      const file=await entryFile(p,data,marks);
      if(!form.isConnected||!getDialog().open||accountKey()!==account)return;
      if(adding){
        progress(0);
        const success=await attach(file,progress);
        if(success&&form.isConnected&&accountKey()===account){
          closeDialog();
          notify('文件已添加，请核对后提交本阶段材料。');
        }
      }else{
        downloadBlob(file,file.name);
        afterDownload?.();
      }
    }catch(error){notify(error.message,'error')}
    finally{job.hidden=true;form.inert=false;working(e.submitter,false)}
  });
}
