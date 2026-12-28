import { downloadBlob, working } from './ui.mjs';
import { receiptPdf } from './receipt-pdf.mjs';

export async function downloadReceiptPdf(record, control, options = {}) {
  const label = control?.innerHTML;
  working(control);
  if (control) control.textContent = '正在生成 PDF…';
  try {
    const bytes = await receiptPdf(record,options);
    const name = (options.inspection ? '核验清单-' : '微电影节回执-') + (record.receipt || record.id);
    downloadBlob(new Blob([bytes], {type:'application/pdf'}), name + '.pdf');
  } finally {
    if (control) control.innerHTML = label;
    working(control,false);
  }
}
