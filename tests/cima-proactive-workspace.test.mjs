import test from 'node:test';
import assert from 'node:assert/strict';
import {workspaceSnapshot,followupEligibility} from '../lib/crm/proactive-workspace.mjs';

const customers=[
 {id:'a',status:'active',do_not_contact:false},
 {id:'b',status:'new',do_not_contact:true},
 {id:'c',status:'closed',do_not_contact:false},
];
const leads=[
 {id:'l1',customer_id:'a',stage:'offered'},
 {id:'l2',customer_id:'b',stage:'qualified'},
 {id:'l3',customer_id:'c',stage:'won'},
 {id:'foreign',customer_id:'other',stage:'offered'},
];
const due='2026-12-03T08:30:00Z';

test('daily priorities and due tasks exclude opted-out, archived and unknown customers',()=>{
 const recommendations=['a','b','c','other'].map(customerId=>({customerId,kind:'due_task'}));
 const tasks=recommendations.map(({customerId})=>({customer_id:customerId,id:customerId,status:'scheduled',due_at:due}));
 const view=workspaceSnapshot({customers,leads,tasks,recommendations},Date.parse(due));
 assert.deepEqual(view.priorities.map(x=>x.customerId),['a']);
 assert.deepEqual(view.due.map(x=>x.id),['a']);
 assert.deepEqual(view.lifecycle,{new:1,active:1,dormant:0,closed:1});
 assert.deepEqual(view.pipeline.offered.map(lead=>[lead.id,lead.followup]),[['l1','existing']]);
 assert.equal(view.pipeline.qualified[0].followup,'blocked');
});

test('only open opportunities for the selected customer can prepare a task',()=>{
 assert.equal(followupEligibility(customers[0],leads[0],new Set()),'ready');
 assert.equal(followupEligibility(customers[0],leads[1],new Set()),'closed');
 assert.equal(followupEligibility(customers[0],{...leads[0],stage:'lost'},new Set()),'closed');
 assert.equal(followupEligibility(customers[0],leads[0],new Set(['a'])),'existing');
});
