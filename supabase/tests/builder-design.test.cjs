const ts=require('typescript'),fs=require('fs'),vm=require('vm'),assert=require('assert'),path=require('path');
const root=path.resolve(__dirname,'../..');
function load(file,mocks={}){const module={exports:{}};const code=ts.transpileModule(fs.readFileSync(path.join(root,file),'utf8'),{fileName:'test.tsx',compilerOptions:{esModuleInterop:true,target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.React}}).outputText;vm.runInNewContext(code,{module,exports:module.exports,require:n=>mocks[n]||require(n),React:require('react'),globalThis:{crypto:require('crypto').webcrypto},console,URL});return module.exports}
const design=load('lib/builder-design.js');const isbnLib=load('lib/book-isbn.js');const industriesLib=load('lib/builder-industries.js',{'./book-isbn':isbnLib});const commerceLib=load('lib/builder-commerce.js',{'./builder-industries':industriesLib});const site=load('lib/site-builder.js',{'./arasteh-demo':load('lib/arasteh-demo.js'),'./builder-design':design,'./builder-industries':industriesLib,'./builder-templates':load('lib/builder-templates.js'),'./builder-fonts':load('lib/builder-fonts.js'),'./builder-surfaces':load('lib/builder-surfaces.js')});
const old={template:'studio',color:'#ff642d',pages:[{id:'home',slug:'',title:'خانه',blocks:[{id:'a',type:'text',title:'متن قدیمی',text:'محتوای محفوظ',items:[]}]}]};
const normalized=site.normalizeDocument(old);assert.equal(normalized.pages[0].columns,1);assert.equal(normalized.pages[0].gap,0);assert.equal(normalized.pages[0].blocks[0].text,'محتوای محفوظ');assert.deepEqual(JSON.parse(JSON.stringify(normalized.pages[0].blocks[0].style)),{});
const custom={...old,pages:[{...old.pages[0],columns:3,gap:16,blocks:[{...old.pages[0].blocks[0],style:{paddingTop:80,span:2,background:'#ffffff',titleSize:42},mobileStyle:{titleSize:24,paddingTop:20}}]}]};const result=site.normalizeDocument(JSON.parse(JSON.stringify(site.normalizeDocument(custom))));assert.equal(result.pages[0].columns,3);assert.equal(result.pages[0].blocks[0].mobileStyle.titleSize,24);assert.equal(result.pages[0].blocks[0].style.span,2);
const bounded=design.normalizeDesign({paddingTop:99999,titleSize:-10,background:'url(javascript:alert(1))',textColor:'#fff',position:'fixed',span:9,hiddenDesktop:true});assert.equal(bounded.paddingTop,240);assert.equal(bounded.titleSize,16);assert.equal(bounded.span,4);assert.equal(bounded.hiddenDesktop,true);assert.equal(bounded.background,undefined);assert.equal(bounded.position,undefined);
const blocks=[{id:'a'},{id:'b'},{id:'c'}];assert.equal(design.reorderBlock(blocks,'c','a').map(b=>b.id).join(','),'c,a,b');assert.equal(blocks.map(b=>b.id).join(','),'a,b,c');assert.equal(design.reorderBlock(blocks,'unknown','a'),blocks);
for(const type of ['heading','button','divider','spacer'])assert.equal(site.normalizeDocument({pages:[{blocks:[site.newBlock(type)]}]}).pages[0].blocks[0].type,type);
const React=require('react'),render=require('react-dom/server').renderToStaticMarkup;const extra=load('components/BuilderExtraElements.js',{'../lib/site-builder':site,'./BuilderExtraElements.module.css':new Proxy({},{get:(_,k)=>String(k)})});const view=load('components/BuilderSiteView.js',{'../lib/site-builder':site,'../lib/builder-design':design,'./BuilderTemplateArt':()=>null,'./BuilderHeroArt':{__esModule:true,default:()=>null,BuilderDecor:()=>null},'../lib/builder-templates':load('lib/builder-templates.js'),'../lib/builder-fonts':load('lib/builder-fonts.js'),'./builder-fonts.css':{},'./builder-v2.css':{},'./builder-polish.css':{},'./BuilderMotion':()=>null,'./BuilderFloatingCover':()=>null,'./BuilderArastehLookbook':()=>null,'../lib/builder-industries':industriesLib,'../lib/builder-commerce':commerceLib,'./builder-design-system.css':{},'./builder-templates.css':{},'./BuilderExtraElements':extra,'./SiteBuilder.module.css':new Proxy({},{get:(_,k)=>String(k)}),'next/link':({children,...props})=>React.createElement('a',props,children)}).default;const html=render(React.createElement(view,{name:'آزمون',document:result}));assert(html.includes('--block-mobile-title:24px'));assert(html.includes('data-design-background'));assert(html.includes('محتوای محفوظ'));assert(!html.includes('designSelectable'));
assert.equal(Object.keys(site.blockLabels).length,38);
for(const type of extra.extraElementTypes){const b=site.newBlock(type);const d=site.normalizeDocument({pages:[{blocks:[b]}]});assert.equal(d.pages[0].blocks[0].type,type);assert(render(React.createElement(view,{name:'آزمون',document:d})).includes(b.title));}
const longFAQ={...site.newBlock('faq'),items:['س'.repeat(600)+'|'+'پ'.repeat(600)]};assert.equal(site.normalizeDocument({pages:[{blocks:[longFAQ]}]}).pages[0].blocks[0].items[0].length,1201);
const injected={...site.newBlock('links'),items:['ناامن | javascript:alert(1)','امن | https://example.com']};const secure=render(React.createElement(extra.default,{block:injected}));assert(!secure.includes('javascript:'));assert(secure.includes('https://example.com'));
const faq=render(React.createElement(extra.default,{block:site.newBlock('faq')}));assert(faq.includes('<details>')&&faq.includes('<summary>'));
const progress=render(React.createElement(extra.default,{block:{...site.newBlock('progress'),items:['فارسی | ۸۰','بیش از سقف | 999','منفی | -2']}}));assert(progress.includes('value="80"'));assert(progress.includes('value="100"'));assert(progress.includes('value="0"'));
console.log('PASS: legacy compatibility, saved/mobile design round trip, safe CSS bounds, new elements and immutable reorder');

