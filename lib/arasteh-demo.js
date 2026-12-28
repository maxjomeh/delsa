// Display-only sample catalog. Never represents real inventory or payment.
// The entire data document remains site-scoped; the reusable renderer contains no customer branding.
const text=(v,n=100)=>typeof v==='string'?v.slice(0,n):'';
const id=v=>typeof v==='string'&&/^[a-z0-9][a-z0-9-]{0,47}$/.test(v)?v:'';
const filename=v=>typeof v==='string'&&/^[a-z0-9][a-z0-9._-]{0,119}\.(jpg|jpeg|png|webp)$/i.test(v)?v:'';
const hex=v=>/^#[0-9a-f]{6}$/i.test(v||'')?v:'#2a5542';
const amount=v=>Number.isSafeInteger(v)&&v>=0&&v<=1000000000?v:0;
const stock=v=>Number.isSafeInteger(v)&&v>=0&&v<=999?v:0;
function baseUrl(v){try{const u=new URL(v);return u.protocol==='https:'&&!u.username&&!u.password&&!u.search&&!u.hash&&u.pathname.endsWith('/')&&u.href.length<=1024?u.href:''}catch{return ''}}
function campaignUrl(v){try{const u=new URL(v);return u.protocol==='https:'&&!u.username&&!u.password&&!u.search&&!u.hash&&u.href.length<=2048?u.href:''}catch{return ''}}
export function normalizeArastehDemo(value){
 if(!value||value.enabled!==true)return null;const assetBase=baseUrl(value.assetBase);if(!assetBase)return null;
 const categories=[];const cs=new Set();for(const c of (Array.isArray(value.categories)?value.categories:[]).slice(0,20)){const key=id(c?.id),image=filename(c?.image);if(!key||!image||!text(c?.label)||cs.has(key))continue;cs.add(key);categories.push({id:key,label:text(c.label),en:text(c.en,60),image,blurb:text(c.blurb,120)})}
 const products=[];const ps=new Set();for(const p of (Array.isArray(value.products)?value.products:[]).slice(0,100)){const key=id(p?.id),img=filename(p?.img);if(!key||!img||!text(p?.title)||!cs.has(p?.category)||ps.has(key))continue;ps.add(key);products.push({id:key,slug:key,title:text(p.title,160),category:p.category,img,price:amount(p.price),stock:stock(p.stock),color:text(p.color,40),hex:hex(p.hex),material:text(p.material,100),sizes:[...new Set((Array.isArray(p.sizes)?p.sizes:[]).map(x=>text(x,30)).filter(Boolean))].slice(0,12),tag:text(p.tag,80),desc:text(p.desc,500)})}
 if(!categories.length||!products.length)return null;
 return {enabled:true,assetBase,categories,products,brandLatin:text(value.brandLatin,70),location:text(value.location,80),storyText:text(value.storyText,500),...(value.supportPreview===true?{supportPreview:true}:{}),...(value.searchBelowMarquee===true?{searchBelowMarquee:true}:{}),...(value.heroWide===true?{heroWide:true}:{}),...(value.heroLogoOverlay===true?{heroLogoOverlay:true}:{}),...(value.heroWide===true&&campaignUrl(value.heroLightImage)?{heroLightImage:campaignUrl(value.heroLightImage)}:{}),...(value.navAccent==="navy"?{navAccent:"navy"}:{}),...(text(value.storyTitle,180)?{storyTitle:text(value.storyTitle,180)}:{}),...(value.storyLogoOnly===true?{storyLogoOnly:true}:{}),storyImage:filename(value.storyImage),mark:filename(value.mark),palette:(Array.isArray(value.palette)?value.palette:[]).filter(x=>/^#[0-9a-f]{6}$/i.test(x)).slice(0,8)};
}
export const fa=n=>new Intl.NumberFormat('fa-IR').format(n);
export const priceText=n=>fa(n)+' تومان';
export const norm=s=>String(s||'').normalize('NFKC').replace(/ي/g,'ی').replace(/ك/g,'ک').replace(/[\u200c\s]+/g,' ').toLowerCase().trim();
