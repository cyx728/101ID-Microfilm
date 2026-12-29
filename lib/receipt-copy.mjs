// Receipt copy is independent of the interface language. Only fixed festival
// terms belong here. Never infer translations of names, filenames or notes.
import {FILES,TRACKS} from './rules.mjs';
import {receiptStill} from './alpaca.mjs';
import {markdownText} from './markdown.mjs';

export const stages=Object.freeze({
  registration:'意向报名',launch:'电影节启幕',prepare:'初期报名与工作坊',
  priority:'首轮 Priority 提交',regular:'第二轮常规提交',awards:'金荷奖红毯与颁奖典礼'
});
const stagesEn={
  registration:'Early registration',launch:'Festival opening',prepare:'Registration and workshops',
  priority:'Priority submission',regular:'Regular submission',awards:'Golden Lotus Awards and red carpet'
};
export const deliveryStatus=Object.freeze({
  queued:'已保存，待投递',linked:'已共享，待通知',mailed:'已发信，待归档',deposited:'已送达，待归档',archived:'组委会已归档'
});
const statusEn={
  '已确定':'Confirmed','待修改':'Changes requested','待核对':'Awaiting review','已办结':'Closed',
  '已收件':'Received','待归档':'Awaiting archiving','组委会已归档':'Archived by the committee',
  '已保存，待投递':'Saved, awaiting delivery','已共享，待通知':'Shared, notification pending',
  '已发信，待归档':'Notification sent, awaiting archiving','已送达，待归档':'Delivered, awaiting archiving',
  '请核对投递状态':'Check delivery status'
};
const attendanceEn={'暂未确定':'Undecided','计划出席':'Planning to attend','无法出席':'Unable to attend'};
const kindEn={film:'Film',outline:'Film outline',form:'Entry form',process:'AI process notes',poster:'Poster or still'};
const headings={
  inspection:['投稿核验清单','Submission checklist'],
  archive:['组委会归档回执','Committee archive receipt'],
  registration:['意向报名回执','Early registration receipt'],
  submission:['阶段提交回执','Submission receipt']
};
const notices={
  inspection:['本清单仅供核对投稿材料，尚未归档。','This checklist is for verification only. The submission has not been archived.'],
  pending:['归档前请保留原始材料。当前投递状态以本页记录为准。','Keep your original files until the committee confirms archiving. Check the delivery status above.'],
  received:['本回执仅供核对收件情况，不代表评审结果。查询时请提供回执号。','This receipt is not a judging result. Please quote your receipt ID in any enquiry.'],
  archive:['组委会已归档本次提交。核对状态不代表评审结果。查询时请提供回执号。','The committee has archived your submission. This is not a judging result. Keep your receipt ID.']
};
export const receiptFields={
  title:['作品名称','Film title'],stage:['提交阶段','Stage'],track:['参与单元','Section'],
  leader:['负责人','Team lead'],id:['回执号','Receipt ID'],
  submitted:['提交时间','Submitted'],received:['归档时间','Archived'],verified:['核对时间','Checked'],
  status:['当前状态','Current status'],review:['核对状态','Review status'],comment:['组委会注释','Committee note'],
  attendance:['出席意向','Attendance'],note:['提交说明','Submission note'],
  files:['材料清单','Files'],fingerprint:['投稿校验值','Submission fingerprint']
};
export const receiptAck=r=>r.schema==='101id-microfilm/ack/v1'?r:r.ack?.state==='sent'?r.ack:null;
export const feedbackText=ack=>[...new Set([ack?.comment,ack?.commentEn].filter(Boolean).map(markdownText))].join('\n');
export const beijingTime=value=>new Date(Date.parse(value)+8*3600000).toISOString().slice(0,19).replace('T',' ');
export function receiptCopy(record,{inspection=false,status}={}){
  const info=record.snapshot||{};
  const key=record.stageId||record.stage;
  const stage=Object.hasOwn(stages,key)?key:Object.keys(stages).find(k=>stages[k]===key);
  const archive=!inspection&&!!record.receivedAt,ack=inspection?null:receiptAck(record);
  const pending=record.delivery&&record.delivery.state!=='archived';
  const type=inspection?'inspection':archive?'archive':stage==='registration'?'registration':'submission';
  const notice=notices[inspection?'inspection':archive?'archive':pending?'pending':'received'];
  const delivery=record.delivery?.state;
  const state=inspection?'待归档':ack?.status||status||(archive?'组委会已归档':
    delivery?(Object.hasOwn(deliveryStatus,delivery)?deliveryStatus[delivery]:'请核对投递状态'):'已收件');
  const track=TRACKS[info.track]||Object.values(TRACKS).find(v=>v.title===record.trackTitle);
  const art=inspection?null:receiptStill(record);
  const files=record.files||[];
  const zh={festival:'北京一零一中国际部第二届微电影节',heading:headings[type][0],
    stage:stages[stage]||record.stage,track:track?.title||record.trackTitle||'',status:state,notice:notice[0],
    fileTypes:files.map(f=>FILES[f.kind]?.label||'投稿文件')};
  const en={festival:'Beijing 101 International Division – 2nd Microfilm Festival',heading:headings[type][1],
    stage:stagesEn[stage]||record.stage,track:track?.en||record.trackTitle||'',status:statusEn[state]||state,notice:notice[1],
    fileTypes:files.map(f=>kindEn[f.kind]||'Submitted file')};
  if(art){
    const no='#'+String(art.index+1).padStart(3,'0');
    zh.artwork=no+' – '+art.title;en.artwork=no+' – '+art.en;
  }
  if(record.answer){
    zh.attendance=record.answer;en.attendance=attendanceEn[record.answer]||record.answer;
  }
  return {zh,en};
}
// Append presentation metadata to exports only. Keep the original v1 keys and
// never write these strings into a signed-in user's submission or its hash.
export const bilingualReceipt=(record,options)=>({...record,bilingual:receiptCopy(record,options)});

// The message uses only the participant-facing acknowledgement, never an
// office entry containing private remarks, addresses or storage locations.
export function receiptEmail(notice,worksUrl){
  const {zh,en}=receiptCopy(notice);
  const subject='[101ID-MF2] 归档回执 / Archive receipt – '+zh.status+' / '+en.status+' – '+notice.receipt;
  const note=feedbackText(notice);
  const text=[
    zh.festival,en.festival,'',
    '组委会已归档你的投稿。','The committee has archived your submission.','',
    '作品名称 / Film title    '+notice.title,
    '提交阶段 / Stage    '+zh.stage+' / '+en.stage,
    ...(zh.track?['参与单元 / Section    '+zh.track+' / '+en.track]:[]),
    '核对状态 / Review status    '+zh.status+' / '+en.status,
    '文件数量 / Files received    '+notice.files.length,
    '归档时间 / Archived    '+beijingTime(notice.receivedAt)+' (UTC+8)',
    '回执号 / Receipt ID    '+notice.receipt,
    ...(zh.artwork?['回执封面 / Cover    '+zh.artwork+' / '+en.artwork.split(' – ').slice(1).join(' – ')]:[]),
    ...(note?['','组委会注释 / Committee note',note]:[]),'',
    '随信附上 PDF 和 JSON 回执。核对状态不代表评审结果。查询时请提供回执号。',
    'Your PDF and JSON receipts are attached. This is not a judging result. Please quote your receipt ID in any enquiry.','',
    '我的作品 / My films',worksUrl
  ].join('\n');
  return {subject,text};
}
