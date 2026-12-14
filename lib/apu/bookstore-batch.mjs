import {isbn,previewBook} from './bookstore-preview.mjs';

const actionNeedsSource = new Set(['create-preview','update-preview']);
const knownSources = new Set(['qoqnoos','gostaresh']);
const safeId = x => typeof x === 'string' && x.trim().length > 0;
function mismatch(a,b) {
 return a.destinationCategoryId!==b.destinationCategoryId
   || (a.verifiedPrice&&b.verifiedPrice&&a.price!==b.price)
   || (a.verifiedStock&&b.verifiedStock&&a.stock!==b.stock)
   || a.excluded!==b.excluded;
}
const entryKey = row => isbn(row.isbn) ? 'isbn:'+isbn(row.isbn) : row.source+':'+row.sourceId;
const rowFresh = (row,now,maxAgeMs) => Number.isSafeInteger(row.observedAt)&&row.observedAt<=now&&now-row.observedAt<=maxAgeMs;
export function planBookstoreBatch({storeId, entries, products, rules, now, maxAgeMs=2*60*60*1000}){
 if(!safeId(storeId)||!Number.isSafeInteger(now)||!Number.isSafeInteger(maxAgeMs)||maxAgeMs<0)throw new Error('Invalid batch scope');
 if(products.some(p=>p.storeId!==storeId)||entries.some(e=>!knownSources.has(e.source)||!safeId(e.sourceId)))throw new Error('Invalid tenant or source');
 const groups=new Map();
 const claims=new Map();
 const planned=[];
 for(const row of entries){
  const key=entryKey(row);
  if(!groups.has(key))groups.set(key,[]);
  groups.get(key).push(row);
 }
 for(const [sourceKey,rows] of groups){
  const current=rows.filter(r=>rowFresh(r,now,maxAgeMs));
  const source=current[0]??rows[0];
  const chosen=rules.approvedMatches?.[sourceKey];
  let result=previewBook({source,products,allowedCategoryIds:rules.allowedCategoryIds,protectedCategoryIds:rules.protectedCategoryIds,approvedId:chosen,allowHiddenUpdates:rules.allowHiddenUpdates===true,destinationComplete:rules.destinationComplete===true,sourceConflict:current.slice(1).some(s=>mismatch(source,s))});
  if(actionNeedsSource.has(result.action)&&(!current.length||current.length!==rows.length))result={action:'review',reason:'stale-source',id:result.id};
  if(result.action==='create-preview'&&current.length!==rows.length)result={action:'review',reason:'stale-source'};
  const d={...result,storeId,sourceKey};
  if(d.action==='update-preview'){
   const seen=claims.get(d.id);
   if(seen){for(const prior of seen){prior.action='review';prior.reason='multiple-source-identities';delete prior.changes;}d.action='review';d.reason='multiple-source-identities';delete d.changes;seen.push(d);}
   else claims.set(d.id,[d]);
  }
  planned.push(d);
 }
 return planned;
}
