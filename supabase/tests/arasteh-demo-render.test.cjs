const ts=require('typescript'),fs=require('fs'),vm=require('vm'),assert=require('node:assert/strict'),path=require('path'),React=require('react'),{renderToStaticMarkup}=require('react-dom/server');
const root=path.resolve(__dirname,'../..');
function load(file,mocks={}){const module={exports:{}};const code=ts.transpileModule(fs.readFileSync(path.join(root,file),'utf8'),{fileName:'test.tsx',compilerOptions:{esModuleInterop:true,target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.React}}).outputText;vm.runInNewContext(code,{module,exports:module.exports,require:n=>Object.prototype.hasOwnProperty.call(mocks,n)?mocks[n]:require(n),React,globalThis:{crypto:require('crypto').webcrypto},console,URL,URLSearchParams,Intl});return module.exports}
const util=load('lib/arasteh-demo.js');
const demo=util.normalizeArastehDemo({enabled:true,assetBase:'https://demo.example/assets/',categories:[{id:'shirts',label:'Shirts',image:'shirt.jpg'}],products:[{id:'sample1',title:'Synthetic Shirt',category:'shirts',img:'shirt.jpg',price:1000,stock:5,sizes:['M'],hex:'#123456'}],storyImage:'story.jpg',mark:'mark.png',palette:['#123456']});
const site={slug:'demo-qa',name:'Synthetic Demo',document:{template:'arasteh',demo}};
const Link=({children,...props})=>React.createElement('a',props,children);
const SiteView=({content,productsSlot,beforeContent,afterContent,shopNav})=>React.createElement('main',null,beforeContent,shopNav,content||productsSlot,afterContent);
const Demo=load('components/BuilderArastehDemo.js',{'./BuilderSiteView':{__esModule:true,default:SiteView,SiteWordmark:({name})=>React.createElement('svg',{'aria-label':name})},'../lib/arasteh-demo':util,'./arasteh-demo.css':{},'next/link':Link}).default;
for(const view of ['page','shop','category','product','favorites','cart','orders','help']){
 const html=renderToStaticMarkup(React.createElement(Demo,{site,view,productSlug:view==='product'?'sample1':'',categoryId:view==='category'?'shirts':''}));
 assert.match(html,/قیمت و موجودی نمونه/);
 assert.match(html,/s\/demo-qa/);
 assert.ok(!html.includes('/api/checkout'));
 if(['page','shop','category','product'].includes(view))assert.match(html,/Synthetic Shirt/);
}
console.log('PASS: generic display-only home, category, product, favorites, cart, help and order views render from synthetic scoped document');

const support=util.normalizeArastehDemo({...demo,supportPreview:true,navAccent:'navy',storyTitle:'New identity',storyLogoOnly:true,storyText:'New story'});
assert.equal(support.supportPreview,true);assert.equal(support.navAccent,'navy');assert.equal(support.storyLogoOnly,true);assert.equal(support.storyTitle,'New identity');
const updated={...site,document:{...site.document,brandLogo:'https://demo.example/logo.png',demo:support}};
for(const view of ['page','shop','category','product','support','help','cart']){
 const html=renderToStaticMarkup(React.createElement(Demo,{site:updated,view,productSlug:view==='product'?'sample1':'',categoryId:view==='category'?'shirts':''}));
 assert.ok(!html.includes('/favorites/'));assert.ok(!html.includes('cam-heart'));assert.ok(!html.includes('cam-detail-heart'));
 assert.match(html,/support\//);
 if(view==='page'){assert.match(html,/New identity/);assert.match(html,/New story/);assert.match(html,/cam-story-wordmark/);assert.ok(!html.includes('cam-palette'));assert.ok(!html.includes('کشف دنیای'))}
 if(view==='support'){assert.match(html,/پیام‌ها فقط در همین صفحه/);assert.match(html,/پیام آزمایشی/);assert.match(html,/پیش‌نمایش تعاملی/);assert.ok(!html.includes('/api/'))}
}
console.log('PASS: opt-in customer support replaces all favorites controls; custom story, logo-only and navy palette retained; generic demo unaffected');
const reloc=util.normalizeArastehDemo({...support,searchBelowMarquee:true});
assert.equal(reloc.searchBelowMarquee,true);
const withLaunch={...updated,document:{...updated.document,demo:reloc,launchBenefits:true}};
const relocHtml=renderToStaticMarkup(React.createElement(Demo,{site:withLaunch,view:'page'}));
assert.match(relocHtml,/cam-relocated-search/);
assert.ok(!relocHtml.includes('cam-demo-banner'));
assert.match(relocHtml,/قیمت و موجودی نمونه/);
console.log('PASS: the optional homepage search is moved and preview disclosure retained in catalog');
assert.match(relocHtml,/<form data-part="cam-relocated-search" role="search"/);
assert.ok(!relocHtml.includes('data-part="cam-relocated-search" action='));
console.log('PASS: relocated search does not submit to a different page');
const light=util.normalizeArastehDemo({...reloc,heroWide:true,heroLogoOverlay:true,heroLightImage:'https://demo.example/assets/light.webp'});
assert.equal(light.heroLightImage,'https://demo.example/assets/light.webp');
assert.equal(util.normalizeArastehDemo({...light,heroWide:false}).heroLightImage,undefined);
for(const bad of ['http://demo.example/a.webp','https://user:pass@demo.example/a.webp','https://demo.example/a.webp?token=secret','javascript:alert(1)'])assert.equal(util.normalizeArastehDemo({...light,heroLightImage:bad}).heroLightImage,undefined);
console.log('PASS: theme campaign variant remains opt-in and accepts only clean HTTPS asset URLs');

// Homepage search submits only from local draft. Typing cannot mutate the catalog query or invoke scrolling.
const searchSource=fs.readFileSync(path.join(root,'components/BuilderArastehDemo.js'),'utf8').split('function RelocatedSearch(')[1].split('function JumpMenu(')[0];
assert.match(searchSource,/useState\(query\)/);
assert.match(searchSource,/onChange=\{e=>\{setDraft\(/);
assert.match(searchSource,/onSubmit=\{e=>\{e.preventDefault\(\);onQueryChange\(draft.trim\(\)\)/);
assert.equal((searchSource.match(/onQueryChange\(/g)||[]).length,1);
assert.doesNotMatch(searchSource,/scrollIntoView|scrollTo|location\./);
assert.match(relocHtml,/enterKeyHint="search"/i);
assert.match(relocHtml,/role="status" aria-live="polite"/);
console.log('PASS: local draft changes are independent of catalog; explicit submit prevents navigation and scrolling; accessible result feedback');
