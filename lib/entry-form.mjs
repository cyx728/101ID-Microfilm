// Formal entry details belong to the attached PDF. They never change the
// project snapshot used to verify existing acknowledgements and receipts.
import {TRACKS,filmName,languageFields,validateProject} from './rules.mjs';
import {clean,printDocument} from './print.mjs';
import {markdownText} from './markdown.mjs';

export const toolsUsed=['剧本 / 文案生成','图像 / 分镜生成','视频生成 / 补帧','音频 / 配乐生成','其他（请说明）'];
export const interventions=['剧本改写与结构设计','分镜调整','画面重绘 / 局部修改','剪辑与调色','配音与音效设计'];
export const methods=['AI 生成主导','人机协同主导'];
export const aspects=['横屏 16:9','竖屏 9:16'];
export const pledges=[
  '本作品由团队独立原创完成，不涉及任何抄袭或侵权纠纷。',
  '本作品未曾公开发布、转载、参赛或展演，且未跨赛道重复投稿。',
  '已如实说明 AI 工具使用情况、人工干预环节与素材来源，不存在未授权素材与肖像使用。',
  '全体成员均为北京一零一中在校学生。',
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
    ...rows.filter(row=>row!==director&&(p.crew||[]).includes(row))];
}
export function entryIssue(p,d){
  if(!/^\d+$/.test(d.director)||!directors(p)[d.director])return '请选择导演。';
  if(!clean(d.directorClass))return '请填写导演的年级与班级。';
  if(!/^\d{1,4}$/.test(d.minutes)||!/^[0-5]?\d$/.test(d.seconds)||!(+d.minutes||+d.seconds))return '请填写实际片长，秒数为 0 至 59。';
  if(!aspects.includes(d.aspect))return '请选择作品画幅。';
  if(!clean(d.summary)||Array.from(clean(d.summary)).length>150)return '请填写 150 字以内的作品简介或创作理念。';
  if(p.track==='ai'){
    if(!methods.includes(d.method)||!clean(d.mainTools))return '请填写 AI 创作方式与主要工具。';
    if(!toolsUsed.some((_,i)=>clean(d['tool'+i])))return '请填写至少一个使用 AI 的环节和工具。';
    if(!clean(d.prompt)||!clean(d.effect)||!clean(d.sources))return '请补齐提示词、期望效果及素材来源与授权说明。';
    if(!clean(d.intervention)||Array.from(clean(d.intervention)).length>100)return '请用 100 字以内简述人工干预与再创作。';
  }
  return '';
}
export function entryName(p,d){
  const safe=s=>clean(s).replace(/[<>:"/\\|?*\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/g,'-');
  const suffix='》作品登记表_'+safe(entryCrew(p,d)[0].name)+'.pdf';
  let title=safe(filmName(p));
  while(title.length+suffix.length>179)title=title.slice(0,-1);
  return '《'+title.replace(/[\ud800-\udbff]$/,'')+suffix;
}
export async function entryFile(p,d){
  const error=validateProject(p)||entryIssue(p,d);
  if(error)throw new Error(error);
  const crew=entryCrew(p,d),ai=p.track==='ai';
  const bytes=await printDocument({
    heading:'作品登记表',title:filmName(p),caption:'GOLDEN LOTUS AWARD    /    FILM ENTRY',
    footer:'请核对影片与登记资料。AI 影像单元须另附《AI 创作过程说明》。'
  },async({section,field,table,keep})=>{
    section('01','作品信息');
    await field('作品名称',filmName(p),true);
    await field('投稿板块',TRACKS[p.track].title+(p.track==='showcase'?'（非竞赛）':''));
    if(ai)await field('创作方式',d.method+'    /    '+d.mainTools);
    await field('作品时长与画幅',Number(d.minutes)+' 分 '+Number(d.seconds)+' 秒    /    '+d.aspect);
    await field('作品简介 / 创作理念',d.summary);
    keep(130);
    section('02','团队成员信息');
    await table(['序号','姓名','年级与班级','在本作品中的分工','联系方式'],
      crew.map((r,i)=>[String(i+1),r.name,r.className,r.role||'—',r.email||'—']),[42,122,205,320]);
    if(ai){
      keep(404);
      section('03','AI 影像单元专项说明');
      await table(['创作环节','是否使用','工具名称'],toolsUsed.map((name,i)=>{
        const value=clean(d['tool'+i]);return [name,value?'是':'否',value||'—'];
      }),[147,218]);
      await field('提示词示例',d.prompt);
      await field('期望效果',d.effect);
      const steps=interventions.filter((_,i)=>d['step'+i]);
      if(clean(d.other))steps.push(clean(d.other));
      await field('人工干预与再创作',[steps.join('、'),d.intervention].filter(Boolean).join('\n'));
      keep(80);
      await field('素材来源与授权','所用训练素材、参考图像、音乐、字体及人物肖像均为原创或已获合法授权。\n'+d.sources);
    }
    keep(272);
    section(ai?'04':'03','承诺与授权');
    await field('全体成员承诺',pledges.map((t,i)=>'（'+(i+1)+'）'+t).join('\n'));
    await field('团队全体成员签名',clean(d.signatures)||'______________________________\n\n______________________________');
    await field('提交日期',d.date||'________ 年 ______ 月 ______ 日');
  });
  return new File([bytes],entryName(p,d),{type:'application/pdf'});
}
