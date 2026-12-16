import {verifyPilot} from '../../../../lib/apu/official-browser-connection.mjs';
import {randomUUID} from 'node:crypto';
import {checkLocalBrowser} from '../../../../lib/apu/local-browser-connection.mjs';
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
 if(process.env.APU_PILOT_ACCOUNT_ID&&process.env.APU_PILOT_ACCOUNT_ID!==user.id)return {failure:403};
 const {data:entitlement,error}=await db.rpc('has_active_apu');
 if(error||entitlement!==true)return {failure:403};
 const {data:setup,error:setupError}=await db.from('apu_customer_setup').select('platform').eq('user_id',user.id).maybeSingle();
 if(setupError||setup?.platform!=='digify')return {failure:409};
 const url=process.env.NEXT_PUBLIC_SUPABASE_URL, key=process.env.SUPABASE_SERVICE_ROLE_KEY;
 const encryption=process.env.PLATFORM_CREDENTIALS_ENCRYPTION_KEY;
 if(!url||!key||(!process.env.APU_PILOT_ACCOUNT_ID&&Buffer.from(encryption??'','base64').length!==32))return {failure:503};
 return {user,service:createService(url,key,{auth:{persistSession:false,autoRefreshToken:false}}),encryption};
}
async function sessionFor(user, service, credentials, revision){
 const readIdentity=async()=>{
  const [secret,store]=await Promise.all([
   service.from('apu_digify_secrets').select('credential_revision,revoked_at').eq('user_id',user.id).maybeSingle(),
   service.from('customer_stores').select('website').eq('customer_id',user.id).maybeSingle(),
  ]);
  if(secret.error||store.error)throw new Error('Connection identity unavailable');
  const pilot=process.env.APU_PILOT_ACCOUNT_ID===user.id;
  if(!secret.data&&!pilot)return null;
  return {accountId:user.id,credentialRevision:secret.data?.credential_revision??process.env.APU_PILOT_REVISION,
   expectedWebsite:store.data?.website,revoked:!!secret.data?.revoked_at};
 };
 const identity=await readIdentity();
 if(!identity)return 'not-connected';
 if(identity.revoked)return 'reconnect-required';
 if(!identity.expectedWebsite||(revision&&revision!==identity.credentialRevision))return 'unverified';
 const session=process.env.APU_PILOT_ACCOUNT_ID
  ? await verifyPilot(identity) : await checkLocalBrowser(identity,credentials);
 if(session==='connected'){
  const final=await authorized();
  if(final.user?.id!==user.id||JSON.stringify(await readIdentity())!==JSON.stringify(identity))return 'unverified';
 }
 return session;
}
export async function GET(){
 const {failure,user,service}=await authorized();
 if(failure)return response({available:false},failure);
 try {
  const session=await sessionFor(user,service);
  return response({pilot:!!process.env.APU_PILOT_ACCOUNT_ID,available:true,saved:session!=='not-connected',session});
 }catch{return response({available:false},503);}
}
export async function POST(request){
 if(request.headers.get('origin')!==new URL(request.url).origin||!request.headers.get('content-type')?.startsWith('application/json'))return response({saved:false},403);
 const {failure,user,service,encryption}=await authorized();
 if(failure)return response({saved:false},failure);
 if(process.env.APU_PILOT_ACCOUNT_ID){
  if(await request.text()!=='{"action":"verify"}')return response({session:'unverified'},400);
  const session=await sessionFor(user,service).catch(()=> 'unverified');
  return response({session});
 }
 const len=Number(request.headers.get('content-length'));
 if(Number.isFinite(len)&&len>8192)return response({saved:false},413);
 let credentials;
 try {const body=await request.text();if(body.length>8192)return response({saved:false},413);credentials=validateDigifyCredentials(JSON.parse(body));}
 catch {return response({saved:false},400);}
 if(!credentials)return response({saved:false},400);
 const ciphertext=sealDigifyCredentials(credentials,user.id,encryption);
 const revision=randomUUID();
 const {error}=await service.from('apu_digify_secrets').upsert({user_id:user.id,ciphertext,credential_revision:revision,session_ciphertext:null,session_verified_at:null,session_expires_at:null,revoked_at:null,updated_at:new Date().toISOString()},{onConflict:'user_id'});
 if(error)return response({saved:false},503);
 const session=await sessionFor(user,service,credentials,revision).catch(()=> 'unverified');
 return response({saved:true,session});
}
