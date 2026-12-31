import test from 'node:test';
import assert from 'node:assert/strict';
import {MAIN_INBOX,defaultPolicy,policyFor,stages,withInbox,distribution,compactPolicy,expandPolicy} from '../lib/mail-policy.mjs';
const a='a@beijing101id.com',b='b@beijing101id.com',c='c@beijing101id.com',roster=[b,a,c];
test('receipt always goes to the verified submitter and never gives an extra copy to the sender mailbox',()=>{
  const p=defaultPolicy(),people=[...roster,b.toUpperCase(),MAIN_INBOX,'external@example.invalid'];
  for(const stage of Object.keys(stages)){
    assert.deepEqual(distribution(p,people,{sender:c,stage}),{to:c,bcc:[a,b]});
    assert.deepEqual(distribution(p,people,{sender:a.toUpperCase(),stage}),{to:a,bcc:[b,c]});
  }
  const rows=withInbox([{mail:a,inbox:true},{mail:MAIN_INBOX.toUpperCase()}]);
  assert.equal(rows.length,2);assert.equal(rows[0].mail,MAIN_INBOX);assert.equal(rows[1].inbox,false);
  assert.throws(()=>distribution(p,people,{sender:'x@example.com',stage:'registration'}));
  assert.throws(()=>distribution(p,people,{sender:a,stage:'other'}));
});
test('per-stage selections survive a round trip and removing the last selected member never widens access',()=>{
  const p=defaultPolicy();
  p.routes.registration.mode='none';
  p.routes.priority={mode:'some',members:[a]};
  assert.deepEqual(distribution(p,roster,{stage:'registration',sender:b}),{to:b,bcc:[]});
  assert.deepEqual(distribution(p,roster,{stage:'priority',sender:b}).bcc,[a]);
  assert.deepEqual(distribution(p,roster,{stage:'regular',sender:b}).bcc,[a,c]);
  const saved=compactPolicy(p,roster);
  assert.deepEqual(expandPolicy(saved,roster),p);
  assert.equal(expandPolicy(saved,[b,c]).routes.priority.mode,'none');
  assert.deepEqual(expandPolicy(null,roster),defaultPolicy());
  assert.throws(()=>expandPolicy({v:1,enabled:true,rows:{ghost:[]}},roster));
  p.enabled=false;assert.deepEqual(distribution(p,roster,{stage:'launch',sender:c}),{to:c,bcc:[]});
});
test('invalid staff selections cannot be published',()=>{
  for(const members of [[a,a],[MAIN_INBOX],['person@example.com'],['absent@beijing101id.com'],[]]){
    const p=defaultPolicy();Object.assign(p.routes.launch,{mode:'some',members});
    assert.throws(()=>policyFor(p,roster));
  }
});
