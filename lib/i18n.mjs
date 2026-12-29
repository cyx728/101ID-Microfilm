import {english} from './english.mjs';

// Translation is strictly a presentation layer. Never rewrite control values,
// serialized records, file objects, editor contents or user-supplied markup.
const preference='101id-microfilm-language';
const labels=['aria-label','aria-description','aria-valuetext','title','placeholder','alt'];
const han=/\p{Script=Han}/u;
const compact=text=>text.trim().replace(/\s+/gu,' ');
const lookup=value=>Object.hasOwn(english,value)?english[value]:undefined;
const index=new Map();
for(const phrase of Object.keys(english)){
  const list=index.get(phrase[0])||[];
  list.push(phrase);index.set(phrase[0],list);
}
for(const list of index.values())list.sort((a,b)=>b.length-a.length);
const punctuation={'，':', ','。':'.','、':', ','（':' (','）':')','：':': ','？':'?','！':'!','「':'“','」':'”','《':'“','》':'”'};
function formatMessage(text){
  const substitutions=[
    [/^已集齐 (\d+) \/ (\d+) 张$/, '$1 / $2 collected'],
    [/^已收进插画册 · (\d+) 张$/, '$1 added to your album'],
    [/^已选 (\d+) 条$/, '$1 selected'],
    [/^(\d+) \/ (\d+) 项完成$/, '$1 / $2 complete'],
    [/^已完成 (\d+) \/ (\d+) 项$/, '$1 / $2 complete'],
    [/^共 (\d+) 项资源$/, '$1 resources'],
    [/^第\s*(\d+)\s*位校内成员姓名$/, 'School member $1'],
    [/^姓名\s*(\d+)$/, 'Name $1'],
    [/^作品已提交\s*(\d+)\s*次$/, '$1 submissions'],
    [/^第\s*(\d+)\s*页$/, 'Page $1'],
    [/^查看第 (\d+) 号插画，(.+)$/,(_,id,title)=>'View #'+id+', '+(lookup(title)||title)],
    [/^查看插画 (.+)$/,(_,title)=>'View '+(lookup(title)||title)],
    [/^(.+)的任务进度$/, 'Task progress for $1'],
    [/^(.+)的各阶段任务$/, 'Stages for $1'],
    [/^当前作品 (.+)，点击切换$/, 'Current film · $1. Select to switch.'],
    [/^个人主页 · (.+)$/, 'Profile · $1'],
    [/^查看《(.+)》的作品详情$/, 'View details for “$1”'],
    [/^下载(.+\.[a-z0-9]{1,9})$/i, 'Download $1'],
    [/^撤下草稿(.+)$/, 'Remove draft $1'],
    [/^展示插画，(.+)$/,(_,name)=>'Featured artwork, '+(lookup(name)||name)],
    [/^(首轮 Priority|第二轮提交) · ([\d.]+) 截止$/,(_,round,date)=>lookup(round)+' · Due '+date],
    [/^继续创作《(.+)》$/, 'Continue “$1”'],
    [/^(.+) · 北京一零一中国际部第二届微电影节$/,(_,page)=>(lookup(page)||page)+' · '+english['北京一零一中国际部第二届微电影节']],
    [/^请使用 (.+) 格式。$/, 'Use $1 format.'],
    [/^文件超过 (.+)，请压缩后重试。$/, 'This file exceeds $1. Compress it and try again.'],
    [/^还需上传(.+)。$/,(_,items)=>'Still required · '+items.split('、').map(v=>lookup(v)||v).join(', ')+'.'],
    [/^((?:播放|暂停))背景音乐《光落幕起》$/,(_,action)=>english[action]+' '+english['背景音乐《光落幕起》']],
    [/^(.+) · 已获得 (\d+) 次$/,(_,s,n)=>s+' · Collected '+n+' times'],
    [/^(\d+) 张$/, '$1 cards'],
    [/^([\d.]+) 分 ([\d.]+) 秒$/, '$1 min $2 sec']
  ];
  for(const [re,replacement] of substitutions)if(re.test(text))return text.replace(re,replacement);
}
export function translate(text){
  if(!text||!han.test(text))return text;
  const value=compact(text);
  let result=lookup(value)||formatMessage(value);
  if(!result){
    // Dynamic counters and progress notices consist of translated fragments
    // separated by numbers, dates, paths or punctuation. Longest match first.
    let translated='',matched=false;
    for(let i=0;i<value.length;){
      const ch=value[i];
      const word=index.get(ch)?.find(k=>value.startsWith(k,i));
      if(!word){
        translated+=punctuation[ch]||ch;i++;continue;
      }
      const en=english[word];
      if(/[\w)]$/.test(translated)&&/^[\w“]/.test(en))translated+=' ';
      translated+=en;i+=word.length;matched=true;
      if(/[a-zA-Z0-9)\]]/.test(value[i]||'')&&!/[\s#/(]$/.test(en))translated+=' ';
    }
    if(!matched)return text;
    result=translated.replace(/\s+([.,?!)”])/g,'$1').replace(/\s{2,}/g,' ').trim();
  }
  return text.match(/^\s*/)[0]+result+text.match(/\s*$/)[0];
}

