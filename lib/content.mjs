import { TASK_IDS, submissionTimes } from './rules.mjs';

export const siteName = '北京一零一中国际部第二届微电影节';
export const calendarUrl = './assets/resources/festival.ics?v=rounds3';
export const STAGES = [
  {
    id: 'launch', title: '电影节启幕', short: '启幕与组队', en: 'Opening', date: '2026 年 12 月 28 日',
    compact: '2026.12.28',
    intro: '从一个想拍的故事开始。确定你想参加的单元，找到一起创作的伙伴。',
    subtitle: '确定方向，组建团队',
    body: '全体在校学生和老师均可个人或组队参赛，建议每组不超过 8 人。同一作品只能选择一个单元。往届作品与轻量创作可参加影像广场展映。',
    tasks: [
      ['了解赛制与参赛资格', '区分主竞赛、AI 影像与影像广场，确认作品只投一个单元。'],
      ['确定创作方向', '用一句话写下你想拍的人物、场景或问题。'],
      ['确认团队与负责人', '个人创作也可以参加。组队时，约定负责人和主要分工。']
    ],
    placeholder: '写下你的故事构想或团队分工…', action: '记录创作计划'
  },
  {
    id: 'prepare', title: '初期报名与工作坊', short: '报名与工作坊', en: 'Workshops', date: '2026 年 12 月底至 2027 年 2 月中旬',
    compact: '2026.12 末 – 2027.02 中',
    intro: '写下作品大纲，排出拍摄计划。意向报名可选，正式参赛请在投稿时附上签名版作品登记表。',
    subtitle: '把想法写成大纲',
    body: '电影节提供 4 场经典工作坊与 2 场 AI 创作营，具体场次以组委会通知为准。可在这里提前准备大纲，投稿时选择是否随片提交，也可以上传新版。',
    tasks: [
      ['完成作品大纲', '交代主要人物、叙事结构、影像风格和预期时长。'],
      ['安排拍摄与后期时间', '按计划投稿的轮次倒排拍摄、剪辑和交片时间。'],
      ['落实分工与创作支持', '确认设备、场地和人员安排，留意工作坊与创作营通知。']
    ],
    placeholder: '记录制作进展、需要的支持或工作坊计划…', action: '提交创作进度'
  },
  {
    id: 'priority', title: '首轮 Priority 提交', short: '首轮 Priority', en: 'Priority Submission', date: '2027 年 3 月 29 日截止',
    compact: '2027.03.29',
    intro: '提交本片的任务 1 和任务 2 后，即可参加优先轮。首轮投稿可获得专属导师支持。',
    subtitle: '准备首轮作品',
    body: '竞赛影片须为 MP4 或 MOV，分辨率不低于 1080p，画幅为 16:9。请提交成片和签名版作品登记表，AI 影像单元须另附创作过程说明。两个竞赛单元均可选交作品大纲。',
    tasks: [
      ['核对授权与素材来源', '确认影像、音乐、肖像与其他素材的使用和展映权限。'],
      ['检查影片画质与声音', '完整播放一遍导出文件，检查画幅、清晰度、音量与字幕。'],
      ['核对片名、署名和材料', '作品登记表中的片名和主创名单应与正片一致。AI 作品请说明人的创作决策。']
    ],
    placeholder: '填写希望导师重点关注的问题或其他说明（选填）…', action: '提交首轮作品'
  },
  {
    id: 'regular', title: '第二轮常规提交', short: '第二轮提交', en: 'Regular Submission', date: '2027 年 5 月 21 日截止',
    compact: '2027.05.21',
    intro: '标准轮开放时间为北京时间 2027 年 3 月 30 日至 5 月 21 日。提交本片的任务 1 和任务 2 后即可参加，无需参加首轮。',
    subtitle: '核对最终交付版本',
    body: '竞赛影片须为 MP4 或 MOV，分辨率不低于 1080p，画幅为 16:9。已参加首轮的团队可以在这里提交更新版本，两轮材料分别留存。',
    tasks: [
      ['确认最终剪辑版本', '核对片头片尾、字幕、音画同步和完整播放效果。'],
      ['检查版权与展映许可', '确认所有素材和出镜者的授权范围。'],
      ['核对作品信息和署名', '检查作品登记表、作品大纲或 AI 创作过程说明是否对应最终版本。']
    ],
    placeholder: '如已参加首轮，可在这里说明修改内容（选填）…', action: '提交第二轮作品'
  },
  {
    id: 'awards', title: '金荷奖红毯与颁奖典礼', short: '红毯与颁奖', en: 'Golden Lotus Award', date: '2027 年 5 月至 6 月',
    compact: '2027.05 – 06',
    intro: '影片走向银幕，主创走上红毯。金荷奖颁奖典礼计划于 6 月举行。',
    subtitle: '为展映和典礼做准备',
    body: '联合评审团由专家、教师和学生组成，评审权重依次为 50%、20% 和 30%。具体展映与红毯安排以组委会通知为准。线下参加表单暂未开放提交。',
    tasks: [
      ['留意入选与典礼通知', '核对时间、地点、参与人员与现场安排。'],
      ['准备展映素材', '按需准备高清剧照、作品海报和简短介绍。'],
      ['核对主创与共创者致谢', '确认主创姓名、分工及需要致谢的参与者。']
    ],
    placeholder: '填写展映、出席或署名补充信息（选填）…', action: '提交出席意向'
  }
].map((stage, i) => ({ ...stage, index: i, num: String(i + 1).padStart(2, '0'),
  tasks: stage.tasks.map(([title, detail], j) => ({ key: TASK_IDS[stage.id][j], title, detail })) }));
