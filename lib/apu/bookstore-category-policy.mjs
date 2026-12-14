import {normalize} from './bookstore-preview.mjs';

const part = v => typeof v==='string'||typeof v==='number' ? String(v).trim() : '';
const sourceKey=(source,token)=>{
 const id=part(token?.id);
 if(id)return source+'#'+id;
 const name=normalize(token?.name);
 return name?source+':'+name:null;
};
export function compileCategoryPolicy({mappings,destinationCategories,protectedIds=[],protectedNames=[]}) {
 const actual=new Map(destinationCategories.map(c=>[part(c.id),c]));
 const protectedSet=new Set(protectedIds.map(part).filter(Boolean));
 const protectedLabels=new Set(protectedNames.map(normalize).filter(Boolean));
 for(const c of destinationCategories)if(protectedLabels.has(normalize(c.name))||protectedLabels.has(normalize(c.parentName)))protectedSet.add(part(c.id));
 let changed=true;
 while(changed){
  changed=false;
  for(const c of destinationCategories)if(protectedSet.has(part(c.parentId))&&!protectedSet.has(part(c.id))){protectedSet.add(part(c.id));changed=true;}
 }
 const table=new Map();
 for(const e of mappings){
  const key=sourceKey(e.source,{id:e.sourceCategoryId,name:e.sourceCategoryName});
  if(!key)continue;
  const id=part(e.destinationCategoryId);
  const rule=e.state==='exclude'||protectedSet.has(id) ? {decision:'exclude'}
   :e.state==='allow'&&id&&actual.has(id) ? {decision:'allow',categoryId:id}
   : {decision:'review',reason:'unconfirmed-category'};
  if(!table.has(key))table.set(key,rule);
  else {
   const before=table.get(key);
   if(before.decision==='exclude'||rule.decision==='exclude')table.set(key,{decision:'exclude'});
   else if(before.decision!==rule.decision||before.categoryId!==rule.categoryId)table.set(key,{decision:'review',reason:'conflicting-mappings'});
  }
 }
 function lookup(source,t){
  const authoritative=sourceKey(source,t);
  if(authoritative&&table.has(authoritative))return table.get(authoritative);
  if(!part(t?.id)){
   const byName=sourceKey(source,{name:t?.name});if(byName)return table.get(byName);
  }
 }
 return {
  protectedIds:[...protectedSet],
  decide({source,categories,ancestors=[]}){
   if([...categories,...ancestors].some(t=>lookup(source,t)?.decision==='exclude'||table.get(sourceKey(source,{name:t?.name}))?.decision==='exclude'))return {decision:'exclude'};
   const rules=categories.map(t=>lookup(source,t)).filter(Boolean);
   if(rules.some(r=>r.decision==='review'))return {decision:'review',reason:'unconfirmed-category'};
   const ids=[...new Set(rules.filter(r=>r.decision==='allow').map(r=>r.categoryId))];
   return ids.length===1?{decision:'allow',categoryId:ids[0]}:{decision:'review',reason:ids.length?'multiple-target-categories':'missing-mapping'};
  }
 };
}
