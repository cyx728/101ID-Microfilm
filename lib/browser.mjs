// Session drafts and read-only access to previously saved guest work.
const prefix='101id-2027:';
const ram=new Map();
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
    ram.set(id,serialized);
    return false;
  }
}
export const guestWorks=()=>{
  const legacy=read('works:guest',[]);
  return Array.isArray(legacy) ? legacy : [];
};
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
export async function localFile(id) {
  const db=await openStore();
  return new Promise((resolve,reject)=>{
    const tx=db.transaction('files','readonly');
    const req=tx.objectStore('files').get(id);
    tx.oncomplete=()=>resolve(req.result);
    tx.onabort=()=>reject(tx.error);
    tx.onerror=()=>reject(tx.error);
  });
}
