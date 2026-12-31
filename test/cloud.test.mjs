import './print-node.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {Graph,GraphError,CLIENT,TENANT,SITE,SCOPE,PUBLIC_URL,GRAPH,uuid,now,pointer,safeUrl,child,upload,nextByte,checkHeader,textBytes,schoolFolder} from '../lib/graph.mjs';
import {verifySchool,validSite,OFFICE_ID,OFFICE_DRIVE,isOfficeAddress,officeAddress,committeeContacts,activeEmails,directoryRows,contactDraft,updateCommitteeContacts} from '../lib/school.mjs';
import {TEAM_ROOT,TEAM_OFFICE,TEAM_ARCHIVE,TEAM_SITE} from '../lib/team-site.mjs';
import {Studio} from '../lib/studio.mjs';
import {discoverCredits,creditUrl,syncCredits} from '../lib/crew-sharing.mjs';
import {receiptStill,findStill,MOTIONS,ARTWORK} from '../lib/alpaca.mjs';
import {collectionOf} from '../lib/receipt.mjs';
import {Office} from '../lib/office.mjs';
import {readEnvelope,makeEnvelope,formLink,ticket,parseTicket,cloudReceipt,sent} from '../lib/envelope.mjs';

const school=(id=uuid(),upn='student@example.invalid')=>({id,upn,name:'测试',schoolEmail:upn,kind:'school',organizer:id===OFFICE_ID});
const member=id=>({id,displayName:'测试',userPrincipalName:'example@beijing101id.com',mail:'example@beijing101id.com',userType:'Member'});
const claims=id=>({tenantId:TENANT,localAccountId:id,idTokenClaims:{aud:CLIENT,tid:TENANT,oid:id}});
const details=(suffix='')=>({track:'main',genre:'剧情片',title:'测试短片'+suffix,leader:'测试',purpose:'intent',round:'priority'});
const raw=(v,status=200)=>new Response(v===null?null:JSON.stringify(v),{status,headers:{'content-type':'application/json'}});
const ex=status=>new GraphError('test',status);

