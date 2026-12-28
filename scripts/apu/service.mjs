import {createServer} from 'node:http';
import {timingSafeEqual} from 'node:crypto';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {fileURLToPath} from 'node:url';
import {resolve} from 'node:path';
import {sample} from './fixture.mjs';
import {planFixture,storeId} from '../../lib/apu/datoverse-plan.mjs';

const checkScript=fileURLToPath(new URL('../../tests/browser/apu-private-entry.mjs',import.meta.url));
async function checkBrowser(signal) {
  const {stdout}=await promisify(execFile)(process.execPath,[checkScript],{
    signal,timeout:40000,maxBuffer:4096,
    env:{HOME:process.env.HOME,PATH:process.env.PATH,APU_CHROMIUM_PATH:process.env.APU_CHROMIUM_PATH}
  });
  return stdout.startsWith('PASS:')?'verified':'unavailable';
}

export function createFixtureService({secret,check=checkBrowser,timeout=45000,clock=Date.now,load=sample}) {
  if (typeof secret!=='string'||secret.length<32) throw new Error('Missing fixture authorization');
  const expected=Buffer.from('Bearer '+secret);
  const completed=new Map();
  let busy=false;
  const server=createServer(async(req,res)=>{
    function send(code,body){
      res.writeHead(code,{'Content-Type':'application/json','Cache-Control':'no-store'});
      res.end(JSON.stringify(body));
    }
    const supplied=Buffer.from(req.headers.authorization??'');
    if(supplied.length!==expected.length||!timingSafeEqual(supplied,expected))return send(401,{status:'unauthorized'});
    if(req.method!=='POST'||req.url!=='/v1/fixture/plan'||req.headers['transfer-encoding']||
       Number(req.headers['content-length']??0)!==0)return send(400,{status:'invalid-request'});
    const id=req.headers['idempotency-key'];
    if(!/^[a-zA-Z0-9_-]{1,80}$/.test(id??''))return send(400,{status:'missing-run-id'});
    const now=clock();
    let data;
    try { data=load(now); }
    catch { return send(503,{status:'plan-unavailable'}); }
    if(data?.setup?.storeId!==storeId||data.setup.platform!=='digify')return send(403,{status:'unsupported-scope'});
    if(data.revoked||!(data.expiresAt>now))return send(409,{status:'reconnect-required'});
    if(busy)return send(409,{status:'busy'});
    for(const [key,until] of completed)if(until<=now)completed.delete(key);
    if(completed.has(id))return send(409,{status:'duplicate'});
    busy=true;
    const controller=new AbortController();
    let timer;
    try {
      const work=Promise.resolve().then(()=>check(controller.signal));
      const limit=new Promise(resolve=>{
        timer=setTimeout(()=>{resolve('timeout');controller.abort();},timeout);
      });
      const status=await Promise.race([work,limit]);
      if(status==='timeout'){
        send(504,{status:'timeout'});
        await work.catch(()=>{});
        return;
      }
      if(status!=='verified'||data.revoked||data.expiresAt<=clock())return send(409,{status:'reconnect-required'});
      const latest=load(clock());
      if (latest.revoked || !(latest.expiresAt>clock()) ||
          JSON.stringify(latest.setup)!==JSON.stringify(data.setup))
        return send(409,{status:'reconnect-required'});
      const decisions=planFixture(latest,clock());
      completed.set(id,clock()+3600000);
      send(200,{runId:id,storeId,mode:'dry-run',status:'review',writes:0,decisions});
    }catch{
      if(!res.headersSent)send(503,{status:'plan-unavailable'});
    }finally{
      clearTimeout(timer);
      busy=false;
    }
  });
  server.requestTimeout=10000;
  return server;
}

if(process.argv[1] && resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  createFixtureService({secret:process.env.APU_FIXTURE_AUTH}).listen(18761,'127.0.0.1');
}
