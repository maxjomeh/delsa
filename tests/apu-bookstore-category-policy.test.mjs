import test from 'node:test';
import assert from 'node:assert/strict';
import {compileCategoryPolicy} from '../lib/apu/bookstore-category-policy.mjs';
const cats=[{id:'10',name:'رمان خارجی'},{id:'11',name:'ادبیات و شعر'},{id:'12',name:'کتاب صوتی'}];
const allowed={source:'qoqnoos',sourceCategoryId:'18',destinationCategoryId:'10',state:'allow'};
const excluded={source:'qoqnoos',sourceCategoryId:'9',state:'exclude'};
const policy=(extra=[])=>compileCategoryPolicy({mappings:[allowed,excluded,...extra],destinationCategories:cats,protectedNames:['کتاب صوتی','ایونت‌ها']});
const plan=(p,c,ancestor=[],source='qoqnoos')=>p.decide({source,categories:c,ancestors:ancestor});
test('use scoped approval tied to an existing destination identifier',()=>{assert.deepEqual(plan(policy(),[{id:'18'}]),{decision:'allow',categoryId:'10'});assert.equal(plan(policy(),[{id:'18'}],[],'gostaresh').decision,'review')});
test('excluded parent wins and excluded leaves are never fallback',()=>assert.equal(plan(policy(),[{id:'18'}],[{id:'9'}]).decision,'exclude'));
test('destination audiobook exclusion wins',()=>{assert.equal(plan(policy([{...allowed,sourceCategoryId:'3',destinationCategoryId:'12'}]),[{id:'3'}]).decision,'exclude');assert.deepEqual(policy().protectedIds,['12'])});
test('ambiguous and missing destination rules fail closed',()=>{assert.equal(plan(policy([{...allowed,destinationCategoryId:'11'}]),[{id:'18'}]).decision,'review');assert.equal(plan(policy([{...allowed,sourceCategoryId:'30',destinationCategoryId:'absent'}]),[{id:'30'}]).decision,'review')});
test('different confirmed leaves are not collapsed',()=>{assert.equal(plan(policy([{...allowed,sourceCategoryId:'93',destinationCategoryId:'11'}]),[{id:'18'},{id:'93'}]).reason,'multiple-target-categories')});

test('protected destination settings apply per shop and reach nested categories',()=>{const categories=[...cats,{id:'13',name:'فرزند',parentId:'12'},{id:'14',name:'نوه',parentId:'13'}];assert.deepEqual(compileCategoryPolicy({mappings:[],destinationCategories:categories,protectedIds:['12']}).protectedIds,['12','13','14']);assert.deepEqual(compileCategoryPolicy({mappings:[],destinationCategories:categories}).protectedIds,[]);});

test('an excluded ancestor name cannot be bypassed by adding a new ID',()=>{
 const p=policy([{source:'qoqnoos',sourceCategoryName:'تاریخ',state:'exclude'}]);
 for(const ancestor of [{name:'تاریخ'},{name:'تاریخ',id:'new-id'}])
  assert.equal(plan(p,[{id:'18'}],[ancestor]).decision,'exclude');
});
test('a new ID cannot gain permission from an approved name alone',()=>{
 const p=policy([{source:'qoqnoos',sourceCategoryName:'ادبیات',destinationCategoryId:'10',state:'allow'}]);
 assert.equal(plan(p,[{name:'ادبیات',id:'new-id'}]).reason,'missing-mapping');
});
