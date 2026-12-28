import test from 'node:test';
import assert from 'node:assert/strict';
import {isbn,previewBook} from '../lib/apu/bookstore-preview.mjs';
const source={destinationFieldsVerified:true,title:'سمفونی مردگان',publisher:'ققنوس',isbn:'9789643113445',destinationCategoryId:'fiction',image:'https://example.com/cover.jpg',verifiedPrice:true,price:500,verifiedStock:true,stock:3};
const product={id:'p1',title:source.title,publisher:source.publisher,isbn:source.isbn,visibility:'visible',categoryIds:['fiction'],price:400,stock:0};
const plan=(p=[product],s={},o={})=>previewBook({source:{...source,...s},products:p,allowedCategoryIds:['fiction','audio'],protectedCategoryIds:['audio','events'],...o});
test('ISBN normalization and validity',()=>{assert.equal(isbn('۹۷۸-۹۶۴۳۱۱۳۴۴۵'),source.isbn);assert.equal(isbn('9789643113446'),null);assert.equal(isbn('0-306-40615-2'),'9780306406157')});
test('existing visible out-of-stock product restores same id',()=>assert.deepEqual(plan(),{action:'update-preview',id:'p1',changes:{price:500,stock:3}}));
test('hidden product is detected but placed on hold',()=>assert.deepEqual(plan([{...product,visibility:'hidden'}]),{action:'hold',reason:'hidden-policy-pending',id:'p1'}));
test('protected category wins over another permitted category',()=>assert.equal(plan([{...product,categoryIds:['fiction','audio']}]).action,'excluded'));
test('protected source and unknown mapping are excluded',()=>{assert.equal(plan([],{destinationCategoryId:'audio'}).action,'excluded');assert.equal(plan([],{destinationCategoryId:'missing'}).action,'excluded');assert.equal(plan([],{excluded:true}).action,'excluded')});
test('multiple exact and same-title editions need review',()=>{assert.equal(plan([product,{...product,id:'p2'}]).reason,'ambiguous');assert.equal(plan([{...product,isbn:null,author:'عباس معروفی'}],{isbn:null,author:'عباس معروفی',binding:'گالینگور'}).reason,'potential-duplicate')});
test('reuse explicit mapping and prevent stale or conflicting links',()=>{assert.equal(plan([{...product,isbn:null}],{isbn:null},{approvedId:'p1'}).id,'p1');assert.equal(plan([],{},{approvedId:'p1'}).action,'review');assert.equal(plan([{...product,isbn:'9780306406157'}],{},{approvedId:'p1'}).reason,'approved-isbn-conflict')});
test('source conflicts and incomplete/variant products go to review',()=>{assert.equal(plan(undefined,{},{sourceConflict:true}).reason,'source-conflict');assert.equal(plan([{...product,incomplete:true}]).reason,'incomplete');assert.equal(plan([{...product,hasVariants:true}]).reason,'variant-identity')});
test('unverified availability never changes stock',()=>assert.deepEqual(plan(undefined,{stock:1,verifiedStock:false}).changes,{price:500}));
test('zero is a verified stock change, not an unknown',()=>assert.equal(plan([{...product,stock:5}],{stock:0}).changes.stock,0));
test('unchanged items do not need action',()=>assert.equal(plan([{...product,price:500,stock:3}]).action,'unchanged'));
test('creation stays a preview and requires destination coverage',()=>{assert.equal(plan([]).action,'review');assert.equal(plan([],{}, {destinationComplete:true}).action,'create-preview');assert.equal(plan([], {image:null}, {destinationComplete:true}).action,'review')});

test('verified hidden record can be completed and restored, preserving the destination ID',()=>{
 const h={...product,visibility:'hidden',incomplete:true};
 const r=plan([h],{destinationFieldsVerified:true},{allowHiddenUpdates:true});
 assert.deepEqual(r,{action:'update-preview',id:'p1',changes:{completeMetadata:true,visibility:'visible',price:500,stock:3}});
});
test('hidden book remains unpublished without exact identity, availability or validated data',()=>{
 const h={...product,visibility:'hidden',incomplete:true};
 for(const s of [{destinationFieldsVerified:false},{stock:0,destinationFieldsVerified:true},{verifiedStock:false,destinationFieldsVerified:true},{isbn:null,destinationFieldsVerified:true}]){
  const r=plan([h],s,{allowHiddenUpdates:true,approvedId:'p1'});
  if(s.isbn===null)continue; // explicit, current operator approval is also authoritative
  assert.equal(r.reason,'hidden-validation');
  assert.equal(r.changes,undefined);
 }
 const ambiguous=plan([{...h,isbn:null,author:'نویسنده نمونه'}],{isbn:null,author:'نویسنده نمونه',destinationFieldsVerified:true},{allowHiddenUpdates:true});
 assert.equal(ambiguous.reason,'hidden-validation');
});

test('books listed in a supplier file without confirmed positive stock cannot be added',()=>{
 for(const evidence of [
  {stock:undefined,verifiedStock:false,availabilityHint:'listed'},
  {stock:3,verifiedStock:false},
  {stock:0,verifiedStock:true},
  {stock:-1,verifiedStock:true},
  {stock:1.5,verifiedStock:true},
  {stock:3,verifiedStock:'true'}
 ]){
  assert.deepEqual(plan([],evidence,{destinationComplete:true}),{action:'review',reason:'unverified-saleable-stock'});
 }
});
test('new book needs validated destination fields even with confirmed stock',()=>{
 assert.deepEqual(plan([],{destinationFieldsVerified:false},{destinationComplete:true}),{action:'review',reason:'unverified-destination-fields'});
});

test('textual verification flags cannot write price, stock, or visibility',()=>{
 const evidence={verifiedStock:'true',verifiedPrice:'true',destinationFieldsVerified:'true'};
 assert.equal(plan([product],evidence).action,'unchanged');
 assert.equal(plan([{...product,visibility:'hidden'}],evidence,{allowHiddenUpdates:true}).reason,'hidden-validation');
});
