// One versioned format for the entrant, the festival office and the local archive.
// Build from the submission snapshot. Later edits must never change a receipt.
import {filmName,sent} from './rules.mjs';
import {crewFields} from './crew.mjs';
import {bilingualReceipt,stages} from './receipt-copy.mjs';
export {stages};
import { PROJECT_LIMITS, TRACKS, FILES } from './rules.mjs';
import { coverField, drawRewards, findArtwork, rewardsOf } from './alpaca.mjs';

export {sent};
export const records=p=>[...(p?.registrations||[]),...(p?.receipts||[])].sort((a,b)=>b.submittedAt.localeCompare(a.submittedAt));

// A collection is reconstructed from the signed-in user's successful receipts.
// Pending deliveries, draft checkboxes and the public gallery never grant cards.
export function collectionOf(projects,{recent=false}={}){
  const events=projects.flatMap(project=>records(project).filter(sent).map(record=>({record,files:project.files})))
    .sort((a,b)=>b.record.submittedAt.localeCompare(a.record.submittedAt));
  const seen=new Set(),unique=new Map();
  for(const {record,files} of events){
    if(seen.has(record.id))continue;
    seen.add(record.id);
    for(const {key,task,fileId,bonus} of rewardsOf(record)){
      if(unique.has(key)){unique.get(key).count++;continue}
      const file=fileId&&(record.files||files||[]).find(f=>f.id===fileId);
      unique.set(key,{art:findArtwork(key),task,fileId,bonus,fileName:file?.name,stage:record.stage,receipt:record.id,
        title:filmName(record.snapshot),at:record.submittedAt,count:1});
    }
  }
  const cards=[...unique.values()];
  return recent?cards:cards.sort((a,b)=>a.art.index-b.art.index);
}
export const canFeature=(projects,key)=>key===''||collectionOf(projects).some(item=>item.art.key===key);

// Use only this participant's own receipts, across all their films. The whole
// draw stays in the personal portfolio. The office gets just the cover key.
export function illustrateReceipt(projects,project,record,{beforeDelivery=false}={}){
  const history=projects.flatMap(p=>records(p).map(r=>({
    ...r,project:p.id,sent:sent(r)
  })));
  const previous=history.find(r=>r.id===record.id);
  if(previous&&(!beforeDelivery||previous.sent||previous.delivery?.ticket||previous.stickerUnits===undefined)){
    // Never allocate another draw for the same receipt or a legacy record.
    const {project:owner,sent:done,...original}=previous;
    return original;
  }
  return {...record,...drawRewards(history,{...record,project},previous)};
}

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
  return bilingualReceipt({
    schema:'101id-microfilm/receipt/v1',
    festival:'北京一零一中国际部第二届微电影节',
    simulated:false, notice:'本回执仅确认收件。',
    receipt:id, project:projectId, stage:stages[stage], stageId:stage, submittedAt,
    ...coverField(record),
    submittedAtBeijing:new Date(Date.parse(submittedAt) + 8 * 3600000).toISOString().slice(0,19) + '+08:00',
    trackTitle:TRACKS[snapshot.track].title,
    snapshot:{...Object.fromEntries(Object.keys(PROJECT_LIMITS).map(key => [key, snapshot[key] ?? ''])),...crewFields(snapshot.crew)},
    checked:[...(record.checked || [])], confirmed:record.confirmed === true,
    answer:record.answer || '', note:record.note || '', fileIds:[...record.fileIds], files
  });
}
