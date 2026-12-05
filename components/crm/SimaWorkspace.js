'use client';
import {useCallback,useEffect,useMemo,useRef,useState} from 'react';
import {House,MessagesSquare,Users,TrendingUp,Settings2} from 'lucide-react';
import {createClient} from '../../lib/supabase/client';
import {industries,statusNames,normalizePhone} from './industry';
import styles from './SimaWorkspace.module.css';
import InformationWorkspace,{ProfileField} from './InformationWorkspace';
import {profileValue} from './information';
import {uniqueDisplayMessages} from '../../lib/crm/dedupe-display.mjs';
import ZernioConnection from './ZernioConnection';
import CrmOnboarding from './CrmOnboarding';
import SimaInbox from './SimaInbox';
import HumanReviewWorkspace from './HumanReviewWorkspace';
import KnowledgeWorkspace from './KnowledgeWorkspace';
import TopicsWorkspace from './TopicsWorkspace';
import {proactiveRecommendations} from '../../lib/crm/proactive.mjs';
import CustomerIntelligence from './CustomerIntelligence';
import ProactiveWorkspace from './ProactiveWorkspace';
const sections={overview:'نمای کلی',inbox:'صندوق مکالمات',reviews:'نیازمند پاسخ شما',knowledge:'دانش کسب‌وکار',topics:'موضوع‌ها و پاسخ خودکار',customers:'مشتریان',interactions:'گفت‌وگو و تعاملات',leads:'فرصت‌های فروش',orders:'سفارش‌ها',tasks:'پیگیری‌ها',information:'اطلاعات جدید',connections:'اتصال‌ها',settings:'صنف و قوانین',reports:'تاریخچه و گزارش'};
// Five groups keep the menu short; every original section is still one tap away.
const single={customers:'مشتری',interactions:'تعامل',leads:'فرصت فروش',orders:'سفارش',tasks:'پیگیری'};
const groups=[{id:'home',label:'خانه',icon:House,items:['overview']},{id:'chat',label:'گفت‌وگو',icon:MessagesSquare,items:['reviews','inbox']},{id:'people',label:'مشتریان',icon:Users,items:['customers','information','interactions']},{id:'sales',label:'فروش',icon:TrendingUp,items:['leads','orders','tasks']},{id:'manage',label:'مدیریت',icon:Settings2,items:['connections','knowledge','topics','settings','reports']}];
const tables={customers:'crm_customers',interactions:'crm_interactions',leads:'crm_leads',orders:'crm_orders',tasks:'crm_tasks',reports:'crm_events'};
const channels=['manual','instagram','whatsapp','telegram','bale','eitaa','rubika','soroush','website','phone'];
const channelNames={manual:'ثبت دستی',instagram:'اینستاگرام',whatsapp:'واتساپ',telegram:'تلگرام',bale:'بله',eitaa:'ایتا',rubika:'روبیکا',soroush:'سروش',website:'وب‌سایت',phone:'تماس'};
const date=v=>new Date(v).toLocaleString('fa-IR',{timeZone:'Asia/Tehran'}),num=v=>Number(v||0).toLocaleString('fa-IR');
const initialSettings={industry:'retail',business_name:'',followup_hours:24,max_attempts:2,automation_enabled:true};
export default function SimaWorkspace({userId,request=null,connection,onAccount,onSupport}){
const db=useMemo(()=>createClient(),[]),[section,setSection]=useState('overview'),[data,setData]=useState({customers:[],interactions:[],leads:[],orders:[],tasks:[],reports:[]}),[settings,setSettings]=useState(initialSettings),[draftSettings,setDraftSettings]=useState(initialSettings),[search,setSearch]=useState(''),[filter,setFilter]=useState(''),[form,setForm]=useState(null),[busy,setBusy]=useState(false),[loading,setLoading]=useState(true),[error,setError]=useState(''),[notice,setNotice]=useState(''),[fields,setFields]=useState([]),[informationStates,setInformationStates]=useState([]),[informationQueue,setInformationQueue]=useState([]),[informationEditing,setInformationEditing]=useState(false);
const [health,setHealth]=useState(null);
const [target,setTarget]=useState({});
useEffect(()=>{let active=true;fetch('/api/crm/health',{cache:'no-store'}).then(r=>r.ok?r.json():null).then(x=>{if(active)setHealth(x)}).catch(()=>{});return()=>{active=false;};},[]);
useEffect(()=>{const params=new URLSearchParams(window.location.search);if(params.get('sima_section')==='connections')setSection('connections');else if(params.has('sima_customer'))setSection('customers');},[]);
const loadSeq=useRef(0);
const load=useCallback(async()=>{
 const request=++loadSeq.current;
 try{
 const keys=Object.keys(tables),results=await Promise.all(keys.map(async k=>{
 if(k==='interactions'){
  const all=[];
  // On overview, reports and settings, a short activity sample is enough.
  // Full histories are loaded only when a conversation/customer view requires them.
  const maxPages=['inbox','customers','interactions'].includes(section)?8:1;
  for(let page=0;page<maxPages;page++){
   const res=await db.from(tables[k]).select('*').eq('tenant_id',userId)
    .order('created_at',{ascending:false}).range(page*500,page*500+499);
   if(res.error)return res;
   all.push(...(res.data||[]));if((res.data||[]).length<500)break;
  }
  return {data:uniqueDisplayMessages(all),error:null};
 }
 if(k!=='customers')return db.from(tables[k]).select(k==='reports'?'id,entity,entity_id,kind,created_at':'*').eq('tenant_id',userId).order('created_at',{ascending:false}).limit(500);
 const all=[];
 for(let p=0;p<20;p++){
  const page=await db.from('crm_customers').select('*').eq('tenant_id',userId).order('created_at',{ascending:false}).range(p*1000,p*1000+999);
  if(page.error)return page;
  all.push(...(page.data||[]));if((page.data||[]).length<1000)break;
 }
 return {data:all,error:null};
}));if(request!==loadSeq.current)return;
 const cfg=await db.from('crm_settings').select('*').eq('tenant_id',userId).maybeSingle();
 if(request!==loadSeq.current)return;
 const failed=keys.filter((k,i)=>!!results[i].error);
 if(failed.length||cfg.error)setError('بعضی از بخش‌های سیما موقتاً در دسترس نیستند؛ اطلاعات سالم همچنان نمایش داده می‌شوند.');
 else setError('');
 setData(prev=>Object.fromEntries(keys.map((k,i)=>[k,results[i].error?prev[k]||[]:results[i].data||[]])));if(cfg.data){setSettings(cfg.data);setDraftSettings(v=>form?v:cfg.data);}const extras=await Promise.all([db.from('crm_field_definitions').select('*').eq('tenant_id',userId).order('priority',{ascending:false}).limit(200),db.from('crm_information_states').select('*').eq('tenant_id',userId).order('updated_at',{ascending:false}).limit(5000),db.rpc('crm_information_queue',{p_limit:500}) ]);
 if(request!==loadSeq.current)return;
 if(extras.some(r=>r.error))setError('برخی داده‌های اطلاعات مشتریان بارگذاری نشدند؛ بخش‌های سالم قابل استفاده‌اند.');
 if(!extras[0].error)setFields(extras[0].data||[]);
 if(!extras[1].error)setInformationStates(extras[1].data||[]);
 if(!extras[2].error)setInformationQueue(extras[2].data||[]);setLoading(false);
 }catch(e){if(request===loadSeq.current){setError('دریافت اطلاعات سیما با خطا مواجه شد. دوباره تلاش کنید.');setLoading(false);}}
},[db,userId,form,section]);
useEffect(()=>{let alive=true;const refresh=()=>{if(alive&&document.visibilityState==='visible'&&!form&&!informationEditing&&section!=='settings')load();};refresh();const timer=setInterval(refresh,90000);window.addEventListener('focus',refresh);return()=>{alive=false;clearInterval(timer);window.removeEventListener('focus',refresh);};},[load,form,section,informationEditing]);
useEffect(()=>{if(['customers','leads'].includes(section)&&form){document.getElementById(section==='customers'?'sima-customer-editor':'sima-lead-editor')?.scrollIntoView({behavior:'smooth',block:'start'});}},[section,Boolean(form)]);
// Deep links from the dashboard ("Today" board): open a specific section on request.
useEffect(()=>{if(request?.section&&sections[request.section])navigate(request.section,request.customerId);},[request?.nonce]);
function navigate(k,customerId='',recordId='',lifecycle=''){setTarget({customerId,recordId,lifecycle});setSection(k);setInformationEditing(false);if(k==='settings')setDraftSettings(settings);setForm(null);setSearch('');setFilter(customerId);setError('');setNotice('');}
const customer=id=>data.customers.find(c=>c.id===id)?.name||'مشتری',industry=industries[settings.industry]||industries.retail;
function open(record=null){setError('');setNotice('');setForm(record||{customer_id:data.customers[0]?.id||'',status:section==='customers'?'new':section==='orders'?'pending':'scheduled',stage:'new',channel:'manual',direction:'inbound',kind:'message',custom_fields:{},items:[]});}
async function save(e){e.preventDefault();setBusy(true);setError('');try{let value;
if(section==='settings'){value={industry:draftSettings.industry,business_name:draftSettings.business_name,followup_hours:Number(draftSettings.followup_hours),max_attempts:Number(draftSettings.max_attempts),automation_enabled:draftSettings.automation_enabled,tenant_id:userId,updated_at:new Date().toISOString()};const r=await db.from('crm_settings').upsert(value);if(r.error)throw r.error;setSettings(value);}
else{const f=form;if(section==='customers')value={name:f.name?.trim(),phone:normalizePhone(f.phone),instagram:(f.instagram||'').trim().replace(/^@/,''),city:f.city||'',status:f.status,tags:f.tags||'',notes:f.notes||'',do_not_contact:!!f.do_not_contact,custom_fields:f.custom_fields||{},updated_at:new Date().toISOString()};
if(section==='interactions')value={customer_id:f.customer_id,channel:f.channel,direction:f.direction,kind:f.kind,body:f.body};
if(section==='leads')value={customer_id:f.customer_id,title:f.title,stage:f.stage,amount:f.amount===''||f.amount==null?null:Number(f.amount),notes:f.notes||''};
if(section==='orders')value={customer_id:f.customer_id,reference:f.reference,amount:Number(f.amount),status:f.status,items:f.items||[]};
if(section==='tasks')value={customer_id:f.customer_id,title:f.title,due_at:new Date(f.due_at).toISOString(),status:f.status,result:f.result||''};
const q=f.id?db.from(tables[section]).update(value).eq('id',f.id).eq('tenant_id',userId):db.from(tables[section]).insert({...value,tenant_id:userId});const r=await q.select('id').single();if(r.error)throw r.error;}
setForm(null);setNotice('ذخیره شد.');await load();}catch(e){setError(e.message?.includes('crm_field_invalid_birthday')?'روز و ماه تولد را به‌شکل ماه/روز شمسی وارد کنید؛ مثل ۰۳/۱۵.':e.message?.includes('crm_field_invalid')?'مقدار یکی از فیلدهای دلخواه با نوع آن سازگار نیست.':e.code==='23505'?'شماره، شناسه یا مرجع تکراری است؛ پروندهٔ قبلی را ویرایش کنید.':e.code==='42501'?'اشتراک فعال سیما برای ثبت تغییرات لازم است.':section==='orders'&&e instanceof SyntaxError?'ساختار اقلام سفارش معتبر نیست.':'ذخیره انجام نشد؛ فیلدها و اتصال را بررسی کنید.');}finally{setBusy(false);}}
async function confirmFollowup({leadId,customerId,title,due}){
 const result=await db.rpc('crm_confirm_opportunity_followup',{p_customer:customerId,p_lead:leadId,p_title:title,p_due:due});
 if(result.error)throw result.error;
 if(!result.data?.id)throw Error('followup_unavailable');
 await load();
 return result.data;
}
const proactiveProps={data,onNavigate:navigate,onCustomer:id=>navigate('customers',id),onEditLead:id=>open(data.leads.find(lead=>lead.id===id)),onSaveTask:confirmFollowup};
const rows=(data[section]||[]).filter(r=>(!target.recordId||section==='leads'||r.id===target.recordId)&&(!filter||r.customer_id===filter||r.id===filter)&&[r.name,r.title,r.body,r.reference,r.phone,r.instagram,r.tags,r.notes,customer(r.customer_id)].join(' ').toLowerCase().includes(search.toLowerCase()));
const input=(key,label,type='text',required=false)=> <label>{label}<input type={type} required={required} value={form?.[key]??''} maxLength={type==='text'?200:undefined} min={type==='number'?0:undefined} onChange={e=>setForm({...form,[key]:e.target.value})}/></label>;
const select=(key,label,options)=><label>{label}<select value={form?.[key]||''} onChange={e=>setForm({...form,[key]:e.target.value})}>{Object.entries(options).map(([k,v])=><option key={k} value={k}>{v}</option>)}</select></label>;
const recommendations=useMemo(()=>proactiveRecommendations({...data,settings}),[data,settings]);
const group=groups.find(g=>g.items.includes(section))||groups[0];
return <section className={styles.workspace} dir="rtl"><header className={styles.header}><div><h2>سیما؛ همراه ارتباط با مشتری</h2><p>{settings.business_name||'فضای کاری شما'} · {industry.name}</p></div>{health&&<button type="button" className={health.status==='ready'?styles.chip:styles.chipWarn} onClick={()=>navigate('connections')}><i aria-hidden="true"/>{health.status==='ready'?'تنظیمات اتصال آماده':health.status==='setup_required'?'اتصال حساب لازم است':'اتصال نیازمند بررسی'}</button>}</header>
<nav className={styles.nav} aria-label="بخش‌های سیما">{groups.map(g=>{const Icon=g.icon;return <button key={g.id} type="button" className={group.id===g.id?styles.active:''} aria-current={group.id===g.id?'page':undefined} onClick={()=>group.id!==g.id&&navigate(g.items[0])}><Icon size={20} aria-hidden="true"/><span>{g.label}</span></button>;})}</nav>
{group.items.length>1&&<div className={styles.subnav} role="tablist" aria-label={group.label}>{group.items.map(k=><button key={k} type="button" role="tab" aria-selected={section===k} className={section===k?styles.active:''} onClick={()=>navigate(k)}>{sections[k]}{k==='information'&&informationQueue.length>0&&<b>{num(informationQueue.length)}</b>}</button>)}</div>}{error&&<p role="alert" className={styles.error}>{error}</p>}{notice&&<p role="status">{notice}</p>}{loading?<p role="status">در حال بارگذاری سیما…</p>:<>
{section==='overview'&&<CrmOnboarding access={{state:'active'}} connection={connection}
 onConnect={()=>navigate('connections')} onRetry={connection?.reload} onSupport={onSupport}/>}{health?.status==='degraded'&&<div className={styles.connection} role="alert"><strong>اتصال سیما نیازمند بررسی است</strong><span>تنظیمات اتصال یا دریافت اطلاعات نیازمند بررسی است. وضعیت فعلی تأیید ارسال و دریافت واقعی پیام نیست.</span></div>}
{section==='overview'&&<><div className={styles.stats}>{[['پروندهٔ مشتری',data.customers.length,'customers'],['فرصت باز',data.leads.filter(x=>!['won','lost'].includes(x.stage)).length,'leads'],['پیگیری در انتظار',data.tasks.filter(x=>x.status==='scheduled').length,'tasks'],['فروش ثبت‌شده / تومان',data.orders.filter(x=>x.status==='paid').reduce((n,x)=>n+Number(x.amount),0),'orders']].map(([k,v,go])=><article key={k}><button type="button" onClick={()=>navigate(go)}><span>{k}</span><strong>{num(v)}</strong></button></article>)}</div>
<ProactiveWorkspace mode="daily" {...proactiveProps} recommendations={recommendations}/>
<div className={styles.homeGrid}><div className={styles.panel}><h3>اقدام سریع</h3><div className={styles.quick}>{[['reviews','پاسخ به پیام‌ها'],['inbox','صندوق مکالمات'],['information','اطلاعات جدید',informationQueue.length],['connections','اتصال پیج‌ها']].map(([k,l,n])=><button key={k} type="button" onClick={()=>navigate(k)}>{l}{n>0&&<b>{num(n)}</b>}</button>)}</div></div></div>
{!data.customers.length&&<div className={styles.panel}><h3>شروع کار</h3><p>با دریافت پیام، پروندهٔ مشتری ساخته می‌شود. برای ارتباط‌های خارج از صندوق، پرونده را دستی ثبت کنید.</p><button type="button" onClick={()=>navigate('customers')}>رفتن به پرونده‌های مشتری</button></div>}</>}
{section==='inbox'&&<SimaInbox db={db} userId={userId} customers={data.customers} interactions={data.interactions} informationQueue={informationQueue} onRefresh={load}/>}
{section==='reviews'&&<HumanReviewWorkspace key={target.customerId||'all'} forCustomer={target.customerId} onClearCustomer={()=>navigate('reviews')}/>}
{section==='knowledge'&&<KnowledgeWorkspace/>}
{section==='topics'&&<TopicsWorkspace/>}
{section==='connections'&&<>
 <ZernioConnection connection={connection} onAccount={onAccount} onSupport={onSupport} onInbox={()=>navigate('inbox')}/>
 <ZernioConnection connection={connection} onAccount={onAccount} onSupport={onSupport} platform="whatsapp"/>
</>}
{section==='information'&&<InformationWorkspace db={db} userId={userId} fields={fields} states={informationStates} queue={informationQueue} customers={data.customers} interactions={data.interactions} onRefresh={load} onEditingChange={setInformationEditing} onEditCustomer={id=>{const c=data.customers.find(x=>x.id===id);if(c){setSection('customers');setForm(c);setInformationEditing(false);}}}/>}
{section==='settings'&&<form onSubmit={save} className={styles.form}><h3>صنف و قانون پیگیری</h3><label>نام کسب‌وکار<input value={draftSettings.business_name} maxLength={120} onChange={e=>setDraftSettings({...draftSettings,business_name:e.target.value})}/></label><label>بستهٔ صنفی<select value={draftSettings.industry} onChange={e=>setDraftSettings({...draftSettings,industry:e.target.value})}>{Object.entries(industries).map(([k,v])=><option key={k} value={k}>{v.name}</option>)}</select></label><p>فیلدهای اختصاصی: {(industries[draftSettings.industry]?.fields||[]).join(' · ')}</p><label>پیگیری پیشنهاد پس از چند ساعت؟<input type="number" min="1" max="720" required value={draftSettings.followup_hours} onChange={e=>setDraftSettings({...draftSettings,followup_hours:e.target.value})}/></label><label>سقف تلاش برای اتصال آینده<input type="number" min="1" max="5" required value={draftSettings.max_attempts} onChange={e=>setDraftSettings({...draftSettings,max_attempts:e.target.value})}/></label><label><input type="checkbox" checked={draftSettings.automation_enabled} onChange={e=>setDraftSettings({...draftSettings,automation_enabled:e.target.checked})}/>ساخت خودکار پیگیری برای پیشنهادهای جدید</label><p>تغییر صنف اطلاعات قبلی را پاک نمی‌کند. زمان‌ها با ساعت دستگاه وارد و با زمان ایران نمایش داده می‌شوند.</p><button disabled={busy}>ذخیرهٔ تنظیمات</button></form>}
{tables[section]&&<>{section!=='customers'&&<div className={styles.toolbar}><input aria-label="جست‌وجو در سیما" placeholder="جست‌وجوی نام، شماره یا متن…" value={search} onChange={e=>setSearch(e.target.value)}/>{!['customers','reports'].includes(section)&&<select aria-label="فیلتر مشتری" value={filter} onChange={e=>{setTarget({});setFilter(e.target.value);}}><option value="">همهٔ مشتریان</option>{data.customers.map(c=><option key={c.id} value={c.id}>{c.name}</option>)}</select>}{target.recordId&&section!=='leads'&&<button type="button" onClick={()=>setTarget({})}>نمایش همهٔ رکوردها</button>}{section!=='reports'&&<button disabled={busy||(!['customers'].includes(section)&&!data.customers.length)} onClick={()=>open()}>افزودن {single[section]||sections[section]}</button>}</div>}{section!=='customers'&&<small>حداکثر ۵۰۰ رکورد اخیر هر بخش نمایش داده می‌شود.</small>}
{form&&<form id={section==='customers'?'sima-customer-editor':section==='leads'?'sima-lead-editor':undefined} className={styles.form} onSubmit={save}><h3>{form.id?'ویرایش':'ثبت'} {single[section]||sections[section]}</h3>{section!=='customers'&&select('customer_id','مشتری',Object.fromEntries(data.customers.map(c=>[c.id,c.name])))}
{section==='customers'&&<>{input('name','نام مشتری','text',true)}{input('phone','شماره تماس')}{input('instagram','شناسهٔ اینستاگرام')}{input('city','شهر')}{input('tags','برچسب‌ها؛ مثل مشتری وفادار، همکار')}{select('status','وضعیت',Object.fromEntries(['new','active','dormant','closed'].map(k=>[k,statusNames[k]])))}{industry.fields.filter(label=>!fields.some(f=>f.enabled&&f.label===label)).map(field=><label key={field}>{field}<input maxLength={200} value={form.custom_fields?.[field]||''} onChange={e=>setForm({...form,custom_fields:{...form.custom_fields,[field]:e.target.value}})}/></label>)}{fields.filter(f=>f.enabled).map(field=><ProfileField key={field.id} field={field} value={profileValue(form,field)} onChange={value=>setForm({...form,custom_fields:{...form.custom_fields,[field.key]:value}})}/>)}<label><input type="checkbox" checked={!!form.do_not_contact} onChange={e=>setForm({...form,do_not_contact:e.target.checked})}/>توقف پیگیری و تماس با این مشتری</label></>}
{section==='interactions'&&<>{informationQueue.find(q=>q.customer_id===form.customer_id)&&!/(شکایت|ناراضی|خراب|فوری|عجله)/.test(form.body||'')&&<div className={styles.connection}><strong>اطلاعات جدید برای تعامل بعدی</strong><span>{informationQueue.find(q=>q.customer_id===form.customer_id).question}</span><small>اول درخواست اصلی مشتری را پاسخ بدهید؛ پرسیدن این سؤال اختیاری است.</small></div>}{select('channel','کانال',channelNames)}{select('direction','جهت', {inbound:'دریافتی',outbound:'ارسالی'})}{select('kind','نوع تعامل',{message:'پیام',offer:'پیشنهاد ارسالی',call:'تماس',note:'یادداشت'})}<label>متن تعامل<textarea required maxLength={8000} value={form.body||''} onChange={e=>setForm({...form,body:e.target.value})}/></label></>}
{section==='leads'&&<>{input('title','نیاز یا فرصت','text',true)}{input('amount','مبلغ تقریبی / تومان','number')}{select('stage','مرحله',Object.fromEntries(['new','qualified','offered','won','lost'].map(k=>[k,statusNames[k]])))}</>}
{section==='orders'&&<>{input('reference','شماره یا مرجع سفارش','text',true)}{input('amount','مبلغ نهایی / تومان','number',true)}{select('status','وضعیت',Object.fromEntries(['pending','paid','cancelled'].map(k=>[k,statusNames[k]])))}<div>{(form.items||[]).map((item,i)=><div key={i}><label>نام محصول<input required value={item.name||''} maxLength={200} onChange={e=>setForm({...form,items:form.items.map((x,j)=>j===i?{...x,name:e.target.value}:x)})}/></label><label>تعداد<input type="number" min="1" required value={item.quantity||1} onChange={e=>setForm({...form,items:form.items.map((x,j)=>j===i?{...x,quantity:Number(e.target.value)}:x)})}/></label><label>قیمت واحد / تومان<input type="number" min="0" required value={item.unit_price??0} onChange={e=>setForm({...form,items:form.items.map((x,j)=>j===i?{...x,unit_price:Number(e.target.value)}:x)})}/></label><button type="button" onClick={()=>setForm({...form,items:form.items.filter((_,j)=>j!==i)})}>برداشتن ردیف</button></div>)}<button type="button" disabled={(form.items||[]).length>=30} onClick={()=>setForm({...form,items:[...(form.items||[]),{name:'',quantity:1,unit_price:0}]})}>افزودن قلم سفارش</button></div></>}
{section==='tasks'&&<>{input('title','عنوان پیگیری','text',true)}{input('due_at','زمان اجرا / ساعت دستگاه','datetime-local',true)}{select('status','وضعیت',Object.fromEntries(['scheduled','completed','cancelled'].map(k=>[k,statusNames[k]])))}{input('result','نتیجهٔ اقدام')}</>}
{['customers','leads'].includes(section)&&<label>یادداشت<textarea maxLength={4000} value={form.notes||''} onChange={e=>setForm({...form,notes:e.target.value})}/></label>}<div><button disabled={busy}>{busy?'در حال ذخیره…':'ذخیره'}</button><button type="button" disabled={busy} onClick={()=>setForm(null)}>انصراف</button></div></form>}
{section==='leads'?<ProactiveWorkspace mode="pipeline" {...proactiveProps} customerFilter={filter} search={search}/>:section==='customers'?<CustomerIntelligence initialCustomer={target.customerId} initialLifecycle={target.lifecycle} db={db} userId={userId} customers={data.customers} interactions={data.interactions} orders={data.orders} leads={data.leads} tasks={data.tasks} informationQueue={informationQueue} informationStates={informationStates} fields={fields} onAdd={()=>open()} onEdit={record=>open(record)} onRefresh={load}/>:<><div className={styles.records}>{rows.map(r=><article key={r.id}><div><strong>{r.name||r.title||r.reference||(section==='reports'?({'crm_customers':'پروندهٔ مشتری','crm_interactions':'تعامل','crm_tasks':'پیگیری','crm_orders':'سفارش','crm_settings':'تنظیمات','crm_leads':'فرصت فروش'}[r.entity]||r.entity):customer(r.customer_id))}</strong>{r.customer_id&&<small>{customer(r.customer_id)}</small>}<p>{r.body||r.notes||r.phone||r.result||''}</p>{r.instagram&&<small dir="ltr">@{r.instagram}</small>}{r.tags&&<p>{r.tags}</p>}{r.amount!=null&&<p>{num(r.amount)} تومان</p>}<small>{statusNames[r.status||r.stage]|| (r.kind==='insert'?'ثبت جدید':r.kind==='update'?'ویرایش':channelNames[r.channel])}</small>{r.due_at&&<p>{date(r.due_at)}</p>}<small>{date(r.created_at)}</small></div>{!['reports','interactions'].includes(section)&&<button onClick={()=>open({...r,due_at:r.due_at?new Date(new Date(r.due_at).getTime()-new Date().getTimezoneOffset()*60000).toISOString().slice(0,16):undefined})}>ویرایش</button>}</article>)}</div>{!rows.length&&<div className={styles.empty}>هنوز رکوردی در این بخش ثبت نشده است.</div>}</>}
</>}
</>}</section>;
}
