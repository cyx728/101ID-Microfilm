import { printDocument } from './print.mjs';
import { markdownText } from './markdown.mjs';
import { FILES, TRACKS, filmName } from './rules.mjs';
import { stages } from './receipt.mjs';
import { receiptStill } from './alpaca.mjs';

const beijing = value => new Date(Date.parse(value) + 8 * 3600000).toISOString().slice(0,19).replace('T',' ');
const sizeText = bytes => {
  const unit = bytes >= 2**30 ? 3 : bytes >= 2**20 ? 2 : bytes >= 1024 ? 1 : 0;
  return (bytes / 1024**unit).toFixed(unit ? 2 : 0) + ' ' + ['B','KB','MB','GB'][unit];
};

// Only participant-facing fields are printed. In particular, never serialize
// an office row wholesale: it also contains internal notes and storage links.
export async function receiptPdf(record, { status, inspection = false } = {}) {
  const id = record.receipt || record.id, info = record.snapshot || {};
  const title = filmName(info) || record.title, stage = record.stageId || record.stage;
  const stageName = stage === 'registration' ? '意向报名' : stages[stage] || record.stage;
  const archive = !inspection && !!record.receivedAt;
  const ack = record.schema === '101id-microfilm/ack/v1' ? record :
    record.ack?.state === 'sent' ? record.ack : null;
  if (!id || !title || !stageName || !Number.isFinite(Date.parse(record.submittedAt)))
    throw new Error('回执资料不完整，请重新打开记录。');
  const state = inspection ? '待归档' : ack?.status || status || (archive ? '组委会已归档' : '已收件');
  const heading = inspection ? '投稿核验清单' : archive ? '组委会归档回执' :
    stage === 'registration' ? '意向报名回执' : '阶段提交回执';
  const pending = record.delivery && record.delivery.state !== 'archived';
  const footer = inspection ? '本清单仅供核对投稿材料，尚未归档。' : pending ?
    '本回执记录提交时的材料和当前投递状态。组委会确认归档前，请保留原始文件。' :
    '本回执仅供核对收件情况，不代表评审结果。请妥善保管，查询时请提供回执号。';
  const files = record.files || [];
  return printDocument({heading,title,caption:inspection?'SUBMISSION    /    CHECKLIST':'FILM FESTIVAL    /    RECEIPT',
    footer,still:inspection ? null : receiptStill(record)},
    async ({section,field}) => {
      section('01', '提交信息');
      await field('作品名称', title, true);
      const track = record.trackTitle || TRACKS[info.track]?.title;
      await field('提交阶段', [stageName,track].filter(Boolean).join('  /  '));
      if (info.leader) await field('负责人', info.leader);
      await field('回执号', id);
      await field('提交时间（北京）', beijing(record.submittedAt));
      if (archive) await field('归档时间（北京）', beijing(record.receivedAt));
      section('02', ack ? '组委会反馈' : '收件进度');
      await field(ack ? '核对状态' : '当前状态', state, true);
      if (ack?.verifiedAt || ack?.at) await field('核对时间（北京）', beijing(ack.verifiedAt || ack.at));
      if (ack?.comment) await field('随信注释', markdownText(ack.comment));
      if (record.answer) await field('出席意向', record.answer);
      if (record.note) await field('提交说明', markdownText(record.note));
      section('03', '材料清单  /  ' + files.length + ' 份');
      if (!files.length) await field('附件', '本次提交未附文件');
      for (const f of files) {
        const size = f.bytes ?? f.size;
        await field(FILES[f.kind]?.label || '投稿文件',
          (f.originalName || f.name) + (Number.isFinite(size) ? '  ·  ' + sizeText(size) : ''));
      }
      if (record.fingerprint) await field('投稿校验值',record.fingerprint);
    });
}
