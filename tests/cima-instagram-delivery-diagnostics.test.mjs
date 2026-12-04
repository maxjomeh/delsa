import test from 'node:test';
import assert from 'node:assert/strict';
import {zernioRequest} from '../lib/crm/zernio.mjs';
import {dispatchClaimed} from '../lib/crm/outbox-dispatch.mjs';
import {outboxStatusText} from '../lib/crm/cima-outbox-status.mjs';

test('Instagram rejection preserves only numeric diagnostics and never resends', async t => {
  const priorKey = process.env.ZERNIO_API_KEY;
  process.env.ZERNIO_API_KEY = 'synthetic';
  t.after(() => {
    if (priorKey === undefined) delete process.env.ZERNIO_API_KEY;
    else process.env.ZERNIO_API_KEY = priorKey;
  });
  const reply = {code:'platform_api_error',platform:'instagram',
    platformError:{code:10,subcode:2018278,message:'private diagnostic',fbtraceId:'private trace'}};
  const fetch = t.mock.method(globalThis, 'fetch', async (_url, options) => {
    assert.equal(options.headers['Idempotency-Key'], 'outbox-id');
    return Response.json(reply,{status:400});
  });
  const claimed = {conversation_id:'thread',account_id:'account',body:'synthetic'};
  const result = await dispatchClaimed(zernioRequest,claimed,'outbox-id');
  assert.deepEqual(result,{status:'rejected',providerMessageId:null,
    errorCode:'platform_api_error:instagram:10:2018278'});
  assert.match(outboxStatusText({status:result.status,attempt_count:1,provider_error_code:result.errorCode}),/10 \/ 2018278/);
  assert.equal(fetch.mock.callCount(),1);

  reply.platformError.code = 'private text';
  reply.platformError.subcode = 'private identifier';
  const fallback = await dispatchClaimed(zernioRequest,claimed,'outbox-id');
  assert.equal(fallback.errorCode,'platform_api_error');
  assert.equal(fetch.mock.callCount(),2);
});

test('ambiguous upstream failures still stay unknown with a single request', async () => {
  let calls = 0;
  const dispatch = async () => {
    calls++;
    throw Object.assign(new Error('private response'),{status:502,code:'platform_api_error',instagramCode:2});
  };
  const result = await dispatchClaimed(dispatch,{conversation_id:'thread'},'outbox-id');
  assert.deepEqual(result,{status:'unknown',providerMessageId:null,errorCode:'platform_api_error:instagram:2'});
  assert.equal(calls,1);
});

 test('blank, padded and control-character receipts remain unknown without retry', async () => {
  for (const receipt of [' ', ' id ', 'id\nnext', '', '\t']) {
    let calls=0;
    const result=await dispatchClaimed(async()=>{calls++;return {success:true,data:{messageId:receipt}};},{conversation_id:'thread'},'outbox-id');
    assert.deepEqual(result,{status:'unknown',providerMessageId:null,errorCode:'unverified_provider_acknowledgment'});
    assert.equal(calls,1);
  }
  const valid=await dispatchClaimed(async()=>({success:true,data:{messageId:'valid-id'}}),{conversation_id:'thread'},'outbox-id');
  assert.equal(valid.status,'accepted');
 });

test('ambiguous receipt fields cannot turn an uncertain outcome into acceptance', async () => {
 for (const data of [
  {messageId:'a',messageIds:['a','b']},
  {messageId:'a',messageIds:['b']},
  {messageId:null,messageIds:['a']},
  {messageId:'a',messageIds:[]},
  {messageId:'a',messageIds:'a'},
  {messageId:'a',partialFailure:{part:'text'}}
 ]) {
  let calls=0;
  const response=await dispatchClaimed(async (_method,_path,options)=>{
   calls++;
   assert.equal(options.idempotencyKey,'outbox-id');
   return {success:true,data};
  },{conversation_id:'thread'},'outbox-id');
  assert.deepEqual(response,{status:'unknown',providerMessageId:null,errorCode:'unverified_provider_acknowledgment'});
  assert.equal(calls,1);
 }
 for (const data of [{messageIds:['a']},{messageId:'a',messageIds:['a']}]) {
  const response=await dispatchClaimed(async()=>({success:true,data}),{conversation_id:'thread'},'outbox-id');
  assert.equal(response.providerMessageId,'a');
 }
});
