import assert from 'node:assert/strict';
import {chromium} from 'playwright-core';

const origin='http://127.0.0.1:3971';
const browser=await chromium.launch({channel:'chrome',headless:true});
try {
 for(const width of [1280,390]){
  const context=await browser.newContext({viewport:{width,height:900},isMobile:width===390,hasTouch:width===390});
  const page=await context.newPage();
  const blocked=[];
  let history='error', revision=1, approved=false;
  const tenant='11111111-1111-4111-8111-111111111111';
  const customerId='22222222-2222-4222-8222-222222222222';
  let customer={id:customerId,tenant_id:tenant,name:'مشتری نمونه',status:'active',custom_fields:{}};
  const orders=[];

  await context.route('**/*',async route=>{
   const request=route.request(), url=new URL(request.url());
   const method=request.method();
   if(url.origin==='https://cima-fixture.supabase.co'){
    const headers={'access-control-allow-origin':'*','access-control-allow-headers':'*','access-control-allow-methods':'GET,POST,OPTIONS'};
    if(method==='OPTIONS')return route.fulfill({status:204,headers});
    if(url.pathname==='/auth/v1/signup'&&method==='POST')return route.fulfill({headers,json:{id:'fixture',aud:'authenticated',email:'synthetic@example.invalid'}});
    if(url.pathname==='/auth/v1/token'&&method==='POST')return route.fulfill({headers,status:400,json:{code:'invalid_credentials',msg:'Synthetic sign-in rejected'}});
    if(url.pathname==='/rest/v1/rpc/crm_information_queue'&&method==='POST')return route.fulfill({headers,json:[]});
    if(url.pathname==='/rest/v1/crm_customers'&&method==='PATCH'){
     assert.equal(url.searchParams.get('id'),'eq.'+customerId);
     assert.equal(url.searchParams.get('tenant_id'),'eq.'+tenant);
     customer={...customer,...request.postDataJSON()};
     return route.fulfill({headers,json:{id:customerId}});
    }
    if(url.pathname==='/rest/v1/crm_orders'&&method==='POST'){
     const order=request.postDataJSON();
     assert.equal(order.tenant_id,tenant);
     assert.equal(order.customer_id,customerId);
     assert.equal(order.amount,120000);
     orders.push({...order,id:'fixture-order',created_at:'2026-12-03T00:00:00Z'});
     return route.fulfill({status:201,headers,json:{id:'fixture-order'}});
    }
    if(url.pathname==='/rest/v1/crm_customers'&&method==='GET')return route.fulfill({headers,json:[customer]});
    if(url.pathname==='/rest/v1/crm_orders'&&method==='GET')return route.fulfill({headers,json:orders});
    if(method==='GET'&&/^\/rest\/v1\/crm_[a-z_]+$/.test(url.pathname))return route.fulfill({headers,json:[]});
   }
   if(url.origin===origin&&url.pathname==='/api/crm/knowledge'){
    if(url.searchParams.has('view'))return route.fulfill({json:{learning:null}});
    const entry={id:'fixture',title:'ساعات آزمایشی',question:'چه وقت باز است؟',answer:revision===1?'۹ صبح':'۱۰ صبح',category:'faq',status:approved?'approved':'draft',revision};
    if(method==='GET')return route.fulfill({json:{entries:[entry]}});
    const body=request.postDataJSON();
    assert.equal(body.revision,revision);
    assert.ok(['update','approve'].includes(body.action));
    if(body.action==='update')assert.equal(body.answer,'۱۰ صبح');
    else approved=true;
    revision++;
    return route.fulfill({json:{entry:{id:entry.id}}});
   }
   if(url.origin===origin&&url.pathname==='/api/crm/zernio/history'){
    if(method==='POST'){
     const {action}=request.postDataJSON();
     assert.equal(action,history==='error'?'retry':'step');
     history=action==='retry'?'queued':'complete';
    }
    return route.fulfill({json:{jobs:[{status:history,lastErrorCode:history==='error'?'HISTORY_RECONNECT_REQUIRED':null}]}});
   }
   if(url.origin===origin&&(method==='GET'||request.isNavigationRequest()&&method==='HEAD'))return route.continue();
   if(method!=='GET')blocked.push(url.pathname);
   return route.abort();
  });
  const button=(name)=>page.getByRole('button',{name,exact:true});
  async function visit(path){
   const response=await page.goto(origin+path);
   assert.equal(response.status(),200,path);
   assert.equal(await page.locator('html').getAttribute('dir'),'rtl');
  }
  await visit('/signup');
  await page.locator('input[name=name]').fill('آزمایش سیما');
  await page.locator('input[name=phone]').fill('09123456789');
  await page.locator('input[name=password]').fill('synthetic-password');
  await page.locator('input[name=password_confirmation]').fill('other-password');
  await button('ساخت حساب').click();
  await page.getByText('رمزهای عبور با هم مطابقت ندارند.').waitFor();
  await page.locator('input[name=password_confirmation]').fill('synthetic-password');
  await button('ساخت حساب').click();
  await page.getByText(/حساب ساخته شد/).waitFor();
  await visit('/login');
  await page.locator('input[name=phone]').fill('09123456789');
  await page.locator('input[name=password]').fill('synthetic-password');
  await button('نمایش رمز عبور').click();
  assert.equal(await page.locator('input[name=password]').getAttribute('type'),'text');
  await button('ورود امن').click();
  await page.getByText('Synthetic sign-in rejected').waitFor();

  await visit('/cima-qa/commercial');
  await page.getByLabel('وضعیت اشتراک').selectOption('expired');
  await page.getByText(/اشتراک سیما پایان یافته/).first().waitFor();
  await page.getByLabel('وضعیت اشتراک').selectOption('active');
  await page.getByLabel('وضعیت حساب').selectOption('reconnect');
  await page.getByText(/مجوز حساب اینستاگرام را دوباره تأیید کنید/).waitFor();
  await page.getByLabel('وضعیت حساب').selectOption('connected');
  await page.getByLabel('وضعیت حساب').selectOption('unavailable');
  await page.getByText('دریافت وضعیت اتصال انجام نشد.').waitFor();
  await button('بررسی دوباره').click();
  await page.getByText(/یک حساب حرفه‌ای Business یا Creator را متصل کنید/).waitFor();

  await visit('/cima-qa/phase2');
  await page.getByRole('note').waitFor();
  await page.getByRole('button',{name:/آزمایشی ۱ — اطلاعات تأییدشده/}).first().click();
  await page.getByRole('heading',{name:'حافظهٔ مشتری'}).waitFor();
  await page.getByRole('tab',{name:'تاریخچه',exact:true}).click();
  await page.getByText('رنگ آبی می‌خواهم',{exact:true}).waitFor();
  if(width===390)await button('بازگشت به فهرست').click();

  await visit('/cima-qa/acceptance');
  await page.getByRole('button',{name:/ساعات آزمایشی/}).click();
  await page.getByLabel('پاسخ دقیق و تأییدشدهٔ کسب‌وکار').fill('۱۰ صبح');
  assert.equal(await button('تأیید این نسخه').isEnabled(),false);
  await button('ذخیره پیش‌نویس').click();
  await page.getByText(/نسخهٔ جدید به‌صورت پیش‌نویس ذخیره شد/).waitFor();
  await button('تأیید این نسخه').click();
  await page.getByText(/منبع تأیید شد/).waitFor();
  await page.getByText(/اتصال حساب قطع شده/).waitFor();
  await button('تلاش دوباره برای همگام‌سازی').click();
  await page.getByText('تکمیل',{exact:true}).waitFor();
  assert.equal(history,'complete');

  await visit('/cima-qa/acceptance?workspace=1');
  await button('مشتریان').click();
  await page.getByRole('button',{name:/مشتری نمونه/}).first().click();
  await button('ویرایش پرونده').click();
  await page.getByLabel('نام مشتری').fill('مشتری نمونه ویرایش‌شده');
  await button('ذخیره').click();
  await page.getByText('ذخیره شد.',{exact:true}).waitFor();
  assert.equal(customer.name,'مشتری نمونه ویرایش‌شده');
  await button('فروش').click();
  await page.getByRole('tab',{name:'سفارش‌ها',exact:true}).click();
  await button('افزودن سفارش').click();
  await page.getByLabel('شماره یا مرجع سفارش').fill('SYNTHETIC-01');
  await page.getByLabel('مبلغ نهایی / تومان').fill('120000');
  await button('ذخیره').click();
  await page.getByText('SYNTHETIC-01',{exact:true}).waitFor();
  assert.equal(orders.length,1);

  await visit('/cima-qa/human-copilot');
  await button('ثبت اصلاح برای یادگیری').click();
  await page.getByLabel('سؤال عمومی').fill('نشانی شعبه چیست؟');
  await page.getByLabel('پاسخ اصلاح‌شدهٔ عمومی').fill('خیابان دوم، پلاک ۵');
  await button('ثبت اصلاح، بدون ارسال').click();
  await page.getByText('اصلاح برای یادگیری ثبت شد').waitFor();
  await button('بازنشانی نمونه').click();
  await button('رد پیشنهاد').click();
  await page.getByText('پیشنهاد رد شد').waitFor();

  await visit('/cima-qa/proactive');
  await button('فرصت‌های فروش').click();
  await button('آماده‌سازی پیگیری').click();
  await page.getByRole('dialog',{name:'تأیید پیگیری'}).waitFor();
  await button('تأیید و ذخیره پیگیری').click();
  await page.getByText(/پیگیری ذخیره شد. هیچ پیامی ارسال نشد/).waitFor();

  await visit('/cima-qa/autonomy');
  await button('اجرای آزمایشی بدون ارسال').click();
  await page.getByText(/اجرای بدون ارسال/).waitFor();
  assert.deepEqual(blocked,[]);
  console.log(`CIMA synthetic browser acceptance passed at ${width}px`);
  await context.close();
 }
} finally {
 await browser.close();
}
