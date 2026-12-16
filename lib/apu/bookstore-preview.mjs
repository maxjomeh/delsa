// Read-only planner. It never writes products or changes visibility.
const digit = c => String('۰۱۲۳۴۵۶۷۸۹'.includes(c) ? '۰۱۲۳۴۵۶۷۸۹'.indexOf(c) : '٠١٢٣٤٥٦٧٨٩'.indexOf(c));
export const normalize = s => String(s ?? '').normalize('NFKC').replace(/[۰-۹٠-٩]/g,digit).replace(/ي/g,'ی').replace(/ك/g,'ک').replace(/[\u064b-\u065f\u0670]/g,'').toLowerCase().replace(/[^\p{L}\p{N}]/gu,'');
export function isbn(s) {
 let d=String(s??'').replace(/[۰-۹٠-٩]/g,digit).replace(/[\s-]/g,'').toUpperCase();
 if (/^\d{9}[\dX]$/.test(d)) {
  if ([...d].reduce((a,x,i)=>a+(x==='X'?10:Number(x))*(10-i),0)%11) return null;
  d='978'+d.slice(0,9);
  d+=String((10-[...d].reduce((a,x,i)=>a+Number(x)*(i%2?3:1),0)%10)%10);
 }
 return /^97[89]\d{10}$/.test(d)&&[...d].reduce((a,x,i)=>a+Number(x)*(i%2?3:1),0)%10===0?d:null;
}
const qualifiers=['author','translator','language','binding','volume','pages','edition'];
const amount = n => Number.isSafeInteger(n)&&n>=0;
function compareEdition(source,target) {
 const a=isbn(source.isbn), b=isbn(target.isbn);
 if(a&&b&&a!==b)return false;
 return ['title','publisher',...qualifiers].every(k=>!normalize(source[k])||!normalize(target[k])||normalize(source[k])===normalize(target[k]));
}
function sameEdition(a,b) {
 if(!normalize(a.title)||normalize(a.title)!==normalize(b.title)||!normalize(a.publisher)||normalize(a.publisher)!==normalize(b.publisher))return false;
 const equal=k=>normalize(a[k])&&normalize(a[k])===normalize(b[k]);
 return compareEdition(a,b)&&(equal('author')||equal('translator'))&&['binding','language','volume','edition'].every(k=>Boolean(normalize(a[k]))===Boolean(normalize(b[k])));
}
function similarity(a,b) {
 const s=normalize(a.title), t=normalize(b.title);
 return Boolean(s&&t&&(s===t||(Math.min(s.length,t.length)>=5&&(s.includes(t)||t.includes(s)))));
}
export function previewBook({source, products, allowedCategoryIds, protectedCategoryIds, approvedId, destinationComplete=false, sourceConflict=false, allowHiddenUpdates=false}) {
 const allowed=new Set(allowedCategoryIds), blocked=new Set(protectedCategoryIds), cat=source.destinationCategoryId;
 if(source.excluded||!allowed.has(cat)||blocked.has(cat))return {action:'excluded',reason:'category'};
 const is=isbn(source.isbn);
 const exact=is?products.filter(p=>isbn(p.isbn)===is):[];
 const similar=products.filter(p=>similarity(source,p));
 const alternatives=similar.filter(p=>sameEdition(source,p));
 const chosen=approvedId?products.filter(p=>p.id===approvedId):(exact.length?exact:alternatives);
 if(chosen.length>1)return {action:'review',reason:'ambiguous',candidateIds:chosen.map(p=>p.id)};
 if(approvedId&&chosen.length&&is&&isbn(chosen[0].isbn)&&is!==isbn(chosen[0].isbn))return {action:'review',reason:'approved-isbn-conflict'};
 if(approvedId&&!chosen.length)return {action:'review',reason:'approved-record-missing'};
 const target=chosen[0];
 if(target?.categoryIds?.some(c=>blocked.has(c)))return {action:'excluded',reason:'protected-product'};
 if(target?.visibility==='hidden'&&!allowHiddenUpdates)return {action:'hold',reason:'hidden-policy-pending',id:target.id};
 if(sourceConflict)return {action:'review',reason:'source-conflict'};
 if(target){
  if(!['visible',...(allowHiddenUpdates?['hidden']:[])].includes(target.visibility)||!target.categoryIds?.some(c=>allowed.has(c)))return {action:'review',reason:'target-metadata',id:target.id};
  if(target.hasVariants)return {action:'review',reason:'variant-identity',id:target.id};
  const changes={};
  if(target.visibility==='hidden'){
   if(!(approvedId||exact.length===1)||source.destinationFieldsVerified!==true||!source.image||!source.title||!source.publisher||source.verifiedPrice!==true||!amount(source.price)||source.price===0||source.verifiedStock!==true||!amount(source.stock)||source.stock===0)return {action:'review',reason:'hidden-validation',id:target.id};
   if(target.incomplete)changes.completeMetadata=true;
   changes.visibility='visible';
  }else if(target.incomplete)return {action:'review',reason:'incomplete',id:target.id};
  if(source.verifiedPrice===true&&amount(source.price)&&source.price>0&&source.price!==target.price)changes.price=source.price;
  if(source.verifiedStock===true&&amount(source.stock)&&source.stock!==target.stock)changes.stock=source.stock;
  return {action:Object.keys(changes).length?'update-preview':'unchanged',id:target.id,changes};
 }
 if(similar.length||!destinationComplete||!is||!source.title||!source.publisher||!source.image||source.verifiedPrice!==true||!amount(source.price)||source.price===0)return {action:'review',reason:similar.length?'potential-duplicate':'insufficient-evidence',candidateIds:similar.map(p=>p.id)};
 if(source.verifiedStock!==true||!amount(source.stock)||source.stock===0)return {action:'review',reason:'unverified-saleable-stock'};
 if(source.destinationFieldsVerified!==true)return {action:'review',reason:'unverified-destination-fields'};
 return {action:'create-preview',isbn:is,categoryId:cat};
}
