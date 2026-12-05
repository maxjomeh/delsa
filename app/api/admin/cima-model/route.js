import {NextResponse} from 'next/server';
import {createClient} from '../../../../lib/supabase/server';
import {serverDatabase,seal,unseal} from '../../../../lib/crm/instagram.js';
import {GAPGPT_BASE_URL,GAPGPT_DEFAULT_MODEL,GAPGPT_MODELS,gapgptFailure,gapgptPrepaidVerified,verifyGapGPT} from '../../../../lib/crm/cima-gapgpt.mjs';
export const runtime='nodejs';
export const dynamic='force-dynamic';
export const maxDuration=20;
const response=(data,status=200)=>NextResponse.json(data,{status,headers:{'Cache-Control':'private, no-store'}});
async function admin(){
 const session=await createClient();
 const {data:{user},error}=await session.auth.getUser();
 if(error||!user)return {error:response({error:'unauthenticated'},401)};
 const {data:profile,error:pError}=await session.from('profiles').select('role').eq('id',user.id).maybeSingle();
 if(pError||profile?.role!=='admin')return {error:response({error:'admin_access_required'},403)};
 return {user,db:serverDatabase()};
}
const metadata=record=>record?({
 provider:'gapgpt',configured:true,enabled:record.enabled===true,
 model:record.model,lastTestStatus:record.last_test_status,
 lastTestedAt:record.last_tested_at,updatedAt:record.updated_at,
 revision:record.revision,maskedKey:'••••••••'
}):({provider:'gapgpt',configured:false,enabled:false,model:GAPGPT_DEFAULT_MODEL,
 lastTestStatus:'untested',maskedKey:null,revision:0});
