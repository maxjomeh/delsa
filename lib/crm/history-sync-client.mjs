export const historyWorkPending=jobs=>jobs.some(job=>job.status==='queued'||job.status==='running');

export function historyStartAction(jobs) {
 if(jobs.some(job=>job.status==='error'))return 'retry';
 return historyWorkPending(jobs)?null:'start';
}

const terminalState=jobs=>jobs.some(job=>job.status==='error')?'failed':jobs.length&&jobs.every(job=>job.status==='complete')?'done':'unavailable';

export async function stepHistorySync(jobs, step, {limit=24,signal}={}){
 let current=jobs;
 for(let count=0;count<limit&&historyWorkPending(current)&&!signal?.aborted;count++){
  const result=await step();
  current=result.jobs;
  if(result.idle)return {jobs:current,state:historyWorkPending(current)?'leased':terminalState(current)};
 }
 return {jobs:current,state:signal?.aborted?'stopped':historyWorkPending(current)?'paused':terminalState(current)};
}
