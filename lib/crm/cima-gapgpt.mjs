// Fixed server-side origin. Never accept an admin-provided endpoint.
import {unseal} from './instagram.js';

export const GAPGPT_BASE_URL='https://api.gapgpt.app/v1';
export const GAPGPT_DEFAULT_MODEL='gpt-4o-mini';
export const GAPGPT_MODELS=Object.freeze([GAPGPT_DEFAULT_MODEL]);

// An application quota cannot enforce provider billing. Leave this off until
// prepaid credit and a provider-side hard stop have been confirmed.
export const gapgptPrepaidVerified=(env=process.env)=>env.GAPGPT_PREPAID_ONLY_VERIFIED==='true';
const ready=row=>row?.enabled===true&&row.last_test_status==='passed'&&GAPGPT_MODELS.includes(row.model);

export async function gapgptAvailable(db){
 if(!gapgptPrepaidVerified())return false;
 try{
  const {data,error}=await db.from('sima_ai_provider_settings').select('model,enabled,last_test_status')
   .eq('provider','gapgpt').maybeSingle();
  return !error&&ready(data);
 }catch{return false;}
}

export async function loadGapGPT(db){
 if(!gapgptPrepaidVerified())return null;
 const {data,error}=await db.from('sima_ai_provider_settings')
  .select('credential_ciphertext,model,enabled,last_test_status,revision').eq('provider','gapgpt').maybeSingle();
 if(error)throw new Error('GAPGPT_SETTINGS_UNAVAILABLE');
 if(!ready(data))return null;
 const apiKey=unseal(data.credential_ciphertext);
 if(typeof apiKey!=='string'||!apiKey.trim())throw new Error('GAPGPT_KEY_MISSING');
 return {apiKey,model:data.model,revision:data.revision};
}

export function gapgptFailure(error){
 if(['TimeoutError','AbortError'].includes(error?.name))return 'timeout';
 if(error?.status===401||error?.status===403||error?.message==='GAPGPT_KEY_MISSING')return 'credentials';
 if(error?.status===402)return 'billing';
 if(error?.status===429)return 'rate_limit';
 if(error?.message==='GAPGPT_MODEL_UNSUPPORTED'||error?.status===404)return 'model';
 if(error?.message==='GAPGPT_RESPONSE_TRUNCATED')return 'truncated_response';
 if(error?.message==='GAPGPT_RESPONSE_INVALID')return 'invalid_response';
 return 'unavailable';
}

export async function gapgptChat({apiKey,model=GAPGPT_DEFAULT_MODEL,messages,maxTokens=350,timeoutMs=12000}){
 if(!GAPGPT_MODELS.includes(model))throw new Error('GAPGPT_MODEL_UNSUPPORTED');
 if(typeof apiKey!=='string'||!apiKey.trim())throw new Error('GAPGPT_KEY_MISSING');
 const response=await fetch(GAPGPT_BASE_URL+'/chat/completions',{
  method:'POST',headers:{Authorization:'Bearer '+apiKey,'Content-Type':'application/json',Accept:'application/json'},
  body:JSON.stringify({model,messages,max_tokens:Math.min(450,Math.max(5,maxTokens)),temperature:0.1,stream:false}),
  cache:'no-store',redirect:'error',signal:AbortSignal.timeout(timeoutMs)
 });
 if(!response.ok){const e=new Error('GAPGPT_UPSTREAM_REJECTED');e.status=response.status;throw e;}
 const payload=await response.json().catch(()=>null);
 const choice=payload?.choices?.[0],answer=choice?.message?.content;
 if(choice?.finish_reason==='length')throw new Error('GAPGPT_RESPONSE_TRUNCATED');
 if((choice?.finish_reason&&choice.finish_reason!=='stop')||typeof answer!=='string'||!answer.trim()||answer.length>2400)
  throw new Error('GAPGPT_RESPONSE_INVALID');
 return {text:answer.trim(),model};
}

export async function verifyGapGPT(apiKey,model=GAPGPT_DEFAULT_MODEL){
 const result=await gapgptChat({apiKey,model,messages:[
  {role:'system',content:'Reply with only OK.'},{role:'user',content:'OK'}
 ],maxTokens:5,timeoutMs:10000});
 if(!/^OK[.!]?$/i.test(result.text))throw new Error('GAPGPT_RESPONSE_INVALID');
}