for(const t of site.templates){const d=site.normalizeDocument(site.starter(t.id,"آزمون فروشگاه"));assert.equal(d.template,t.id);assert(d.pages[0].blocks.some(b=>b.type==="products"));assert(render(React.createElement(view,{name:"آزمون فروشگاه",document:d})).includes("آزمون فروشگاه"));}
assert.equal(site.templates.length,13);

// Motion intensity: legacy documents stay gentle, unknown values are rejected, new sites are balanced.
assert.equal(site.normalizeDocument({template:'studio'}).motion,'simple');
assert.equal(site.normalizeDocument({template:'studio',motion:'cinematic'}).motion,'cinematic');
assert.equal(site.normalizeDocument({template:'studio',motion:'url(javascript:alert(1))'}).motion,'simple');
assert.equal(site.normalizeDocument(site.starter('studio','x')).motion,'balanced');
assert.deepEqual(site.motionLevels.map(m=>m.id),['simple','balanced','cinematic']);
console.log('PASS: motion intensity normalization');
const motionHtml=render(React.createElement(view,{name:'x',document:{...result,motion:'cinematic'}}));
assert(motionHtml.includes('data-delsa-site')&&motionHtml.includes('data-motion="cinematic"'));
assert(/<section[^>]*data-reveal=""/.test(motionHtml)||motionHtml.includes('data-reveal=""'));
const editorHtml=render(React.createElement(view,{name:'x',document:result,editor:{selectedId:null,dropId:null,onSelect(){},onDragOver(){},onDrop(){},controls:()=>null}}));
assert(!editorHtml.includes('data-motion=')&&!editorHtml.includes('data-reveal'));
console.log('PASS: motion attributes on published sites, none in the editor canvas');

