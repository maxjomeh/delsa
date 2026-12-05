import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {GAPGPT_BASE_URL,GAPGPT_DEFAULT_MODEL,GAPGPT_MODELS,gapgptChat,gapgptAvailable,gapgptFailure,verifyGapGPT} from '../lib/crm/cima-gapgpt.mjs';
import {requestGroundedGapGPT} from '../lib/crm/cima-gapgpt-draft.mjs';
import {seal} from '../lib/crm/instagram.js';
const read=path=>readFileSync(path,'utf8');

test('GapGPT uses fixed HTTPS host and affordable gpt-4o-mini default only',()=>{
 assert.equal(GAPGPT_BASE_URL,'https://api.gapgpt.app/v1');
 assert.equal(GAPGPT_DEFAULT_MODEL,'gpt-4o-mini');
 assert.deepEqual(GAPGPT_MODELS,['gpt-4o-mini']);
});

test('GapGPT adapter uses OpenAI-compatible chat completions and server-side Authorization',async()=>{
 const previous=globalThis.fetch;
 let calls=0;
 globalThis.fetch=async(url,options)=>{
  calls++;
  assert.equal(url,'https://api.gapgpt.app/v1/chat/completions');
  assert.equal(options.headers.Authorization,'Bearer test-private-key-do-not-send');
  const body=JSON.parse(options.body);
  assert.equal(body.model,'gpt-4o-mini');
  assert.equal(body.stream,false);
  assert.ok(body.max_tokens<=450);
  return {ok:true,json:async()=>({choices:[{message:{content:'پاسخ آزمایشی'}}]})};
 };
 try{
  const result=await gapgptChat({apiKey:'test-private-key-do-not-send',messages:[{role:'user',content:'سلام'}]});
  assert.equal(result.text,'پاسخ آزمایشی');assert.equal(calls,1);
 }finally{globalThis.fetch=previous;}
});

