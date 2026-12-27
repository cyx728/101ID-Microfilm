// One versioned format for the entrant, the festival office and the local archive.
// Build from the submission snapshot. Later edits must never change a receipt.
import { PROJECT_LIMITS, TRACKS, FILES } from './rules.mjs';

const stages = {
  launch:'电影节启幕', prepare:'初期报名与工作坊', priority:'首轮 Priority 提交',
  regular:'第二轮常规提交', awards:'金荷奖红毯与颁奖典礼'
};

export function receiptRecord(projectId, record, availableFiles, simulated = false) {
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
    simulated, notice:simulated ? '无后端，提交仅为模拟。此回执不作为收件凭证。' : '本回执仅确认收件。',
    receipt:id, project:projectId, stage:stages[stage], stageId:stage, submittedAt,
    submittedAtBeijing:new Date(Date.parse(submittedAt) + 8 * 3600000).toISOString().slice(0,19) + '+08:00',
    trackTitle:TRACKS[snapshot.track].title,
    snapshot:Object.fromEntries(Object.keys(PROJECT_LIMITS).map(key => [key, snapshot[key] ?? ''])),
    checked:[...(record.checked || [])], confirmed:record.confirmed === true,
    answer:record.answer || '', note:record.note || '', fileIds:[...record.fileIds], files
  };
}