// Phase 3 templates (editorial / commerce / cinematic) and the book spotlight blocks.
for(const id of ['editorial','commerce','cinematic']){
 assert(site.allTemplates.some(t=>t.id===id),id+' is registered (legacy, still renderable)');
 const d=site.normalizeDocument(site.starter(id,'کتاب‌فروشی','books')),types=d.pages[0].blocks.map(b=>b.type);
 assert.equal(d.template,id);assert(types.includes('products')&&types.includes('hero'),id);
}
assert(site.normalizeDocument(site.starter('editorial','x')).pages[0].blocks.some(b=>b.type==='bookSpotlight'&&b.items.length===0));
assert.equal(site.normalizeDocument({pages:[{blocks:[{type:'bookSpotlight',title:'x'},{type:'authorSpotlight',title:'y',image:'http://insecure/a.png'}]}]}).pages[0].blocks.length,2);
assert.equal(site.normalizeDocument({pages:[{blocks:[{type:'authorSpotlight',image:'http://insecure/a.png'}]}]}).pages[0].blocks[0].image,'','non-HTTPS author photos are dropped');
const prod=(id,title,author,featured=false,img='https://img.test/'+id+'.jpg')=>({id,slug:id,title,featured,images:[img],attributes:{author},variants:[{enabled:true,price:100000,sale_price:null}]});
const spotDoc=site.normalizeDocument(site.starter('editorial','x','books'));
const spotHtml=render(React.createElement(view,{name:'x',document:spotDoc,base:'/s/x',products:[prod('a','کتاب الف','نویسنده یک'),prod('b','کتاب هفتهٔ ما','نویسنده دو',true)]}));
assert(spotHtml.includes('data-block="bookSpotlight"')&&spotHtml.includes('کتاب هفتهٔ ما'),'book of the week uses the featured product');
assert(spotHtml.includes('/s/x/product/b'),'book of the week links to the product page');
assert.equal(/\/s\/x\/product\/a/.test(spotHtml.split('data-block="bookSpotlight"')[1].split('</section>')[0]),false,'spotlight shows only the featured book');
const authorDoc=site.normalizeDocument({template:'editorial',industry:'books',pages:[{id:'h',slug:'',blocks:[{...site.newBlock('authorSpotlight'),title:'نویسنده دو',text:'زندگی‌نامه'}]}]});
const authorHtml=render(React.createElement(view,{name:'x',document:authorDoc,base:'/s/x',products:[prod('a','کتاب الف','نویسنده یک'),prod('b','کتاب ب','نویسنده دو'),prod('c','کتاب ج','نویسنده  دو')]}));
assert(authorHtml.includes('کتاب ب')&&authorHtml.includes('کتاب ج')&&!authorHtml.includes('کتاب الف'),'author spotlight lists only that author\'s books');
assert(render(React.createElement(view,{name:'x',document:spotDoc,preview:true})).includes('عنوان کتاب هفته'),'spotlights render placeholders without products (editor / preview)');
assert(spotHtml.includes('data-template="editorial"'));
console.log('PASS: new templates, spotlight blocks and HTTPS-only author photos');

// Arasteh is an independent mobile-first template. A logo belongs only to its individual document.
const arasteh=site.starter('arasteh','فروشگاه آزمایشی','apparel');
assert.equal(arasteh.template,'arasteh');
assert.equal(arasteh.brandLogo,'');
assert(arasteh.pages[0].blocks.some(b=>b.type==='marquee'));
assert(arasteh.pages[0].blocks.some(b=>b.type==='products'));
const branded=site.normalizeDocument({...arasteh,brandLogo:'https://example.test/brand.png'});
assert.equal(branded.brandLogo,'https://example.test/brand.png');
assert.equal(site.normalizeDocument({...arasteh,brandLogo:'javascript:alert(1)'}).brandLogo,'');
assert.equal(site.normalizeDocument({...arasteh,brandLogo:'https://user:pass@example.test/brand.png'}).brandLogo,'');
const brandHtml=render(React.createElement(view,{name:'فروشگاه آزمایشی',document:branded}));
assert(brandHtml.includes('data-template="arasteh"'));
assert(brandHtml.includes('data-part="brand-logo"')&&brandHtml.includes('https://example.test/brand.png'));
assert(!render(React.createElement(view,{name:'فروشگاه دیگر',document:arasteh})).includes('data-part="brand-logo"'));
assert(!render(React.createElement(view,{name:'فروشگاه قدیمی',document:old})).includes('data-part="brand-logo"'));
console.log('PASS: Arasteh registration, editable recipe, HTTPS logo normalization and site-scoped logo isolation');

