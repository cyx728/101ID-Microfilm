// One versioned format for the entrant, the festival office and the local archive.
// Build from the submission snapshot. Later edits must never change a receipt.
import {filmName} from './rules.mjs';
import { PROJECT_LIMITS, TRACKS, FILES } from './rules.mjs';
import { coverField, drawIllustrations, findStill, illustrationsOf } from './alpaca.mjs';

export const sent=r=>!!r&&(!r.delivery||['mailed','deposited','archived'].includes(r.delivery.state));
export const records=p=>[...(p?.registrations||[]),...(p?.receipts||[])].sort((a,b)=>b.submittedAt.localeCompare(a.submittedAt));

// A collection is reconstructed from the signed-in user's successful receipts.
// Pending deliveries, draft checkboxes and the public gallery never grant cards.
export function collectionOf(projects){
  const events=projects.flatMap(project=>records(project).filter(sent))
    .sort((a,b)=>b.submittedAt.localeCompare(a.submittedAt));
  const seen=new Set(),unique=new Map();
  for(const record of events){
    if(seen.has(record.id))continue;
    seen.add(record.id);
    for(const {key,task} of illustrationsOf(record)){
      if(unique.has(key)){unique.get(key).count++;continue}
      unique.set(key,{art:findStill(key),task,stage:record.stage,receipt:record.id,
        title:filmName(record.snapshot),at:record.submittedAt,count:1});
    }
  }
  return [...unique.values()];
}
export const canFeature=(projects,key)=>key===''||collectionOf(projects).some(item=>item.art.key===key);

// Use only this participant's own receipts, across all their films. The whole
// draw stays in the personal portfolio. The office gets just the cover key.
export function illustrateReceipt(projects,project,record){
  const history=projects.flatMap(p=>records(p).map(r=>({
    id:r.id,project:p.id,stage:r.stage,checked:r.checked,illustrations:r.illustrations,sent:sent(r)
  })));
  return {...record,illustrations:drawIllustrations(history,{...record,project})};
}

export const stages = {
  registration:'意向报名',
  launch:'电影节启幕', prepare:'初期报名与工作坊', priority:'首轮 Priority 提交',
  regular:'第二轮常规提交', awards:'金荷奖红毯与颁奖典礼'
};

export function receiptRecord(projectId, record, availableFiles) {
  const { id, stage, submittedAt, snapshot } = record;
  if (!id || !snapshot || !stages[stage]) throw new Error('回执资料不完整，请刷新页面后重试。');
  const files = record.fileIds.map(fileId => {
    const f = availableFiles.find(item => item.id === fileId);
    if (!f) throw new Error('未找到回执中的文件版本，请重新核对。');
    return {
      id:f.id, kind:f.kind, label:FILES[f.kind].label, originalName:f.name, bytes:f.size,
      ...(f.sha256 ? { sha256:f.sha256 } : {}), ...(f.path ? { path:f.path } : {})
    };
  });
  return {
    schema:'101id-microfilm/receipt/v1',
    festival:'北京一零一中国际部第二届微电影节',
    simulated:false, notice:'本回执仅确认收件。',
    receipt:id, project:projectId, stage:stages[stage], stageId:stage, submittedAt,
    ...coverField(record),
    submittedAtBeijing:new Date(Date.parse(submittedAt) + 8 * 3600000).toISOString().slice(0,19) + '+08:00',
    trackTitle:TRACKS[snapshot.track].title,
    snapshot:Object.fromEntries(Object.keys(PROJECT_LIMITS).map(key => [key, snapshot[key] ?? ''])),
    checked:[...(record.checked || [])], confirmed:record.confirmed === true,
    answer:record.answer || '', note:record.note || '', fileIds:[...record.fileIds], files
  };
}
