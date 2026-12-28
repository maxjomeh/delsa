import test from 'node:test';
import assert from 'node:assert/strict';
import {randomBytes} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {once} from 'node:events';
import {sample} from '../scripts/apu/fixture.mjs';
import {createFixtureService} from '../scripts/apu/service.mjs';
import {planFixture} from '../lib/apu/datoverse-plan.mjs';

const now=1700000000000;
function decide(change){
  const data=sample(now);
  change(data.feeds.qoqnoos.rows[0],data.products[0],data);
  return planFixture(data,now)[0];
}
test('field proposals preserve ID, distinguish quantities and protect hidden editions',()=>{
  const [update,create]=planFixture(sample(now),now);
  assert.equal(update.id,'existing');
  assert.deepEqual(update.changes,{price:500,stock:3,description:'شرح جدید',image:'cover-a'});
  assert.equal(create.action,'create-preview');
  assert.equal(create.changes.visibility,'hidden');
  assert.equal(create.changes.price,600);
  assert.equal(decide(r=>{r.units=null}).changes.stock,undefined);
  assert.equal(decide(r=>{r.units=0}).changes.stock,undefined);
  assert.equal(decide(r=>{r.units=0;r.availability='out'}).changes.stock,0);
  assert.equal(decide((r,p)=>{p.visibility='hidden'}).changes.visibility,'visible');
  assert.equal(decide((r,p)=>{p.visibility='hidden';r.book.description=''}).action,'review');
  assert.equal(decide((r,p)=>{p.edition='2'}).reason,'edition-conflict');
  assert.equal(decide((r,p)=>{p.kind='audio'}).action,'excluded');
  assert.equal(decide((r,p)=>{p.kind='event'}).action,'excluded');
  for(const name of ['عرفان','معارف','دین','تاریخ']){
    assert.equal(decide(r=>{r.book.categories[0].name=name}).action,'excluded');
  }
  assert.equal(decide((r,p,d)=>d.feeds.qoqnoos.rows.push(r)).action,'review');
  assert.throws(()=>decide((r,p,d)=>{d.mappings[0].storeId='other'}),/scope/);
  assert.throws(()=>decide((r,p,d)=>{d.setup.source_url='https:\/\/example.invalid'}),/custom-source/);
});

async function open(t,options) {
  const secret=randomBytes(32).toString('hex');
  const server=createFixtureService({secret,...options});
  server.listen(0,'127.0.0.1');
  await once(server,'listening');
  t.after(()=>server.close());
  const workflow=JSON.parse(readFileSync(new URL('../workflows/datoverse-dry-run.json',import.meta.url)));
  assert.equal(workflow.active,false);
  assert.equal(workflow.nodes.find(node=>node.type.endsWith('scheduleTrigger')).disabled,true);
  const request=workflow.nodes.find(node=>node.type.endsWith('httpRequest')).parameters;
  assert.equal(request.genericAuthType,'httpHeaderAuth');
  assert.equal(request.url,'http://127.0.0.1:18761/v1/fixture/plan');
  return async(id='manual-1',auth=secret)=>{
    const response=await fetch(request.url.replace('18761',server.address().port),{
      method:request.method,headers:{authorization:'Bearer '+auth,'Idempotency-Key':id}});
    return [response.status,await response.json()];
  };
}

test('authorization, overlap, duplicate and cancellation',async t=>{
  let release,started;
  const ready=new Promise(resolve=>{started=resolve});
  const call=await open(t,{check:()=>new Promise(resolve=>{release=resolve;started()})});
  assert.equal((await call('bad','invalid'))[0],401);
  const first=call();
  await ready;
  assert.equal((await call('different'))[1].status,'busy');
  release('verified');
  assert.equal((await first)[1].writes,0);
  assert.equal((await call())[1].status,'duplicate');
  const slow=await open(t,{timeout:10,check:signal=>new Promise(resolve=>signal.addEventListener('abort',()=>resolve('cancelled')))});
  assert.equal((await slow())[0],504);
});
test('challenge, revocation, expiry, wrong store and provider fail closed',async t=>{
  for(const state of ['interactive-login-required','store-mismatch','unavailable']){
    const call=await open(t,{check:async()=>state});
    assert.equal((await call())[1].status,'reconnect-required');
  }
  for(const patch of [{revoked:true},{expiresAt:0},{setup:{platform:'wordpress'}},{setup:{platform:'delsa_builder'}}]){
    const call=await open(t,{load:time=>({...sample(time),...patch}),check:async()=> 'verified'});
    assert.ok((await call())[0]>=400);
  }
});
test('HTTP to Chromium to fixture plan',{skip:!process.env.APU_CHROMIUM_PATH},async t=>{
  const call=await open(t,{});
  const [status,report]=await call();
  assert.equal(status,200);
  assert.deepEqual(report.decisions.map(row=>row.action),['update-preview','create-preview']);
  assert.equal(report.writes,0);
  const workflow=JSON.parse(readFileSync(new URL('../workflows/datoverse-dry-run.json',import.meta.url)));
  const summarize=new Function('$input',workflow.nodes.at(-1).parameters.jsCode);
  const run=json=>summarize({first:()=>({json})});
  assert.equal(run(report)[0].json.records,2);
  assert.throws(()=>run({...report,writes:1}),/Invalid preview/);
});

test('source selection, scope and approved mappings',()=>{
  const data=sample(now);
  for(const source of ['qoqnoos','gostaresh']){
    data.setup.sources=[source];
    assert.equal(planFixture(data,now).length,1);
  }
  data.mappings=[];
  assert.equal(planFixture(data,now)[0].reason,'mapping-required');
  data.feeds.gostaresh.host='other.invalid';
  assert.throws(()=>planFixture(data,now),/invalid-source/);
});
test('revocation while Chromium is running suppresses report',async t=>{
  let revoked=false;
  const call=await open(t,{load:time=>({...sample(time),revoked}),check:async()=>{
    revoked=true;
    return 'verified';
  }});
  assert.deepEqual(await call(),[409,{status:'reconnect-required'}]);
});