const galleryDoc=site.normalizeDocument({...arasteh,pages:[{...arasteh.pages[0],blocks:[{...arasteh.pages[0].blocks[0],heroGallery:['https://example.test/one.jpg','javascript:alert(1)','https://example.test/one.jpg','http://example.test/insecure.jpg']}]}]});
assert.deepEqual(JSON.parse(JSON.stringify(galleryDoc.pages[0].blocks[0].heroGallery)),['https://example.test/one.jpg']);
const sampleDemo={enabled:true,assetBase:'https://demo.example/assets/',categories:[{id:'shirts',label:'Shirts',image:'shirt.jpg'}],products:[{id:'p1',title:'Sample',category:'shirts',img:'shirt.jpg',price:100000,stock:5,sizes:['M'],hex:'#123456'}],storyImage:'story.jpg',mark:'mark.png'};
const demoDoc=site.normalizeDocument({...site.starter('arasteh','Sample','apparel'),demo:sampleDemo});
assert.equal(demoDoc.demo.products.length,1);assert.equal(demoDoc.demo.products[0].stock,5);
assert.equal(site.normalizeDocument({...demoDoc,template:'mehr'}).demo,undefined);
assert.equal(site.normalizeDocument({...demoDoc,demo:{...sampleDemo,assetBase:'javascript:alert(1)'}}).demo,undefined);
assert.equal(site.normalizeDocument({...demoDoc,demo:{...sampleDemo,products:[{...sampleDemo.products[0],img:'../../private.png'}]}}).demo,undefined);
assert.equal(site.normalizeDocument(JSON.parse(JSON.stringify(demoDoc))).demo.products[0].id,'p1');
console.log('PASS: display-only demo opt-in, site template guard, invalid asset rejection, draft round trip');
const bright=site.normalizeDocument({...arasteh,appearance:'industrial-bright'});
assert.equal(bright.appearance,'industrial-bright');
assert.equal(site.normalizeDocument({...bright,template:'mehr'}).appearance,undefined);
assert.equal(site.normalizeDocument({...arasteh,appearance:'unknown'}).appearance,undefined);
assert(render(React.createElement(view,{name:'Industrial preview',document:bright})).includes('data-appearance="industrial-bright"'));
assert(!render(React.createElement(view,{name:'Other site',document:arasteh})).includes('data-appearance="industrial-bright"'));
console.log('PASS: bright industrial appearance is opt-in and template-scoped');
const benefits=site.normalizeDocument({...arasteh,launchBenefits:true});
assert.equal(benefits.launchBenefits,true);
assert.equal(site.normalizeDocument({...benefits,template:'mehr'}).launchBenefits,undefined);
const benefitsHtml=render(React.createElement(view,{name:'Preview',document:benefits,benefitsPending:true}));
assert.match(benefitsHtml,/ارسال رایگان/);assert.match(benefitsHtml,/پرداخت درب منزل/);assert.match(benefitsHtml,/مرجوعی تا ۲۴ ساعت/);assert.match(benefitsHtml,/پس از آغاز فروش آنلاین/);
console.log('PASS: launch benefits are optional and pending activation is explicit');
const continuousHtml=render(React.createElement(view,{name:'Continuous preview',document:benefits}));
assert.match(continuousHtml,/data-continuous-marquee/);
assert.equal((continuousHtml.match(/data-part="marquee-group"/g)||[]).length,2);
assert.equal((continuousHtml.match(/data-part="marquee-unit"/g)||[]).length,8);
const legacyMarquee={...branded,pages:branded.pages.map(p=>({...p,blocks:p.blocks.map(b=>b.type==='marquee'?{...b,continuous:false}:b)}))};assert(!render(React.createElement(view,{name:'Legacy marquee',document:legacyMarquee})).includes('data-continuous-marquee'));
console.log('PASS: two equal repeating groups are opt-in, with four initial units each');
const campaign=site.normalizeDocument({...demoDoc,demo:{...demoDoc.demo,heroWide:true}});
assert.equal(campaign.demo.heroWide,true);
assert(render(React.createElement(view,{name:'Wide campaign',document:campaign,demoMode:true})).includes('data-demo-hero-wide'));
assert(!brandHtml.includes('data-demo-hero-wide'));
console.log('PASS: campaign wide hero layout is opt-in and demo-specific');
const brandedCampaign=site.normalizeDocument({...campaign,brandLogo:'https://example.test/logo.png',demo:{...campaign.demo,heroLogoOverlay:true}});
assert.equal(brandedCampaign.demo.heroLogoOverlay,true);
const campaignHtml=render(React.createElement(view,{name:'Campaign',document:brandedCampaign,demoMode:true}));
assert.match(campaignHtml,/data-part="campaign-wordmark"/);
assert.match(campaignHtml,/https:\/\/example.test\/logo.png/);
console.log('PASS: campaign overlay reuses exact existing wordmark');

