// A small allow-list renderer shared by web previews and text exports. No raw
// HTML, images, embeds, automatic network requests or executable link schemes.
const escape=s=>s.replace(/[&<>"']/g,x=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[x]);
function safeLink(value){
  if(!/^https?:\/\/[^\s\\<>"']+$/i.test(value))return '';
  try{
    const url=new URL(value);
    return url.username||url.password?'':url.href;
  }catch{return ''}
}
const marks={'**':'strong','__':'strong','*':'em','_':'em','~~':'del','`':'code'};
function inline(value,plain,depth=0){
  const literal=plain?v=>v:escape;
  if(depth>=4)return literal(value);
  const tokens=/\\([\\`*_[\]()~#>-])|\[([^\]\n]{1,512})\]\(([^()\n]{1,2048})\)|(`)([^`\n]+)`|(\*\*|__|~~|\*|_)(?=\S)([^\n]*?\S)\6/gu;
  let out='',cursor=0;
  for(const m of value.matchAll(tokens)){
    out+=literal(value.slice(cursor,m.index));cursor=m.index+m[0].length;
    if(m[1]){out+=literal(m[1]);continue}
    if(m[2]){
      const link=safeLink(m[3]);
      if(!link){out+=literal(m[0]);continue}
      out+=plain?m[2]+' ('+m[3]+')':`<a href="${escape(link)}" target="_blank" rel="noopener noreferrer nofollow" referrerpolicy="no-referrer">${escape(m[2])}</a>`;
      continue;
    }
    const mark=m[4]||m[6];
    if(mark.startsWith('_')&&(/[a-z0-9]/i.test(value[m.index-1]||'')||/[a-z0-9]/i.test(value[cursor]||''))){
      out+=literal(m[0]);continue;
    }
    const tag=marks[mark],body=m[4]?literal(m[5]):inline(m[7],plain,depth+1);
    out+=plain?body:'<'+tag+'>'+body+'</'+tag+'>';
  }
  return out+literal(value.slice(cursor));
}
function render(source,plain){
  const out=[],lines=String(source??'').replace(/\r\n?/g,'\n').split('\n');
  let list='',fence=null;
  const close=()=>{if(list&&!plain)out.push('</'+list+'>');list=''};
  function code(){
    const text=fence.join('\n');
    out.push(plain?text:'<pre><code>'+escape(text)+'</code></pre>');fence=null;
  }
  for(const line of lines){
    if(/^\s*```/.test(line)){close();if(fence)code();else fence=[];continue}
    if(fence){fence.push(line);continue}
    const item=line.match(/^\s*([-+*]|\d{1,4}[.)])\s+(\[[ xX]\]\s+)?(.+)$/);
    if(item){
      const kind=/^\d/.test(item[1])?'ol':'ul';
      if(list!==kind){close();list=kind;if(!plain)out.push('<'+list+'>')}
      const marked=/[xX]/.test(item[2]);
      const tick=!item[2]?'':plain?(marked?'[x] ':'[ ] '):
        '<span class="md-check" role="checkbox" aria-readonly="true" aria-checked="'+marked+'"></span> ';
      const text=tick+inline(item[3],plain);
      out.push(plain?item[1]+' '+text:'<li>'+text+'</li>');continue;
    }
    close();
    if(!line.trim()){out.push(plain?'':'<br>');continue}
    if(/^\s*(---+|\*\*\*+)\s*$/.test(line)){out.push(plain?'—':'<hr>');continue}
    const heading=line.match(/^\s{0,3}(#{1,6})\s+(.+)$/);
    const quote=line.match(/^\s*>\s?(.*)$/);
    const tag=heading?'h'+Math.min(6,heading[1].length+2):quote?'blockquote':'p';
    const text=inline(heading?.[2]??quote?.[1]??line,plain);
    out.push(plain?text:'<'+tag+'>'+text+'</'+tag+'>');
  }
  close();if(fence)code();
  return out.join(plain?'\n':'');
}
export const markdownText=source=>render(source,true);
export const markdown=source=>render(source,false);
export const rich=source=>'<div class="rich-text" translate="no">'+markdown(source)+'</div>';