const publicFields='provider,model,enabled,last_test_status,last_tested_at,updated_at,revision';
async function read(db,{includeCredential=false}={}){
 const {data,error}=await db.from('sima_ai_provider_settings')
  .select(includeCredential?publicFields+',credential_ciphertext':publicFields)
  .eq('provider','gapgpt').maybeSingle();
 if(error)throw Error('SETTINGS_UNAVAILABLE');
 return data;
}
async function audit(db,actor,action,revision){
 // A failed audit insert is surfaced, not logged with sensitive data.
 const {error}=await db.from('sima_ai_provider_audit').insert({provider:'gapgpt',actor_id:actor,action,revision});
 if(error)throw Error('AUDIT_FAILED');
}
const testFailureMessage={
 credentials:'کلید ثبت‌شده قابل استفاده نیست. مجوز و اعتبار کلید را در حساب GapGPT بررسی کنید.',
 billing:'GapGPT درخواست را به دلیل صورتحساب رد کرد. موجودی و سقف هزینه را در همان حساب بررسی کنید.',
 rate_limit:'GapGPT درخواست را به دلیل محدودیت نرخ یا سهمیه رد کرد.',
 model:'مدل انتخاب‌شده برای این حساب در دسترس نیست.',
 timeout:'GapGPT در زمان تعیین‌شده پاسخ نداد.',
 truncated_response:'پاسخ GapGPT پیش از تکمیل قطع شد. مدل ثبت‌شده و سازگاری آن با سقف خروجی را بررسی کنید.',
 invalid_response:'پاسخ آزمایشی با قالب مورد انتظار سازگار نبود.',
 unavailable:'درخواست آزمایشی به GapGPT انجام نشد. وضعیت سرویس را بررسی کنید.'
};
export async function GET(){
 const ctx=await admin();if(ctx.error)return ctx.error;
 try{return response({settings:metadata(await read(ctx.db)),baseUrl:GAPGPT_BASE_URL,models:GAPGPT_MODELS,prepaidVerified:gapgptPrepaidVerified(),creditAvailability:'unknown'});}
 catch{return response({error:'provider_settings_unavailable'},503);}
}
export async function POST(request){
 const ctx=await admin();if(ctx.error)return ctx.error;
 if(request.headers.get('origin')!==new URL(request.url).origin)return response({error:'invalid_origin'},403);
 let body;try{body=await request.json();}catch{return response({error:'invalid_request'},400);}
 if(!['save','test','enable','disable'].includes(body?.action))return response({error:'invalid_action'},400);
 try{
  const db=ctx.db;
  const prepaidVerified=gapgptPrepaidVerified();
  if(['test','enable'].includes(body.action)&&!prepaidVerified)return response({error:'prepaid_guard_required',
   message:'اجرای مدل متوقف است. ابتدا اعتبار موجود و توقف قطعی هزینه را در حساب GapGPT بررسی کنید.'},409);
  if(body.action==='test'&&body.confirmExistingCredit!==true)return response({error:'credit_confirmation_required'},400);
  const existing=await read(db,{includeCredential:body.action==='test'});
  if(body.action==='save'){
   const token=typeof body.apiKey==='string'?body.apiKey.trim():'';
   if(token.length<20||token.length>1000||/[\r\n\u0000-\u001f]/.test(token))return response({error:'invalid_key'},400);
   const model=body.model||GAPGPT_DEFAULT_MODEL;
   if(!GAPGPT_MODELS.includes(model))return response({error:'invalid_model'},400);
   const cipher=seal(token.trim());
   let record,error;
   if(existing){
    ({data:record,error}=await db.from('sima_ai_provider_settings').update({
     credential_ciphertext:cipher,model,enabled:false,last_test_status:'untested',
     last_tested_at:null,updated_by:ctx.user.id,updated_at:new Date().toISOString(),revision:existing.revision+1
    }).eq('provider','gapgpt').eq('revision',existing.revision)
      .select('provider,model,enabled,last_test_status,last_tested_at,updated_at,revision').maybeSingle());
   }else{
    ({data:record,error}=await db.from('sima_ai_provider_settings').insert({
     provider:'gapgpt',credential_ciphertext:cipher,model,enabled:false,
     updated_by:ctx.user.id,last_test_status:'untested'
    }).select('provider,model,enabled,last_test_status,last_tested_at,updated_at,revision').maybeSingle());
   }
   if(error||!record)return response({error:'settings_concurrent_change'},409);
   await audit(db,ctx.user.id,existing?'rotate':'create',record.revision);
   return response({settings:metadata(record),message:'کلید رمزگذاری و ثبت شد. ابتدا اتصال را آزمایش، سپس فعال کنید.'});
  }
  if(!existing)return response({error:'key_not_configured'},409);
  if(body.action==='test'){
   let failure=null;
   let key;
   try{key=unseal(existing.credential_ciphertext);}catch{failure='credentials';}
   if(!failure){
    const quota=await db.rpc('sima_claim_model_quota',{p_tenant:ctx.user.id});
    if(quota.error)return response({error:'test_quota_unavailable',message:'سقف درخواست آزمایشی قابل بررسی نیست.'},503);
    if(quota.data!==true)return response({error:'test_quota_reached',message:'سقف درخواست آزمایشی امروز تکمیل شده است.'},429);
    try{await verifyGapGPT(key,existing.model);}catch(e){failure=gapgptFailure(e);}
   }
   const passed=failure===null;
   const {data:updated,error}=await db.from('sima_ai_provider_settings').update({
    last_test_status:passed?'passed':'failed',last_tested_at:new Date().toISOString(),
    enabled:passed?existing.enabled:false,updated_at:new Date().toISOString(),revision:existing.revision+1
   }).eq('provider','gapgpt').eq('revision',existing.revision)
     .select('provider,model,enabled,last_test_status,last_tested_at,updated_at,revision').maybeSingle();
   if(error||!updated)return response({error:'settings_changed_during_test'},409);
   if(failure)console.warn('CIMA GapGPT verification failed',{failure,model:updated.model,revision:updated.revision});
   await audit(db,ctx.user.id,passed?'test_pass':'test_fail',updated.revision);
   return response({settings:metadata(updated),tested:passed,failure,message:passed?'مدل به درخواست آزمایشی پاسخ داد. موجودی اعتبار از این آزمایش مشخص نمی‌شود.':testFailureMessage[failure]},passed?200:422);
  }
  if(body.action==='enable'&&existing.last_test_status!=='passed')return response({error:'test_required_first'},409);
  const enabled=body.action==='enable';
  const {data:updated,error}=await db.from('sima_ai_provider_settings').update({
    enabled,updated_by:ctx.user.id,updated_at:new Date().toISOString(),revision:existing.revision+1
   }).eq('provider','gapgpt').eq('revision',existing.revision)
    .select('provider,model,enabled,last_test_status,last_tested_at,updated_at,revision').maybeSingle();
  if(error||!updated)return response({error:'settings_concurrent_change'},409);
  await audit(db,ctx.user.id,enabled?'enable':'disable',updated.revision);
  return response({settings:metadata(updated),message:enabled?'GapGPT برای پیش‌نویس‌های تحت نظارت سیما فعال شد.':'GapGPT غیرفعال شد؛ هیچ درخواست مدلی ارسال نمی‌شود.'});
 }catch{return response({error:'provider_settings_failed'},503);}
}
