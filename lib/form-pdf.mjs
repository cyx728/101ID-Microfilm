import { markdownText } from './markdown.mjs';
import { languageFields, projectDetails, TRACKS, ROUNDS, PROJECT_LIMITS, validateProject } from './rules.mjs';
import { printDocument, clean } from './print.mjs';
export { setLocalPrintAssets } from './print.mjs';
import { downloadBlob, working } from './ui.mjs';
import {readCrew} from './crew-form.mjs';
import {crewFields} from './crew.mjs';

// The form is edited only on the website. No participant data leaves the page to make a PDF.
export function readRegistration(form) {
  const values = Object.fromEntries(Array.from(new FormData(form), ([key, value]) => [key, value.trim()]));
  values.purpose ||= 'direct';
  if (values.track === 'showcase') values.round = 'undecided';
  return projectDetails({...values,crew:readCrew(form)});
}

async function makeDocument(info) {
  return printDocument({
    heading:'参赛报名表', title:info.title, caption:'FILM FESTIVAL    /    ENTRY FORM',
    footer:'本表记录网页填写的报名信息。正式投稿请在相应轮次提交，收件结果以回执为准。'
  }, async ({section,field,table}) => {
    const duration = info.filmMinutes || info.filmSeconds ?
      `${Number(info.filmMinutes)} 分 ${info.filmSeconds.padStart(2,'0')} 秒` : '';
    const resolution = info.frameWidth ? `${info.frameWidth} × ${info.frameHeight} 像素` : '';
    section('01','作品信息');
    const names=languageFields(info),synopsis=languageFields(info,'description');
    if(names.zh)await field('中文片名',names.zh,true);
    if(names.en)await field('英文片名',names.en,true);
    await field('参与单元与类型',TRACKS[info.track].title+'  /  '+info.genre);
    await field('报名与投稿计划',(info.purpose==='intent'?'意向报名':'直接投稿')+'  /  '+
      (info.track==='showcase'?'非竞赛展映':ROUNDS[info.round]));
    if(synopsis.zh)await field('中文简介',markdownText(synopsis.zh));
    if(synopsis.en)await field('英文简介',markdownText(synopsis.en));
    section('02','主创信息');
    await field('负责人姓名',info.leader);
    await field('团队名称',info.team);
    await field('联系方式',info.contact);
    if(info.crew?.length)await table(['姓名','班级','职位','学校邮箱'],info.crew.map(r=>[r.name,r.className,r.role||'—',r.email||'—']));
    if(info.members||!info.crew?.length)await field('成员与分工',markdownText(info.members));
    section('03','成片与授权');
    await field('影片时长',duration);
    await field('成片格式与分辨率',[info.fileFormat,resolution].filter(Boolean).join('  /  '));
    await field('素材与授权说明',markdownText(info.rightsNote));
  });
}

export async function registrationFile(project) {
  if (!project) throw new Error('请先填写参赛报名表。');
  const info = projectDetails({...Object.fromEntries(Object.keys(PROJECT_LIMITS).map(key => [key,clean(project[key])])),...crewFields(project.crew)});
  const error = validateProject(info);
  if (error) throw new Error(error);
  const bytes = await makeDocument(info);
  const title = info.title.replace(/[<>:"/\\|?*\u0000-\u001f\u007f]/g,'-');
  return new File([bytes], '参赛报名表-'+title+'.pdf', {type:'application/pdf'});
}
export async function downloadRegistration(project, control) {
  if (control?.disabled) return;
  const label = control?.innerHTML;
  working(control);
  if (control) control.textContent = '正在生成 PDF…';
  try {
    const file = await registrationFile(project);
    downloadBlob(file, file.name);
  } finally {
    if (control) control.innerHTML = label;
    working(control,false);
  }
}
