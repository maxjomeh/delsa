import {planBookstoreBatch} from './bookstore-batch.mjs';
import {compileCategoryPolicy} from './bookstore-category-policy.mjs';
import {isBookstoreSetup} from './bookstore-onboarding.mjs';
import {normalize,isbn} from './bookstore-preview.mjs';
import {qoqnoos,gostaresh} from './catalog-adapters.mjs';

export const storeId='datoverse-fixture';
const adapters={qoqnoos,gostaresh};
const sourceHosts={qoqnoos:'qoqnoosp.com',gostaresh:'gbook.ir'};
const protectedNames=['عرفان','معارف','دین','تاریخ','کتاب صوتی','ایونت'];
const excluded=new Set(protectedNames.map(normalize));
const identityFields=['title','publisher','author','translator','edition','volume','language','binding','pages'];

export function planFixture(data,now) {
  const {setup,products,mappings,categories,feeds}=data;
  if (!isBookstoreSetup(setup) || setup.platform!=='digify') throw new Error('unsupported-platform');
  if (setup.source_url) throw new Error('custom-source-review');
  const scoped=[setup,...products,...mappings,...categories,...setup.sources.map(name=>feeds[name])];
  if (scoped.some(row=>row?.storeId!==storeId)) throw new Error('invalid-scope');
  const policy=compileCategoryPolicy({mappings,destinationCategories:categories,protectedNames});
  const rules={protectedCategoryIds:policy.protectedIds,allowHiddenUpdates:true,
    destinationComplete:data.complete===true,allowedCategoryIds:categories.map(c=>c.id)};
  const entries=[];
  for (const name of setup.sources) {
    if (feeds[name].host!==sourceHosts[name]) throw new Error('invalid-source');
    for (const raw of feeds[name].rows) {
      if (raw.storeId!==storeId) throw new Error('invalid-scope');
      const row=adapters[name](raw);
      const decision=policy.decide(row);
      const blocked=[...row.categories,...(row.ancestors??[])].some(c=>excluded.has(normalize(c.name)));
      row.excluded=blocked || decision.decision==='exclude';
      row.destinationCategoryId=decision.categoryId;
      row.destinationFieldsVerified=row.destinationFieldsVerified===true &&
        ['title','publisher','author','edition','image','description'].every(key=>Boolean(normalize(row[key])));
      entries.push(row);
    }
  }
  if (new Set(products.map(product=>product.id)).size!==products.length ||
      products.some(product=>!product.id)) throw new Error('duplicate-product-id');
  const results=planBookstoreBatch({storeId,entries,products,rules,now});
  const decisions=results.map(result=>{
    const rows=entries.filter(row=>(isbn(row.isbn)?'isbn:'+isbn(row.isbn):row.source+':'+row.sourceId)===result.sourceKey);
    const row=rows[0];
    const review=reason=>({sourceKey:result.sourceKey,action:'review',reason});
    if (rows.some(r=>r.excluded)) return {sourceKey:result.sourceKey,action:'excluded',reason:'protected-category'};
    if (rows.some(r=>!r.destinationCategoryId)) return review('mapping-required');
    if (rows.length>1) return review('duplicate-or-conflicting-source');
    if (!['update-preview','unchanged','create-preview'].includes(result.action)) return result;
    if (row.isbn && !isbn(row.isbn)) return review('invalid-isbn');
    const target=products.find(p=>p.id===result.id);
    if (target && (['audio','event'].includes(target.kind) || target.categoryIds.some(id=>!rules.allowedCategoryIds.includes(id))))
      return {sourceKey:result.sourceKey,action:'excluded',reason:'protected-product'};
    if (target && identityFields.some(key=>normalize(row[key]) && normalize(target[key]) &&
        normalize(row[key])!==normalize(target[key]))) return review('edition-conflict');
    if (target && !row.verifiedStock && target.visibility==='hidden') return review('unknown-stock');
    const changes={...result.changes};
    if (result.action==='create-preview') Object.assign(changes,{price:row.price,stock:row.stock,visibility:'hidden'});
    if (row.destinationFieldsVerified && Number.isSafeInteger(row.observedAt) && row.observedAt<=now &&
        now-row.observedAt<=7200000) {
      for (const key of [...identityFields,'description','image']) {
        if (row[key] && row[key]!==target?.[key]) changes[key]=row[key];
      }
    }
    const action=result.action==='unchanged' && Object.keys(changes).length?'update-preview':result.action;
    return {...result,action,reason:target ? (isbn(row.isbn)&&isbn(target.isbn)?'isbn':'edition'):'complete-saleable',
      source:row.source,observedAt:row.observedAt,availability:row.availability, changes};
  });

  const updates=decisions.filter(row=>row.action==='update-preview');
  return decisions.map(row=>{
    if (row.action==='update-preview' && updates.some(other=>other!==row && other.id===row.id))
      return {sourceKey:row.sourceKey,action:'review',reason:'multiple-source-identities'};
    return row;
  });
}
