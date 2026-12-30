// One versioned format for the entrant, the festival office and the local archive.
// Build from the submission snapshot. Later edits must never change a receipt.
import {filmName,sent} from './rules.mjs';
import {crewFields} from './crew.mjs';
import {bilingualReceipt,stages} from './receipt-copy.mjs';
export {stages};
import { projectKeys, TRACKS, FILES } from './rules.mjs';
import { beijingDay, coverField, dailyStill, drawRewards, findArtwork, rewardsOf } from './alpaca.mjs';

export {sent};
export const records=p=>[...(p?.registrations||[]),...(p?.receipts||[])].sort((a,b)=>b.submittedAt.localeCompare(a.submittedAt));

// A verified personal gift has its own provenance, independent of receipts and check-ins.
export function collectionOf(projects,{recent=false,checkins=[],grant}={}){
  const events=projects.flatMap(project=>records(project).filter(sent).map(record=>({record,files:project.files,at:record.submittedAt})));
  for(const daily of checkins)events.push({daily,at:daily.at});
  if(grant?.at)events.push({gift:grant,at:grant.at});
  for(const g of grant?.events||[])events.push({gift:{...g,keys:[g.key]},at:g.at});
  events.sort((a,b)=>b.at.localeCompare(a.at));
  const seen=new Set(),unique=new Map();
  for(const {record,files,daily,gift,at} of events){
    const id=gift?'gift:'+(gift.id||'original'):daily?'daily:'+daily.day:record.id;
    if(seen.has(id))continue;
    seen.add(id);
    const items=gift?gift.keys.map(key=>({key})):daily?[daily]:rewardsOf(record);
    for(const {key,task,fileId,bonus} of items){
      if(unique.has(key)){unique.get(key).count+=gift?.count||1;continue}
      if(gift){
        unique.set(key,{art:findArtwork(key),gift:true,at,count:gift.count||1,reason:gift.reason});
        continue;
      }
      if(daily){
        unique.set(key,{art:findArtwork(key),daily:true,at,count:1});
        continue;
      }
      const file=fileId&&(record.files||files||[]).find(f=>f.id===fileId);
      unique.set(key,{art:findArtwork(key),task,fileId,bonus,fileName:file?.name,stage:record.stage,receipt:record.id,
        title:filmName(record.snapshot),at:record.submittedAt,count:1});
    }
  }
  const cards=[...unique.values()];
  return recent?cards:cards.sort((a,b)=>a.art.index-b.art.index);
}
export const canFeature=(projects,key,checkins=[],grant)=>key===''||collectionOf(projects,{checkins,grant}).some(item=>item.art.key===key);

export function dailyReward(projects,checkins,ms,grant){
  const day=beijingDay(ms),existing=checkins.find(item=>item.day===day);
  if(existing)return existing;
  const owned=new Set(collectionOf(projects,{checkins,grant}).map(card=>card.art.key));
  const pending=new Set();
  for(const project of projects)for(const record of records(project)){
    if(!sent(record))for(const {key} of rewardsOf(record))pending.add(key);
  }
  return {day,at:new Date(ms).toISOString(),key:dailyStill(owned,pending)};
}

// Use only this participant's own receipts, across all their films. The whole
// draw stays in the personal portfolio. The office gets just the cover key.
export function illustrateReceipt(projects,project,record,{beforeDelivery=false,checkins=[],grant}={}){
  const history=projects.flatMap(p=>records(p).map(r=>({
    ...r,project:p.id,sent:sent(r)
  })));
  const previous=history.find(r=>r.id===record.id);
  if(previous&&(!beforeDelivery||previous.sent||previous.delivery?.ticket||previous.stickerUnits===undefined)){
    // Never allocate another draw for the same receipt or a legacy record.
    const {project:owner,sent:done,...original}=previous;
    return original;
  }
  return {...record,...drawRewards(history,{...record,project},previous,checkins,[...(grant?.keys||[]),...(grant?.events||[]).map(g=>g.key)])};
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
    snapshot:{...Object.fromEntries(projectKeys(snapshot).map(key => [key, snapshot[key] ?? ''])),...crewFields(snapshot.crew)},
    checked:[...(record.checked || [])], confirmed:record.confirmed === true,
    answer:record.answer || '', note:record.note || '', fileIds:[...record.fileIds], files
  });
}

// A compact history for the sticker desk. Never include drafts, contact
// details, private filenames or the contents of the submitted film.
export function stickerHistory(projects,checkins=[],grant){
  const history=checkins.map(({at,key})=>({at,key,source:'daily'})),seen=new Set();
  for(const project of projects)for(const r of records(project)){
    if(!sent(r)||seen.has(r.id))continue;
    seen.add(r.id);
    for(const item of rewardsOf(r))history.push({key:item.key,at:r.submittedAt,source:r.stage,
      receipt:r.id,task:item.task||'',file:!!item.fileId,bonus:!!item.bonus});
  }
  if(grant?.at)for(const key of grant.keys)history.push({at:grant.at,key,source:'gift'});
  return history;
}
