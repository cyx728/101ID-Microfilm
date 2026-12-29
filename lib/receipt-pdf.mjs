import { printDocument } from './print.mjs';
import { markdownText } from './markdown.mjs';
import { filmName } from './rules.mjs';
import { receiptStill } from './alpaca.mjs';
import { receiptCopy, receiptFields as F, receiptAck, feedbackText, beijingTime } from './receipt-copy.mjs';

const sizeText = bytes => {
  const unit = bytes >= 2**30 ? 3 : bytes >= 2**20 ? 2 : bytes >= 1024 ? 1 : 0;
  return (bytes / 1024**unit).toFixed(unit ? 2 : 0) + ' ' + ['B','KB','MB','GB'][unit];
};

// Only participant-facing fields are printed. In particular, never serialize
// an office row wholesale: it also contains internal notes and storage links.
export async function receiptPdf(record, { status, inspection = false } = {}) {
  const id = record.receipt || record.id, info = record.snapshot || {};
  const title = filmName(info) || record.title;
  const {zh,en}=receiptCopy(record,{status,inspection});
  const archive = !inspection && !!record.receivedAt;
  const ack = inspection ? null : receiptAck(record);
  if (!id || !title || !zh.stage || !Number.isFinite(Date.parse(record.submittedAt)))
    throw new Error('回执资料不完整，请重新打开记录。');
  const files = record.files || [];
  return printDocument({heading:zh.heading,title,english:en,footer:zh.notice,requireCover:archive,still:inspection ? null : receiptStill(record)},
    async ({section,field}) => {
      section('01', ['提交信息（北京时间）','Submission details / Beijing time (UTC+8)']);
      await field(F.title, title, true);
      const stage=lang=>[lang.stage,lang.track].filter(Boolean).join(' / ');
      await field(zh.track?['阶段与单元','Stage and section']:F.stage, stage(zh)+'\n'+stage(en));
      if (info.leader) await field(F.leader, info.leader);
      await field(F.id, id);
      await field(F.submitted, beijingTime(record.submittedAt));
      if (archive) await field(F.received, beijingTime(record.receivedAt));
      section('02', ack ? ['组委会反馈','Committee feedback'] : ['收件进度','Delivery status']);
      await field(ack ? F.review : F.status, zh.status+'  /  '+en.status, true);
      if (ack?.verifiedAt || ack?.at) await field(F.verified, beijingTime(ack.verifiedAt || ack.at));
      const note=feedbackText(ack);
      if (note) await field(F.comment, note);
      if (record.answer) await field(F.attendance, zh.attendance+' / '+en.attendance);
      if (record.note) await field(F.note, markdownText(record.note));
      section('03', ['材料清单（' + files.length + ' 份）','Files ('+files.length+')']);
      if (!files.length) await field(['附件','Attachments'], '本次提交未附文件 / No files attached');
      for (const [i,f] of files.entries()) {
        const size = f.bytes ?? f.size;
        await field([zh.fileTypes[i],en.fileTypes[i]],
          (f.originalName || f.name) + (Number.isFinite(size) ? ' (' + sizeText(size) + ')' : ''));
      }
      if (record.fingerprint) await field(F.fingerprint,record.fingerprint);
    });
}