test('API settings require admin role and do not expose ciphertext or API keys',()=>{
 const route=read('app/api/admin/cima-model/route.js');
 assert.match(route,/auth\.getUser\(\)/);
 assert.match(route,/profile\?\.role!=='admin'/);
 assert.match(route,/request\.headers\.get\('origin'\)/);
 assert.match(route,/seal\(token\.trim\(\)\)/);
 assert.match(route,/metadata\(await read\(ctx\.db\)\)/);
 assert.match(route,/maskedKey:'••••••••'/);
 assert.match(route,/last_test_status:'untested'/);
 assert.match(route,/enabled:false/);
 assert.match(route,/test_required_first/);
 assert.doesNotMatch(route,/NextResponse\.json\(\{.*credential_ciphertext/);
});

test('secure database settings are service role only and not tenant readable',()=>{
 const schema=read('supabase/migrations/20261020_cima_gapgpt_settings.sql');
 assert.match(schema,/revoke all on table public\.sima_ai_provider_settings from public,anon,authenticated/);
 assert.match(schema,/grant select,insert,update on table public\.sima_ai_provider_settings to service_role/);
 assert.match(schema,/row level security/);
 assert.match(schema,/model='gpt-4o-mini'/);
 assert.match(schema,/sima_ai_provider_audit/);
});

test('CIMA only invokes model after approved KB match and never dispatches it',()=>{
 const copilot=read('app/api/crm/copilot/route.js');
 assert.match(copilot,/requestGroundedGapGPT\(db,ctx\.id,entry\)/);
 assert.match(copilot,/gapgptAvailable\(db\)/);
 assert.match(copilot,/decision\.kind==='approved_faq'/);
 assert.match(copilot,/autoSend:false/);
 assert.doesNotMatch(copilot,/sima_prepare_human_send|sima_claim_human_send|zernioRequest\(/);
});

test('admin UI exposes rotate, test and enable, never displays full saved key',()=>{
 const ui=read('components/CimaModelAdmin.js');
 const admin=read('components/AdminDashboardClient.js');
 assert.match(ui,/name==='save'/);assert.match(ui,/name==='test'/);
 assert.match(ui,/action\('enable'\)/);assert.match(ui,/name==='disable'/);
 assert.match(ui,/setApiKey\(''\)/);
 assert.match(admin,/ai:<CimaModelAdmin\/>/);
 assert.match(admin,/مدل و کلیدهای API سیما/);
});

test('paid-model quota defaults to 20 per tenant and blocks unbounded retries',()=>{
 const sql=read('supabase/migrations/20261020_cima_gapgpt_usage_limit.sql');
 const copilot=read('app/api/crm/copilot/route.js');
 assert.match(sql,/request_count<20/);
 assert.match(sql,/on conflict\(tenant_id,usage_day\) do update/);
 assert.match(sql,/grant execute on function public\.sima_claim_model_quota\(uuid\) to service_role/);
 assert.match(read('lib/crm/cima-gapgpt-draft.mjs'),/sima_claim_model_quota/);
 assert.match(copilot,/if\(prior\|\|!context\.decision/);
});

test('provider and billing errors are categorized without returning upstream content',async t=>{
 const previous=globalThis.fetch;
 t.after(()=>{globalThis.fetch=previous;});
 for(const [status,category] of [[401,'credentials'],[402,'billing'],[404,'model'],[429,'rate_limit'],[503,'unavailable']]){
  globalThis.fetch=async()=>({ok:false,status,json:async()=>{throw Error('must not read provider errors');}});
  await assert.rejects(verifyGapGPT('synthetic-not-a-secret'),error=>gapgptFailure(error)===category);
 }
 for(const [choice,category] of [[{message:{content:'unexpected'}},'invalid_response'],[{finish_reason:'length',message:{content:'OK'}},'truncated_response']]){
  globalThis.fetch=async()=>({ok:true,json:async()=>({choices:[choice]})});
  await assert.rejects(verifyGapGPT('synthetic-not-a-secret'),error=>gapgptFailure(error)===category);
 }
 globalThis.fetch=async()=>({ok:true,json:async()=>({choices:[{finish_reason:'stop',message:{content:'OK.'}}]})});
 await verifyGapGPT('synthetic-not-a-secret');
});

test('prepaid guard, status failures, quota denial and ungrounded text preserve the FAQ fallback',async t=>{
 const savedFetch=globalThis.fetch;
 const savedFlag=process.env.GAPGPT_PREPAID_ONLY_VERIFIED;
 const savedKey=process.env.PLATFORM_CREDENTIALS_ENCRYPTION_KEY;
 t.after(()=>{
  globalThis.fetch=savedFetch;
  if(savedFlag===undefined)delete process.env.GAPGPT_PREPAID_ONLY_VERIFIED;else process.env.GAPGPT_PREPAID_ONLY_VERIFIED=savedFlag;
  if(savedKey===undefined)delete process.env.PLATFORM_CREDENTIALS_ENCRYPTION_KEY;else process.env.PLATFORM_CREDENTIALS_ENCRYPTION_KEY=savedKey;
 });
 process.env.PLATFORM_CREDENTIALS_ENCRYPTION_KEY=Buffer.alloc(32,7).toString('base64');
 const entry={question:'نشانی شعبه چیست؟',answer:'خیابان دوم، پلاک ۵'};
 const row={model:GAPGPT_DEFAULT_MODEL,enabled:true,last_test_status:'passed',credential_ciphertext:seal('synthetic-not-a-secret')};
 let record=row, allowed=true, calls=0, lookups=0, quota=0;
 const db={from:()=>({select:()=>({eq:()=>({maybeSingle:async()=>{lookups++;return {data:record};}})})}),
  rpc:async(name,params)=>{quota++;assert.deepEqual([name,params],['sima_claim_model_quota',{p_tenant:'tenant-1'}]);return {data:allowed};}};
 let output='سلام، خیابان دوم، پلاک ۵';
 globalThis.fetch=async(_,options)=>{
  calls++;
  const payload=JSON.parse(options.body);
  assert.deepEqual(JSON.parse(payload.messages[1].content),{question:entry.question,approved_answer:entry.answer});
  return {ok:true,json:async()=>({choices:[{finish_reason:'stop',message:{content:output}}]})};
 };
 delete process.env.GAPGPT_PREPAID_ONLY_VERIFIED;
 assert.equal(await requestGroundedGapGPT(db,'tenant-1',entry),null);
 assert.equal(lookups,0);
 process.env.GAPGPT_PREPAID_ONLY_VERIFIED='true';
 for(const invalid of [{...row,enabled:false},{...row,last_test_status:'failed'},{...row,credential_ciphertext:'corrupt'}]){
  record=invalid;
  assert.equal(await requestGroundedGapGPT(db,'tenant-1',entry),null);
 }
 assert.equal(quota,0);
 assert.equal(await gapgptAvailable({from(){throw Error('missing settings');}}),false);
 record=row;allowed=false;
 assert.equal(await requestGroundedGapGPT(db,'tenant-1',entry),null);
 assert.equal(calls,0);
 allowed=true;
 assert.equal((await requestGroundedGapGPT(db,'tenant-1',entry)).text,output);
 output='خیابان دوم، پلاک ۶';
 assert.equal(await requestGroundedGapGPT(db,'tenant-1',entry),null);
 globalThis.fetch=async()=>{throw new DOMException('timeout','TimeoutError');};
 assert.equal(await requestGroundedGapGPT(db,'tenant-1',entry),null);
});

test('business knowledge learning stays based on recorded human evidence',()=>{
 const source=read('lib/crm/copilot-learning.mjs')+read('lib/crm/copilot-learning-store.mjs');
 assert.doesNotMatch(source,/gapgptChat|requestGroundedGapGPT|api\.openai\.com/);
});
