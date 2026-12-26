const ts=require('typescript'),fs=require('fs'),vm=require('vm'),assert=require('node:assert/strict'),path=require('path'),React=require('react'),{renderToStaticMarkup}=require('react-dom/server');
const root=path.resolve(__dirname,'../..');
function load(file,mocks={}){const module={exports:{}};const code=ts.transpileModule(fs.readFileSync(path.join(root,file),'utf8'),{fileName:'test.tsx',compilerOptions:{esModuleInterop:true,target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.React}}).outputText;vm.runInNewContext(code,{module,exports:module.exports,require:n=>Object.prototype.hasOwnProperty.call(mocks,n)?mocks[n]:require(n),React,globalThis:{crypto:require('crypto').webcrypto},console,URL,URLSearchParams,Intl});return module.exports}
const util=load('lib/arasteh-demo.js');
const demo=util.normalizeArastehDemo({enabled:true,assetBase:'https://demo.example/assets/',categories:[{id:'shirts',label:'Shirts',image:'shirt.jpg'}],products:[{id:'sample1',title:'Synthetic Shirt',category:'shirts',img:'shirt.jpg',price:1000,stock:5,sizes:['M'],hex:'#123456'}],storyImage:'story.jpg',mark:'mark.png',palette:['#123456']});
const site={slug:'demo-qa',name:'Synthetic Demo',document:{template:'arasteh',demo}};
const Link=({children,...props})=>React.createElement('a',props,children);
const SiteView=({content,productsSlot,beforeContent,afterContent,shopNav})=>React.createElement('main',null,beforeContent,shopNav,content||productsSlot,afterContent);
const Demo=load('components/BuilderArastehDemo.js',{'./BuilderSiteView':SiteView,'../lib/arasteh-demo':util,'./arasteh-demo.css':{},'next/link':Link}).default;
for(const view of ['page','shop','category','product','favorites','cart','orders','help']){
 const html=renderToStaticMarkup(React.createElement(Demo,{site,view,productSlug:view==='product'?'sample1':'',categoryId:view==='category'?'shirts':''}));
 assert.match(html,/قیمت و موجودی نمونه/);
 assert.match(html,/s\/demo-qa/);
 assert.ok(!html.includes('/api/checkout'));
 if(['page','shop','category','product'].includes(view))assert.match(html,/Synthetic Shirt/);
}
console.log('PASS: generic display-only home, category, product, favorites, cart, help and order views render from synthetic scoped document');
