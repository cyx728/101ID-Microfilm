// A subtask reports a fraction of its own work. Map that into the parent's
// interval. An absent fraction updates the description only, never the clock.
const clamp = n => Math.max(0,Math.min(1,n));
export function portion(notify, start, end, label = '') {
  let last = 0;
  return (message, fraction, detail) => {
    if (Number.isFinite(fraction)) last = Math.max(last,clamp(fraction));
    const position = last === 1 ? end : start + (end-start)*last;
    notify(message,position,[label,detail].filter(Boolean).join(' – '));
  };
}

export function batchPart(notify, i, count, label) {
  return portion(notify,i/count,(i+1)/count,label+' '+(i+1)+' / '+count);
}

// A 4 GB film and a small form must not each count as half the transfer.
export function materialParts(notify, files) {
  const sizes = files.map(file => Math.max(1,file.size || 0));
  const total = sizes.reduce((a,b)=>a+b,0);
  let done = 0;
  return sizes.map((size,i) => {
    const start = done/total;
    done += size;
    return portion(notify,start,done/total,'文件 '+(i+1)+' / '+files.length);
  });
}

export function progressPercent(fraction, previous = 0) {
  if (!Number.isFinite(fraction)) return previous;
  return Math.max(previous, fraction >= 1 ? 100 : Math.min(99,Math.floor(100*clamp(fraction)+1e-8)));
}
