import {randomUUID} from 'node:crypto';
import {getDigifySessionStatus} from '../../../../lib/apu/digify-session-state.mjs';
import {NextResponse} from 'next/server';
import {createClient} from '../../../../lib/supabase/server';
import {createClient as createService} from '@supabase/supabase-js';
import {sealDigifyCredentials,validateDigifyCredentials} from '../../../../lib/apu/digify-credentials.mjs';

export const runtime='nodejs';
export const dynamic='force-dynamic';
const response=(body,status=200)=>NextResponse.json(body,{status,headers:{'Cache-Control':'no-store, private'}});
async function authorized(){
 const db=await createClient();
 const {data:{user}}=await db.auth.getUser();
 if(!user)return {failure:401};
 const {data:entitlement,error}=await db.rpc('has_active_apu');
 if(error||entitlement!==true)return {failure:403};
 const {data:setup,error:setupError}=await db.from('apu_customer_setup').select('platform').eq('user_id',user.id).maybeSingle();
 if(setupError||setup?.platform!=='digify')return {failure:409};
 const url=process.env.NEXT_PUBLIC_SUPABASE_URL, key=process.env.SUPABASE_SERVICE_ROLE_KEY;
 const encryption=process.env.PLATFORM_CREDENTIALS_ENCRYPTION_KEY;
 if(!url||!key||Buffer.from(encryption??'','base64').length!==32)return {failure:503};
 return {user,service:createService(url,key,{auth:{persistSession:false,autoRefreshToken:false}}),encryption};
}
export async function GET(){
 const {failure,user,service}=await authorized();
 if(failure)return response({available:false},failure);
 const {data,error}=await service.from('apu_digify_secrets').select('verified_artifact_present,session_verified_at,session_expires_at,revoked_at').eq('user_id',user.id).maybeSingle();
 return error?response({available:false},503):response({available:true,saved:!!data,session:getDigifySessionStatus(data)});
}
export async function POST(request){
 if(request.headers.get('origin')!==new URL(request.url).origin||!request.headers.get('content-type')?.startsWith('application/json'))return response({saved:false},403);
 const {failure,user,service,encryption}=await authorized();
 if(failure)return response({saved:false},failure);
 const len=Number(request.headers.get('content-length'));
 if(Number.isFinite(len)&&len>8192)return response({saved:false},413);
 let credentials;
 try {const body=await request.text();if(body.length>8192)return response({saved:false},413);credentials=validateDigifyCredentials(JSON.parse(body));}
 catch {return response({saved:false},400);}
 if(!credentials)return response({saved:false},400);
 const ciphertext=sealDigifyCredentials(credentials,user.id,encryption);
 const {error}=await service.from('apu_digify_secrets').upsert({user_id:user.id,ciphertext,credential_revision:randomUUID(),session_ciphertext:null,session_verified_at:null,session_expires_at:null,revoked_at:null,updated_at:new Date().toISOString()},{onConflict:'user_id'});
 return error?response({saved:false},503):response({saved:true,session:'unverified'});
}
