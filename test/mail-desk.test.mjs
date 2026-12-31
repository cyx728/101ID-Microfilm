import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {Graph,SCOPE} from '../lib/graph.mjs';
import {OFFICE_ID,verifySchool} from '../lib/school.mjs';
import {Studio} from '../lib/studio.mjs';
import {stageLabel} from '../lib/envelope.mjs';
import {cloudMail} from '../lib/mail-cloud.mjs';
import {MAIN_INBOX,MAILBOX_ID,defaultPolicy,stages,withInbox} from '../lib/mail-policy.mjs';

const owner='owner@beijing101id.com',reviewer='receiver@beijing101id.com';
const me={id:crypto.randomUUID(),schoolEmail:'author@beijing101id.com'};
test('the public address is distinct from the existing archive principal even for manual retries',async()=>{
  assert.equal(MAIN_INBOX,'microfilm@beijing101id.com');
  assert.notEqual(OFFICE_ID,MAILBOX_ID);
  assert.deepEqual(stages,stageLabel);
  const grants=[];
  const shared={get:async()=>{throw {status:403}},readGrant:async(_ref,id,to)=>{
    assert.equal(to,OFFICE_ID);assert.equal(id,me.id);return null;
  },invite:async(_ref,to)=>{grants.push(to);return {user:{id:OFFICE_ID}}}};
  const studio=new Studio({as:s=>{assert.equal(s,SCOPE.share);return shared}},me);
  await studio.resolveRecipient({},MAIN_INBOX);
  assert.deepEqual(grants,[OFFICE_ID]);
  await assert.rejects(studio.resolveRecipient({},reviewer));
  shared.invite=async()=>({user:{id:MAILBOX_ID}});
  await assert.rejects(studio.resolveRecipient({}));
  const people=withInbox([{mail:owner,inbox:true},{mail:MAIN_INBOX,inbox:false}]);
  assert.equal(people[0].mail,MAIN_INBOX);assert.equal(people.length,2);assert.equal(people[1].inbox,false);
  assert.deepEqual(Object.values(SCOPE).filter(v=>v.startsWith('Mail')),['Mail.Send']);
});
test('student acknowledgements keep the individual recipient and reply to the new committee mailbox',async()=>{
  const api=new Graph(()=>{throw Error('offline')});
  const messages=[];
  api.call=async(path,{scope,body})=>{
    assert.equal(path,'/me/sendMail');assert.equal(scope,SCOPE.mail);
    messages.push(body.message);return {status:202};
  };
  await api.mail(me.schoolEmail,'[101ID-MF2] receipt','not a real mail',{schema:'101id-microfilm/ack/v1'},new TextEncoder().encode('%PDF-1.4'));
  assert.equal(messages[0].toRecipients[0].emailAddress.address,me.schoolEmail);
  assert.equal(messages[0].replyTo[0].emailAddress.address,MAIN_INBOX);
  assert.equal(messages[0].attachments.length,2);
  assert.ok(!messages[0].ccRecipients&&!messages[0].bccRecipients);
  await api.mail(MAIN_INBOX,'[101ID-MF2] test','not a real mail');
  assert.ok(!messages[1].replyTo&&!messages[1].attachments);
});

test('website sends receipt attachments to the submitter and BCCs only selected members',async()=>{
  const graph=new Graph(()=>{throw Error('offline')});
  const messages=[];
  graph.call=async(path,{scope,body})=>{
    assert.equal(path,'/me/sendMail');assert.equal(scope,SCOPE.mail);
    messages.push(body.message);return {status:202};
  };
  const route={to:me.schoolEmail,bcc:[reviewer,owner]},pdf=new TextEncoder().encode('%PDF-1.7');
  const send=(to,routing,attachment={schema:'101id-microfilm/registration/v1'})=>graph.mail(to,'[101ID-MF2] registration','test',attachment,pdf,routing);
  await send(me.schoolEmail,route);
  assert.deepEqual(messages[0].toRecipients,[{emailAddress:{address:me.schoolEmail}}]);
  assert.deepEqual(messages[0].bccRecipients.map(a=>a.emailAddress.address),[owner,reviewer]);
  assert.equal(messages[0].ccRecipients,undefined);
  assert.equal(messages[0].replyTo[0].emailAddress.address,MAIN_INBOX);
  assert.deepEqual(messages[0].attachments.map(a=>a.name),['receipt.json','receipt.pdf']);
  await send(me.schoolEmail,{...route,bcc:[]});
  assert.equal(messages[1].bccRecipients,undefined);
  for(const bcc of [[MAIN_INBOX],[me.schoolEmail],['outside@example.invalid'],[owner,owner]])await assert.rejects(send(me.schoolEmail,{...route,bcc}));
  await assert.rejects(send(MAIN_INBOX,route));await assert.rejects(send(me.schoolEmail,route,{schema:'101id-microfilm/ack/v1'}));
  assert.equal(messages.length,2);
});
test('school editor rechecks the live roster and never opens a mailbox or sends mail',async t=>{
  const original=globalThis.sessionStorage,cache=new Map();
  globalThis.sessionStorage={getItem:key=>cache.get(key)||null,setItem:(key,v)=>cache.set(key,v),removeItem:key=>cache.delete(key)};
  t.after(()=>{if(original)globalThis.sessionStorage=original;else delete globalThis.sessionStorage});
  let allowed=true,people=[{mail:owner},{mail:reviewer}],published=defaultPolicy(),version=1,readOnly=false;
  const office={guard:access=>assert.equal(access,'admin'),studio:{identity:{id:OFFICE_ID}}};
  const load=async()=>({people,published,readOnly,version});
  const session=cloudMail(office,()=>allowed,{
    load,write:async(_,p,v)=>{assert.equal(v,version);version++;published=p;return load()}
  });
  const {run}=session,p=defaultPolicy();
  const initial=await run('view');
  assert.equal((await run('draft',{policy:p})).hasDraft,true);
  p.routes.launch.mode='some';p.routes.launch.members=[reviewer];
  const live=await run('publish',{policy:p,version:initial.version});
  assert.equal(live.live.synced,true);assert.equal(live.hasDraft,false);
  assert.deepEqual(live.published,p);
  await assert.rejects(run('publish',{policy:p,version:initial.version}));
  for(const op of ['connect','letter','forward','auto','test'])await assert.rejects(run(op));
  people=[{mail:owner}];await assert.rejects(run('publish',{policy:p,version}));
  readOnly=true;await assert.rejects(run('publish',{policy:defaultPolicy(),version}));
  allowed=false;await assert.rejects(run('view'));session.close();
  const source=readFileSync(new URL('../lib/mail-cloud.mjs',import.meta.url),'utf8');
  assert.doesNotMatch(source,/Mail\.Read|MailboxSettings|client_secret|Files\.ReadWrite|\.setActiveAccount\(|localStorage|loginPopup/);
});
