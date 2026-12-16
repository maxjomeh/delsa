import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {resolve} from 'node:path';
const execute=promisify(execFile);

export async function verifyPilot(identity){
 const env=process.env;
 if(env.APU_PILOT_ACCOUNT_ID!==identity.accountId || env.APU_PILOT_REVISION!==identity.credentialRevision ||
    env.APU_PILOT_WEBSITE!==identity.expectedWebsite)return 'unverified';
 const fixture=env.NODE_ENV==='test' && !!env.APU_BROWSER_FIXTURE_ORIGIN;
 const workerEnv={};
 for(const key of ['PATH','HOME','DISPLAY','TMPDIR','LD_LIBRARY_PATH','NODE_ENV','APU_PILOT_ACCOUNT_ID',
  'APU_PILOT_REVISION','APU_PILOT_WEBSITE','APU_BROWSER_PROFILE_ROOT','APU_BROWSER_PROFILE_KEY',
  'APU_CHROMIUM_PATH','APU_BROWSER_FIXTURE_ORIGIN','APU_BROWSER_FIXTURE_STORE_ORIGIN']){
  if(env[key]!==undefined)workerEnv[key]=env[key];
 }
 try{
  const {stdout}=await execute(process.execPath,[resolve('scripts/apu-browser-worker.mjs'),
   fixture?'fixture-check':'check',identity.accountId,identity.credentialRevision,identity.expectedWebsite],
   {env:workerEnv,timeout:90000,maxBuffer:4096});
  return stdout.trim()==='verified'?'connected':'unverified';
 }catch{return 'unverified';}
}
