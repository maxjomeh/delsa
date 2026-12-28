import test from 'node:test';
import assert from 'node:assert/strict';
import {runHiddenBookPilot} from '../lib/apu/bookstore-hidden-pilot.mjs';

const code='9789643113445';
const candidate={storeId:'dato-test',action:'create-preview',isbn:code,categoryId:'books',destinationFieldsVerified:true,retailPriceVerified:true,
 stockEvidence:{verified:true,isbn:code,source:'qoqnoos',units:2,observedAt:9500},
 payload:{isbn:code,categoryId:'books',title:'کتاب آزمون',publisher:'ناشر',image:'https://example.com/cover.jpg',priceToman:500,stock:2,visibility:'visible'}};
function fixture(){
 const db=new Map(), products=[], writes=[];
 const ledger={get:async k=>db.get(k),claim:async k=>{if(db.has(k))return false;db.set(k,{status:'claimed'});return true;},
 verify:async(k,id)=>db.set(k,{status:'verified',id})};
 const adapter={findByIsbn:async s=>{assert.ok(s.includeHidden&&s.includeOutOfStock);return {complete:true,products:[...products]};},
 createHidden:async p=>{writes.push(p);products.push({...p,id:'p1',categoryIds:[p.categoryId]});return {id:'p1'};},
 getById:async ({id})=>products.find(p=>p.id===id)};
 const run=over=>runHiddenBookPilot({candidate,storeId:'dato-test',now:10000,allowedCategoryIds:['books'],protectedCategoryIds:['audio','events'],ledger,adapter,...over});
 return {products,writes,adapter,run};
}
test('one hidden write with a verified stable ID; replay never creates again',async()=>{
 const f=fixture();
 assert.deepEqual(await f.run(),{status:'verified',id:'p1',replayed:false});
 assert.deepEqual(await f.run(),{status:'verified',id:'p1',replayed:true});
 assert.equal(f.writes.length,1);
 assert.equal(f.writes[0].visibility,'hidden');
});
test('unknown stock, stale evidence and mismatched edition never reach the provider',async()=>{
 const f=fixture();f.adapter.findByIsbn=()=>assert.fail('provider must not be queried');
 for(const patch of [{verified:false},{observedAt:-3600000},{units:0},{isbn:'9780306406157'}])
  assert.equal((await f.run({candidate:{...candidate,stockEvidence:{...candidate.stockEvidence,...patch}}})).status,'blocked');
});
test('a hidden destination match or partial catalogue forbids creation',async()=>{
 const f=fixture();f.products.push({id:'already',visibility:'hidden',isbn:code});
 assert.equal((await f.run()).reason,'existing-destination-product');
 f.adapter.findByIsbn=async()=>({complete:false,products:[]});
 assert.equal((await f.run()).reason,'destination-coverage-incomplete');
 assert.equal(f.writes.length,0);
});
test('recover timeout after save by checking the exact ISBN instead of retrying the write',async()=>{
 const f=fixture(), save=f.adapter.createHidden;
 f.adapter.createHidden=async p=>{await save(p);throw Error('simulated timeout');};
 assert.equal((await f.run()).reason,'provider-result-unknown');
 assert.deepEqual(await f.run(),{status:'verified',id:'p1',replayed:true});
 assert.equal(f.writes.length,1);
});
test('unknown outcome without a matching receipt is held, not retried',async()=>{
 const f=fixture();let calls=0;
 f.adapter.createHidden=async()=>{calls++;throw Error('simulated timeout');};
 assert.equal((await f.run()).reason,'provider-result-unknown');
 assert.equal((await f.run()).reason,'previous-attempt-not-resolved');
 assert.equal(calls,1);
});
test('unexpected public visibility fails the read-back check',async()=>{
 const f=fixture(), save=f.adapter.createHidden;
 f.adapter.createHidden=async p=>save({...p,visibility:'visible'});
 assert.equal((await f.run()).reason,'readback-mismatch');
 assert.equal((await f.run()).reason,'previous-attempt-not-resolved');
 assert.equal(f.writes.length,1);
});
test('two concurrent runs share one atomic claim',async()=>{
 const f=fixture();
 const out=await Promise.all([f.run(),f.run()]);
 assert.equal(out.filter(r=>r.status==='verified').length,1);
 assert.equal(f.writes.length,1);
});

test('a protected destination cannot be used even if also allowed',async()=>{
 const f=fixture();f.adapter.findByIsbn=()=>assert.fail('provider must not be queried');
 assert.equal((await f.run({protectedCategoryIds:['books']})).status,'blocked');
});

test('explicitly selected fixture plan survives an ambiguous create response',async()=>{
 const {sample}=await import('../scripts/apu/fixture.mjs');
 const {planFixture,storeId}=await import('../lib/apu/datoverse-plan.mjs');
 const data=sample(10000);
 const proposals=planFixture(data,10000).filter(row=>row.action==='create-preview');
 assert.equal(proposals.length,1);
 const [row]=proposals;
 const {price,stock,title,publisher,image}=row.changes;
 const planned={...row,destinationFieldsVerified:true,retailPriceVerified:true,
  stockEvidence:{verified:true,isbn:row.isbn,source:row.source,units:stock,observedAt:row.observedAt},
  payload:{isbn:row.isbn,categoryId:row.categoryId,title,publisher,image,priceToman:price,stock}};
 const simulation=fixture();
 const save=simulation.adapter.createHidden;
 simulation.adapter.createHidden=async product=>{await save(product);throw Error('lost response');};
 const run=()=>simulation.run({storeId,candidate:planned});
 assert.equal((await run()).reason,'provider-result-unknown');
 assert.equal((await run()).status,'verified');
 assert.equal(simulation.writes.length,1);
 assert.equal(simulation.products[0].visibility,'hidden');
});
