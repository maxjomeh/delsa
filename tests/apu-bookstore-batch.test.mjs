import test from 'node:test';
import assert from 'node:assert/strict';
import {planBookstoreBatch} from '../lib/apu/bookstore-batch.mjs';
const now=10000;
const book={source:'qoqnoos',sourceId:'a',title:'یک کتاب',publisher:'یک ناشر',isbn:'9789643113445',destinationCategoryId:'allowed',verifiedPrice:true,price:100,verifiedStock:true,stock:1,observedAt:now,image:'demo.jpg',destinationFieldsVerified:true};
const dest={storeId:'store',id:'x',title:'یک کتاب',publisher:'یک ناشر',isbn:book.isbn,visibility:'visible',categoryIds:['allowed'],price:90,stock:0};
const run=(entries,products=[dest],over={})=>planBookstoreBatch({storeId:'store',entries,products,now,maxAgeMs:3000,rules:{allowedCategoryIds:['allowed'],protectedCategoryIds:['audio','events'],destinationComplete:true,allowHiddenUpdates:true,...over}});
test('same edition from both suppliers is one operation',()=>{const one=run([book,{...book,source:'gostaresh',sourceId:'g'}]);assert.equal(one.length,1);assert.equal(one[0].action,'update-preview')});
test('two supplier prices disagree',()=>assert.equal(run([book,{...book,source:'gostaresh',sourceId:'g',price:101}])[0].reason,'source-conflict'));
test('price cannot be published from stale evidence',()=>assert.equal(run([{...book,observedAt:0}])[0].reason,'stale-source'));
test('blocks cross-store batches without returning data',()=>assert.throws(()=>run([book],[{...dest,storeId:'another'}]),/tenant/));
test('competing source records cannot both update one target',()=>{
 const v={...book,isbn:null};const out=run([v,{...v,source:'gostaresh',sourceId:'b'}],[dest],{approvedMatches:{'qoqnoos:a':'x','gostaresh:b':'x'}});
 assert.deepEqual(out.map(r=>r.reason),['multiple-source-identities','multiple-source-identities']);
 assert.ok(out.every(r=>!r.changes));
});

test('an ISBN with mixed evidence goes to review in either supplier order',()=>{
 const listing={...book,verifiedPrice:false,verifiedStock:false,destinationFieldsVerified:false};
 const verified={...book,source:'gostaresh',sourceId:'g'};
 for(const rows of [[listing,verified],[verified,listing]]){
  const out=run(rows,[]);
  assert.deepEqual(out,[{action:'review',reason:'source-conflict',storeId:'store',sourceKey:'isbn:'+book.isbn}]);
 }
});
test('an ISBN with contradictory edition metadata cannot be used to add a book',()=>{
 const other={...book,source:'gostaresh',sourceId:'g',edition:'دوم'};
 const a={...book,edition:'اول'};
 for(const rows of [[a,other],[other,a]])assert.equal(run(rows,[])[0].reason,'source-conflict');
});