const skip='script,style,noscript,textarea,code,pre,[translate="no"],[data-select-project] option';
const originals=new WeakMap();
let active=false;
export const isEnglish=()=>active;
function localize(node,attr=''){
  const value=attr?node.getAttribute(attr):node.data;
  if(!value)return;
  const pair=originals.get(node)?.get(attr);
  if(active&&pair?.en===value)return;
  let next;
  if(!active){
    if(!pair||value!==pair.en)return;
    next=pair.zh;originals.get(node).delete(attr);
  }else{
    next=(!attr&&node.parentElement?.dataset?.en)||translate(value);
    if(next===value)return;
    if(!originals.has(node))originals.set(node,new Map());
    originals.get(node).set(attr,{zh:value,en:next});
  }
  if(attr)node.setAttribute(attr,next);
  else node.data=next;
}
function visit(node){
  if(node.nodeType===3){
    if(!node.parentElement?.closest(skip))localize(node);
    return;
  }
  if(node.nodeType!==1||node.closest('[translate="no"]'))return;
  if(node.hasAttribute('data-language')){
    const label=active?'切换到中文':'Switch to English';
    const text=active?'中':'EN';
    if(node.textContent!==text)node.textContent=text;
    if(node.title!==label)node.title=label;
    if(node.getAttribute('aria-label')!==label)node.setAttribute('aria-label',label);
    node.lang=active?'zh-CN':'en';
    return;
  }
  if(node.matches('script,style,svg,code,pre,noscript'))return;
  for(const name of labels)if(node.hasAttribute(name)&&!(name==='aria-label'&&node.hasAttribute('data-work-id')))localize(node,name);
  if(node.matches('meta[name="description"]'))localize(node,'content');
  if(node.matches(skip))return;
  for(const child of node.childNodes)visit(child);
}
function change(value){
  active=value==='en';
  document.documentElement.lang=active?'en':'zh-CN';
  visit(document.head);visit(document.body);
}
export function setupLanguage(){
  let initial='zh';
  try{initial=localStorage.getItem(preference)||initial}catch{}
  change(initial);
  document.addEventListener('click',event=>{
    const button=event.target.closest('[data-language]');
    if(!button)return;
    const value=active?'zh':'en';
    change(value);
    try{localStorage.setItem(preference,value)}catch{}
  });
  window.addEventListener('storage',event=>{if(event.key===preference)change(event.newValue)});
  const observer=new MutationObserver(events=>{
    if(!active)return;
    const changed=new Set();
    for(const event of events){
      if(event.type==='childList')for(const node of event.addedNodes)changed.add(node);
      else changed.add(event.target);
    }
    for(const node of changed){
      if(!node.isConnected||changed.has(node.parentNode))continue;
      if(node.nodeType===3&&node.parentElement?.hasAttribute('data-language'))continue;
      visit(node);
    }
  });
  observer.observe(document.documentElement,{childList:true,subtree:true,characterData:true,attributes:true,attributeFilter:labels});
}
