// Pure data and validation shared with the local service. Never put personal data here.
import {crewIssue} from './crew.mjs';
export const SERVICE = '101id-next-frame/v2';
export const TRACKS = {
  main: { title: '主竞赛单元', en: 'Main Competition', genres: ['剧情片', '纪录片', '实验影像', '传统动画'],
    text: '剧情、纪录、实验与传统动画按类型分组评审。手绘、定格和逐帧动画均可参加。' },
  ai: { title: 'AI 影像单元', en: 'AI Cinema', genres: ['AI 生成短片', 'AI 动画', '人机协同影像'],
    text: '与主竞赛同等参评。请记录你如何构思、取舍和修改，说明 AI 在创作中的作用。' },
  showcase: { title: '影像广场', en: 'Screening Plaza', genres: ['轻量创作', '经典作品', '往届作品', '其他展映作品'],
    text: '带上你的短片、经典作品或往届作品，与观众见面。影像广场只展映，不参与竞赛评奖。' }
};
export const ROUNDS = { priority: '首轮 Priority', regular: '第二轮常规提交', undecided: '暂未确定' };
export const PROJECT_LIMITS = {
  title:100, track:20, genre:40, round:20, purpose:10, leader:60, team:90, members:1200,
  contact:160, description:1600, filmMinutes:4, filmSeconds:2, frameWidth:5, frameHeight:5,
  fileFormat:3, rightsNote:1200, titleZh:100, titleEn:100, descriptionZh:1600, descriptionEn:1600
};
// Old deliveries must retain their exact set and order of fields when verified.
// A new form never introduces the former free text, film specs or rights note.
const retired=new Set(['members','filmMinutes','filmSeconds','frameWidth','frameHeight','fileFormat','rightsNote']);
export const projectKeys=(source={})=>Object.keys(PROJECT_LIMITS).filter(k=>!retired.has(k)||Object.hasOwn(source,k));
export const REGISTRATION_KEYS=projectKeys();
// A stable title and description are still needed by older portfolios, receipts
// and the local title index. Each language pair has its own independent fallback.
const bilingual=['title','description'];
export function languageFields(project={},key='title'){
  const zh=project?.[key+'Zh']||'',en=project?.[key+'En']||'';
  if(zh||en)return {zh,en};
  const original=project?.[key]||'';
  return /[A-Za-z]/.test(original)&&!/\p{Script=Han}/u.test(original)?{zh:'',en:original}:{zh:original,en:''};
}
export function projectDetails(values){
  const result={...values};
  for(const key of bilingual){
    const zh=values[key+'Zh'],en=values[key+'En'];
    if(zh||en)result[key]=zh||en;
    else {
      // Keep the exact legacy field set for a pending, already hashed delivery.
      delete result[key+'Zh'];delete result[key+'En'];
    }
  }
  return result;
}
export function filmName(project){
  const {zh,en}=languageFields(project);
  return [...new Set([zh,en].filter(Boolean))].join(' / ');
}
export function sameTitle(a,b){
  const names=Object.values(languageFields(a)).filter(Boolean).map(keyOf);
  return Object.values(languageFields(b)).some(v=>v&&names.includes(keyOf(v)));
}
export const STAGE_IDS = ['launch', 'prepare', 'priority', 'regular', 'awards'];
export const TASK_IDS = {
  launch: ['rules', 'direction', 'team'],
  prepare: ['outline', 'schedule', 'roles'],
  priority: ['rights', 'quality', 'credits'],
  regular: ['finalcut', 'rights', 'credits'],
  awards: ['notice', 'screening', 'acknowledge']
};
export const ATTENDANCE = ['暂未确定', '计划出席', '无法出席'];
export const isRound = stage => stage === 'priority' || stage === 'regular';
export const sent = r => !!r && (!r.delivery || ['mailed','deposited','archived'].includes(r.delivery.state));
// End dates are inclusive in Beijing, independently of the device time zone.
export const submissionTimes = Object.freeze({
  priorityEnd: Date.parse('2027-03-30T00:00:00+08:00'),
  regularStart: Date.parse('2027-03-30T00:00:00+08:00'),
  regularEnd: Date.parse('2027-05-22T00:00:00+08:00')
});
export function pendingStages(project) {
  return ['launch','prepare'].filter(stage => !project?.receipts?.some(r => r.stage === stage && sent(r)));
}
// Drafts, downloads, viewing past receipts and archiving existing submissions
// do not create new submissions. Only check live upload and delivery actions.
export function submissionBlock(project, stage, time = Date.now()) {
  if (stage === 'awards') return '线下参加表单暂未开放提交。';
  if (stage === 'registration' || stage === 'launch' || stage === 'prepare') return '';
  if (!isRound(stage)) return '未找到该阶段。';
  if (!Number.isFinite(time)) return '无法确认当前时间，请稍后重试。';
  if (stage === 'priority' && time >= submissionTimes.priorityEnd) return '优先轮已于北京时间 2027 年 3 月 29 日结束。';
  if (stage === 'regular' && time >= submissionTimes.regularEnd) return '标准轮已于北京时间 2027 年 5 月 21 日结束。';
  const pending = pendingStages(project);
  if (pending.length === 2) return '请先提交本片的任务 1 和任务 2，顺序不限。';
  if (pending.length) return pending[0] === 'launch' ? '请先提交本片的任务 1（创作计划）。' : '请先提交本片的任务 2（创作进度）。';
  if (stage === 'regular' && time < submissionTimes.regularStart) return '标准轮将于北京时间 2027 年 3 月 30 日 00:00 开放。';
  return '';
}
const doc = ['pdf', 'doc', 'docx'];
const MiB = 1024 ** 2;
export const FILES = {
  outline: { label: '作品大纲', extensions: [...doc, 'txt'], max: 50 * MiB },
  film: { label: '成品影片', extensions: ['mp4', 'mov'], max: 4096 * MiB },
  form: { label: '作品登记表', extensions: ['pdf'], max: 50 * MiB },
  process: { label: 'AI 创作过程说明', extensions: [...doc, 'txt'], max: 50 * MiB },
  poster: { label: '作品海报或剧照', extensions: ['jpg', 'jpeg', 'png', 'webp'], max: 25 * MiB }
};
export const has = (object, key) => Object.hasOwn(object, key);
export function slots(stage, track) {
  if (stage === 'launch') return [];
  if (stage === 'prepare') return [{ kind: 'outline', required: false }];
  if (stage === 'awards') return [{ kind: 'poster', required: false }];
  if (!isRound(stage)) return [];
  const kinds = track === 'main' ? ['film', 'form', 'outline'] : track === 'ai' ? ['film', 'form', 'process', 'outline'] : ['film'];
  return kinds.map(kind => ({ kind, required: kind !== 'outline' }));
}
export const MAX_MATERIALS = Math.max(...Object.keys(TRACKS).map(track=>slots('regular',track).length));
export function currentFiles(project, stage) {
  const files = project?.files || [];
  return slots(stage, project?.track || 'main').map(({ kind }) =>
    (stage === 'regular' && files.find(f => f.kind === kind && f.id === project?.regularRefs?.[kind]?.fileId)) ||
    files.find(f => f.kind === kind && f.stage === stage) ||
      (kind === 'outline' && isRound(stage) ? files.find(f => f.kind === kind && f.stage === 'prepare') : null)
  ).filter(Boolean);
}
// A pull always refers to the exact receipt, never a newer, unsubmitted first-round upload.
export function pullFromPriority(project, receiptId, replace, importedAt) {
  const source=project.receipts.find(r=>r.stage==='priority' && r.id===receiptId);
  if (!source) throw new Error('请先选择这部作品的首轮回执。');
  const refs={...project.regularRefs};
  const current=currentFiles(project,'regular');
  for (const {kind,required} of slots('regular',project.track)) {
    const file=project.files.find(f=>source.fileIds.includes(f.id) && f.kind===kind);
    if (!file && !required) continue;
    if (!file) throw new Error('首轮材料记录不完整，请联系组委会。');
    if (!replace && current.some(f=>f.kind===kind && f.id!==file.id && (f.stage==='regular'||refs[kind]))) continue;
    refs[kind]={fileId:file.id,receiptId,importedAt};
  }
  const previous=project.steps.regular;
  const note=(!replace && previous?.note) || source.note || '';
  return {refs,step:{checked:previous?.checked || [],note,answer:'',updatedAt:importedAt}};
}
export function validateFile(stage, track, kind, name, size) {
  if (!slots(stage, track).some(slot => slot.kind === kind)) return '当前阶段或单元不接收这类文件。';
  const spec = FILES[kind];
  if (typeof name !== 'string' || name.length > 180 || /[<>:"/\\|?*\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/.test(name) || !name.trim()) return '请缩短文件名并去掉特殊字符。';
  if (!name.includes('.') || !spec.extensions.includes(name.split('.').at(-1).toLowerCase())) return '请使用 ' + spec.extensions.join(' / ').toUpperCase() + ' 格式。';
  if (!Number.isSafeInteger(size) || size < 1) return '请选择有内容的文件。';
  if (size > spec.max) return '文件超过 ' + (spec.max >= 1024 * MiB ? '4 GB' : (spec.max / MiB) + ' MB') + '，请压缩后重试。';
  return '';
}
export const keyOf = value => String(value || '').normalize('NFKC').replace(/\s+/gu, '').toLowerCase();
export function validateProject(p) {
  if (!p || !has(TRACKS, p.track)) return '请选择参与单元。';
  if (!TRACKS[p.track].genres.includes(p.genre)) return '请选择对应的作品类型。';
  if (!has(ROUNDS, p.round)) return '请选择投稿计划。';
  if (!['intent', 'direct'].includes(p.purpose)) return '请选择报名方式。';
  for (const [key,max] of Object.entries(PROJECT_LIMITS)) {
    if (p[key] != null && (typeof p[key] !== 'string' || p[key].length > max)) return '请核对报名信息的长度。';
  }
  const title=p.titleZh?.trim()||p.titleEn?.trim()||p.title?.trim();
  if (!title || !p.leader?.trim()) return '请填写作品名称和负责人。';
  const issue=crewIssue(p.crew);
  if(issue)return issue.error;
  if ((p.filmMinutes && !/^\d{1,4}$/.test(p.filmMinutes)) ||
      (p.filmSeconds && !/^[0-5]?\d$/.test(p.filmSeconds))) return '请填写整数片长，秒数为 0 到 59。';
  if (p.frameWidth || p.frameHeight) {
    if (![p.frameWidth,p.frameHeight].every(v=>/^[1-9]\d{0,4}$/.test(v))) return '请同时填写画面宽度和高度，单位为像素。';
  }
  if (p.fileFormat && !['MP4','MOV'].includes(p.fileFormat)) return '请选择 MP4 或 MOV 格式。';
  return '';
}
// Progress writes and uploads also change updatedAt. Only edits to the actual
// registration fields require a new PDF. Preserve old files for past receipts.
export function formChangeTime(previous, details, time) {
  const changed = !previous || JSON.stringify(previous.crew||[])!==JSON.stringify(details.crew||[]) || REGISTRATION_KEYS.some(k => {
    if(/^(title|description)(Zh|En)$/.test(k)){
      const key=k.slice(0,-2),lang=k.slice(-2).toLowerCase();
      return languageFields(previous,key)[lang]!==languageFields(details,key)[lang];
    }
    return (previous[k] ?? '') !== (details[k] ?? '');
  });
  return changed ? time : previous.formUpdatedAt || previous.createdAt;
}
export function formWarning(project, file) {
  if (!file) return '';
  if (!/\.pdf$/i.test(file.name)) return '这是旧版报名表。请根据网页资料重新生成 PDF。';
  if (project.formUpdatedAt && file.createdAt < project.formUpdatedAt)
    return '报名资料已修改。请重新生成 PDF，再提交本轮材料。';
  return '';
}
export function validateSubmission(project, stage, data, time = Date.now()) {
  return submissionBlock(project, stage, time) || validateMaterials(project, stage, data);
}
export function validateMaterials(project, stage, data) {
  if (!STAGE_IDS.includes(stage)) return '未找到该阶段。';
  // A prepared outline can stay in the portfolio without being sent with a film.
  const selected = currentFiles(project, stage).filter(f=>f.kind!=='outline'||!isRound(stage)||
    (Array.isArray(data.fileIds)&&data.fileIds.includes(f.id)));
  const missing = slots(stage, project.track).filter(s => s.required && !selected.some(f => f.kind === s.kind));
  if (missing.some(s=>s.kind === 'form')) return '请先填写作品登记表或上传签名版 PDF。';
  if (missing.length) return '还需上传' + missing.map(s => FILES[s.kind].label).join('、') + '。';
  const warning = formWarning(project,selected.find(f=>f.kind==='form'));
  if (warning) return warning;
  if (!Array.isArray(data.fileIds) || data.fileIds.length !== selected.length || selected.some(f => !data.fileIds.includes(f.id))) return '材料已发生变化，请刷新页面核对后再提交。';
  if (isRound(stage) && data.confirmed !== true) return '请核对材料，并确认你有权提交和展映这部作品。';
  if (stage === 'awards' && !ATTENDANCE.includes(data.answer)) return '请选择出席意向。';
  if (!isRound(stage) && !selected.length && !data.checked?.length && !data.note?.trim() && !data.answer) return '请先完成任务、填写说明或选择文件。';
  return '';
}
