// Read-only planner. It never writes products or changes visibility.
const digit = c => String('۰۱۲۳۴۵۶۷۸۹'.includes(c) ? '۰۱۲۳۴۵۶۷۸۹'.indexOf(c) : '٠١٢٣٤٥٦٧٨٩'.indexOf(c));
const normalize = s => String(s ?? '').normalize('NFKC').replace(/[۰-۹٠-٩]/g,digit).replace(/ي/g,'ی').replace(/ك/g,'ک').replace(/[\u064b-\u065f\u0670]/g,'').toLowerCase().replace(/[^\p{L}\p{N}]/gu,'');
function isbn(s) {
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
function previewBook({source, products, allowedCategoryIds, protectedCategoryIds, approvedId, destinationComplete=false, sourceConflict=false, allowHiddenUpdates=false}) {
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
   // This is a proposal only. Publishing always needs confirmed identity and destination-field validation.
   if(!(approvedId||exact.length===1)||!source.destinationFieldsVerified||!source.image||!source.title||!source.publisher||!source.verifiedPrice||!amount(source.price)||source.price===0||!source.verifiedStock||!amount(source.stock)||source.stock===0)return {action:'review',reason:'hidden-validation',id:target.id};
   changes.visibility='visible';
   if(target.incomplete)changes.completeMetadata=true;
  }else if(target.incomplete)return {action:'review',reason:'incomplete',id:target.id};
  if(source.verifiedPrice&&amount(source.price)&&source.price>0&&source.price!==target.price)changes.price=source.price;
  if(source.verifiedStock&&amount(source.stock)&&source.stock!==target.stock)changes.stock=source.stock;
  return {action:Object.keys(changes).length?'update-preview':'unchanged',id:target.id,changes};
 }
 if(similar.length||!destinationComplete||!is||!source.title||!source.publisher||!source.image||!source.verifiedPrice||!amount(source.price)||source.price===0)return {action:'review',reason:similar.length?'potential-duplicate':'insufficient-evidence',candidateIds:similar.map(p=>p.id)};
 return {action:'create-preview',isbn:is,categoryId:cat};
}
const rules = [
  {
    "source": "گسترش",
    "category": "ادیان و عرفان",
    "parent": null,
    "target": null,
    "state": "خارج از دامنه"
  },
  {
    "source": "گسترش",
    "category": "رمان و داستان",
    "parent": "ادبیات و داستان",
    "target": "ادبیات و شعر",
    "state": "خودکار"
  },
  {
    "source": "ققنوس",
    "category": "رمان خارجی",
    "parent": "ادبیات و داستان",
    "target": "رمان خارجی",
    "state": "خودکار"
  },
  {
    "source": "ققنوس",
    "category": "رمان فارسی",
    "parent": "ادبیات و داستان",
    "target": "رمان ایرانی",
    "state": "خودکار"
  },
  {
    "source": "ققنوس",
    "category": "صوتی و شنیداری",
    "parent": null,
    "target": null,
    "state": "خارج از دامنه"
  }
];
const id='رمان ایرانی', other='رمان خارجی';
const fixtures=[
 ['درخت باران','ققنوس','رمان فارسی','9789643113445',600000,6],
 ['خانهٔ روشن','ققنوس','رمان خارجی','9789643119195',620000,5],
 ['سایهٔ کاغذ','گسترش','رمان و داستان',null,380000,8],
 ['ایستگاه آخر','ققنوس','رمان فارسی','9786002784872',540000,4],
 ['قدم‌های آرام','گسترش','ادیان و عرفان',null,230000,4],
 ['قصهٔ شنیدنی','ققنوس','صوتی و شنیداری',null,180000,8],
 ['باغ خاموش','ققنوس','رمان فارسی','9786004617352',450000,3],
 ['نامهٔ بی‌نشانی','ققنوس','رمان فارسی','9786225667006',290000,0]
];
const base={publisher:'نشر نمونه',verifiedPrice:true,verifiedStock:true,image:'demo-placeholder'};
const products=[
 {id:'P-101',title:'درخت باران',isbn:fixtures[0][3],visibility:'visible',categoryIds:[id],price:570000,stock:0},
 {id:'P-201',title:'سایهٔ کاغذ',visibility:'visible',categoryIds:['ادبیات و شعر'],price:360000,stock:2,publisher:'نشر نمونه'},
 {id:'P-202',title:'سایه کاغذ، جلد دوم',visibility:'visible',categoryIds:['ادبیات و شعر'],price:400000,stock:1,publisher:'نشر دیگر'},
 {id:'P-301',title:'ایستگاه آخر',isbn:fixtures[3][3],visibility:'hidden',categoryIds:[id],price:470000,stock:0,incomplete:true},
 {id:'P-401',title:'باغ خاموش',isbn:fixtures[6][3],visibility:'visible',categoryIds:[id],price:450000,stock:3},
 {id:'P-402',title:'نامهٔ بی‌نشانی',isbn:fixtures[7][3],visibility:'hidden',categoryIds:[id],price:260000,stock:0,incomplete:true}
];
const names={'update-preview':'آپدیت پیشنهادی','create-preview':'افزودن پیشنهادی',review:'نیاز به بررسی',hold:'در انتظار تصمیم',excluded:'خارج از دامنه',unchanged:'بدون تغییر'};
const labels={ambiguous:'بیش از یک نسخهٔ محتمل پیدا شد.', 'potential-duplicate':'عنوان‌های مشابه در مقصد هستند؛ قبل از ساخت بررسی کن.', category:'این دسته در قواعد همگام‌سازی مجاز نیست.', 'hidden-policy-pending':'تغییر وضعیت نمایش تعریف نشده است.', 'hidden-validation':'نمایش پیشنهاد نمی‌شود: موجودی، تطبیق یا اطلاعات لازم هنوز تأیید نشده.', 'protected-product':'این محصول عضو دستهٔ محافظت‌شده است.', 'insufficient-evidence':'اطلاعات نسخه یا پوشش کاتالوگ کافی نیست.'};
const decisions=new Map();
let filter='all', state=[];
const fa=new Intl.NumberFormat('fa-IR');
const fmt=x=>Number.isSafeInteger(x)?fa.format(x):'—';
const qs=id=>document.getElementById(id);
function elt(tag,txt,cls){const e=document.createElement(tag);if(txt)e.textContent=txt;if(cls)e.className=cls;return e;}
function btn(text,fn){const b=elt('button',text);b.type='button';b.addEventListener('click',fn);return b;}
function build(){
 state=fixtures.map(([title,origin,category,isbn,price,stock],i)=>{
  const rule=rules.find(r=>r.source===origin&&r.category===category);
  const entry={...base,title,origin,category,isbn,price,stock,destinationFieldsVerified:i!==7,destinationCategoryId:rule?.target,excluded:rule?.state==='خارج از دامنه'};
  const decision=decisions.get(i);
  const result=rule?.state==='بازبینی'?{action:'review',reason:'insufficient-evidence'}:previewBook({source:entry,products,allowedCategoryIds:rules.filter(r=>r.state==='خودکار').map(r=>r.target),protectedCategoryIds:['کتاب صوتی','ایونت ها'],approvedId:decision?.id,destinationComplete:true,allowHiddenUpdates:true});
  return {i,entry,rule,result,decision};
 });
}
function render(){
 const stats=Object.fromEntries(Object.keys(names).map(k=>[k,state.filter(r=>r.result.action===k).length]));
 qs('summary').replaceChildren(...Object.entries(names).map(([k,title])=>{
  const e=elt('div',null,'stat');e.append(elt('b',fmt(stats[k])),elt('span',title));return e;
 }));
 qs('filters').replaceChildren(...Object.entries({all:'همه',...names}).map(([k,title])=>{
  const b=btn(title,()=>{filter=k;render();qs('status').textContent='فیلتر: '+title;});b.setAttribute('aria-pressed',k===filter);return b;
 }));
 const rows=state.filter(x=>filter==='all'||filter===x.result.action).map(({i,entry,rule,result,decision})=>{
  const e=elt('article',null,'row');const text=elt('div');text.append(elt('h3',entry.title),elt('p',entry.origin+' · '+entry.category+' ← '+(rule?.target??'خارج از دامنه')));e.append(text,elt('span',names[result.action],'badge '+result.action));
  if(result.reason)e.append(elt('p',labels[result.reason]??'نیاز به بررسی داده‌ها', 'changes'));
  const p=products.find(p=>p.id===result.id);
  if(result.changes){const fields=[];if(result.changes.completeMetadata)fields.push('تکمیل اطلاعات از منبع');if(result.changes.visibility==='visible')fields.push('وضعیت پیشنهادی: عدم نمایش ← نمایش');if('price' in result.changes)fields.push('قیمت: '+fmt(p.price)+' ← '+fmt(result.changes.price)+' تومان');if('stock' in result.changes)fields.push('موجودی: '+fmt(p.stock)+' ← '+fmt(result.changes.stock));if(fields.length)e.append(elt('p',fields.join(' | '),'changes'));}
  if(result.action==='create-preview')e.append(elt('p','محصول جدید پیشنهادی · '+fmt(entry.price)+' تومان · '+fmt(entry.stock)+' نسخه','changes'));
  if(result.action==='review'&&result.candidateIds?.length){
   const opts=elt('div',null,'options');for(const candidate of products.filter(x=>result.candidateIds.includes(x.id)))opts.append(btn('تطبیق با «'+candidate.title+'»',()=>{decisions.set(i,{id:candidate.id});filter='all';build();render();qs('status').textContent='تطبیق آزمایشی ثبت شد.';}));e.append(opts);
  }
  if(decision){e.append(elt('p','تطبیق دستی آزمایشی · '+decision.id,'changes'));e.append(btn('بازنشانی تطبیق',()=>{decisions.delete(i);filter='all';build();render();}));}
  return e;
 });
 qs('results').replaceChildren(...(rows.length?rows:[elt('p','برای این فیلتر موردی نیست.','empty')]));
}
qs('rules').replaceChildren(...rules.map(r=>elt('li',r.source+' / '+r.category+' ← '+(r.target??'خارج از دامنه'))));
qs('run').addEventListener('click',()=>{filter='all';build();render();qs('status').textContent='پیش‌نمایش روی '+fmt(state.length)+' کتاب آزمایشی اجرا شد.';});
build();render();
