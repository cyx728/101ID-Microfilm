import {ensure,matchItem,pointer,readJSON} from './graph.mjs';
import {OFFICE_ID,OFFICE_DRIVE} from './school.mjs';
import {sameRef} from './envelope.mjs';
import {canonicalPath} from './committee.mjs';

// Retire only empty, obsolete bindings. Never remove file/folder permissions:
// in this tenant their IDs can coincide with existing administrator grants.
export async function retireInboxes(o){
  o.guard();
  ensure(!o.seat&&o.studio.identity.id===OFFICE_ID&&o.folder.drive===OFFICE_DRIVE);
  await o.writes;await o.open();
  const boxes=o.data.boxes||[];
  if(!boxes.length)return 0;
  const dir=matchItem(await o.local.find(o.studio.root,'Intake'),o.studio.root,'Intake',true);
  ensure(canonicalPath(dir,['Intake']));
  const retired=[];
  for(const box of boxes){
    ensure(box.drive===OFFICE_DRIVE);
    const target=await o.local.get(box);
    ensure(/^Inbox-[a-f0-9-]{36}$/.test(target.name)&&sameRef(pointer(target),box));
    matchItem(target,pointer(dir),target.name,true);
    const list=await o.local.list(box);
    ensure(list.length===1&&list[0].name==='binding.json'&&!o.data.sources.some(s=>sameRef(s,box)),
      '旧目录存在投稿材料，已保留原记录。');
    const file=matchItem(await o.local.find(box,'binding.json'),box,'binding.json');
    const value=await readJSON(file,2048);
    ensure(value.schema==='101id-inbox/v1'&&value.box===box.id&&(!value.active||value.owner===box.owner));
    retired.push({box,file,value});
  }
  for(const {box,file,value} of retired){
    if(value.active||value.mail||value.owner){
      const saved=await o.local.write(box,'binding.json',{schema:'101id-inbox/v1',box:box.id,active:false},file);
      ensure((await readJSON(await o.local.get(pointer(saved)),2048)).active===false);
    }
  }
  await o.mutate(data=>{
    ensure(JSON.stringify(data.boxes)===JSON.stringify(boxes));
    delete data.boxes;
  });
  return retired.length;
}
