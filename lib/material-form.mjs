// The web editors and printable copies use the same field order as the Word guides.
import {FILES,filmName,validateProject} from './rules.mjs';
import {materialName} from './entry-form.mjs';
import {clean,printDocument} from './print.mjs';
import {markdownText} from './markdown.mjs';

export const outlineSections=[
  ['故事起点',[
    ['duration','预计时长','例如 6 分 30 秒'],
    ['logline','一句话梗概','谁遇到了什么事？这件事让人物、关系或环境发生了什么变化？'],
    ['motivation','创作动机','是什么促使你拍下这个故事？希望观众带走什么问题？']
  ]],
  ['叙事与影像',[
    ['setting','人物与场景','列出主要人物或拍摄对象，说明故事发生的时间和地点。'],
    ['opening','开场','第一组画面或声音将如何带观众进入故事？'],
    ['development','发展','简述关键事件、矛盾或观察线索，以及它们怎样推动影片。'],
    ['ending','结尾','用什么行动、镜头或声音收尾？它与开场有什么联系？'],
    ['design','视听设计','记录镜头、色彩、声音、节奏或动画方法上的重要选择。']
  ]],
  ['制作安排',[
    ['plan','分工与计划','记录各环节的负责人、时间安排、器材和需要确认的授权。']
  ]]
];
export const processSections=[
  ['作者与创作目标',[
    ['author','作者或团队',''],
    ['intent','创作意图','作品想表达什么？哪些想法、人物和视听设计来自你的创作？'],
    ['tools','工具与用途','写明实际使用的工具、版本（如已知）及各自承担的工作。']
  ]],
  ['关键片段记录',[
    ['position','片段位置','时间码或镜号'],
    ['purpose','画面与声音的作用','这个片段在影片中起什么作用？'],
    ['input','创作输入','概述脚本、草图、参考素材或提示词的来源和设计。'],
    ['selection','生成与取舍','比较不同版本。写下保留、舍弃或重做的原因。'],
    ['changes','人工修改','描述你对画面、镜头衔接、声音或时长做出的具体修改。'],
    ['result','最终呈现','说明修改如何影响叙事、人物或观众感受。']
  ]],
  ['素材与责任',[
    ['sources','来源与权限','列出主要素材和生成内容的来源、授权或使用条件。'],
    ['credits','主创分工','写明各成员的具体贡献，并列出可以说明创作过程的附件。']
  ]]
];
export const materialHints={
  outline:'纪录片可以按观察线索或采访问题组织大纲。实验影像也可以按段落描述画面和声音的变化。',
  process:'可按镜头添加关键片段记录。建议附上版本对照，并隐去与创作无关的个人信息。'
};
export function processDefaults(p,legacy={}){
  const tools=[legacy.mainTools,...Array.from({length:5},(_,i)=>legacy['tool'+i])].filter(Boolean);
  return {author:p.team||p.leader,tools:[...new Set(tools)].join('、'),sources:legacy.sources||'',
    clips:[{input:legacy.prompt||'',purpose:legacy.effect||'',changes:legacy.intervention||''}]};
}
const plain=value=>clean(markdownText(value||''));
const hasContent=(fields,values)=>fields.some(([name])=>!['author','duration','tools'].includes(name)&&plain(values[name]));
export async function materialFile(p,kind,d){
  const issue=validateProject(p);
  if(issue)throw new Error(issue);
  const ai=kind==='process';
  if(ai?p.track!=='ai':kind!=='outline')throw new Error('当前阶段或单元不接收这类文件。');
  const sections=ai?processSections:outlineSections;
  const clips=ai?(d.clips||[]).filter(clip=>hasContent(sections[1][1],clip)):[];
  if(!clips.length&&!sections.some(([,fields],i)=>(!ai||i!==1)&&hasContent(fields,d)))
    throw new Error('请先填写创作内容，再生成 PDF。');
  const heading=FILES[kind].label;
  const bytes=await printDocument({
    heading,title:filmName(p),caption:ai?'AI CREATIVE PROCESS':'FILM OUTLINE',
    footer:ai?'AI 影像单元 / 创作过程说明':'作品大纲 / 创作参考'
  },async({section,field,keep})=>{
    const write=async(fields,values)=>{
      for(const [name,label] of fields)await field(label,plain(values[name]));
    };
    section('01',sections[0][0]);
    await field(ai?'作品名称':'暂定片名',filmName(p),true);
    if(!ai){await field('负责人',p.leader);await field('作品类型',p.genre)}
    await write(sections[0][1],d);
    if(ai){
      for(const [i,clip] of (clips.length?clips:[{}]).entries()){
        keep(118);
        section('02',sections[1][0]+(clips.length>1?' / '+(i+1):''));
        await write(sections[1][1],clip);
      }
    }else{
      section('02',sections[1][0]);
      await write(sections[1][1],d);
    }
    keep(ai?108:80);
    section('03',sections[2][0]);
    await write(sections[2][1],d);
  });
  return new File([bytes],materialName(p,heading,p.leader),{type:'application/pdf'});
}
