import {read,store} from './browser.mjs';
import {accountKey} from './data.mjs';
import {templateKey} from './progress.mjs';
import {editor} from './editor.mjs';
import {FILES,filmName} from './rules.mjs';
import {outlineSections,processSections,materialFile,materialHints,processDefaults} from './material-form.mjs';
import {showDialog,closeDialog,getDialog,esc,input,icon,downloadBlob,notify,working} from './ui.mjs';

const shortFields={author:120,duration:80,position:120};
function controls(fields,values,prefix=''){
  return fields.map(([key,label,placeholder])=>{
    const name=prefix+key,value=values[key]||'';
    return Object.hasOwn(shortFields,key)
      ?input({name,label,placeholder,value,max:shortFields[key]})
      :editor(name,label,value,placeholder,2000,3);
  }).join('');
}
function clipMarkup(clip,index){
  return `<fieldset class="material-clip stack-form" data-clip="${index}">
    <legend><span>关键片段记录</span> <span data-number>${index+1}</span></legend>
    ${controls(processSections[1][1],clip,'clip-'+index+'-')}
    <button type="button" class="text-link" data-remove-clip>${icon('close',16)}删除此片段</button>
  </fieldset>`;
}
export function materialMarkup(p,kind,d,attach){
  const ai=kind==='process',sections=ai?processSections:outlineSections;
  return `<div class="modal-content">
    <h2 id="dialog-title">${FILES[kind].label}</h2>
    <p class="entry-heading"><strong translate="no">${esc(filmName(p))}</strong><span>${esc(p.genre)}</span></p>
    <p class="help">${materialHints[kind]}</p>
    <p class="help">同一部作品的草稿保存在本标签页。重新生成并添加 PDF 后才会更新投稿附件。</p>
    <form class="stack-form" id="material-form" autocomplete="off">
      <h3>${sections[0][0]}</h3>
      ${ai?'':`<div class="material-lead"><span>负责人</span> <strong translate="no">${esc(p.leader)}</strong></div>`}
      ${controls(sections[0][1],d)}
      ${ai?`<div class="stack-form" data-clips>${d.clips.map(clipMarkup).join('')}</div>
        <button type="button" class="btn secondary small" data-add-clip>${icon('plus',16)}添加关键片段</button>`:
        `<h3>${sections[1][0]}</h3>${controls(sections[1][1],d)}`}
      <h3>${sections[2][0]}</h3>
      ${controls(sections[2][1],d)}
      <div class="actions">
        <button type="submit" value="download" class="btn ${attach?'secondary':'primary'}">${icon('download',16)}下载 PDF</button>
        ${attach?`<button type="submit" value="attach" class="btn primary">${icon('file',16)}生成并添加 PDF</button>`:''}
      </div>
    </form></div>`;
}

export function openMaterial(p,stage,kind,attach){
  const account=accountKey(),key=templateKey(p,kind);
  const ai=kind==='process';
  const prior=read(templateKey(p,'form',stage),null,true);
  const legacy=prior?.roster===JSON.stringify([p.crew,p.leader,p.contact])?prior.fields:undefined;
  const draft=read(key,null,true)??(ai?processDefaults(p,legacy):{});
  showDialog(materialMarkup(p,kind,draft,!!attach),'entry-dialog material-dialog');
  const form=getDialog().querySelector('#material-form');
  const clips=form.querySelector('[data-clips]');
  function values(){
    const pick=(fields,prefix='')=>Object.fromEntries(fields.map(([k])=>[k,form.elements[prefix+k].value]));
    if(!ai)return pick(outlineSections.flatMap(([,fields])=>fields));
    return {...pick(processSections[0][1]),...pick(processSections[2][1]),
      clips:Array.from(clips.children,node=>pick(processSections[1][1],'clip-'+node.dataset.clip+'-'))};
  }
  const save=()=>{if(account===accountKey())store(key,values(),true)};
  form.addEventListener('input',save);
  if(ai){
    let next=draft.clips.length;
    const numberClips=()=>Array.from(clips.children).forEach((node,i)=>{
      node.querySelector('[data-number]').textContent=i+1;
      node.querySelector('[data-remove-clip]').hidden=clips.childElementCount===1;
    });
    numberClips();
    form.querySelector('[data-add-clip]').addEventListener('click',()=>{
      clips.insertAdjacentHTML('beforeend',clipMarkup({},next++));
      numberClips();save();
      clips.lastElementChild.querySelector('input').focus();
    });
    clips.addEventListener('click',event=>{
      const node=event.target.closest('[data-remove-clip]')?.closest('[data-clip]');
      if(!node||clips.childElementCount<=1)return;
      if([...node.querySelectorAll('input,textarea')].some(c=>c.value.trim())&&
        !window.confirm(document.documentElement.lang==='en'?'Delete this scene and its notes?':'删除这个片段及其填写内容？'))return;
      node.remove();numberClips();save();
    });
  }
  form.addEventListener('submit',async event=>{
    event.preventDefault();
    if(form.inert||accountKey()!==account)return;
    const adding=attach&&event.submitter?.value==='attach';
    working(event.submitter);form.inert=true;
    try{
      const file=await materialFile(p,kind,values());
      if(!form.isConnected||!getDialog().open||accountKey()!==account)return;
      if(adding){closeDialog();await attach(file)}
      else downloadBlob(file,file.name);
    }catch(error){notify(error.message,'error')}
    finally{form.inert=false;working(event.submitter,false)}
  });
}
