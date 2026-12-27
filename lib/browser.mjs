// Only simulator data lives here. Real account passwords and sessions never pass through this store.
const prefix='101id-2027:';
const ram=new Map();
let temporary=false;
export const temporaryOnly=()=>temporary;
export function read(key,fallback=null,session=false) {
  const id=prefix+key;
  try {
    const serialized=ram.get(id) ?? (session?sessionStorage:localStorage).getItem(id);
    return serialized===null || serialized===undefined ? fallback : JSON.parse(serialized);
  } catch { return ram.has(id) ? JSON.parse(ram.get(id)) : fallback; }
}
export function store(key,value,session=false) {
  const id=prefix+key;
  const serialized=JSON.stringify(value);
  try {
    const storage=session?sessionStorage:localStorage;
    if(value===null) storage.removeItem(id);
    else storage.setItem(id,serialized);
    ram.delete(id);
    return true;
  } catch {
    temporary=true;
    ram.set(id,serialized);
    return false;
  }
}
export const localWorks=id=>read('works:'+id,[],id==='scratch');
export const storeWorks=(id,projects)=>store('works:'+id,projects,id==='scratch');
export const guestWorks=()=>localWorks('guest');
export function guestIdentity() {
  const saved=read('guest');
  return {id:'guest',kind:'guest',role:'访客',name:saved?.name||'访客',email:'',phone:'',createdAt:saved?.createdAt||new Date().toISOString()};
}
export function migrateSession() {
  // Keep earlier tab-only projects on the first visit after an upgrade.
  let previous;
  try { previous=JSON.parse(sessionStorage.getItem('next-frame-demo-v1')); } catch {return;}
  if(!previous?.works || !previous?.people) return;
  const people=read('people',{});
  for (const [key,value] of Object.entries(previous.people)) if (!people[key]) people[key]=value;
  if (!store('people',people)) return;
  for(const [id,projects] of Object.entries(previous.works)) {
    const current=localWorks(id);
    if(!storeWorks(id,[...current,...projects.filter(p=>!current.some(item=>item.id===p.id))]))return;
  }
  if(previous.active)store('session',previous.active,true);
  else if(previous.works.guest?.length)store('session','guest',true);
  try {sessionStorage.removeItem('next-frame-demo-v1');} catch { /* storage restricted */ }
}
let connection;
function openStore() {
  if (!connection) connection=new Promise((resolve,reject)=>{
    const request=indexedDB.open('101id-next-frame-local-files',1);
    request.onupgradeneeded=()=>request.result.createObjectStore('files');
    request.onsuccess=()=>resolve(request.result);
    request.onerror=()=>reject(request.error);
  });
  return connection;
}
async function fileOp(method,...args) {
  const db=await openStore();
  return new Promise((resolve,reject)=>{
    const tx=db.transaction('files',method==='get'?'readonly':'readwrite');
    const req=tx.objectStore('files')[method](...args);
    tx.oncomplete=()=>resolve(req.result);
    tx.onabort=()=>reject(tx.error);
    tx.onerror=()=>reject(tx.error);
  });
}
export const localFile=id=>fileOp('get',id);
export async function addLocalFile(id,file) {
  try { await fileOp('put',file,id); }
  catch {throw new Error('浏览器未能保存文件。请检查可用空间和本地存储权限，或更换较小的文件。');}
}
export const removeLocalFile=id=>fileOp('delete',id);
export async function clearBrowser() {
  await fileOp('clear').catch(()=>{if(!temporary)throw new Error('浏览器文件清理失败，请检查存储权限。');});
  for(const area of ['localStorage','sessionStorage']) {
    try {
      const storage=window[area];
      for(const key of Object.keys(storage)) {
        if (key.startsWith(prefix) && !key.startsWith(prefix+'live:') || (area==='sessionStorage'&&key==='next-frame-demo-v1')) storage.removeItem(key);
      }
    } catch { /* memory-only mode */ }
  }
  ram.clear();
}
export function saveBlob(blob,name) {
  const a=document.createElement('a');
  a.download=name;
  a.href=URL.createObjectURL(blob);
  a.click();
  setTimeout(()=>URL.revokeObjectURL(a.href),60000);
}
