// Formal entry details belong to the attached PDF. They never change the
// project snapshot used to verify existing acknowledgements and receipts.
import {TRACKS,filmName,languageFields,validateProject} from './rules.mjs';
import {clean,printDocument} from './print.mjs';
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
export function entryCrew(p,d){
  const rows=directors(p),director=rows[d.director];
  if(!director||!rows.includes(director))throw new Error('请选择导演。');
  const role=director.role||'';
  return [{...director,className:d.directorClass||director.className,email:d.directorContact??director.email,
    role:/(^|[、，,/ &])(?:导演|director)($|[、，,/ &])/i.test(role)?role:['导演',role].filter(Boolean).join('、')},
    ...(p.crew||[]).flatMap((row,i)=>row===director?[]:[{...row,email:d['contact-'+i]??row.email}])];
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
export async function entryFile(p,d){
  const error=validateProject(p)||entryIssue(p,d);
  if(error)throw new Error(error);
  const crew=entryCrew(p,d),ai=p.track==='ai';
  const bytes=await printDocument({
    heading:'作品登记表',title:filmName(p),caption:'GOLDEN LOTUS AWARD    /    FILM ENTRY',
    footer:'本表为参赛资格认定的正式材料。签名可为电子签名或手写签名扫描件。'
  },async({section,field,table,keep})=>{
    await field('提交说明',entryIntro);
    section('01','作品信息');
    await field('作品名称',filmName(p),true);
    await field('投稿板块',TRACKS[p.track].title+(p.track==='showcase'?'（非竞赛）':''));
    if(ai)await field('创作方式',d.method+'    /    主要工具 '+d.mainTools);
    await field('作品时长与画幅',Number(d.minutes)+' 分 '+Number(d.seconds)+' 秒    /    '+d.aspect);
    await field('作品简介 / 创作理念',markdownText(d.summary));
    keep(130);
    section('02','团队成员信息');
    await table(['序号','姓名','年级与班级 / 身份','在本作品中的分工','联系方式'],
      crew.map((r,i)=>[String(i+1),r.name,r.className,r.role||'—',r.email||'—']),[42,118,228,336]);
    keep(138);
    section('03','附加材料提示');
    await field('AI 创作过程说明',materialNotes[0]);
    await field('作品大纲',materialNotes[1]);
    keep(348);
    section('04','承诺与授权');
    await field('作品名称',filmName(p));
    await field('全体成员承诺',pledges.map((t,i)=>'（'+(i+1)+'）'+t).join('\n'));
    keep(108);
    await field('团队全体成员签名',clean(d.signatures)||'______________________________\n\n______________________________');
    await field('提交日期',d.date||'________ 年 ______ 月 ______ 日');
  });
  return new File([bytes],entryName(p,d),{type:'application/pdf'});
}