export const stageById = id => STAGES.find(s => s.id === id);
export const stagePath = id => '#/stage/' + id;
export function projectProgress(project) {
  const steps = STAGES.map(stage => {
    const checked = project.steps[stage.id]?.checked || [];
    return { stage, count:stage.tasks.filter(task => checked.includes(task.key)).length };
  });
  return {
    steps,
    done:steps.reduce((sum, step) => sum + step.count, 0),
    total:steps.reduce((sum, step) => sum + step.stage.tasks.length, 0)
  };
}
export function currentStage() {
  const china = new Date(Date.now() + 8 * 3600_000).toISOString().slice(0, 10);
  if (china <= '2026-12-28') return 'launch';
  if (china <= '2027-02-15') return 'prepare';
  if (Date.now() < submissionTimes.priorityEnd) return 'priority';
  if (Date.now() < submissionTimes.regularEnd) return 'regular';
  return 'awards';
}
// Keep the download centre, material slots and offline preview on the same editions.
export const DOCUMENTS = {
  rules: { name:'赛事说明', path:'festival-rules.docx', weight:'20.3 KB', version:'ab7e17bc5b',
    subject:'赛事说明', cover:'参赛规则与时间安排',
    summary:'国际部在校学生和教师均可参赛。首轮于 2027 年 3 月 29 日截止，第二轮于 5 月 21 日截止。',
    fields:['赛道归类与作品要求','工作坊、两轮投稿与导师支持','评审标准与奖项设置','材料清单与常见问题'] },
  form: { name:'作品登记表', path:'entry-form.docx', weight:'10.2 KB', version:'404502f5ab',
    subject:'作品登记表', cover:'正式参赛材料', entry:true,
    summary:'请把导演填在首行。全体成员签名并填写日期后，将登记表 PDF 与成片一并提交。意向报名不能代替作品登记表。',
    fields:['作品信息与团队成员信息','附加材料提示','承诺与授权、签名及提交日期'] },
  outline: { name:'作品大纲写作参考', path:'outline-guide.docx', weight:'16.3 KB', version:'8d82466af2',
    subject:'作品大纲', cover:'创作参考稿',
    summary:'作品大纲为选交材料。可按影片类型调整结构，写明故事、视听设计和拍摄计划，供导师参考。',
    fields:['一句话梗概与创作动机','人物、场景与叙事结构','视听设计与制作计划'] },
  process: { name:'AI 创作过程说明填写参考', path:'ai-guide.docx', weight:'16.2 KB', version:'245df44774',
    subject:'AI 创作过程', cover:'创作参考稿',
    summary:'AI 影像单元须另交创作过程说明。举例说明工具的作用和你的创作决定，可为多个镜头分别填写关键片段记录。',
    fields:['创作目标与工具用途','关键片段的输入、取舍和人工修改','素材来源与主创贡献'] }
};
export const resourceUrl = r => './assets/resources/'+r.path+(r.version?'?v='+r.version:'');
export const resourceName = r => r.version ? siteName+'_'+r.name.replace(/^AI /,'AI')+'.docx' : r.name+'.'+r.path.split('.').pop();
export const RESOURCES = [
  { name: '电影节主视觉', category: '电影节', path: 'the-next-frame.jpg', preview: 'poster.webp', size: '3840 × 2174', weight: '2.1 MB', theme: 'poster' },
  { name: '金荷奖标志', category: '电影节', path: 'golden-lotus.png', preview: 'lotus.webp', size: '1024 × 1024', weight: '553 KB', theme: 'lotus' },
  /* 暂时隐藏下载中心的学校标识。移除此段注释即可恢复，导航栏和 PDF 仍使用原文件。
  { name: '北京一零一中校徽（深色字）', category: '学校标识', path: 'school-dark.png', size: '1948 × 576', weight: '263 KB', theme: 'light' },
  { name: '北京一零一中校徽（浅色字）', category: '学校标识', path: 'school-light.png', size: '1948 × 576', weight: '282 KB', theme: 'dark' },
  { name: '国际教育中心（深色字）', category: '学校标识', path: 'iec-dark.png', size: '1042 × 185', weight: '41 KB', theme: 'light' },
  { name: '国际教育中心（浅色字）', category: '学校标识', path: 'iec-light.png', size: '1055 × 184', weight: '66 KB', theme: 'dark' },
  */
  { name: '参赛报名表', category: '创作参考', form:true },
  ...Object.values(DOCUMENTS).map(r=>({...r, category:'创作参考', size:'可编辑', theme:'guide'}))
];