test('only the production site, school tenant, school member, matching audience and OID are accepted',async()=>{
  const id=uuid();
  assert.ok(validSite(new URL(PUBLIC_URL+'#/profile')));
  for(const origin of ['https://mirror.invalid/101ID-Microfilm/','https://cyx728.github.io/','http://localhost:3028/','https://cyx728.github.io/101ID-Microfilm/copy/'])
    assert.equal(validSite(new URL(origin)),false);
  assert.equal(verifySchool(claims(id),member(id)).organizer,false);
  assert.equal(verifySchool(claims(OFFICE_ID),member(OFFICE_ID)).organizer,true);
  for(const change of [{userType:'Guest'},{userType:null},{id:uuid()},{userPrincipalName:'example@beijing101id.com.evil.invalid'},{userPrincipalName:'abc#EXT#@beijing101id.com'}])
    assert.throws(()=>verifySchool(claims(id),{...member(id),...change}));
  for(const change of [{oid:uuid()},{aud:uuid()},{tid:uuid()},{acct:1}]){
    const a=claims(id);Object.assign(a.idTokenClaims,change);assert.throws(()=>verifySchool(a,member(id)));
  }
  assert.equal(await isOfficeAddress('other@beijing101id.com'),false);
  assert.equal(await officeAddress({get:async()=>{throw ex(403)}}),'');
  await assert.rejects(officeAddress({get:async()=>({createdBy:{user:{id:uuid()}}})}));
  assert.throws(()=>new Office({identity:school(),root:{drive:OFFICE_DRIVE}}));
});
test('contacts include only unique active school addresses and only the inbox owner may update them',async()=>{
  const rows=['active','active','disabled','starting','cleanup'].map((status,i)=>({status,mail:'test'+i+'@beijing101id.com',grants:['private']}));
  rows.push({status:'active',mail:rows[0].mail.toUpperCase()},{status:'active',mail:'outside@example.invalid'});
  assert.deepEqual(activeEmails(rows),[rows[0].mail,rows[1].mail]);
  assert.deepEqual(await committeeContacts({get:async()=>{throw ex(403)}}),[]);
  await assert.rejects(committeeContacts({get:async()=>({remoteItem:{}})}),GraphError);
  for(const [identity,seat] of [[school(),null],[school(),{role:'admin'}],[school(OFFICE_ID),{role:'admin'}]]){
    const delegated={guard(){},seat,studio:{identity}};
    await assert.rejects(contactDraft(delegated),GraphError);
    await assert.rejects(updateCommitteeContacts(delegated,{}),GraphError);
  }
});
test('directory upgrades address lists and keeps names attached to their own active school addresses',()=>{
  const [inbox,first,added,removed]=['inbox','first','added','removed'].map(id=>id+'@beijing101id.com');
  const outside='outside@example.invalid';
  const legacy=directoryRows({inbox,members:[first,first.toUpperCase(),inbox,outside,null]});
  assert.deepEqual(legacy,[
    {mail:inbox,name:'',grade:'',inbox:true},
    {mail:first,name:'',grade:'',inbox:false}
  ]);
  const members={
    [removed]:['已停用','12'],[first.toUpperCase()]:[' 测试学生 ','11'],
    [inbox]:['测试老师','teacher'],[outside]:['外部账号','10']
  };
  assert.deepEqual(directoryRows({inbox,members}).map(row=>row.mail),[inbox,removed,first]);
  assert.deepEqual(directoryRows({inbox,members},[added,first,inbox]),[
    {mail:inbox,name:'测试老师',grade:'teacher',inbox:true},
    {mail:added,name:'',grade:'',inbox:false},
    {mail:first,name:'测试学生',grade:'11',inbox:false}
  ]);
  assert.deepEqual(directoryRows({inbox,members:{[inbox]:[{},10],[first]:[null,'constructor']}}),legacy);
});
test('auth library is local, integrity-pinned, CSP-restricted and has no mailbox-reading permission',()=>{
  const source=readFileSync(new URL('../lib/school.mjs',import.meta.url),'utf8');
  const sdk=readFileSync(new URL('../assets/msal/msal-browser.min.js',import.meta.url));
  assert.ok(source.includes('sha256-'+createHash('sha256').update(sdk).digest('base64')));
  assert.doesNotMatch(source,/client_secret|Mail\.Read|Files\.ReadWrite\.All|localStorage/);
  const html=readFileSync(new URL('../index.html',import.meta.url),'utf8');
  assert.match(html,/connect-src 'self' https:\/\/login\.microsoftonline\.com https:\/\/graph\.microsoft\.com/);
  assert.doesNotMatch(html,/unsafe-eval|script-src [^;]*unsafe-inline/);
});
test('malformed identifiers, upload addresses and tampered delivery codes fail closed',()=>{
  for(const u of ['http://'+SITE+'/files','https://'+SITE+'.evil.invalid/','https://name@'+SITE,'data:,file','https://graph.microsoft.com/','https://unauthorized.sharepoint.com/a'])
    assert.throws(()=>safeUrl(u,true));
  for(const name of ['../office','a/b','%2F','?test','#','file..json','other:abc'])assert.throws(()=>child({drive:OFFICE_DRIVE,id:'ITEMID123'},name));
  for(const value of ['x','-1-','42-','NaN','0'])assert.throws(()=>nextByte([value],42));
  assert.equal(nextByte(['655360-983153'],983154),655360);
  const ref={drive:OFFICE_DRIVE,id:'ITEMID123'};
  const code=ticket(ref,'f'.repeat(64));
  assert.deepEqual(parseTicket(code).ref,ref);assert.throws(()=>parseTicket(code+'a'));
});
test('header checks reject renamed files and accept common document and movie headers',async()=>{
  await assert.rejects(checkHeader(new File(['not video'],'film.mov')));
  await assert.rejects(checkHeader(new File(['<!doctype html>'],'form.pdf')));
  await checkHeader(new File(['%PDF-1.7'],'表格.pdf'));
  await checkHeader(new File([new Uint8Array([0,0,0,24,102,116,121,112])],'片段.MP4'));
});
test('resumable upload uses the server offset after a missed reply and never sends a bearer to a capability URL',async t=>{
  const dir={drive:OFFICE_DRIVE,id:'PARENT0002'},name=uuid()+'.mp4',size=655400;
  const graph=new Graph(async()=>'placeholder'),ranges=[];
  let count=0;
  t.mock.method(globalThis,'fetch',async(url,init)=>{
    if(url.startsWith(GRAPH+'/')){
      assert.equal(init.method,'POST');assert.equal(init.headers.Authorization,'Bearer placeholder');
      return raw({uploadUrl:'https://'+SITE+'/test-upload'});
    }
    assert.equal(url,'https://'+SITE+'/test-upload');assert.equal(init.credentials,'omit');
    assert.equal(init.headers?.Authorization,undefined);
    if(init.method==='PUT'){
      ranges.push(init.headers['Content-Range']);
      if(!count++)throw new TypeError('lost reply');
      return raw({id:'ITEMID0001',file:{},name,size,parentReference:{id:dir.id,driveId:dir.drive}},201);
    }
    return raw({nextExpectedRanges:['327680-655399']});
  });
  const result=await upload(graph,dir,name,new Blob([new Uint8Array(size)]));
  assert.equal(result.size,size);assert.deepEqual(ranges,['bytes 0-655399/655400','bytes 327680-655399/655400']);
});
test('cancel closes a live upload session, with no credential forwarding',async t=>{
  const graph=new Graph(async()=>'placeholder'),controller=new AbortController();let removed=false;
  t.mock.method(globalThis,'fetch',async(url,init)=>{
    if(url.startsWith(GRAPH+'/'))return raw({uploadUrl:'https://'+SITE+'/cancel-me'});
    if(init.method==='DELETE'){removed=true;assert.equal(init.headers?.Authorization,undefined);return raw(null,204)}
    controller.abort();throw new Error('network');
  });
  await assert.rejects(upload(graph,{drive:OFFICE_DRIVE,id:'PARENT0002'},'film.mp4',new Blob([new Uint8Array(450000)]),()=>{},controller.signal),{name:'AbortError'});
  assert.ok(removed);
});
test('organization recipients and notifications stay constrained',async t=>{
  const graph=new Graph(async()=>'placeholder');const received=[];
  t.mock.method(globalThis,'fetch',async(url,init)=>{
    const data=JSON.parse(init.body);received.push(data);
    if(url.endsWith('/invite'))return raw({value:[{id:'RULE123',roles:['read'],grantedToV2:{user:{id:OFFICE_ID}}}]});
    return raw(null,202);
  });
  const box={drive:OFFICE_DRIVE,id:'ITEMID0002'};
  await assert.rejects(graph.invite(box,'other@external.invalid'));
  await assert.rejects(graph.mail('other@external.invalid','[101ID-MF2] test',''));
  const note='测试 Film <img src=x> & "New"\n'+PUBLIC_URL+'#/works\nhttps://example.invalid/';
  await graph.invite(box,OFFICE_ID);await graph.mail('example@beijing101id.com','[101ID-MF2] test',note,{test:'测试'});
  assert.deepEqual(received[0],{recipients:[{objectId:OFFICE_ID}],roles:['read'],requireSignIn:true,sendInvitation:false});
  const msg=received[1].message;
  assert.equal(msg.body.contentType,'HTML');
  assert.match(msg.body.content,/Noto Sans SC/);
  assert.match(msg.body.content,/Noto Sans',sans-serif"> Film &lt;img src=x&gt; &amp; &quot;New&quot;/);
  assert.doesNotMatch(msg.body.content,/<img|\bhref="https:\/\/example\.invalid/);
  assert.ok(msg.body.content.includes('href="'+PUBLIC_URL+'#/works"'));
  assert.equal(msg.toRecipients.length,1);assert.equal(msg.attachments[0].name,'receipt.json');
  assert.deepEqual(JSON.parse(Buffer.from(msg.attachments[0].contentBytes,'base64').toString()),{test:'测试'});
});
test('folder lookup accounts for the different shapes of path and item metadata',async()=>{
  const ref={drive:OFFICE_DRIVE,id:'FOLDER0001'},owner=uuid();
  const byId={folder:{},id:ref.id,parentReference:{id:'PARENT001',driveId:ref.drive},name:'Submitted-'+uuid(),createdBy:{application:{id:CLIENT}}};
  const graph={get:async()=>byId,find:async()=>({...byId,createdBy:{user:{id:owner}}})};
  await schoolFolder(graph,ref,owner,/^Submitted-/);
  await assert.rejects(schoolFolder(graph,ref,uuid(),/^Submitted-/));
  graph.find=async()=>null;
  await assert.rejects(schoolFolder(graph,ref,owner,/^Submitted-/));
  await schoolFolder(graph,ref,owner,/^Submitted-/,{verifiedFile:true});
});

// Simulated tenant. Every operation still goes through Studio / Office.
// The mock grants access below a specific folder only. No Microsoft credentials.
function tenantMock(t){
  const all=new Map(),grants=[],messages=[],members=new Map(),drives=new Map();
  const key=ref=>ref.drive+'/'+ref.id;
  const principal=user=>({user:{id:user.id,email:user.schoolEmail,displayName:user.name}});
  const write=(u,dir,name,bytes=null,fixedId='')=>{
    const meta={name,createdBy:principal(u),lastModifiedBy:principal(u),id:fixedId||uuid(),eTag:uuid(),
      parentReference:{driveId:dir.drive,id:dir.id},webUrl:'https://'+SITE+'/file',createdDateTime:now()};
    const path=all.get(key(dir))?.meta.webUrl;
    meta.webUrl=path?path+'/'+encodeURIComponent(name):'https://'+SITE+'/'+['personal','example','Documents','Apps',
      '101ID%20Microfilm%202nd','Festival-2027'].join('/');
    if(meta.id===TEAM_ROOT.id)meta.webUrl=TEAM_SITE+'/Shared%20Documents/应用/101ID%20Microfilm%202nd/Festival-2027';
    if(bytes){
      meta.file={hashes:{quickXorHash:createHash('sha256').update(bytes).digest('base64')}};
      meta.size=bytes.length;meta['@microsoft.graph.downloadUrl']='https://'+SITE+'/qa/'+key(pointer(meta));
    }else meta.folder={};
    all.set(key(pointer(meta)),{meta,bytes});return structuredClone(meta);
  };
  const get=r=>all.get(key(r));
  const fetchFile=(u,ref,edit=false)=>{
    const obj=get(ref);if(!obj)throw ex(404);
    if(drives.get(ref.drive)===u.id)return obj;
    let dir=ref;
    while(get(dir)){
      if(grants.some(item=>item.user===u.id&&key(item.ref)===key(dir)&&(!edit||item.role==='write')))return obj;
      dir={drive:dir.drive,id:get(dir).meta.parentReference.id};
    }
    throw ex(403);
  };
  const childOf=(ref,name)=>[...all.values()].find(f=>f.meta.parentReference.driveId===ref.drive&&
    f.meta.parentReference.id===ref.id&&f.meta.name===name);
  t.mock.method(globalThis,'fetch',async(url,init)=>{
    assert.ok(url.startsWith('https://'+SITE+'/qa/'),'mock never contacts a live API');
    const buf=all.get(new URL(url).pathname.slice(4)).bytes;
    if(init.headers?.Range){
      const [,a,b]=init.headers.Range.match(/bytes=(\d+)-(\d+)/);
      return new Response(buf.slice(+a,+b+1),{status:206});
    }
    return new Response(buf,{status:200});
  });
  const session=(id,mail)=>{
    const u=school(id,mail);members.set(mail,u);
    const drive=id===OFFICE_ID?OFFICE_DRIVE:'b!'+uuid();drives.set(drive,id);
    const root=write(u,{drive,id:'ParentRoot'},'Root');
    if(id===OFFICE_ID){
      drives.set(TEAM_ROOT.drive,id);
      write(u,{drive:TEAM_ROOT.drive,id:'AppFolder'},'Festival-2027',null,TEAM_ROOT.id);
      write(u,TEAM_ROOT,'Office',null,TEAM_OFFICE.id);
      write(u,TEAM_ROOT,'Archive',null,TEAM_ARCHIVE.id);
    }
    const graph={
      getToken:async()=>'mock',
      as:()=>graph,root:async()=>root,
      get:async ref=>structuredClone(fetchFile(u,ref).meta),
      find:async(ref,name)=>{
        fetchFile(u,ref);
        const file=childOf(ref,name);return file?structuredClone(file.meta):null
      },
      list:async ref=>{
        fetchFile(u,ref);
        return [...all.values()].map(e=>e.meta).filter(m=>m.parentReference.driveId===ref.drive&&m.parentReference.id===ref.id);
      },
      folder:async(ref,name)=>{
        fetchFile(u,ref,true);return structuredClone(childOf(ref,name)?.meta||write(u,ref,name));
      },
      write:async(ref,name,value,prev)=>{
        fetchFile(u,prev?pointer(prev):ref,true);const saved=childOf(ref,name);
        if(saved&&!prev)throw ex(409);
        if(prev&&saved.meta.eTag!==prev.eTag)throw ex(412);
        const bytes=textBytes(JSON.stringify(value));
        if(!prev)return write(u,ref,name,bytes);
        saved.bytes=bytes;saved.meta.size=bytes.length;saved.meta.eTag=uuid();saved.meta.lastModifiedBy=principal(u);
        return structuredClone(saved.meta);
      },
      invite:async(ref,recipient,role)=>{
        const who=members.get(recipient);
        assert.ok(who);fetchFile(u,ref,true);
        const permission=uuid();grants.push({ref,user:who.id,mail:recipient,role,permission});return {user:principal(who).user,mail:recipient,permission};
      },
      mail:async(to,subject,text,json,pdf,routing)=>messages.push({to,subject,text,json,routing,pdfHeader:pdf?Buffer.from(pdf.subarray(0,5)).toString():'',
        hasCover:!!(pdf&&receiptStill(json)&&Buffer.from(pdf).includes(readFileSync(new URL('../'+receiptStill(json).thumb,import.meta.url))))}),
      call:async(path,{method,body,missing,headers}={})=>{
        if(path.startsWith("/me/drive/search(q='MF2Crew2027')?")){
          return {value:grants.filter(g=>g.user===u.id&&get(g.ref)).map(({ref})=>{
            const meta=fetchFile(u,ref).meta;
            return {name:meta.name,remoteItem:{id:meta.id,parentReference:meta.parentReference}};
          })};
        }
        const [,drive,id,action]=path.match(/^\/drives\/([^/]+)\/items\/([\w-]+)(.*)$/);
        const ref={drive,id};
        if(!action&&method==='DELETE'){
          const obj=fetchFile(u,ref,true);
          if(headers['If-Match']!==obj.meta.eTag)throw ex(412);
          all.delete(key(ref));return;
        }
        if(action.startsWith('/permissions')){
          fetchFile(u,ref,true);
          const forItem=grants.filter(g=>key(g.ref)===key(ref));
          const shape=g=>({id:g.permission,roles:[g.role],grantedToV2:{user:{id:g.user,email:g.mail}}});
          if(action==='/permissions')return {value:forItem.map(shape)};
          const grant=forItem.find(g=>g.permission===action.split('/')[2]);
          if(!grant){if(missing)return null;throw ex(404)}
          if(method==='DELETE'){grants.splice(grants.indexOf(grant),1);return null}
          return shape(grant);
        }
        if(action==='/copy'){
          const source=fetchFile(u,ref);
          const dir={drive:body.parentReference.driveId,id:body.parentReference.id};
          fetchFile(u,dir,true);write(u,dir,body.name,source.bytes);return;
        }
        if(method==='PUT'&&body instanceof Blob){
          fetchFile(u,ref,true);
          return write(u,ref,action.match(/^:\/(.*?):/)[1],new Uint8Array(await body.arrayBuffer()));
        }
        throw Error('unhandled test operation '+method+' '+action);
      }
    };
    return {studio:new Studio(graph,u),graph,u,drive};
  };
  return {session,all,messages,grants,get};
}
async function setup(t){
  const tenant=tenantMock(t);
  const o=tenant.session(OFFICE_ID,'office@beijing101id.com');
  const a=tenant.session(uuid(),'actor@beijing101id.com'),b=tenant.session(uuid(),'other@beijing101id.com');
  for(const s of [a,b,o])await s.studio.open();
  const db=TEAM_OFFICE;
  await o.graph.write(db,'database.json',{schema:'101id-office/v1',entries:[],updatedAt:null});
  const office=new Office(o.studio);await office.open();
  for(const p of [a,b]){
    p.studio.resolveRecipient=async ref=>{
      if(!tenant.grants.some(g=>g.ref.id===ref.id&&g.user===o.u.id))await p.graph.invite(ref,o.u.schoolEmail,'read');
      return o.u.schoolEmail;
    };
  }
  return {o,a,b,office,...tenant};
}
test('a saved team links one isolated read-only summary to each school account, with no invitation mail',async t=>{
  const {a,b,o,session,get,grants,messages}=await setup(t);
  const c=session(uuid(),'cast@beijing101id.com');
  await c.studio.open();
  const crew=[a.u,b.u,c.u].map((u,i)=>({name:'成员'+i,className:'班级'+i,email:u.schoolEmail.toUpperCase()}));
  crew[1].role='编剧、导演';crew[2].role='摄影';
  crew.push({name:'手动署名',className:'B',email:''});
  const info={...details(),crew,team:'摄制组',contact:'private-contact',description:'private-synopsis',members:'private-roles'};
  const entry=await a.studio.project(info);
  await a.studio.creditTail;
  const project=()=>a.studio.data.projects[0];
  assert.equal(project().crewSync.pending,false);
  assert.deepEqual(project().crewSync.links.map(l=>l.email),[b.u.schoolEmail,c.u.schoolEmail]);
  assert.equal(messages.length,0);
  assert.equal(grants.length,2);
  for(const g of grants)assert.equal(g.role,'read');
  const bRef=project().crewSync.links[0];
  const code=new URL(creditUrl(bRef)).hash.split('credit=')[1];
  assert.ok(!code.includes('@'));
  const card=JSON.parse(new TextDecoder().decode(get(bRef).bytes));
  for(const hidden of [c.u.schoolEmail,'摄影','private-','手动署名','班级','receipts','fileIds','ticket'])assert.ok(!JSON.stringify(card).includes(hidden));
  assert.equal((await discoverCredits(b.studio)).films[0].title,info.title);
  assert.equal((await discoverCredits(b.studio)).films[0].role,'编剧、导演');
  assert.equal((await discoverCredits(c.studio)).films[0].role,'摄影');
  assert.deepEqual((await discoverCredits(c.studio)).films[0].stages,{});
  assert.equal((await discoverCredits(o.studio,code)).invalid,true);
  assert.equal((await discoverCredits(o.studio)).films.length,0);
  assert.equal((await discoverCredits(b.studio,code)).invalid,false);
  assert.equal((await discoverCredits(b.studio,code)).films.length,1);
  assert.equal(b.studio.data.creditRefs.length,1);
  await assert.rejects(b.graph.get(pointer(a.studio.meta)),e=>e.status===403);
  await assert.rejects(b.graph.get(project().crewSync.links[1]),e=>e.status===403);
  await assert.rejects(b.graph.write(a.studio.base,'film',{},get(bRef).meta),e=>e.status===403);
  await a.studio.deliver(entry.event);
  await a.studio.creditTail;
  assert.equal(messages.length,1);
  assert.equal(messages[0].to,a.u.schoolEmail);
  assert.equal(messages[0].pdfHeader,'%PDF-');
  assert.equal(messages[0].json.stageId,'registration');
  assert.equal(messages[0].json.delivery.state,'mailed');
  assert.equal(messages[0].routing.to,a.u.schoolEmail);
  assert.ok(!messages[0].routing.bcc.includes('microfilm@beijing101id.com'));
  assert.ok((await discoverCredits(b.studio)).films[0].stages.registration);
  assert.equal(project().registrations[0].snapshot.crew.length,4);
  await a.studio.project({...info,revision:project().revision,crew:[{...crew[2],role:'剪辑'}],title:'改名'},entry.id,{crewOnly:true});
  await a.studio.creditTail;
  assert.equal(project().registrations.length,1);
  assert.equal(project().registrations[0].snapshot.crew.length,4);
  assert.equal((await discoverCredits(b.studio,code)).films.length,0);
  assert.equal((await discoverCredits(c.studio)).films[0].title,'改名');
  assert.equal((await discoverCredits(c.studio)).films[0].role,'剪辑');
  assert.equal(project().registrations[0].snapshot.crew[2].role,'摄影');
  await a.studio.project({...info,revision:project().revision,crew:[]},entry.id,{crewOnly:true});
  await a.studio.creditTail;
  assert.equal(project().crewSync,undefined);
  assert.equal((await discoverCredits(c.studio)).films.length,0);
  assert.equal((await discoverCredits(a.studio)).films.length,0);
});

test('a missing permission or failed member can be retried after reload without undoing the film',async t=>{
  const {a,b,session,grants}=await setup(t);
  const original=a.graph.getToken;
  a.graph.getToken=async scope=>{if(scope===SCOPE.share)throw ex(401);return original(scope)};
  const crew=[b.u.schoolEmail,'again@beijing101id.com'].map((email,i)=>({name:'演员'+i,className:'G11',email}));
  const entry=await a.studio.project({...details(),crew,purpose:'direct'});
  await a.studio.creditTail;
  assert.equal(a.studio.creditState.get(entry.id).permission,true);
  assert.equal(a.studio.data.projects[0].crewSync.pending,true);
  assert.equal(grants.length,0);
  a.graph.getToken=original;
  const realInvite=a.graph.invite;
  a.graph.invite=async(ref,email,role)=>{
    if(email===crew[1].email)throw ex(403);
    return realInvite(ref,email,role);
  };
  const fresh=await new Studio(a.graph,a.u).open();
  await fresh.creditTail;
  assert.deepEqual(fresh.data.projects[0].crewSync.failed,[crew[1].email]);
  assert.equal((await discoverCredits(b.studio)).films.length,1);
  const c=session(uuid(),crew[1].email);await c.studio.open();
  a.graph.invite=realInvite;
  await syncCredits(fresh,entry.id,true);
  assert.equal(fresh.data.projects[0].crewSync.pending,false);
  assert.equal(grants.length,2);
  assert.equal((await discoverCredits(c.studio)).films.length,1);
  await syncCredits(fresh,entry.id,true);
  assert.equal(grants.length,2);
});
test('an older browser cannot re-link a removed member on retry or delete a newer binding',async t=>{
  const {a,b,session,grants}=await setup(t);
  const c=session(uuid(),'alternate@beijing101id.com');
  await c.studio.open();
  const row={name:'同名',className:'G11',email:b.u.schoolEmail};
  const info={...details(),purpose:'direct',crew:[row]};
  const entry=await a.studio.project(info);
  await a.studio.creditTail;
  const newer=await new Studio(a.graph,a.u).open();
  await newer.project({...info,revision:1,crew:[{...row,email:c.u.schoolEmail}]},entry.id);
  await newer.creditTail;
  await syncCredits(a.studio,entry.id,true);
  assert.equal(a.studio.creditState.get(entry.id).changed,true);
  assert.equal(grants.length,2);
  assert.equal((await discoverCredits(b.studio)).films.length,0);
  assert.equal((await discoverCredits(c.studio)).films.length,1);
});
test('a broad permission or wrong recipient prevents publishing the member copy',async t=>{
  const {a,b,get,grants}=await setup(t);
  const actual=a.graph.call;
  a.graph.call=async(path,opts)=>{
    const result=await actual(path,opts);
    if(path.endsWith('/permissions')&&result.value.length)
      result.value.push({roles:['read'],link:{scope:'organization'}});
    return result;
  };
  const entry=await a.studio.project({...details(),purpose:'direct',
    crew:[{name:'同学',className:'G10',email:b.u.schoolEmail}]});
  await a.studio.creditTail;
  assert.equal(a.studio.data.projects[0].crewSync.pending,true);
  assert.equal((await discoverCredits(b.studio)).films.length,0);
  const placeholder=JSON.parse(new TextDecoder().decode(get(grants[0].ref).bytes));
  assert.equal(placeholder.film,undefined);
  assert.equal(placeholder.recipient,undefined);
  a.graph.call=actual;
  await syncCredits(a.studio,entry.id,true);
  assert.equal((await discoverCredits(b.studio)).films.length,1);
  assert.equal(grants.length,1);
});
test('a member file with app-only ID metadata is rechecked by exact path, never by listing the parent',async t=>{
  const {a,b}=await setup(t);
  const entry=await a.studio.project({...details(),purpose:'direct',
    crew:[{name:'成员',className:'G11',role:'导演',email:b.u.schoolEmail}]});
  await a.studio.creditTail;
  const link=a.studio.data.projects.find(p=>p.id===entry.id).crewSync.links[0];
  const original=await b.graph.get(link);
  b.graph.get=async()=>({...original,createdBy:{application:{id:CLIENT}}});
  b.graph.find=async(dir,name)=>{
    assert.equal(dir.id,original.parentReference.id);
    assert.equal(name,original.name);
    return original;
  };
  assert.equal((await discoverCredits(b.studio)).films[0].role,'导演');
  b.graph.find=async()=>({...original,id:uuid()});
  assert.equal((await discoverCredits(b.studio)).films.length,0);
});
test('the cloud clock prefers Microsoft time and has a credential-free site fallback',async t=>{
  const service=Date.parse('2027-01-01T16:01:00Z'),site=service-300000;
  let heads=0;
  t.mock.method(globalThis,'fetch',async(url,init)=>{
    if(url===PUBLIC_URL+'index.html'){
      heads++;
      assert.equal(init.method,'HEAD');assert.equal(init.credentials,'omit');
      assert.equal(init.headers?.Authorization,undefined);
      assert.equal(init.cache,'no-store');
      return new Response(null,{headers:{Date:new Date(site).toUTCString()}});
    }
    assert.equal(url,GRAPH+'/me');
    return new Response('{}',{headers:{Date:new Date(service).toUTCString()}});
  });
  const graph=new Graph(async()=>'dummy');
  await graph.syncClock();
  assert.ok(Math.abs(graph.clock()-site)<2000);
  await graph.call('/me');await graph.syncClock();
  assert.ok(Math.abs(graph.clock()-service)<2000);
  assert.equal(heads,1);
});
test('a private sticker grant is owner-bound, survives a new session and never spends a film budget',async t=>{
  const {a,o,messages,grants}=await setup(t);
  const grant={schema:'101id-album-grant/v1',owner:o.u.id,at:now(),keys:ARTWORK.map(c=>c.key)};
  const name='album-grant.json';
  const meta=await o.graph.write(o.studio.base,name,grant);
  await a.graph.write(a.studio.base,name,{...grant,owner:a.u.id});
  const other=await new Studio(a.graph,a.u).open();
  assert.equal(other.grant,undefined);
  await assert.rejects(other.feature('banting'),/自己已获得/);
  const studio=await new Studio(o.graph,o.u).open();
  const cards=collectionOf(studio.data.projects,{grant:studio.grant});
  assert.equal(cards.length,ARTWORK.length);
  assert.ok(cards.every(c=>c.gift&&!c.daily&&!c.receipt&&c.count===1));
  assert.equal(studio.data.checkins,undefined);
  await studio.feature('banting');
  const session=await new Studio(o.graph,o.u).open();
  assert.equal(session.data.profile.featured,'banting');
  await session.feature(MOTIONS[0].key);
  const daily=await session.checkIn();
  const updated=collectionOf([],{grant:session.grant,checkins:session.data.checkins});
  assert.equal(updated.find(c=>c.art.key===daily.key).count,2);
  assert.equal(updated.length,ARTWORK.length);
  await session.project(details());
  const r=session.data.projects[0].registrations[0];
  assert.deepEqual([r.stickerUnits,r.illustrations.length,r.carry],[1,0,1]);
  assert.equal(receiptStill(r).key,r.animation);
  assert.doesNotMatch(JSON.stringify(session.data),/album-grant|giftKeys/);
  assert.equal(messages.length,0);assert.equal(grants.length,0);
  await o.graph.write(o.studio.base,name,{...grant,owner:a.u.id},meta);
  const invalid=await new Studio(o.graph,o.u).open();
  assert.equal(invalid.grant,null);
  assert.equal(invalid.data.projects.length,1);
});
test('daily check-in converges across two cloud sessions and never goes to the office',async t=>{
  const {a,b,grants,messages}=await setup(t);
  let time=Date.parse('2026-12-31T15:59:59.999Z');
  a.graph.clock=()=>time;
  const second=await new Studio(a.graph,a.u).open();
  const [first,other,retry]=await Promise.all([a.studio.checkIn(),second.checkIn(),a.studio.checkIn()]);
  assert.deepEqual(other,first);
  assert.deepEqual(retry,first);
  assert.equal(first.day,'2026-12-31');
  assert.ok(findStill(first.key));
  assert.deepEqual(second.data.checkins,[first]);
  assert.deepEqual(second.data.projects,[]);
  assert.equal(grants.length,0);assert.equal(messages.length,0);
  await assert.rejects(b.studio.feature(first.key),/自己已获得/);
  await second.feature(first.key);
  const fresh=await new Studio(a.graph,a.u).open(),tag=fresh.meta.eTag;
  assert.equal(fresh.data.profile.featured,first.key);
  assert.deepEqual(await fresh.checkIn(),first);
  assert.equal(fresh.meta.eTag,tag);
  time++;
  const next=await fresh.checkIn();
  assert.equal(next.day,'2027-01-01');
  assert.notEqual(next.key,first.key);
  for(const bad of [[first,first],[{...first,key:MOTIONS[0].key}],[{...first,day:next.day}]]){
    await assert.rejects(fresh.update(data=>{data.checkins=bad}),/签到记录异常/);
  }
  assert.deepEqual(fresh.data.checkins,[next,first]);
  await fresh.project(details());
  const [p]=fresh.data.projects;
  assert.ok(fresh.data.checkins.every(item=>item.key!==p.registrations[0].illustration));
  assert.doesNotMatch(JSON.stringify(p),/checkins/);
});
test('a lost response after a successful check-in is recovered without drawing twice',async t=>{
  const {a}=await setup(t);
  const write=a.graph.write;
  a.graph.write=async(...args)=>{await write(...args);throw ex(503)};
  await assert.rejects(a.studio.checkIn(),{status:503});
  assert.equal(a.studio.data.checkins,undefined);
  a.graph.write=write;
  const fresh=await new Studio(a.graph,a.u).open();
  const saved=await a.studio.checkIn();
  assert.deepEqual(fresh.data.checkins,[saved]);
  assert.deepEqual(a.studio.data.checkins,[saved]);
  assert.equal(a.studio.meta.eTag,fresh.meta.eTag);
});
test('a failed cloud check-in grants no local card and preserves other portfolio changes',async t=>{
  const {a}=await setup(t);
  const write=a.graph.write;
  a.graph.write=async()=>{throw ex(503)};
  await assert.rejects(a.studio.checkIn(),{status:503});
  assert.equal(a.studio.data.checkins,undefined);
  a.graph.write=write;
  const second=await new Studio(a.graph,a.u).open();
  await second.project(details());
  await assert.rejects(a.studio.checkIn(),{status:412});
  const fresh=await new Studio(a.graph,a.u).open();
  assert.equal(fresh.data.projects.length,1);
  assert.equal(fresh.data.checkins,undefined);
  await fresh.checkIn();
  assert.equal(fresh.data.checkins.length,1);
});
test('private album survives simulated cloud reload, preserves two languages and excludes unfinished deliveries',async t=>{
  const {a,b}=await setup(t);
  const info={...details(),title:'窗',titleZh:'窗',titleEn:'A Window',descriptionZh:'**海棠**',descriptionEn:'A blossom.'};
  const entry=await a.studio.project(info);
  const key=a.studio.data.projects[0].registrations[0].illustrations[0].key;
  await assert.rejects(a.studio.feature(key),/自己已获得/);
  const result=await a.studio.deliver(entry.event);
  assert.equal(result.delivery.state,'mailed');
  await a.studio.feature(key);
  await a.studio.profile({email:a.u.schoolEmail});
  await assert.rejects(b.studio.feature(key),/自己已获得/);
  const fresh=await new Studio(a.graph,a.u).open();
  assert.equal(fresh.data.profile.featured,key);
  assert.equal(fresh.data.projects[0].titleEn,'A Window');
  assert.equal(fresh.data.projects[0].registrations[0].snapshot.descriptionEn,'A blossom.');
  await assert.rejects(fresh.project({...details(),title:'A Window'}),/同名/);
  await fresh.feature('');
  assert.equal(fresh.data.profile.featured,'');
});
test('private outboxes, automatic follow-up scan, archive and per-account pause',async t=>{
  const {o,a,b,office,grants,get,messages}=await setup(t);
  assert.equal(office.provision,undefined);assert.equal(a.studio.bind,undefined);
  a.studio.data.box={drive:o.drive,id:'obsolete'};
  const registration=await a.studio.project(details());
  const checkedProgress=()=>{
    const values=[];
    return {notify:(_,v)=>values.push(v),check(){
      assert.ok(values.length>=4);
      assert.equal(values[0],0);assert.equal(values.at(-1),1);
      assert.ok(values.every((v,i)=>Number.isFinite(v)&&v>=0&&v<=1&&(!i||v>=values[i-1])));
      assert.ok(values.slice(0,-1).every(v=>v<1));
    }};
  };
  const signup=checkedProgress(),archive=checkedProgress(),delivery=checkedProgress(),scan=checkedProgress();
  const delivered=await a.studio.deliver(registration.event,{notify:signup.notify});signup.check();
  assert.equal(delivered.delivery.state,'mailed');
  assert.equal(grants.length,1);assert.equal(grants[0].role,'read');
  assert.equal(grants[0].ref.drive,a.drive);
  await assert.rejects(b.graph.get(grants[0].ref),{status:403});
  await assert.rejects(a.graph.get(office.folder),{status:403});
  const saved=await office.receive(delivered.delivery.ticket,archive.notify);archive.check();
  const folder={drive:office.archive.drive,id:saved.folderId};
  assert.ok((await o.graph.find(folder,'receipt.pdf'))?.size>2000);
  assert.ok(await o.graph.find(folder,'receipt.json'));
  assert.equal(office.data.entries.length,1);assert.equal(office.data.entries[0].author.id,a.u.id);
  assert.equal(office.data.accounts.length,1);
  const p=a.studio.data.projects[0];
  const file=await a.studio.storeFile(p,'prepare','outline',new File(['测试'],'outline.txt'),()=>{});
  const stage=await a.studio.stage(p.id,'prepare',{checked:['roles'],revision:p.revision,note:'测试',fileIds:[file.id]},true);
  const receipt=await a.studio.deliver(stage.id,{notify:delivery.notify});delivery.check();
  assert.equal(receipt.delivery.state,'mailed');
  await office.pause(a.u.id,true);await office.scan();
  assert.equal(office.data.entries.length,1);
  await assert.rejects(office.receive(receipt.delivery.ticket),/已暂停/);
  await office.pause(a.u.id,false);await office.scan(scan.notify);scan.check();await office.scan();
  assert.equal(office.data.entries.length,2);
  const entry=office.data.entries[0];
  const key=receipt.illustrations[0].key;
  assert.equal(receipt.illustrations.length,14);
  assert.equal(entry.illustration,key);
  const materialDir={drive:office.archive.drive,id:entry.folderId};
  const bytes=async name=>Buffer.from(get(pointer(await o.graph.find(materialDir,name))).bytes);
  const archived=JSON.parse((await bytes('receipt.json')).toString());
  assert.equal(archived.illustration,key);
  assert.equal(archived.animation,undefined);
  assert.equal(archived.illustrations,undefined);
  assert.ok((await bytes('receipt.pdf')).includes(readFileSync(new URL('../'+receiptStill(receipt).thumb,import.meta.url))));
  await office.emailReceipt(entry.id);
  assert.equal(messages.at(-1).json.illustration,key);
  assert.equal(messages.at(-1).hasCover,true);
  assert.equal(messages.at(-1).json.animation,undefined);
  assert.ok(messages.at(-1).text.includes(receiptStill(receipt).title));
  assert.ok(entry.files[0].archiveId);assert.notEqual(entry.files[0].archiveId,file.item);
  assert.notEqual(office.archive.drive,o.drive);
  await assert.rejects(a.graph.get({drive:TEAM_ROOT.drive,id:entry.files[0].archiveId}),{status:403});
  await assert.rejects(b.graph.get(parseTicket(receipt.delivery.ticket).ref),{status:403});
  await office.review(stage.id,'accepted','内部备注');
  await office.open();assert.equal(office.data.entries[0].review,'accepted');
  await assert.rejects(office.pause(OFFICE_ID,true));
});
test('send flow shares only the submitted subtree, never drafts or the portfolio, and imports once',async t=>{
  const {a,b,o,office,messages}=await setup(t);
  // Model a tenant returning the correct pinned recipient. The name and
  // address from the real organization are deliberately absent from fixtures.
  a.studio.resolveRecipient=async ref=>{await a.graph.invite(ref,o.u.schoolEmail,'read');return o.u.schoolEmail};
  const {event}=await a.studio.project(details());
  const record=await a.studio.deliver(event);
  assert.equal(record.delivery.state,'mailed');assert.equal(messages.length,1);
  assert.ok(messages[0].text.includes(record.delivery.ticket));
  assert.ok(!messages[0].text.includes(details().title));assert.equal(messages[0].to,a.u.schoolEmail);
  assert.equal(messages[0].pdfHeader,'%PDF-');
  assert.equal(messages[0].json.stageId,'registration');
  assert.equal(messages[0].json.delivery.state,'mailed');
  assert.equal(messages[0].routing.to,a.u.schoolEmail);
  assert.ok(!messages[0].routing.bcc.includes('microfilm@beijing101id.com'));
  await assert.rejects(o.graph.get(pointer(a.studio.meta)),{status:403});
  await assert.rejects(o.graph.get(await a.studio.files()),{status:403});
  const ref=parseTicket(record.delivery.ticket).ref;
  await assert.rejects(b.graph.get(ref),{status:403});
  const data=await office.receive(record.delivery.ticket);
  await office.receive(record.delivery.ticket);
  assert.equal(office.data.entries.length,1);
  assert.equal(data.author.id,a.u.id);
  await office.review(data.id,'revise','组委会内部');
  await office.emailReceipt(data.id);
  assert.equal(messages[1].to,a.u.schoolEmail);assert.equal(messages[1].json.review,'revise');
  assert.ok(!JSON.stringify(messages[1]).includes('组委会内部'));
  await assert.rejects(office.receive(ticket(ref,'b'.repeat(64))),/变化/);
  assert.equal(office.data.entries.length,1);
});
test('a blocked mail permission leaves an actionable receipt, without a fake acceptance',async t=>{
  const {a,o}=await setup(t);
  a.studio.resolveRecipient=async ref=>{await a.graph.invite(ref,o.u.schoolEmail,'read');return o.u.schoolEmail};
  a.graph.mail=async()=>{throw new GraphError('授权',401,SCOPE.mail)};
  const {event}=await a.studio.project(details());
  const progress=[];
  const result=await a.studio.attempt(event,{notify:(_,v)=>progress.push(v)});
  assert.ok(progress.length&&Math.max(...progress)<1);
  assert.equal(result.record.delivery.state,'linked');assert.equal(sent(result.record),false);
  assert.equal(result.code,SCOPE.mail);
  const before=cloudReceipt(a.studio.data.projects[0],result.record);
  assert.ok(!before.notice.includes('已归档'));
  const url=new URL(formLink(result.record));
  assert.equal(url.hostname,'forms.cloud.microsoft');
  assert.ok(url.href.includes(event)&&!url.href.includes('@')&&!url.href.includes(a.u.id));
});
test('stale writes never overwrite a newer portfolio; simultaneous edits are serialized',async t=>{
  const {a}=await setup(t);
  const second=await new Studio(a.graph,a.u).open();
  await Promise.all([a.studio.project(details('一')),a.studio.project(details('二'))]);
  await assert.rejects(second.project(details('三')),{status:412});
  await assert.rejects(second.project(details('四')),{status:412});
  const fresh=await new Studio(a.graph,a.u).open();
  assert.equal(fresh.data.projects.length,2);
  await assert.rejects(fresh.project(details('二')),/同名/);
  const p=fresh.data.projects[0];
  const old=structuredClone(p.registrations[0]);
  await fresh.project({...details('修改'),revision:p.revision},p.id);
  assert.equal(fresh.data.projects[0].registrations.at(-1).snapshot.title,old.snapshot.title);
});
test('forged entry, missing permission declaration, extra material and submitter mismatch are refused',()=>{
  const principal=member(uuid()),user=school(principal.id,principal.mail);
  principal.email=principal.mail;
  const r={id:uuid(),snapshot:details(),stage:'registration',revision:1,submittedAt:now(),fileIds:[],delivery:{state:'queued'}};
  const value=makeEnvelope(user,{id:uuid()},r,[]);
  assert.equal(readEnvelope(value,principal).author.id,user.id);
  assert.throws(()=>readEnvelope(value,{...principal,id:uuid()}));
  assert.throws(()=>readEnvelope({...value,stage:'priority'},principal));
  assert.throws(()=>readEnvelope({...value,stage:'regular',files:[{id:'https://invalid'}]},principal));
  assert.throws(()=>readEnvelope({...value,author:{...value.author,mail:'other@beijing101id.com'}},principal));
  assert.throws(()=>readEnvelope({...value,snapshot:{...value.snapshot,title:'x'.repeat(101)}},principal));
});

const regularOpen=Date.parse('2027-03-30T00:00:00+08:00');
async function readyForFilm(studio,p){
  const upload=()=>studio.storeFile(p,'priority','film',new File(['0000ftyp-preview'],'test.mp4'),()=>{});
  for(const stage of ['prepare','launch']){
    const values={checked:[],revision:p.revision,note:stage,fileIds:[]};
    const r=await studio.stage(p.id,stage,values,true);
    // A queued delivery does not yet constitute a successful submission.
    await assert.rejects(upload(),/请先提交/);
    await studio.progress(r.id,{state:'mailed'});
  }
  await assert.rejects(studio.stage(p.id,'awards',{checked:['notice'],revision:p.revision,fileIds:[],answer:'计划出席'},true),/暂未开放/);
}
test('low quota is checked before copying, and matching versions reuse the original archived item',async t=>{
  let current=regularOpen-1;
  t.mock.method(Date,'now',()=>current);
  const {office,a,o}=await setup(t);
  await a.studio.project({...details(),track:'showcase',purpose:'direct',genre:'轻量创作'});
  const project=a.studio.data.projects[0];
  await readyForFilm(a.studio,project);
  const film=await a.studio.storeFile(project,'priority','film',new File(['0000ftyp-sample-content'],'film.mp4'),()=>{});
  const submit=async stage=>{
    const item=await a.studio.stage(project.id,stage,{checked:[],note:'',revision:1,fileIds:[film.id],confirmed:true},true);
    return a.studio.deliver(item.id);
  };
  const first=await submit('priority');
  const orig=o.graph.call;
  let remaining=2;
  o.graph.call=(path,opts)=>path.startsWith('/drives/'+TEAM_ROOT.drive+'?')?Promise.resolve({id:TEAM_ROOT.drive,quota:{used:1000-remaining,total:1000,remaining}}):orig(path,opts);
  await assert.rejects(office.receive(first.delivery.ticket),{status:507});
  assert.equal(office.data.entries.length,0);
  remaining=1000;
  const e1=await office.receive(first.delivery.ticket);
  assert.equal(e1.files[0].archiveReceipt,e1.id);
  await assert.rejects(a.studio.pull(project,first.id,false),/开放/);
  current=regularOpen;
  await a.studio.pull(project,first.id,false);
  const second=await submit('regular');
  remaining=1;
  const e2=await office.receive(second.delivery.ticket);
  assert.notEqual(e2.folderId,e1.folderId);
  assert.equal(e1.files[0].archiveId,e2.files[0].archiveId);
  assert.equal(e1.files[0].archivePath,e2.files[0].archivePath);
  assert.equal(await office.archiveUrl(e1.id,film.id),await office.archiveUrl(e2.id,film.id));
});
test('cloud rendering exposes only the current user and public form identifiers',async()=>{
  const stub={addEventListener(){},matches(){return false},paused:false};
  globalThis.document={baseURI:PUBLIC_URL,addEventListener(){},querySelector:q=>q.startsWith('meta[')?{content:'static'}:stub};
  globalThis.location=new URL(PUBLIC_URL+'#/register');
  globalThis.window=stub;
  globalThis.sessionStorage={getItem(){return null}};
  const {state,initialize}=await import('../lib/data.mjs');
  const {registration,receiptDialog,stagePage,worksPage}=await import('../lib/pages.mjs');
  const {STAGES}=await import('../lib/content.mjs');
  const {portal}=await import('../lib/cloud-ui.mjs');
  const {profilePage,profilePanel}=await import('../lib/profile.mjs');
  await initialize();
  assert.equal(state.cloud,true);
  assert.equal(state.available,true);
  const path=new URLSearchParams();
  assert.doesNotMatch(registration(path)+portal('submissions',path),/<form|<input|data-action="ms-scan"|database\.json/);
  const user=school(uuid(),'person@beijing101id.com');
  const r={id:uuid(),snapshot:details(),stage:'registration',revision:1,submittedAt:now(),fileIds:[],delivery:{state:'queued'}};
  state.user={...user,cloud:true};state.studio={url:'https://'+SITE+'/test',identity:user,data:{}};
  state.projects=[{...details(),id:uuid(),updatedAt:now(),steps:{},receipts:[],files:[],registrations:[r]}];
  state.studio.quota={state:'critical',percent:90,remaining:0,total:100*1024**3};
  const workspace=profilePanel('workspace');
  assert.match(workspace,/个人 OneDrive/);
  for(const view of [registration(path),worksPage(),workspace,...STAGES.map(s=>stagePage(s,null))]){
    assert.doesNotMatch(view,/ms-capacity|微软报告的容量可能滞后/);
  }
  assert.match(registration(path),/下载报名表 PDF/);
  assert.doesNotMatch(profilePage(),/修改密码|导入迁移包|组委会工作台/);
  assert.doesNotMatch(portal('accounts',path),/ms-create-box|ms-review|ms-scan/);
  const modal=receiptDialog(r.id);
  assert.match(modal,/意向报名回执[\s\S]*Early registration receipt/);
  assert.match(modal,/Saved, awaiting delivery/);assert.match(modal,/Main Competition/);
  assert.match(modal,/收件|回执号/);assert.match(modal,/Receipt ID/);
  assert.match(modal,/下载 PDF 回执/);assert.match(modal,/下载 JSON 回执/);
  assert.match(modal,/已保存，待投递/);assert.match(modal,/前往校内补交/);
  assert.ok(!modal.includes('mailto:')&&!modal.includes(user.schoolEmail));
});

test('quota snapshots can lag: verified originals are retained until a confirmed copy succeeds',async t=>{
  t.mock.method(Date,'now',()=>regularOpen-1);
  const {office,a,o,get}=await setup(t);
  await a.studio.project({...details(),track:'showcase',purpose:'direct',genre:'轻量创作'});
  const p=a.studio.data.projects[0];
  await readyForFilm(a.studio,p);
  const mockQuota=(graph,id)=>{
    const delegate=graph.call;
    graph.call=(path,opts)=>path.startsWith(id===TEAM_ROOT.drive?'/drives/'+id+'?':'/me/drive?')?
      Promise.resolve({id,quota:{used:1000,total:1000,remaining:0,state:'critical'}}):delegate(path,opts);
  };
  mockQuota(o.graph,TEAM_ROOT.drive);mockQuota(a.graph,a.drive);
  a.studio.quota={drive:a.drive,percent:100,remaining:0};
  const f=await a.studio.storeFile(p,'priority','film',new File(['0000ftyp-remaining'],'film.mp4'),()=>{});
  const row=await a.studio.stage(p.id,'priority',{checked:[],revision:1,note:'',confirmed:true,fileIds:[f.id]},true);
  const {delivery:{ticket:code}}=await a.studio.deliver(row.id);
  const box=await a.studio.outbox();
  await office.mutate(db=>db.sources.push({...box,author:a.u.id}));
  assert.match(await office.scan(),/转入待归档 1 条/);
  assert.equal(office.data.pending.length,1);assert.equal(office.data.entries.length,0);
  const held=await office.holdEntry(code);
  assert.equal(held.id,row.id);assert.equal(office.data.accounts.length,1);
  await office.open();await office.scan();
  assert.equal(office.data.pending.length,1);assert.equal(office.data.entries.length,0);
  await assert.rejects(office.emailReceipt(row.id));
  await assert.rejects(office.review(row.id,'accepted',''));
  await assert.rejects(office.archiveUrl(row.id,f.id));
  await assert.rejects(office.original(code,uuid()));
  assert.equal((await office.original(code,f.id)).name,'film.mp4');
  const source=get({drive:box.drive,id:held.files[0].item});
  source.meta.eTag=uuid();
  await assert.rejects(office.original(code,f.id),/已变更/);
  await assert.rejects(office.receive(code,undefined,{tryCopy:true}),/已变更/);
  source.meta.eTag=held.files[0].sourceVersion;
  await office.pause(a.u.id,true);
  await assert.rejects(office.original(code,f.id),/暂停/);
  await office.pause(a.u.id,false);
  const archived=await office.receive(code,undefined,{tryCopy:true});
  assert.equal(archived.id,row.id);
  assert.equal(office.data.pending.length,0);assert.equal(office.data.entries.length,1);
  await office.open();assert.equal(office.data.pending.length,0);assert.equal(office.data.entries.length,1);
});
test('admin checks only a separate tiny file and refuses to overwrite unrelated content',async t=>{
  const {office,o,get}=await setup(t);
  const version=office.meta.eTag;
  assert.match(await office.checkWrite(),/回读成功/);
  assert.match(await office.checkWrite(),/回读成功/);
  const probe=await o.graph.find(office.folder,'write-check.json');
  const raw=get(pointer(probe)),bad=textBytes('{"unexpected":true}');
  raw.meta.size=bad.length;raw.bytes=bad;
  await assert.rejects(office.checkWrite(),/未覆盖/);
  assert.equal(office.meta.eTag,version);
  assert.equal(raw.bytes,bad);
});
test('changed Word properties cannot replace the exact submitted bytes in the team library',async t=>{
  const {office,a,o,get}=await setup(t);
  const {archiveCopy,upload}=await import('../lib/graph.mjs');
  const src=await a.studio.outbox(),name=uuid()+'.docx';
  const file=await upload(a.graph,src,name,new Blob(['PK-original']));
  const dest=pointer(await o.graph.folder(office.archive,uuid()));
  await upload(o.graph,dest,name,new Blob(['PK-server-added-document-properties']));
  const copy=await archiveCopy(a.graph,file,o.graph,dest,name);
  assert.equal(copy.name,name+'.original');
  assert.deepEqual(get(pointer(copy)).bytes,get(pointer(file)).bytes);
  assert.equal((await archiveCopy(a.graph,file,o.graph,dest,name)).id,copy.id);
});

test('an existing read-only grant can be reused and unintended readers or write access are flagged',async()=>{
  const ref={drive:'DriveMock',id:'folder0001'},owner=uuid(),third=uuid();
  const g=new Graph(async()=>{throw new Error('unexpected network')});
  const entry=(id,role)=>({id:uuid(),roles:[role],grantedToV2:{user:{id}}});
  const acl=[entry(owner,'owner'),entry(OFFICE_ID,'read')];
  g.call=async path=>{assert.ok(path.endsWith('/permissions'));return {value:acl}};
  const grant=await g.readGrant(ref,owner,OFFICE_ID);
  assert.equal(grant.user.id,OFFICE_ID);
  for(const extra of [entry(third,'read'),entry(OFFICE_ID,'write'),{roles:['read'],link:{scope:'organization'}},
    {roles:['read'],link:{scope:'anonymous'}},{roles:['read'],grantedToV2:{group:{id:uuid()}}}]){
    acl.push(extra);
    await assert.rejects(g.readGrant(ref,owner,OFFICE_ID),/共享权限/);
    acl.pop();
  }
  acl.pop();assert.equal(await g.readGrant(ref,owner,OFFICE_ID),null);
  g.call=async()=>{throw ex(403)};
  assert.equal(await g.readGrant(ref,owner,OFFICE_ID),null);
  g.call=async()=>{throw ex(429)};
  await assert.rejects(g.readGrant(ref,owner,OFFICE_ID),{status:429});
});
test('progress recovery preserves another tab’s newer save and never replays submission consent',async t=>{
  const stub={addEventListener(){},matches(){return false},paused:false};
  const saved=new Map();
  globalThis.sessionStorage={getItem:k=>saved.get(k)??null,setItem:(k,v)=>saved.set(k,v),removeItem:k=>saved.delete(k)};
  globalThis.document={baseURI:PUBLIC_URL,addEventListener(){},querySelector:q=>q.startsWith('meta[')?{content:'static'}:q==='#stage-form'?null:stub};
  globalThis.location=new URL(PUBLIC_URL+'#/stage/prepare');globalThis.window=stub;
  const {state,accountKey}=await import('../lib/data.mjs');
  const {recoverable,resolveDraft,restoreProgress,flushProgress,detachProgress}=await import('../lib/progress.mjs');
  const {store,read}=await import('../lib/browser.mjs');
  const {a}=await setup(t);
  await a.studio.project(details());
  const id=a.studio.data.projects[0].id;
  const remote={checked:['roles'],note:'新进度',answer:'',revision:1};
  await a.studio.stage(id,'prepare',remote,false);
  a.studio.onChange=(user,projects)=>{state.user=user;state.projects=projects};
  Object.assign(state,{studio:a.studio,cloud:true,available:true,selected:id});
  a.studio.emit();
  const key=accountKey()+':progress:'+id+':prepare';
  const draft={note:'<em>旧进度</em>',checked:['schedule'],answer:'',confirmed:true};
  store(key,{schema:'progress/v2',revision:1,base:null,step:draft},true);
  const tag=a.studio.meta.eTag;
  restoreProgress();await flushProgress();
  assert.equal(a.studio.meta.eTag,tag);assert.equal(read(key,null,true),null);
  assert.equal(state.projects[0].steps.prepare.note,'新进度');
  assert.equal(recoverable(state.projects[0],'prepare').note,draft.note);
  assert.equal(recoverable(state.projects[0],'prepare').confirmed,undefined);
  const {stagePage}=await import('../lib/pages.mjs'),{stageById}=await import('../lib/content.mjs');
  const view=stagePage(stageById('prepare'));
  assert.ok(view.includes('未同步的草稿')&&view.includes('&lt;em&gt;')&&!view.includes('<em>旧进度'));
  await resolveDraft(state.projects[0],'prepare',true);
  assert.equal(a.studio.data.projects[0].steps.prepare.note,draft.note);
  assert.equal(recoverable(state.projects[0],'prepare'),null);
  const base=state.projects[0].steps.prepare.updatedAt;
  store(key,{schema:'progress/v2',revision:1,base,step:{...draft,note:'正常断线恢复'}},true);
  restoreProgress();await flushProgress();
  assert.equal(a.studio.data.projects[0].steps.prepare.note,'正常断线恢复');
  store(key,{...draft,note:'旧标签'},true);restoreProgress();await flushProgress();
  await resolveDraft(state.projects[0],'prepare',false);
  assert.equal(a.studio.data.projects[0].steps.prepare.note,'正常断线恢复');
  assert.equal(a.studio.data.projects[0].receipts.length,0);detachProgress();
});

test('identity-only login allows a web PDF and the school form without cloud writes or admin privileges',async()=>{
  const stub={addEventListener(){},matches(){return false},paused:false};
  globalThis.document={baseURI:PUBLIC_URL,addEventListener(){},querySelector:q=>q.startsWith('meta[')?{content:'static'}:stub};
  globalThis.location=new URL(PUBLIC_URL+'#/register');
  globalThis.window=stub;
  const saved=new Map();
  globalThis.sessionStorage={getItem:k=>saved.get(k)??null,setItem:(k,v)=>saved.set(k,v),removeItem:k=>saved.delete(k)};
  const {state,saveProject,canParticipate,paperMode}=await import('../lib/data.mjs');
  const {registration,paperNext,stagePage}=await import('../lib/pages.mjs');
  const {portal}=await import('../lib/cloud-ui.mjs');
  const {stageById}=await import('../lib/content.mjs');
  const source=readFileSync(new URL('../lib/school.mjs',import.meta.url),'utf8');
  assert.match(source,/loginRedirect\(\{scopes:\[SCOPE.identity\]/);
  Object.assign(state,{cloud:true,available:true,user:null,studio:null,paper:null,projects:[]});
  const path=new URLSearchParams(),id=uuid();
  assert.equal(paperMode(),false);
  assert.equal(paperNext('prepare',id),'');
  state.paper={kind:'external'};assert.equal(paperMode(),false);
  assert.doesNotMatch(registration(path),/<form|registration-pdf/);
  state.paper=school(OFFICE_ID,'example@beijing101id.com');
  assert.equal(paperMode(),true);assert.equal(canParticipate(),false);
  const page=registration(path),offer=paperNext('prepare',id);
  assert.match(page,/下载报名表 PDF 并查看补交入口/);
  assert.doesNotMatch(page,/id="register-submit"|type="file"|提交意向报名/);
  assert.doesNotMatch(stagePage(stageById('regular'))+portal('accounts',path),/ms-create-box|type="file"|stage-form|ms-review/);
  await assert.rejects(saveProject(details()));
  assert.ok(offer.includes('forms.cloud.microsoft')&&offer.includes('MF2-prepare-'+id));
  for(const stage of ['regular','priority','awards'])assert.doesNotMatch(paperNext(stage,id),/forms\.cloud\.microsoft/);
  assert.ok(!offer.includes(state.paper.schoolEmail)&&!offer.includes(state.paper.id));
  state.paper=null;
});

async function memberOffice(studio,seat){
  const {verifySeat}=await import('../lib/committee.mjs');
  return new Office(studio,await verifySeat(studio,seat)).open();
}
test('old administrator URLs resolve only against the team, retain role and stop after revocation',async t=>{
  const {office,o,a,b,get}=await setup(t);
  const {teamLink}=await import('../lib/committee.mjs');
  const {acknowledgeJoin}=await import('../lib/member-status.mjs');
  const m=await office.team.add(b.u.schoolEmail,'admin');
  const legacy='01SIBEKO'+'X'.repeat(26);
  const saved=get({drive:TEAM_ROOT.drive,id:m.seat});
  const card=JSON.parse(new TextDecoder().decode(saved.bytes));
  const originalLink=teamLink(legacy);
  const newFile=await o.graph.write(TEAM_OFFICE,'legacy-'+legacy+'.json',{...card,legacySeat:legacy});
  m.legacySeat=legacy;m.seat=newFile.id;
  await office.team.save();
  const urlId=new URLSearchParams(new URL(originalLink).hash.split('?')[1]).get('seat');
  assert.equal(urlId,m.legacySeat);
  await assert.rejects(memberOffice(a.studio,urlId));
  const asAdmin=await memberOffice(b.studio,urlId);
  assert.equal(asAdmin.can('admin'),true);
  assert.equal(asAdmin.folder.drive,TEAM_ROOT.drive);
  assert.equal(asAdmin.archive.id,TEAM_ARCHIVE.id);
  await acknowledgeJoin(asAdmin);
  await office.team.load(true);
  assert.equal(office.team.states.get(m.key).state,'joined');
  await office.team.revoke(m.key);
  await assert.rejects(memberOffice(b.studio,urlId));
  assert.equal(JSON.parse(new TextDecoder().decode(get(pointer(newFile)).bytes)).enabled,false);
  assert.equal(teamLink(m.legacySeat),originalLink);
});
test('batch input deduplicates, skips existing grants and isolates failures without emailing anyone',async t=>{
  const {memberList,grantBatch}=await import('../lib/member-status.mjs');
  const {office,a,b,o,messages}=await setup(t);
  const {list,duplicates}=memberList(a.u.schoolEmail.toUpperCase()+'， '+b.u.schoolEmail+'\n'+a.u.schoolEmail+'；'+o.u.schoolEmail);
  assert.deepEqual(list,[a.u.schoolEmail,b.u.schoolEmail,o.u.schoolEmail]);
  assert.equal(duplicates,1);
  assert.throws(()=>memberList('someone@example.invalid'));
  const original=await office.team.add(a.u.schoolEmail,'progress');
  const results=await grantBatch(office.team,[list[0],list[2],list[1]],'viewer');
  assert.deepEqual(results.map(r=>r.status),['skipped','failed','added']);
  const prior=office.team.data.members.find(m=>m.key===original.key);
  assert.equal(prior.role,'progress');assert.equal(prior.seat,original.seat);
  assert.equal(messages.length,0);
});
test('only the intended school account can record a verified join after opening the dashboard',async t=>{
  const {office,a,b}=await setup(t);
  const {acknowledgeJoin}=await import('../lib/member-status.mjs');
  const member=await office.team.add(b.u.schoolEmail,'progress');
  const joined=async()=>{await office.team.load(true);return office.team.states.get(member.key)};
  assert.equal((await joined()).state,'pending');
  await assert.rejects(a.graph.get(member.join),{status:403});
  await assert.rejects(memberOffice(a.studio,member.seat));
  const other=await memberOffice(b.studio,member.seat);
  await acknowledgeJoin(other);
  const first=await joined();
  assert.equal(first.state,'joined');assert.ok(first.at);
  await acknowledgeJoin(await memberOffice(b.studio,member.seat));
  assert.deepEqual(await joined(),first);
  await assert.rejects(b.graph.get(pointer(office.meta)),{status:403});
  await office.team.revoke(member.key);
  await assert.rejects(b.graph.get(member.join),{status:403});
  assert.equal(await joined(),undefined);
});
async function sampleEntry(a,office){
  const person=await a.studio.project({...details(),contact:'not-for-summary',members:'private-member'});
  const r=await a.studio.deliver(person.event,{mail:false});
  return office.receive(r.delivery.ticket);
}
test('four membership levels, dedicated progress index, role changes, revoke and separate real ACLs',async t=>{
  const {office,o,a,b,grants}=await setup(t);
  const entry=await sampleEntry(a,office);
  const {teamLink}=await import('../lib/committee.mjs');
  await assert.rejects(office.team.add('external@example.invalid','viewer'));
  await assert.rejects(office.team.add(o.u.schoolEmail,'progress'));
  await assert.rejects(office.team.add(b.u.schoolEmail,'root'));
  const count=grants.length;
  const restricted=await office.team.add(b.u.schoolEmail,'progress');
  assert.ok(teamLink(restricted.seat).startsWith(PUBLIC_URL+'#/admin/join?seat='));
  assert.ok(!teamLink(restricted.seat).includes(b.u.schoolEmail));
  await assert.rejects(memberOffice(a.studio,restricted.seat),{status:403});
  await assert.rejects(b.graph.get(pointer(office.meta)),{status:403});
  await assert.rejects(b.graph.get(office.archive),{status:403});
  const team=await memberOffice(b.studio,restricted.seat);
  assert.equal(team.can('board'),true);assert.equal(team.can('read'),false);
  assert.equal(team.data.entries[0].snapshot.title,entry.snapshot.title);
  assert.doesNotMatch(JSON.stringify(team.data),/@|not-for-summary|private-member|memo|ticket|archiveId|permission/);
  await assert.rejects(team.pause(a.u.id,true));await assert.rejects(team.review(entry.id,'accepted','ok'));
  await assert.rejects(team.team.add(a.u.schoolEmail,'admin'));
  await assert.rejects(office.team.add(b.u.schoolEmail,'admin'));
  await office.team.revoke(restricted.key);assert.equal(grants.length,count);
  await assert.rejects(team.open());await assert.rejects(memberOffice(b.studio,restricted.seat));
  for(const role of ['viewer','reviewer','admin']){
    const member=await office.team.add(b.u.schoolEmail,role);
    const other=await memberOffice(b.studio,member.seat);
    assert.equal(other.can('read'),true);
    assert.equal(other.can(),role==='admin');
    assert.ok((await other.archiveUrl(entry.id)).includes('/Archive/'));
    if(role==='viewer'){
      await assert.rejects(other.review(entry.id,'accepted','test'));
      await assert.rejects(b.graph.write(office.folder,'database.json',{},other.meta),{status:403});
    }else{
      await other.review(entry.id,'accepted','ok-'+role);
      await office.open();assert.equal(office.data.entries[0].memo,'ok-'+role);
    }
    if(role==='admin'){
      const extra=await other.team.add(a.u.schoolEmail,'progress');
      assert.equal((await memberOffice(a.studio,extra.seat)).can('board'),true);
      await other.team.revoke(extra.key);
      await assert.rejects(other.team.revoke(member.key));
      await other.emailReceipt(entry.id);await office.open();
      assert.equal(office.data.entries[0].ack.actor,b.u.id);
    }else{
      await assert.rejects(other.team.load());await assert.rejects(other.emailReceipt(entry.id));
    }
    await office.team.revoke(member.key);
    await assert.rejects(other.open());assert.equal(other.can('board'),false);
    await assert.rejects(b.graph.get(pointer(office.meta)),{status:403});
    assert.equal(grants.length,count);
  }
});
test('a partial grant is rolled back and a misplaced file cannot pose as an office permit',async t=>{
  const {office,o,a,b,grants}=await setup(t);
  const original=o.graph.invite;
  let invites=0;
  o.graph.invite=async(...args)=>{if(++invites===2)throw ex(403);return original(...args)};
  await assert.rejects(office.team.add(b.u.schoolEmail,'admin'));
  assert.equal(grants.length,0);
  await assert.rejects(b.graph.get(office.archive),{status:403});
  await office.team.load();assert.equal(office.team.data.members[0].status,'disabled');
  o.graph.invite=original;
  const dest=pointer(await o.graph.folder(office.archive,'NotOffice'));
  await o.graph.invite(dest,a.u.schoolEmail,'write');
  const id=uuid();
  const forgery=await a.graph.write(dest,'seat-'+id+'.json',{key:id,schema:'101id-member/v1',role:'admin',
    mail:a.u.schoolEmail,oid:a.u.id,folder:dest,archive:office.archive,db:pointer(office.meta),enabled:true});
  await assert.rejects(memberOffice(a.studio,forgery.id),/来源/);
  assert.throws(()=>new Office(a.studio,{role:'admin',account:a.u.id}));
});
test('optional email fires only after archive, skips replays and records uncertain delivery without automatic retries',async t=>{
  const {office,a,o,messages}=await setup(t);
  a.graph.mail=async()=>{};
  const reg=await a.studio.project(details());
  const r=await a.studio.deliver(reg.event);
  await office.holdEntry(r.delivery.ticket);
  await office.scan(undefined,{mail:true});assert.equal(messages.length,0);
  const entry=await office.receive(r.delivery.ticket);
  await office.emailReceipt(entry.id);
  assert.equal(messages.length,1);assert.equal(messages[0].to,a.u.schoolEmail);
  assert.equal(messages[0].json.title,entry.snapshot.title);
  assert.equal(office.data.entries[0].ack.state,'sent');
  await assert.rejects(office.emailReceipt(entry.id));
  await office.scan(undefined,{mail:true});assert.equal(messages.length,1);
  const other=await a.studio.project(details('新片'));await a.studio.deliver(other.event);
  await office.scan(undefined,{mail:true});
  await office.scan(undefined,{mail:true});assert.equal(messages.length,2);
  let tries=0;
  o.graph.mail=async()=>{tries++;throw new TypeError('lost response')};
  const next=await a.studio.project(details('重试'));await a.studio.deliver(next.event);
  assert.match(await office.scan(undefined,{mail:true}),/需核对 1 封/);
  const last=office.data.entries.find(e=>e.id===next.event);
  assert.equal(last.ack.state,'unknown');
  await office.scan(undefined,{mail:true});assert.equal(tries,1);
  await assert.rejects(office.emailReceipt(next.event));assert.equal(tries,1);
});

test('selected receipts have two outcomes, a shared public comment, private recipients and safe retries',async t=>{
  const {office,a,b,messages,o}=await setup(t);
  const {archiveRows,receiptForm,updateSelection}=await import('../lib/receipt-mail.mjs');
  const first=await sampleEntry(a,office),second=await sampleEntry(b,office);
  await office.review(first.id,'accepted','内部备注不发出');
  const rows=office.data.entries;
  const html=archiveRows(rows),dialog=receiptForm(rows);
  assert.equal((html.match(/data-receipt-id/g)||[]).length,2);
  assert.match(html,/全选当前结果/);
  const controls={'[data-receipt-all]':{checked:true},'[data-receipt-count]':{},'[data-action="ms-batch-ack"]':{}};
  const boxes=[{},{}],root={querySelector:q=>controls[q],querySelectorAll:()=>boxes};
  const all=controls['[data-receipt-all]'];all.closest=()=>root;
  updateSelection(all);
  assert.ok(boxes.every(b=>b.checked));assert.equal(controls['[data-receipt-count]'].textContent,'已选 2 条');
  boxes[1].checked=false;boxes[1].closest=()=>root;updateSelection(boxes[1]);assert.ok(all.indeterminate);
  assert.equal((dialog.match(/type="radio"/g)||[]).length,2);
  assert.match(dialog,/已确定[\s\S]*待修改[\s\S]*data-md="preview"[\s\S]*<textarea\b[^>]*\bname="comment"[^>]*maxlength="1200"/);
  assert.ok(!dialog.includes('内部备注不发出'));
  assert.match(dialog,/name="commentEn"[^>]*maxlength="1200"/);
  const commentEn='Add the missing credits, then submit again.';
  const ids=[first.id,second.id,first.id],comment='请补全片尾署名。\n修改后再次提交。';
  await assert.rejects(office.emailReceipts(ids,{review:'new'}));
  await assert.rejects(office.emailReceipts(ids,{review:'revise',comment:'a'.repeat(1201)}));
  await assert.rejects(office.emailReceipts(ids,{review:'revise',commentEn:'a'.repeat(1201)}));
  assert.equal(messages.length,0);
  const steps=[];
  const report=await office.emailReceipts(ids,{review:'revise',comment,commentEn},(msg,value)=>steps.push(value));
  assert.equal(steps.at(-1),1);assert.deepEqual(steps,[...steps].sort((a,b)=>a-b));
  assert.deepEqual(report,{sent:ids.slice(0,2),issues:[]});
  assert.deepEqual(messages.map(m=>m.to),[a.u.schoolEmail,b.u.schoolEmail]);
  for(const [i,m] of messages.entries()){
    assert.equal(m.pdfHeader,'%PDF-');
    assert.equal(m.json.receipt,ids[i]);assert.equal(m.json.status,'待修改');assert.equal(m.json.comment,comment);
    assert.ok(m.text.includes(comment)&&m.text.includes('待修改'));
    assert.equal(m.json.bilingual.en.status,'Changes requested');assert.equal(m.json.commentEn,commentEn);
    assert.ok(m.text.includes(commentEn)&&m.text.includes('Changes requested'));
    assert.match(m.subject,/归档回执 .*Archive receipt/);
    assert.ok(!JSON.stringify(m).includes('内部备注不发出')&&!JSON.stringify(m).includes(messages[1-i].to));
  }
  await office.open();
  assert.ok(office.data.entries.every(e=>e.review==='revise'&&e.ack.comment===comment));
  assert.ok(office.data.entries.every(e=>e.ack.commentEn===commentEn));
  assert.ok(receiptForm([office.data.entries[0]]).includes(commentEn));
  assert.match(receiptForm(office.data.entries),/name="resend" required/);
  assert.equal((await office.emailReceipts(ids,{review:'accepted'})).issues.length,2);
  assert.equal(messages.length,2);
  const send=o.graph.mail;
  o.graph.mail=async(...args)=>{if(args[0]===a.u.schoolEmail)throw new GraphError('仅测试',400);return send(...args)};
  const partial=await office.emailReceipts(ids,{review:'accepted',resend:true});
  assert.deepEqual(partial.sent,[second.id]);assert.equal(partial.issues[0].id,first.id);
  assert.equal(messages.at(-1).json.status,'已确定');assert.ok(!messages.at(-1).text.includes(comment));
  assert.equal(messages.at(-1).json.bilingual.en.status,'Confirmed');assert.ok(!messages.at(-1).text.includes(commentEn));
});

test('film register groups by owner and project, uses the submitted progress and filters exports',async t=>{
  const {office,a}=await setup(t);
  const {cloudFilms,filterFilms,exportFilms}=await import('../lib/films.mjs');
  const reg=await sampleEntry(a,office);
  await a.studio.stage(reg.project,'launch',{checked:['rules','team'],revision:1,note:'not-for-export'},false);
  const prep=await a.studio.stage(reg.project,'prepare',{checked:['roles'],revision:1,fileIds:[],note:'ok'},true);
  const record=await a.studio.deliver(prep.id);
  await office.holdEntry(record.delivery.ticket);
  const duplicate={...reg,id:uuid(),author:{...reg.author,id:uuid(),mail:'another@beijing101id.com'}};
  const rows=cloudFilms({...office.data,entries:[reg,duplicate]});
  assert.equal(rows.length,2);
  const found=filterFilms(rows,{word:'测试 actor',kind:'pending',done:'partial',phase:'prepare'});
  assert.equal(found.length,1);assert.equal(found[0].done,3);assert.equal(found[0].events.length,2);
  assert.equal(filterFilms(rows,{kind:'regular'}).length,0);
  assert.equal(filterFilms(rows,{unit:'ai'}).length,0);
  assert.doesNotMatch(JSON.stringify(exportFilms(found)),/not-for-export|not-for-summary|private-member|another@|\.sharepoint\.com/);
  const raw=makeEnvelope(a.u,a.studio.data.projects[0],a.studio.findReceipt(prep.id).r,[]);
  raw.taskCounts.prepare=4;
  assert.throws(()=>readEnvelope(raw,{id:a.u.id,email:a.u.schoolEmail}));
});
