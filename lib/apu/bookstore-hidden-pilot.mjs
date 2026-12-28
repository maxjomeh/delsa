import {isbn} from './bookstore-preview.mjs';

const hasText = v => typeof v === 'string' && v.trim().length > 0;

// This runner accepts only a validated single-book create candidate. The caller
// supplies an authorized provider adapter and a durable atomic attempt ledger.
export async function runHiddenBookPilot({candidate, storeId, now, allowedCategoryIds, protectedCategoryIds, maxStockAgeMs=60*60*1000, adapter, ledger}) {
 const code=isbn(candidate?.isbn), payload=candidate?.payload, evidence=candidate?.stockEvidence;
 if(!hasText(storeId)||candidate?.storeId!==storeId||candidate.action!=='create-preview'
  ||!Array.isArray(allowedCategoryIds)||!Array.isArray(protectedCategoryIds)
  ||!allowedCategoryIds.includes(candidate.categoryId)||protectedCategoryIds.includes(candidate.categoryId)
  ||!code||isbn(payload?.isbn)!==code||!hasText(candidate.categoryId)||candidate.categoryId!==payload.categoryId
  ||!hasText(payload.title)||!hasText(payload.publisher)||!hasText(payload.image)
  ||candidate.destinationFieldsVerified!==true||candidate.retailPriceVerified!==true
  ||!Number.isSafeInteger(payload.priceToman)||payload.priceToman<=0
  ||!Number.isSafeInteger(now)||!Number.isSafeInteger(maxStockAgeMs)||maxStockAgeMs<0
  ||evidence?.verified!==true||isbn(evidence.isbn)!==code||!['qoqnoos','gostaresh'].includes(evidence.source)
  ||!Number.isSafeInteger(evidence.units)||evidence.units<=0||payload.stock!==evidence.units
  ||!Number.isSafeInteger(evidence.observedAt)||evidence.observedAt>now||now-evidence.observedAt>maxStockAgeMs){
  return {status:'blocked',reason:'insufficient-verified-evidence'};
 }
 const key=JSON.stringify([storeId,code]);
 const scope={storeId,isbn:code};
 const request={...scope,categoryId:payload.categoryId,title:payload.title,publisher:payload.publisher,
  image:payload.image,priceToman:payload.priceToman,stock:payload.stock,visibility:'hidden'};
 const find=()=>adapter.findByIsbn({ ...scope, includeHidden:true, includeOutOfStock:true });
 const completeList=snapshot=>snapshot?.complete===true&&Array.isArray(snapshot.products);
 const check=(p,id)=>hasText(id)&&p?.id===id&&p.storeId===storeId&&isbn(p.isbn)===code
  &&p.visibility==='hidden'&&p.priceToman===request.priceToman&&p.stock===request.stock
  &&p.categoryIds?.includes(request.categoryId);
 const recover=async previous=>{
  if(previous?.id&&previous.status==='verified')return {status:'verified',id:previous.id,replayed:true};
  const observed=await find();
  if(!completeList(observed)||observed.products.length!==1)return {status:'review',reason:'previous-attempt-not-resolved'};
  const match=observed.products[0];
  if(!check(match,match.id))return {status:'review',reason:'previous-attempt-not-resolved'};
  await ledger.verify(key,match.id);
  return {status:'verified',id:match.id,replayed:true};
 };
 const prior=await ledger.get(key);
 if(prior)return recover(prior);
 const before=await find();
 if(!completeList(before))return {status:'blocked',reason:'destination-coverage-incomplete'};
 if(before.products.length!==0)return {status:'review',reason:'existing-destination-product'};
 // claim() must atomically reserve this key and leave the attempt durable even if
 // the provider times out. A competing run must never enter createHidden().
 if(await ledger.claim(key)!==true)return {status:'review',reason:'attempt-already-claimed'};
 let result;
 try { result=await adapter.createHidden(request); }
 catch { return {status:'review',reason:'provider-result-unknown'}; }
 if(!hasText(result?.id))return {status:'review',reason:'provider-result-unknown'};
 const saved=await adapter.getById({storeId,id:result.id});
 if(!check(saved,result.id))return {status:'review',reason:'readback-mismatch'};
 await ledger.verify(key,result.id);
 return {status:'verified',id:result.id,replayed:false};
}
