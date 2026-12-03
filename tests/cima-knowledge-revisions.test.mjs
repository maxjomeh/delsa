import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import ts from 'typescript';

const entryId='00000000-0000-0000-0000-000000000001';
const origin='https://example.test';
const file=readFileSync('app/api/crm/knowledge/route.js','utf8');
const code=ts.transpileModule(file,{compilerOptions:{module:ts.ModuleKind.CommonJS}}).outputText;

function handler(current,{lostRace=false}={}){
 const writes=[],queries=[];
 const table={
  select(){return this;},
  eq(key,value){queries.push([key,value]);return this;},
  update(payload){writes.push(payload);return this;},
  async maybeSingle(){return {data:writes.length?(lostRace?null:{id:entryId,revision:writes[0].revision}):current};},
 };
 const mocks={
  'next/server':{NextResponse:{json:(body,{status})=>({body,status})}},
  '../../../../lib/supabase/server':{createClient:async()=>({auth:{getUser:async()=>({data:{user:{id:'tenant'}}})},rpc:async()=>({data:true})})},
  '../../../../lib/crm/instagram':{serverDatabase:()=>({from:()=>table})},
  '../../../../lib/crm/copilot-learning-store.mjs':{},
 };
 const module={exports:{}};
 runInNewContext(code,{module,exports:module.exports,require:name=>mocks[name],URL});
 return {writes,queries,post:(revision,action='approve')=>module.exports.POST(new Request(origin+'/api/crm/knowledge',{
  method:'POST',headers:{origin,'content-type':'application/json'},body:JSON.stringify({id:entryId,revision,action}),
 }))};
}

test('approving a stale or omitted revision never publishes the newer text',async()=>{
 const api=handler({id:entryId,revision:2,status:'draft'});
 assert.equal((await api.post(undefined)).status,400);
 assert.equal((await api.post(1)).body.error,'knowledge_modified_refresh');
 assert.equal(api.writes.length,0);
});

test('owner can approve the loaded draft; writes remain tenant and revision scoped',async()=>{
 const api=handler({id:entryId,revision:2,status:'draft'});
 assert.equal((await api.post(2)).status,200);
 assert.equal(api.writes[0].status,'approved');
 assert.equal(api.writes[0].revision,3);
 assert.deepEqual(api.queries.slice(-4),[['tenant_id','tenant'],['id',entryId],['revision',2],['status','draft']]);
 const raced=handler({id:entryId,revision:2,status:'draft'},{lostRace:true});
 assert.equal((await raced.post(2)).body.error,'knowledge_modified_refresh');
 const revoked=handler({id:entryId,revision:2,status:'revoked'});
 assert.equal((await revoked.post(2)).body.error,'knowledge_not_draft');
 assert.equal(revoked.writes.length,0);
});