{
// Customer-addable variants of the two bespoke storefronts: real data and opt-in site scoped flags.
const customBlocks=['campaignHero','benefitsBar','categoryGrid','productSearch','brandStory','sectionNav','supportCard'];
for(const type of customBlocks)assert(site.elementMeta[type]?.description&&site.blockLabels[type]);
const campaign={...site.newBlock('campaignHero'),image:'https://example.test/dark.webp',heroLightImage:'https://example.test/light.webp',campaignLogo:true,campaignFocus:'right',campaignMobileFocus:'left',title:'فروشگاه آزمایشی',url:'#products'};
const enabled={...arasteh,brandLogo:'https://example.test/brand.png',brandLogoLight:'https://example.test/logo-light.png',brandLogoDark:'https://example.test/logo-dark.png',storeFeatures:{mobileNav:true,cardSku:true,cardAltImage:true,categoryPills:true,priceRange:true,imageZoom:true,catalogTone:'navy',cartIcon:'cart',unexpected:true},pages:[{slug:'',blocks:[campaign,...customBlocks.slice(1).map(x=>site.newBlock(x))]}]};
const normalizedFeatures=site.normalizeDocument(JSON.parse(JSON.stringify(enabled)));
assert.equal(normalizedFeatures.pages[0].blocks[0].heroLightImage,'https://example.test/light.webp');
assert.equal(normalizedFeatures.pages[0].blocks[0].campaignMobileFocus,'left');
assert.equal(normalizedFeatures.brandLogoLight,'https://example.test/logo-light.png');
assert.equal(normalizedFeatures.storeFeatures.cardSku,true);
assert.equal(normalizedFeatures.storeFeatures.unexpected,undefined);
assert.equal(site.normalizeDocument(old).storeFeatures,undefined);
const unsafeCampaign=site.normalizeDocument({pages:[{blocks:[{...campaign,heroLightImage:'http://example.test/a',campaignFocus:'background: url(javascript:alert(1))'}]}]}).pages[0].blocks[0];
assert.equal(unsafeCampaign.heroLightImage,'');assert.equal(unsafeCampaign.campaignFocus,'center');
const categoryProducts=[{...prod('prod1','محصول اول',''),category:'پیراهن'},{...prod('prod2','محصول دوم',''),category:'پیراهن'},{...prod('prod3','محصول سوم',''),category:'کفش'}];
const renderedFeatures=render(React.createElement(view,{name:'آزمون',document:normalizedFeatures,base:'/s/qa-store',products:categoryProducts,viewKey:'page/',benefitsPending:true}));
assert.match(renderedFeatures,/data-part="editable-campaign"/);assert.match(renderedFeatures,/https:\/\/example.test\/light.webp/);assert.match(renderedFeatures,/https:\/\/example.test\/logo-light.png/);assert.match(renderedFeatures,/data-catalog-tone="navy"/);
assert.match(renderedFeatures,/پیراهن/);assert.match(renderedFeatures,/۲ محصول/);assert.match(renderedFeatures,/category=%D9/);
assert.match(renderedFeatures,/data-part="inline-product-search"/);assert.doesNotMatch(renderedFeatures,/data-part="header-search"/);
assert.match(renderedFeatures,/پس از آغاز فروش آنلاین/);assert.match(renderedFeatures,/data-part="editable-support"/);
assert.match(renderedFeatures,/data-part="editable-brand-story"/);assert.match(renderedFeatures,/data-part="editable-section-nav"/);
const secureSupport=render(React.createElement(extra.default,{block:{...site.newBlock('supportCard'),items:['نام | javascript:alert(1)','تماس | tel:09123456789']}}));
assert.doesNotMatch(secureSupport,/javascript:/);assert.match(secureSupport,/tel:09123456789/);
assert.match(render(React.createElement(extra.default,{block:site.newBlock('marquee')})),/data-continuous-marquee/);
console.log('PASS: seven customer-addable blocks, actual category grouping/count, safe contact links, scoped presentation toggles, dual-theme campaign media and continuous marquee');

// Exercise actual generic storefront and visual editor entry components with no DB calls or real customer data.
const variants=[{id:'v1',enabled:true,label:'سایز M / آبی',price:100000,stock:3,manage_stock:true,sku:'SYN-01',attributes:{'سایز':'M','رنگ':'آبی'}},{id:'v2',enabled:true,label:'سایز L / قرمز',price:125000,stock:0,manage_stock:true,sku:'SYN-02',attributes:{size:'L',color:'قرمز'}},{id:'v3',enabled:false,attributes:{size:'XL',color:'سیاه'}}];
const item={id:'synthetic',slug:'synthetic',title:'محصول آزمایشی',category:'پیراهن',brand:'',summary:'شرح محصول',description:'توضیح',kind:'variable',images:['https://example.test/a.webp','https://example.test/b.webp'],tags:[],attributes:{material:'پنبه'},variants};
const filters=commerceLib.variantFilterOptions([item]);assert.equal(filters.find(f=>f.key==='size').options.length,2);assert(!filters.find(f=>f.key==='size').options.includes('XL'));assert.equal(commerceLib.matchesVariantFilters(item,{size:'M',color:'آبی'}),true);assert.equal(commerceLib.matchesVariantFilters(item,{size:'M',color:'قرمز'}),false,'attributes must belong to the same variant');
const optInDoc=site.normalizeDocument({...enabled,storeFeatures:{...enabled.storeFeatures,variantFilters:true,variantPills:true,stockBadges:true,backToTop:true,sizeGuide:'سایز M: عرض ۵۰ سانتی‌متر',headerLogoWidth:999,headerLogoMobileWidth:150}});
assert.equal(optInDoc.storeFeatures.headerLogoWidth,300);assert.equal(optInDoc.storeFeatures.headerLogoMobileWidth,150);
let rpcCalls=0;const nextLink=({children,...props})=>React.createElement('a',props,children),noDb=()=>({rpc(){rpcCalls++;throw Error('no database calls in preview test')}});
const Store=load('components/BuilderStorefront.js',{'./BuilderSiteView':view,'../lib/supabase/client':{createClient:noDb},'../lib/builder-commerce':commerceLib,'../lib/builder-industries':industriesLib,'../lib/book-seo':load('lib/book-seo.js',{'./book-isbn':isbnLib}),'./SiteBuilder.module.css':new Proxy({},{get:(_,k)=>String(k)}),'next/link':nextLink,'motion/react':{LazyMotion:({children})=>children,MotionConfig:({children})=>children,m:{article:({layout,transition,children,...props})=>React.createElement('article',props,children)}}}).default;
const shop={name:'فروشگاه آزمایشی',slug:'qa-store',document:optInDoc},settings={...commerceLib.defaultShop,accepting_orders:false};
const listHtml=render(React.createElement(Store,{site:shop,products:[item],settings}));
assert.match(listHtml,/data-part="customer-mobile-nav"/);assert.match(listHtml,/data-part="customer-back-top"/);assert.match(listHtml,/data-part="alternate-image"/);assert.match(listHtml,/data-part="stock-badge"/);assert.match(listHtml,/data-part="category-pills"/);assert.match(listHtml,/فیلتر سایز تنوع محصول/);assert.match(listHtml,/SYN-01/);assert.match(listHtml,/data-part="price-range"/);
assert.match(listHtml,/پذیرش سفارش فعلاً فعال نیست/);assert.match(listHtml,/id="catalog-list"/);assert.doesNotMatch(listHtml,/<form[^>]*action="\/s\/qa-store\/shop"[^>]*role="search"/);
const detailHtml=render(React.createElement(Store,{site:shop,products:[item],settings,view:'product',productSlug:'synthetic'}));assert.match(detailHtml,/data-part="product-zoom-dialog"/);assert.match(detailHtml,/data-part="variant-pills"/);assert.match(detailHtml,/سایز M: عرض ۵۰ سانتی‌متر/);assert.match(detailHtml,/disabled=""[^>]*>.*افزودن به سبد خرید/);assert.equal(rpcCalls,0);
const legacyShopHtml=render(React.createElement(Store,{site:{...shop,document:site.normalizeDocument(old)},settings,products:[item],view:'shop'}));assert.doesNotMatch(legacyShopHtml,/data-part="customer-mobile-nav"|data-part="alternate-image"|data-part="variant-pills"|data-part="stock-badge"/);
const ui=new Proxy({},{get:(_,k)=>k==='__esModule'?undefined:String(k)}),itemsEditor=load('components/BuilderElementItems.js',{'./BuilderVisualEditor.module.css':ui}).default;
const editor=load('components/BuilderVisualEditor.js',{'../lib/site-builder':site,'../lib/builder-design':design,'../lib/builder-industries':industriesLib,'./BuilderSiteView':view,'./BuilderElementItems':itemsEditor,'./BuilderDialog':()=>null,'./BuilderVisualEditor.module.css':ui}).default;
const editorHtml=render(React.createElement(editor,{site:{name:'فروشگاه آزمایشی',id:'synthetic-site'},document:site.normalizeDocument(arasteh),access:true,busy:false,onPage(){},onChange(){}}));for(const type of customBlocks)assert(editorHtml.includes(site.blockLabels[type]));assert(editorHtml.includes('۳۸ مورد'));
console.log('PASS: actual visual editor palette 38 elements; generic storefront/product detail renders real configured variants, safe show-only inventory, no RPC, and legacy has no opt-in features');

}
