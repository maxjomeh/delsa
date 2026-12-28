import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import {isBookstoreSetup} from '../lib/apu/bookstore-onboarding.mjs';

const workflow = JSON.parse(readFileSync(new URL('../workflows/apu-bookstore.json', import.meta.url)));
assert.equal(workflow.active, false);
assert.equal(workflow.nodes.length, 4);
const [trigger, ...steps] = workflow.nodes;
assert.equal(trigger.type, 'n8n-nodes-base.manualTrigger');
for (const [index, node] of steps.entries()) {
  assert.equal(node.type, 'n8n-nodes-base.code');
  assert.equal(node.onError, 'stopWorkflow');
  assert.deepEqual(workflow.connections[workflow.nodes[index].name].main,
    [[{node:node.name, type:'main', index:0}]]);
}
const [input, plan, review] = steps.map(node => {
  const run = new Function('$input', node.parameters.jsCode);
  return items => run({all: () => items});
});
const sample = input([]);
assert.ok(isBookstoreSetup(sample[0].json));
const response = plan(sample);
assert.deepEqual(response[0].json.plan.map(row => row.source), sample[0].json.sources);
const summary = review(response)[0].json;
assert.deepEqual(summary, {fixture:'bookstore-demo-v1', status:'review', readOnly:true,
  sources:2, recordsForReview:5, changes:0});
for (const invalid of [[], sample.concat(sample), [{json:{...sample[0].json, readOnly:false}}],
  [{json:{...sample[0].json, extra:true}}]]) {
  assert.throws(() => plan(invalid), /fixed bookstore fixture/);
}
for (const patch of [{status:'error'}, {changes:1}, {plan:[]}, {readOnly:false}]) {
  assert.throws(() => review([{json:{...response[0].json,...patch}}]), /failed APU/);
}
console.log(summary);
