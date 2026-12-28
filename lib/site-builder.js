import {normalizeArastehDemo} from './arasteh-demo';
// Free enrollment and server-side quota verified on the database.
export const FREE_BUILDER_ENABLED=true;
import {normalizeDesign} from './builder-design';
import {industryById,normalizeIndustry} from './builder-industries';
import {templateById,isKnownTemplate,DEFAULT_TEMPLATE} from './builder-templates';
import {normalizeFonts} from './builder-fonts';
import {normalizeSurface} from './builder-surfaces';
export const SITE_BUILDER_PRODUCT='38ba2004-0021-4717-b06f-dc21493b83b5';
export {templates,legacyTemplates,allTemplates,templateById,isKnownTemplate,isV2,DEFAULT_TEMPLATE} from './builder-templates';
export const blockLabels={hero:'بخش اصلی',text:'متن و توضیحات',features:'ویژگی‌ها',contact:'اطلاعات تماس',image:'تصویر',products:'محصولات فروشگاه',heading:'عنوان',button:'دکمه',divider:'خط جداکننده',spacer:'فاصلهٔ خالی',faq:'سوالات متداول',testimonials:'نظر مشتریان',stats:'آمار و اعداد',pricing:'جدول تعرفه‌ها',steps:'مراحل همکاری',team:'اعضای تیم',gallery:'گالری تصاویر',video:'ویدیو',quote:'نقل‌قول',checklist:'لیست مزایا',alert:'نوار اطلاع‌رسانی',logos:'لوگوهای همکاران',links:'لینک‌های اجتماعی',hours:'ساعات کاری',progress:'نوار پیشرفت',table:'جدول مقایسه',bookSpotlight:'کتاب هفته',authorSpotlight:'نویسندهٔ ویژه',marquee:'نوار متحرک',banner:'بنر تبلیغاتی',timeline:'خط زمان',campaignHero:'هیروی تمام‌تصویر',benefitsBar:'نوار خدمات فروشگاه',categoryGrid:'ویترین دسته‌بندی‌ها',productSearch:'جست‌وجوی محصولات',brandStory:'داستان تصویری برند',sectionNav:'میان‌بر بخش‌ها',supportCard:'پشتیبانی و راهنمای خرید'};
export const uid=()=>globalThis.crypto.randomUUID();
// Animation intensity of a published site. Existing sites without the field get the gentlest level.
export const motionLevels=[{id:'simple',name:'ساده',description:'ظریف و کم‌حرکت'},{id:'balanced',name:'متعادل',description:'ورود تدریجی و حرکت نرم'},{id:'cinematic',name:'سینمایی',description:'حرکت عمیق‌تر و محو‌شدگی'}];
export const elementGroups={store:'فروشگاه',basic:'پایه',media:'رسانه',business:'کسب‌وکار',engagement:'ارتباط',books:'کتاب'};
export const elementMeta={
 campaignHero:{group:'media',description:'تصویر تمام‌عرض، نسخه روشن و تیره، لوگو و دکمه'},
 benefitsBar:{group:'store',description:'خدمات ارسال، پرداخت و مرجوعی با نماد و متن سفارشی',hint:'نوع نماد | عنوان | توضیح اختیاری',items:['truck | اطلاعات ارسال | شرایط ارسال را وارد کنید','payment | روش پرداخت | روش‌های فعال فروشگاه','returns | شرایط مرجوعی | شرایط واقعی فروشگاه']},
 categoryGrid:{group:'store',description:'کارت تصویری دسته‌های واقعی فروشگاه و شمارش محصولات',hint:'نام دقیق دسته | تصویر HTTPS اختیاری | توضیح',items:[]},
 productSearch:{group:'store',description:'جست‌وجوی زنده در همان صفحه و پرش به کاتالوگ'},
 brandStory:{group:'media',description:'تصویر، داستان برند و نشان تجاری با دکمهٔ اختیاری'},
 sectionNav:{group:'basic',description:'دکمه‌های پیمایش سریع به المان‌های همین صفحه',hint:'عنوان | شناسهٔ بخش یا لینک',items:['محصولات | #products','تماس با ما | #contact','سؤالات متداول | #faq']},
 supportCard:{group:'engagement',description:'مسیر ارتباط واقعی و راهنماهای خرید؛ بدون چت ساختگی',hint:'عنوان راهنما | لینک یا شماره تماس',items:[]},
 hero:{group:'basic'},text:{group:'basic'},heading:{group:'basic'},button:{group:'basic'},divider:{group:'basic'},spacer:{group:'basic'},features:{group:'business'},products:{group:'business'},contact:{group:'engagement'},image:{group:'media'},
 faq:{group:'engagement',description:'پرسش و پاسخ بازشونده',hint:'پرسش | پاسخ',items:['چطور سفارش بدهم؟ | محصول را انتخاب کنید و به سبد خرید اضافه کنید.','ارسال چقدر طول می‌کشد؟ | زمان ارسال را قبل از خرید با ما هماهنگ کنید.']},
 testimonials:{group:'engagement',description:'تجربهٔ مشتریان شما',hint:'نظر | نام مشتری | عنوان یا شهر',items:['نظر واقعی مشتری را اینجا وارد کنید. | نام مشتری | شهر یا عنوان']},
 stats:{group:'business',description:'عددهای مهم کسب‌وکار',hint:'عدد | عنوان',items:['۱۰+ | سال تجربه','۲۴ | ساعت پاسخ‌گویی','۳ | شعبه']},
 pricing:{group:'business',description:'کارت‌های قیمت و خدمات',hint:'نام طرح | قیمت | توضیح',items:['پایه | تماس بگیرید | مناسب شروع کسب‌وکار','حرفه‌ای | تماس بگیرید | خدمات گسترده‌تر']},
 steps:{group:'business',description:'مسیر همکاری قدم به قدم',hint:'عنوان مرحله | توضیح',items:['گفت‌وگوی اولیه | نیاز شما را می‌شناسیم.','برنامه‌ریزی | مسیر انجام کار را مشخص می‌کنیم.','اجرا و تحویل | نتیجه را بررسی و تحویل می‌دهیم.']},
 team:{group:'business',description:'معرفی اعضای کسب‌وکار',hint:'نام | سمت | توضیح',items:['نام همکار | مدیر فروش | معرفی کوتاه همکار']},
 gallery:{group:'media',description:'تصاویر با توضیح',hint:'آدرس HTTPS تصویر | توضیح تصویر',items:[]},
 video:{group:'media',description:'پخش فایل ویدیویی',hint:'لینک مستقیم MP4 یا WebM؛ لینک صفحهٔ یوتیوب نیست.'},
 quote:{group:'basic',description:'نقل‌قول برجسته'},
 checklist:{group:'business',description:'مزایا با علامت تایید',hint:'هر مزیت در یک ردیف',items:['اطلاعات شفاف','پیگیری آسان','پاسخ‌گویی مستقیم']},
 alert:{group:'engagement',description:'خبر، تخفیف یا اطلاعیه'},
 logos:{group:'media',description:'تصویر برندها و همکاران',hint:'آدرس HTTPS لوگو | نام برند',items:[]},
 links:{group:'engagement',description:'شبکه‌های اجتماعی و لینک‌ها',hint:'نام لینک | آدرس کامل',items:['تماس با ما | tel:09123456789','اینستاگرام | https://instagram.com/']},
 hours:{group:'engagement',description:'روزها و زمان پاسخ‌گویی',hint:'روز | ساعت',items:['شنبه تا چهارشنبه | ۹ تا ۱۸','پنجشنبه | ۹ تا ۱۳','جمعه | تعطیل']},
 progress:{group:'business',description:'مهارت‌ها و درصد پیشرفت',hint:'عنوان | درصد از ۰ تا ۱۰۰',items:['عنوان مهارت | ۸۰','پیشرفت پروژه | ۶۰']},
 table:{group:'business',description:'مقایسهٔ مشخصات و خدمات',hint:'سلول‌ها را با | جدا کن؛ ردیف اول عنوان ستون‌هاست.',items:['ویژگی | پایه | حرفه‌ای','پشتیبانی | عادی | اختصاصی','زمان تحویل | توافقی | توافقی']},
 marquee:{group:'media',description:'نوار متحرک شعار و خبر',hint:'هر عبارت در یک ردیف؛ نوار به‌صورت پیوسته می‌چرخد.',items:['فروش ویژه','ارسال رایگان','گارانتی اصالت','پشتیبانی ۲۴ ساعته']},
 banner:{group:'engagement',description:'بنر تمام‌عرض با دکمه',hint:'عنوان، توضیح، دکمه و تصویر پس‌زمینه (اختیاری) از پنل محتوا.',items:[]},
 timeline:{group:'business',description:'مسیر و رویدادها به ترتیب زمان',hint:'سال یا عنوان کوتاه | عنوان | توضیح',items:['۱۳۹۸ | شروع | اولین قدم‌ها را برداشتیم.','۱۴۰۱ | رشد | تیم و محصولات بزرگ‌تر شد.','امروز | ادامه | هر روز بهتر از دیروز.']},
 bookSpotlight:{group:'books',description:'نمایش ویژهٔ کتاب هفته؛ محصولِ «ویژه» انتخاب می‌شود',hint:'کتاب از محصولات فروشگاه با گزینهٔ «محصول ویژه» خوانده می‌شود.',items:[]},
 authorSpotlight:{group:'books',description:'معرفی نویسنده و کتاب‌هایش در فروشگاه',hint:'نام نویسنده را در عنوان بنویسید؛ کتاب‌ها از فیلد «نویسنده» محصولات پیدا می‌شوند.',items:[]}
};
export function newBlock(type){return {id:uid(),type,title:type==='hero'?'کسب‌وکارت را معرفی کن':type==='products'?'محصولات فروشگاه':elementMeta[type]?.description?blockLabels[type]:'عنوان بخش',text:'توضیح کوتاه این بخش را بنویس.',button:'بیشتر بدانید',url:'#contact',items:[...(elementMeta[type]?.items||['ویژگی اول','ویژگی دوم','ویژگی سوم'])],image:'',style:{},mobileStyle:{},...(type==='campaignHero'?{campaignLogo:true,campaignFocus:'center',campaignMobileFocus:'left'}:{}),...(type==='productSearch'?{title:'جست‌وجوی محصولات',text:'',button:'جست‌وجو',url:''}:{}),...(['benefitsBar','categoryGrid','sectionNav','supportCard','brandStory'].includes(type)?{text:'',url:''}:{}),...(type==='marquee'?{continuous:true}: {}),...(type==='brandStory'?{storyLogo:true}:{})}}
export function starter(template,name,industry){
 const block=(type,fields)=>({...newBlock(type),...fields});
 const contact=block('contact',{title:'گفت‌وگو را شروع کنیم',text:'برای پرسش دربارهٔ محصولات و خدمات، اطلاعات تماس خود را در این بخش قرار دهید.',button:'ارتباط با ما',url:''});
 const presets={
 studio:[block('hero',{title:name,text:'ایده‌های خوب، شایستهٔ یک تجربهٔ متفاوت‌اند. محصولات و خدمات ما را از نزدیک بشناسید.',button:'کشف محصولات',url:'#products'}),block('features',{title:'اینجا، متفاوت فکر می‌کنیم.',text:'ارزش‌های برندتان را با زبان خودتان معرفی کنید.',items:['طراحی با هویت مستقل','توجه به جزئیات','ارتباط مستقیم با شما']}),block('products',{title:'منتخب محصولات',text:'انتخاب‌هایی با شخصیت.'}),block('text',{title:'داستان ما، از یک ایده شروع شد.',text:'از مسیر کسب‌وکارتان بگویید؛ چه چیزی برایتان مهم است و چه تجربه‌ای برای مشتری می‌سازید؟'}),contact],
 catalog:[block('hero',{title:name,text:'انتخاب درست از یک ویترین روشن شروع می‌شود. محصولات را ببینید، مقایسه کنید و انتخاب کنید.',button:'دیدن ویترین',url:'#products'}),block('products',{title:'ویترین فروشگاه',text:'محصول مورد نظرتان را پیدا کنید.'}),block('features',{title:'خرید با خیال روشن',text:'مزیت‌های واقعی فروشگاهتان را اینجا معرفی کنید.',items:['اطلاعات دقیق محصول','انتخاب و مقایسهٔ آسان','پیگیری سفارش از فروشگاه']}),block('contact',{...contact,title:'برای انتخاب، کنارتان هستیم.'})],
 consultant:[block('hero',{title:name,text:'از اولین پرسش تا تصمیم بعدی، همراه شما هستیم. خدمات، تخصص و مسیر همکاری ما را بشناسید.',button:'آشنایی با خدمات',url:'#services'}),block('text',{title:'مسئلهٔ شما، نقطهٔ شروع ماست.',text:'حوزهٔ تخصص و روش کار خود را توضیح دهید تا بازدیدکننده بداند برای چه نیازی می‌تواند با شما ارتباط بگیرد.'}),block('features',{title:'مسیر همکاری',text:'از شناخت نیاز تا راه‌حل قابل اجرا.',items:['گفت‌وگو و شناخت نیاز','طراحی مسیر پیشنهادی','اجرا و پیگیری نتیجه']}),block('products',{title:'خدمات و محصولات',text:'راه‌حل مناسب نیازتان را انتخاب کنید.'}),block('contact',{...contact,title:'قدم بعدی را با هم برداریم.'})],
 editorial:[block('hero',{title:name,text:'کتاب‌ها، نویسنده‌ها و گفت‌وگوهایی که ارزش خواندن دارند؛ هر هفته با یک پیشنهاد تازه.',button:'مرور قفسه‌ها',url:'#products'}),block('bookSpotlight',{title:'کتاب هفته',text:'دربارهٔ کتابی که این هفته پیشنهاد می‌کنید بنویسید: چرا خواندنش ارزش دارد و برای چه کسی مناسب است.'}),block('products',{title:'تازه‌های قفسه',text:'منتخب کتاب‌های موجود فروشگاه.'}),block('authorSpotlight',{title:'نام نویسنده',text:'معرفی کوتاه نویسندهٔ ویژه و آثارش در فروشگاه.'}),block('features',{title:'چرا از ما بخوانید؟',text:'',items:['انتخاب دقیق و اطلاعات شفاف','نسخه و ناشر هر کتاب مشخص است','ارسال و پیگیری مطمئن']}),block('faq',{title:'پیش از خرید',text:'پرسش‌های رایج دربارهٔ نسخه، چاپ و ارسال.'}),contact],
 commerce:[block('hero',{title:name,text:'همه‌چیز برای انتخاب سریع: جست‌وجو، فیلتر و خرید در چند کلیک.',button:'دیدن همهٔ محصولات',url:'#products'}),block('products',{title:'ویترین فروشگاه',text:'پرفروش‌ها، تازه‌ها و تخفیف‌ها در یک نگاه.'}),block('features',{title:'خرید با خیال راحت',text:'',items:['ارسال سریع','پرداخت امن','پشتیبانی واقعی']}),block('faq',{title:'پرسش‌های خرید',text:'پاسخ پرسش‌های رایج را متناسب با فروشگاه خود ویرایش کنید.'}),contact],
 cinematic:[block('hero',{title:name,text:'کتاب‌ها را مثل یک فیلم خوب کشف کنید: جلدها، قصه‌ها و تجربه‌ای فراموش‌نشدنی.',button:'شروع تماشا',url:'#products'}),block('bookSpotlight',{title:'کتاب هفته',text:'دربارهٔ کتاب ویژه‌ای که این هفته روی پرده است بنویسید.'}),block('products',{title:'روی پرده',text:'کتاب‌های منتخب فروشگاه.'}),block('features',{title:'تجربهٔ ما',text:'',items:['انتخاب‌شده با وسواس','جلدها و نسخه‌های اصل','ارسال مطمئن']}),contact]
 };
 const retail={
 atelier:['استایل خودت را پیدا کن.','پوشاک و اکسسوری را با توجه به جزئیات انتخاب کنید.','مجموعهٔ تازه','انتخاب آگاهانه',['راهنمای اندازه','جزئیات جنس و دوخت','پاسخ‌گویی دربارهٔ سفارش']],
 tech:['انتخاب هوشمند، هر روز.','مشخصات را بررسی کنید و ابزار مناسب نیازتان را پیدا کنید.','ویترین دیجیتال','قبل از خرید، مقایسه کنید.',['مشخصات دقیق','مقایسهٔ مدل‌ها','راهنمای انتخاب']],
 botanical:['از طبیعت، برای زندگی.','محصولات طبیعی را با شناخت ترکیبات و کاربردشان انتخاب کنید.','انتخاب‌های طبیعی','داستان هر محصول',['معرفی ترکیبات','راهنمای مصرف','شرایط نگهداری']],
 jewel:['جزئیاتی که می‌درخشند.','زیورآلات و اکسسوری برای لحظه‌ها و سلیقهٔ شما.','مجموعهٔ منتخب','انتخابی با توجه به جزئیات',['اطلاعات متریال','راهنمای اندازه','شرایط نگهداری']],
 home:['خانه‌ای به سلیقهٔ تو.','دکور و لوازم کاربردی برای فضایی که دوستش دارید.','ویترین خانه','هماهنگ با فضای شما',['ابعاد دقیق','معرفی متریال','راهنمای چیدمان']],
 sport:['برای حرکت بعدی آماده‌ای؟','پوشاک و تجهیزات مناسب تمرین و مسیرتان را انتخاب کنید.','تجهیزات حرکت','آمادهٔ انتخاب',['راهنمای اندازه','مشخصات کاربردی','انتخاب مناسب تمرین']]
 };
 if(retail[template]){const [title,text,productsTitle,featuresTitle,items]=retail[template];const hero=block('hero',{title,text,button:'دیدن محصولات',url:'#products'}),products=block('products',{title:productsTitle,text:'محصولات منتشرشدهٔ فروشگاه اینجا نمایش داده می‌شوند.'}),features=block('features',{title:featuresTitle,text:'اطلاعات و خدمات واقعی فروشگاهتان را معرفی کنید.',items}),story=block('text',{title:'دربارهٔ '+name,text:'داستان برند، معیار انتخاب محصولات و ارزش‌های فروشگاهتان را اینجا بنویسید.'}),faq=block('faq',{title:'پیش از خرید',text:'پاسخ‌های فروشگاهتان را متناسب با شرایط واقعی ویرایش کنید.'});
 presets[template]=template==='atelier'?[hero,story,products,features,contact]:template==='tech'?[hero,features,products,faq,contact]:template==='botanical'?[hero,features,story,products,contact]:template==='jewel'?[hero,products,story,faq,contact]:template==='home'?[hero,story,features,products,contact]:[hero,products,features,faq,contact];}
 const meta=templateById(template);
 // Current templates are built from a recipe (block order) plus their own copy; the legacy ones keep their presets.
 if(meta?.recipe){const c=meta.copy,make={
  hero:()=>block('hero',{title:name,text:c.hero,button:c.button,url:'#products'}),
  products:()=>block('products',{title:c.productsTitle,text:c.productsText}),
  features:()=>block('features',{title:c.featuresTitle,text:'',items:c.featuresItems}),
  text:()=>block('text',{title:c.storyTitle||'دربارهٔ '+name,text:c.storyText||'داستان برند، معیار انتخاب محصولات و ارزش‌های فروشگاهتان را اینجا بنویسید.'}),
  quote:()=>block('quote',{title:c.quoteBy||name,text:c.quote||''}),
  marquee:()=>c.marqueeItems?block('marquee',{title:'استایل به انتخاب شما',text:'',items:c.marqueeItems}):block('marquee',{}),
  faq:()=>c.faqItems?block('faq',{title:c.faqTitle,text:'پیش از خرید، انتخاب آگاهانه داشته باشید.',items:c.faqItems}):block('faq',{}),
  contact:()=>contact};
  presets[template]=meta.recipe.map(t=>(make[t]||(()=>block(t,{})))());}
 const id=isKnownTemplate(template)?template:DEFAULT_TEMPLATE,ind=industryById(industry);
 // Industry copy and starter blocks are applied on top of the template layout; the template stays independent.
 let blocks=presets[id];
 if(ind.id!=='general'){
  blocks=blocks.map(b=>b.type==='features'&&ind.copy.featuresTitle?{...b,title:ind.copy.featuresTitle,items:ind.copy.featuresItems||b.items}:b.type==='products'&&ind.copy.productsTitle?{...b,title:ind.copy.productsTitle}:b);
  for(const extra of ind.extraBlocks){
   if(blocks.some(b=>b.type===extra.type))continue;
   const at=blocks.map(b=>b.type).lastIndexOf('contact'),added=block(extra.type,{title:extra.title,text:extra.text||'',items:extra.items||[]});
   blocks=at<0?[...blocks,added]:[...blocks.slice(0,at),added,...blocks.slice(at)];
  }
 }
 return {template:id,industry:ind.id,color:templateById(id).color,description:'',brandLogo:'',motion:'balanced',fonts:{display:'',body:''},surface:'',pages:[{id:uid(),slug:'',title:'خانه',blocks}]};
}
export function safeUrl(value){const s=String(value||'').trim();return /^(https?:\/\/|mailto:|tel:|#|\/(?!\/))/i.test(s)?s:''}
export function normalizeBrandLogo(value){if(typeof value!=='string'||value.length>2048)return '';try{const u=new URL(value);return u.protocol==='https:'&&!u.username&&!u.password?u.href:''}catch{return ''}}
function normalizeStoreFeatures(value){const v=value&&typeof value==='object'?value:{},r={};for(const k of ['mobileNav','backToTop','cardAltImage','categoryPills','priceRange','variantFilters','variantPills','imageZoom','stockBadges'])if(v[k]===true)r[k]=true;if(typeof v.cardSku==='boolean')r.cardSku=v.cardSku;if(['cart','bag'].includes(v.cartIcon))r.cartIcon=v.cartIcon;if(v.catalogTone==='navy')r.catalogTone='navy';if(typeof v.sizeGuide==='string'&&v.sizeGuide.trim())r.sizeGuide=v.sizeGuide.slice(0,2000);for(const field of ['headerLogoWidth','headerLogoMobileWidth'])if(Number.isFinite(v[field]))r[field]=Math.min(300,Math.max(60,Math.round(v[field])));return r}
const campaignFocus=v=>['left','center','right'].includes(v)?v:undefined;
export function normalizeDocument(value){const d=value&&typeof value==='object'?value:{};return {template:isKnownTemplate(d.template)?d.template:'studio',...(d.template==='arasteh'&&normalizeArastehDemo(d.demo)?{demo:normalizeArastehDemo(d.demo)}:{}),...(d.template==='arasteh'&&d.appearance==='industrial-bright'?{appearance:'industrial-bright'}:{}),...(d.template==='arasteh'&&d.launchBenefits===true?{launchBenefits:true}:{}),...(Object.keys(normalizeStoreFeatures(d.storeFeatures)).length?{storeFeatures:normalizeStoreFeatures(d.storeFeatures)}:{}),...(normalizeBrandLogo(d.brandLogoLight)?{brandLogoLight:normalizeBrandLogo(d.brandLogoLight)}:{}),...(normalizeBrandLogo(d.brandLogoDark)?{brandLogoDark:normalizeBrandLogo(d.brandLogoDark)}:{}),fonts:normalizeFonts(d.fonts),surface:normalizeSurface(d.surface),brandLogo:normalizeBrandLogo(d.brandLogo),color:/^#[0-9a-f]{6}$/i.test(d.color||'')?d.color:'#ff642d',motion:motionLevels.some(m=>m.id===d.motion)?d.motion:'simple',industry:normalizeIndustry(d.industry),description:String(d.description||'').slice(0,300),pages:(Array.isArray(d.pages)?d.pages:[]).filter(p=>p&&typeof p==='object').slice(0,20).map((p,i)=>({id:String(p.id||i),title:String(p.title||'صفحه').slice(0,120),description:String(p.description||'').slice(0,300),slug:i===0?'':/^[a-z0-9-]{1,48}$/.test(p.slug||'')?p.slug:'page-'+i,columns:[1,2,3,4].includes(p.columns)?p.columns:1,gap:Number.isFinite(Number(p.gap))?Math.max(0,Math.min(80,Number(p.gap))):0,blocks:(Array.isArray(p.blocks)?p.blocks:[]).slice(0,30).filter(b=>blockLabels[b?.type]).map((b,j)=>({id:String(b.id||j),type:b.type,...(b.type==='campaignHero'?{heroLightImage:normalizeBrandLogo(b.heroLightImage),campaignLogo:b.campaignLogo===true,campaignFocus:campaignFocus(b.campaignFocus)||'center',campaignMobileFocus:campaignFocus(b.campaignMobileFocus)||'left',...(/^#[0-9a-f]{6}$/i.test(b.campaignInkDark||'')?{campaignInkDark:b.campaignInkDark}:{}),...(/^#[0-9a-f]{6}$/i.test(b.campaignInkLight||'')?{campaignInkLight:b.campaignInkLight}:{})}:{}),...(b.type==='brandStory'?{storyLogo:b.storyLogo!==false}:{}),...(b.type==='marquee'&&typeof b.continuous==='boolean'?{continuous:b.continuous}:{}),heroGallery:b.type==='hero'&&Array.isArray(b.heroGallery)?[...new Set(b.heroGallery.map(normalizeBrandLogo).filter(Boolean))].slice(0,4):[],style:normalizeDesign(b.style),mobileStyle:normalizeDesign(b.mobileStyle),title:String(b.title||'').slice(0,180),text:String(b.text||'').slice(0,4000),button:String(b.button||'').slice(0,80),url:safeUrl(b.url),image:/^https:\/\//i.test(b.image||'')?String(b.image).slice(0,2048):'',items:(Array.isArray(b.items)?b.items:[]).slice(0,12).map(s=>String(s).slice(0,['gallery','logos','links','categoryGrid','sectionNav','supportCard'].includes(b.type)?2800:elementMeta[b.type]?.hint?2000:600))}))}))}}
