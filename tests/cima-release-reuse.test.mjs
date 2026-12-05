import test from 'node:test';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {mkdtempSync,readFileSync,rmSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';

const sha='a'.repeat(40);
function release(t, fixture, existing='dpl_example', promote=false){
 const dir=mkdtempSync(join(tmpdir(),'cima-release-'));
 t.after(()=>rmSync(dir,{recursive:true,force:true}));
 const tools={
  git:'echo "$GITHUB_SHA"',
  gh:'echo "$GITHUB_SHA"',
  curl:`#!/usr/bin/env node
const fs=require('node:fs');
const args=process.argv.slice(2);
const url=args.find(value=>value.startsWith('https://'));
fs.appendFileSync(process.env.QA_LOG,url+'\\n');
const fixture=JSON.parse(process.env.QA_FIXTURE);
const out=args.indexOf('-o');
if(url.includes('/v9/projects/')){
 console.log(JSON.stringify({id:'project',accountId:'team',name:'delsa',autoAssignCustomDomains:false}));
}else if(url.includes('/v13/deployments/')){
 console.log(JSON.stringify({id:'dpl_example',projectId:'project',name:'delsa',target:'production',readyState:'READY',url:'example.vercel.app',meta:{githubCommitSha:process.env.GITHUB_SHA,githubOrg:'maxjomeh',githubRepo:'delsa',githubCommitRef:fixture.ref||'main'},...fixture.deployment}));
}else if(url.endsWith('/aliases')){
 const second=fs.readFileSync(process.env.QA_LOG,'utf8').split('/v2/deployments/dpl_example/aliases').length>2;
 console.log(JSON.stringify({aliases:(second?fixture.lateAliases:fixture.aliases)||[]}));
}else if(url.endsWith('/api/cima-release-verification')){
 console.log(JSON.stringify({sha:process.env.GITHUB_SHA,autoModeOff:!fixture.autoOn}));
}else if(out!==-1){
 fs.writeFileSync(args[out+1],url.endsWith('robots.txt')?'User-Agent: *':url.endsWith('sitemap.xml')?'<urlset>':'<html>');
}else process.exit(91);
`
 };
 for(const [name,source] of Object.entries(tools)){
  writeFileSync(join(dir,name),source.startsWith('#!')?source:'#!/bin/sh\n'+source+'\n',{mode:0o700});
 }
 const log=join(dir,'calls');
 writeFileSync(log,'');
 const result=spawnSync('bash',['scripts/cima-production-release.sh'],{encoding:'utf8',timeout:10000,env:{
  PATH:dir+':'+process.env.PATH,GITHUB_REPOSITORY:'maxjomeh/delsa',GITHUB_REF:'refs/heads/stabilize/cima-phase-1',GITHUB_SHA:sha,
  GITHUB_STEP_SUMMARY:join(dir,'summary'),VERCEL_TOKEN:'synthetic',VERCEL_ORG_ID:'team',VERCEL_PROJECT_ID:'project',
  VERCEL_PROTECTION_BYPASS:'synthetic',CIMA_EXISTING_DEPLOYMENT_ID:existing,CIMA_PROMOTION_SHA:promote?sha:'disabled',
  QA_LOG:log,QA_FIXTURE:JSON.stringify(fixture)
 }});
 const calls=readFileSync(log,'utf8');
 assert.doesNotMatch(calls,/\/v13\/deployments\?|\/promote\//);
 return {result,calls};
}

test('reuses the exact production build and still runs staged smoke tests',t=>{
 const {result,calls}=release(t,{});
 assert.equal(result.status,0,result.stderr);
 for(const probe of ['cima-release-verification','sitemap.xml','robots.txt'])assert.ok(calls.includes(probe));
});

test('rejects invalid IDs, wrong hashes, preview builds, and unexpected aliases before smoke',t=>{
 for(const [fixture,id] of [[{},'https://invalid'], [{ref:'feature/other'}],[{deployment:{id:'dpl_other'}}], [{deployment:{target:'preview'}}],
  [{deployment:{meta:{githubCommitSha:'wrong'}}}],[{aliases:[{alias:'www.delsaai.ir'}]}]]){
  const {result,calls}=release(t,fixture,id);
  assert.ok(result.status>0,result.stderr);
  assert.doesNotMatch(calls,/example\.vercel\.app/);
 }
});

test('blocks promotion if smoke finds auto replies enabled or an alias changed',t=>{
 for(const fixture of [{autoOn:true},{lateAliases:[{alias:'www.delsaai.ir'}]}]){
  const {result,calls}=release(t,fixture,undefined,true);
  assert.ok(result.status>0,result.stderr);
  assert.match(calls,/cima-release-verification/);
 }
});


test('accepts only the two verified internal branch aliases',t=>{
 for(const [ref, alias] of [
  ['main','delsa-git-main-maxjomehs-projects.vercel.app'],
  ['stabilize/cima-phase-1','delsa-git-stabilize-cima-phase-1-maxjomehs-projects.vercel.app']
 ]){
  const valid=release(t,{ref,aliases:[{alias,redirect:null}]});
  assert.equal(valid.result.status,0,valid.result.stderr);
  for(const unexpected of [{alias:'delsaai.ir'}, {alias:'delsa.vercel.app'}, {alias,redirect:'https://www.delsaai.ir'}]){
   const blocked=release(t,{ref,aliases:[{alias},unexpected]});
   assert.ok(blocked.result.status>0,blocked.result.stderr);
   assert.doesNotMatch(blocked.calls,/example\.vercel\.app/);
  }
 }
});

test('protected release is reuse-only and stabilization pushes are excluded from Vercel Git builds',t=>{
 const {result,calls}=release(t,{},'');
 assert.equal(result.status,1,result.stderr);
 assert.match(result.stderr,/requires CIMA_EXISTING_DEPLOYMENT_ID/);
 assert.equal(calls,'');
 const workflow=readFileSync('.github/workflows/cima-production-release.yml','utf8');
 assert.match(workflow,/environment: cima-production/);
 assert.match(workflow,/CIMA_RELEASE_MODE: reuse-only/);
 const config=JSON.parse(readFileSync('vercel.json','utf8'));
 assert.equal(config.git.deploymentEnabled['stabilize/cima-phase-1'],false);
 assert.equal(config.git.deploymentEnabled.main,undefined);
 assert.equal(config.git.deploymentEnabled['design/glisse-landing'],undefined);
});
