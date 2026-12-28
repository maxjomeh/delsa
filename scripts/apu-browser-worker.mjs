import {chromium} from 'playwright-core';
import {createInterface} from 'node:readline/promises';
import {createDigifyBrowserPilot} from '../lib/apu/digify-browser-pilot.mjs';

const [command, accountId, credentialRevision, website] = process.argv.slice(2);
async function run(){
 const env=process.env;
 const fixture=command==='fixture-check' && env.NODE_ENV==='test';
 if (!fixture && !['enroll','check'].includes(command)) return false;
 if (env.APU_PILOT_ACCOUNT_ID!==accountId || env.APU_PILOT_REVISION!==credentialRevision ||
     env.APU_PILOT_WEBSITE!==website) return false;
 if (!fixture && (env.APU_BROWSER_FIXTURE_ORIGIN || new URL(website).protocol!=='https:')) return false;
 if(fixture && !env.APU_BROWSER_FIXTURE_ORIGIN)return false;
 const interactive=command==='enroll';
 const pilot=createDigifyBrowserPilot({chromium,interactive,profileRoot:env.APU_BROWSER_PROFILE_ROOT,
  profileKey:env.APU_BROWSER_PROFILE_KEY,executablePath:env.APU_CHROMIUM_PATH,
  ...(fixture?{fixtureOrigin:env.APU_BROWSER_FIXTURE_ORIGIN,fixtureStoreOrigin:env.APU_BROWSER_FIXTURE_STORE_ORIGIN}:{})});
 const identity={accountId,credentialRevision,expectedWebsite:website};
 if(interactive){
  if(!process.stdin.isTTY)return false;
  await pilot.withProfile(identity,async({openOfficialLogin})=>{
   await openOfficialLogin();
   const terminal=createInterface({input:process.stdin,output:process.stderr});
   try{await terminal.question('Complete sign-in in the official browser, then press Enter here. ');}
   finally{terminal.close();}
  });
 }
 const result=await pilot.verifyAfterRestart(identity);
 return result.status==='verified'&&result.stage==='reopened';
}
try{console.log(await run()?'verified':'unverified');}
catch{console.log('unverified');process.exitCode=1;}
