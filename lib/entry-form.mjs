// Formal entry details belong to the attached PDF. They never change the
// project snapshot used to verify existing acknowledgements and receipts.
import {filmName,languageFields,validateProject} from './rules.mjs';
import {clean} from './print.mjs';
import {printEntry} from './entry-print.mjs';
import {markdownText} from './markdown.mjs';

export const methods=['AI 生成主导','人机协同主导'];
export const aspects=['横屏 16:9','竖屏 9:16'];
export const entryIntro='请与成片一并提交本表。首轮于 2027 年 3 月 29 日截止，第二轮于 5 月 21 日截止。未填意向报名表也可参赛。';
export const materialNotes=[
  '申报「AI 影像单元」须另附《AI 创作过程说明》，写明创作意图、工具与用途、关键片段记录、素材来源与权限、主创分工等，用于确认作者主体性。',
  '建议随附《作品大纲》，便于导师了解创作构想与拍摄计划。'
];
export const pledges=[
  '本作品由团队独立原创完成，不涉及任何抄袭或侵权纠纷。',
  '本作品未曾公开发布、转载、参赛或展演，且未跨赛道重复投稿。',
  '已如实说明 AI 工具使用情况、人工干预环节与素材来源，不存在未授权素材与肖像使用。',
  '全体成员均为北京一零一中在校学生或教师。',
  '作品内容积极健康，符合法律法规及学校行为规范。',
  '同意组委会对作品进行非商业性展映、宣传与存档。'
];
export const directors=p=>{
  const crew=[...(p.crew||[])];
  if(!crew.some(row=>row.name===p.leader))crew.push({name:p.leader,className:'',email:''});
  return crew;
};
export function defaults(p){
  const names=languageFields(p,'description');
  const crew=directors(p);
  const marked=crew.filter(r=>/(^|[、，,/ &])(?:导演|director)($|[、，,/ &])/i.test(r.role||''));
  const lead=marked.length===1?marked[0]:crew.length===1?crew[0]:null;
  return {director:lead?String(crew.indexOf(lead)):'',directorClass:lead?.className||'',
    directorContact:lead?.email||(lead?.name===p.leader?p.contact:'')||'',
    aspect:aspects[0],summary:markdownText(names.zh||names.en||'')};
}
// Keys are source roster positions. Names may repeat, and changing the director
// changes the order of printed rows but must never change who drew a signature.
export function entryOrder(p,director){
  if(!/^\d+$/.test(director)||!directors(p)[director])return [];
  return [+director,...(p.crew||[]).map((_,i)=>i).filter(i=>i!==+director)];
}
export function entryCrew(p,d){
  const rows=directors(p),order=entryOrder(p,d.director);
  if(!order.length)throw new Error('请选择导演。');
  return order.map((i,n)=>{
    const row=rows[i],role=row.role||'';
    if(n)return {...row,email:d['contact-'+i]??row.email};
    return {...row,className:d.directorClass||row.className,email:d.directorContact??row.email,
      role:/(^|[、，,/ &])(?:导演|director)($|[、，,/ &])/i.test(role)?role:['导演',role].filter(Boolean).join('、')};
  });
}
export function entryIssue(p,d){
  if(!/^\d+$/.test(d.director)||!directors(p)[d.director])return '请选择导演。';
  if(!clean(d.directorClass))return '请填写导演的年级与班级或身份。';
  if(!/^\d{1,4}$/.test(d.minutes)||!/^[0-5]?\d$/.test(d.seconds)||!(+d.minutes||+d.seconds))return '请填写实际片长，秒数为 0 至 59。';
  if(!aspects.includes(d.aspect))return '请选择作品画幅。';
  const summary=clean(markdownText(d.summary||''));
  if(!summary||Array.from(summary).length>150)return '请填写 150 字以内的作品简介或创作理念。';
  if(p.track==='ai'){
    if(!methods.includes(d.method)||!clean(d.mainTools))return '请填写 AI 创作方式与主要工具。';
  }
  return '';
}
export function materialName(p,label,author){
  const safe=s=>clean(s).replace(/[<>:"/\\|?*\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/g,'-');
  const suffix='》'+label+'_'+safe(author)+'.pdf';
  let title=safe(filmName(p));
  while(title.length+suffix.length>179)title=title.slice(0,-1);
  return '《'+title.replace(/[\ud800-\udbff]$/,'')+suffix;
}
export const entryName=(p,d)=>materialName(p,'作品登记表',entryCrew(p,d)[0].name);
export async function entryFile(p,d,signatures=new Map()){
  const error=validateProject(p)||entryIssue(p,d);
  if(error)throw new Error(error);
  const bytes=await printEntry({
    ...d,title:filmName(p),track:p.track,summary:markdownText(d.summary),
    methodIndex:methods.indexOf(d.method),aspectIndex:aspects.indexOf(d.aspect),
    crew:entryCrew(p,d),signatures:entryOrder(p,d.director).map(i=>signatures.get(i))
  });
  return new File([bytes],entryName(p,d),{type:'application/pdf'});
}
