'use client';

import {FREE_BUILDER_ENABLED} from '../lib/site-builder';
import {groupDashboardProducts} from '../lib/dashboard-product-menu.mjs';
import Link from 'next/link';
import dynamic from 'next/dynamic';
import {Activity} from 'react';
const SimaWorkspace=dynamic(()=>import('./crm/SimaWorkspace'));
const InlineSiteBuilder=dynamic(()=>import('./InlineSiteBuilder'));
import ChatMessage from './ChatMessage';
import CustomerServiceOverview from './CustomerServiceOverview';
import TodayBoard from './TodayBoard';
import CrmOnboarding from './crm/CrmOnboarding';
import useCrmConnection from './crm/useCrmConnection';
import {readCrmEntitlement,crmSubscription,subscriptionPeriod} from '../lib/crm/commercial-readiness.mjs';
import ApuBookstoreSetup from './ApuBookstoreSetup';
import { useEffect, useMemo, useState } from 'react';
import { createClient } from '../lib/supabase/client';
import { daysRemainingIran } from '../lib/subscription-days';
import {
  ArrowLeft, BarChart3, Check, CircleHelp, Clock3, Database, ExternalLink,
  FileText, LogOut, MessageCircle, Plus, RefreshCw, Send, ShieldCheck,
  SlidersHorizontal, Trash2, WalletCards, X, PanelsTopLeft,
} from 'lucide-react';

const number = (value) => new Intl.NumberFormat('fa-IR').format(value ?? 0);
const dateTime = (value) => new Intl.DateTimeFormat('fa-IR', { timeZone: 'Asia/Tehran', dateStyle: 'medium', timeStyle: 'short' }).format(new Date(value));
const sourceLabels = { source_price: 'قیمت از منبع', usd_subscription: 'اشتراک دلاری', fixed_price: 'قیمت ثابت' };
const ruleLabels = { maximum_change_percent: 'سقف تغییر قیمت', minimum_margin_percent: 'حداقل حاشیه سود', fixed_price: 'قیمت ثابت', custom: 'قانون شخصی' };
const nav = [
  ['overview', 'نمای کلی', BarChart3],
  ['account', 'اشتراک و فروشگاه', WalletCards],
  ['builder', 'سایت‌ساز دلسا', PanelsTopLeft],
  ['sources', 'منابع قیمت', Database],
  ['rules', 'قوانین قیمت‌گذاری', SlidersHorizontal],
  ['reports', 'گزارش‌ها و اجراها', FileText],
  ['support', 'پشتیبانی', MessageCircle],
];

const planLabels = { demo: 'دمو', month: 'یک‌ماهه', quarter: 'سه‌ماهه', year: 'یک‌ساله' };

export default function CustomerDashboard({ userId, initialTab='overview', hasApu=false, apuSetupPreview=false, initialCrmEntitlement='checking', name, phone, initialSources, initialRules, initialRuns, initialMessages, store, subscriptions, loadError }) {
  const [tab, setTab] = useState(['sources','rules'].includes(initialTab)?'apu':[...nav.map(n=>n[0]),'apu','crm'].includes(initialTab)?initialTab:'overview');
  const [apuAccess,setApuAccess]=useState(hasApu);
  const [crmRequest,setCrmRequest]=useState(null);
  const [crmEntitlement,setCrmEntitlement]=useState(initialCrmEntitlement);
  const [crmRetry,setCrmRetry]=useState(0);
  useEffect(()=>{let alive=true;async function check(){const {data,error}=await createClient().rpc('has_active_apu');if(alive&&!error){setApuAccess(Boolean(data));if(data){const result=await createClient().from('apu_runs').select('*').eq('user_id',userId).order('created_at',{ascending:false}).limit(20);if(alive&&!result.error)setRuns(result.data||[])}}}check();const timer=setInterval(check,60000);return()=>{alive=false;clearInterval(timer)}},[]);
  const [subscriptionRows,setSubscriptionRows]=useState(subscriptions);
  useEffect(()=>{
    let alive=true,latest=0;
    async function refresh(){
      if(document.visibilityState==='hidden')return;
      const request=++latest;
      const {data,error}=await createClient().from('customer_subscriptions')
        .select('id,product_id,plan,starts_at,expires_at,store_products(name,service_code)')
        .eq('customer_id',userId).order('expires_at',{ascending:false});
      if(alive&&request===latest&&!error){setSubscriptionRows(data||[]);setNow(Date.now());}
    }
    refresh();
    const timer=setInterval(refresh,15000);
    document.addEventListener('visibilitychange',refresh);
    window.addEventListener('focus',refresh);
    return()=>{alive=false;clearInterval(timer);document.removeEventListener('visibilitychange',refresh);window.removeEventListener('focus',refresh);};
  },[userId,crmRetry]);
  const [sources, setSources] = useState(initialSources);
  const [rules, setRules] = useState(initialRules);
  const [runs,setRuns] = useState(initialRuns);
  const [messages, setMessages] = useState(initialMessages);
  const [editingSource,setEditingSource]=useState(null);
  const [editingRule,setEditingRule]=useState(null);
  const [sourceForm, setSourceForm] = useState(false);
  const [ruleForm, setRuleForm] = useState(false);
  const [source, setSource] = useState({ name: '', url: '', pricing_model: 'source_price', currency: 'IRR', subscription_amount: '' });
  const [rule, setRule] = useState({ name: '', rule_type: 'maximum_change_percent', value: '' });
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [now, setNow] = useState(() => Date.now());
  const [notice, setNotice] = useState(loadError ? 'بخشی از اطلاعات حساب بارگذاری نشد. صفحه را تازه‌سازی کن؛ تنظیمات جدید همچنان قابل ثبت‌اند.' : '');
  const db = useMemo(() => createClient(), []);
  const dashboardNav=nav.filter(([id])=>!['sources','rules','builder'].includes(id));
  const [otherProductsOpen,setOtherProductsOpen]=useState(['builder','crm','apu','sources','rules'].includes(initialTab));
  const currentServiceSubscriptions=subscriptionRows.filter(item=>new Date(item.starts_at).getTime()<=now&&new Date(item.expires_at).getTime()>now);
  const subscription=crmSubscription(subscriptionRows,now);
  const crmAccess=subscription.state==='active'&&crmEntitlement==='active';
  const access=subscription.state!=='active'?subscription:
    {state:crmEntitlement==='denied'?'unavailable':crmEntitlement,at:subscription.at};
  const crmConnection=useCrmConnection(crmAccess);
  useEffect(()=>{
    let current=true;
    let latest=0;
    async function check(){
      const request=++latest;
      const entitlement=await readCrmEntitlement(db);
      if(current&&request===latest)setCrmEntitlement(entitlement);
    }
    check();
    const timer=setInterval(check,15000);
    window.addEventListener('focus',check);
    return()=>{current=false;clearInterval(timer);window.removeEventListener('focus',check);};
  },[db,userId,crmRetry,subscription.state]);
  useEffect(()=>{
    if(!['active','upcoming'].includes(subscription.state)||subscription.at==null)return;
    const remaining=subscription.at-Date.now();
    const timer=setTimeout(()=>setNow(Date.now()),Math.max(0,Math.min(remaining,2147483647)));
    return()=>clearTimeout(timer);
  },[subscription.state,subscription.at,now]);
  const builderAccess=subscriptionRows.some(item=>item.store_products?.service_code==='site_builder');
  const productGroups=groupDashboardProducts(subscriptionRows,now);
  const productDefinitions={
    site_builder:{id:'builder',label:'سایت‌ساز دلسا',Icon:PanelsTopLeft,open:builderAccess||FREE_BUILDER_ENABLED},
    crm:{id:'crm',label:'سیما · CRM',Icon:WalletCards,open:true},
    apu:{id:'apu',label:'سیستم APU',Icon:RefreshCw,open:apuAccess},
  };
  const renderProductMenuItem=code=>{
    const {id,label,Icon,open}=productDefinitions[code];
    return <button key={code} type="button" className={tab===id?'active':''} onClick={()=>{setTab(open?id:'account');setNotice('');}}><Icon size={19}/>{label}</button>;
  };
  const currentNav = [...nav,['apu','سیستم APU',FileText],['crm','سیما · CRM',WalletCards]].find((item) => item[0] === tab);
  // With the CRM the first screen is "Today" (work waiting for the user), not a catalogue of services.
  const navLabel = (id, text) => id === 'overview' && crmAccess ? 'امروز' : text;
  const currentLabel = currentNav ? navLabel(currentNav[0], currentNav[1]) : '';
  const openCrm = (section, customerId) => { setTab('crm'); setCrmRequest({ section, customerId, nonce: Date.now() }); setNotice(''); };

  useEffect(() => {
    const update = () => setNow(Date.now());
    const timer = setInterval(update, 60_000);
    document.addEventListener('visibilitychange', update);
    return () => { clearInterval(timer); document.removeEventListener('visibilitychange', update); };
  }, []);
  useEffect(() => {
    const refresh = async () => { if (document.visibilityState !== 'visible') return; const { data } = await db.from('support_messages').select('*').eq('user_id', userId).order('created_at', { ascending: true }).limit(500); if (data) setMessages(data.filter(m=>!m.hidden_by?.includes(userId))); };
    const timer = setInterval(refresh, 5000); document.addEventListener('visibilitychange', refresh); return () => { clearInterval(timer); document.removeEventListener('visibilitychange', refresh); };
  }, [db, userId]);
  const activeSubscriptions = currentServiceSubscriptions;
  useEffect(()=>{if(!apuAccess&&['apu','sources','rules'].includes(tab))setTab('overview')},[apuAccess,tab]);

  async function addSource(event) {
    event.preventDefault(); setBusy(true); setNotice('');
    const payload = { user_id: userId, ...source, subscription_amount: source.subscription_amount ? Number(source.subscription_amount) : null, currency: source.pricing_model === 'usd_subscription' ? 'USD' : source.currency };
    const { data, error } = await (editingSource ? db.from('apu_sources').update(payload).eq('id',editingSource).eq('user_id',userId).is('deleted_at',null) : db.from('apu_sources').insert(payload)).select().single();
    if (error) setNotice('ذخیرهٔ منبع انجام نشد. دوباره تلاش کن.');
    else { setSources(items=>editingSource?items.map(i=>i.id===editingSource?data:i):[data,...items]); setEditingSource(null); setSource({ name: '', url: '', pricing_model: 'source_price', currency: 'IRR', subscription_amount: '' }); setSourceForm(false); setNotice('منبع قیمت ذخیره شد.'); }
    setBusy(false);
  }

  async function addRule(event) {
    event.preventDefault(); setBusy(true); setNotice('');
    const { data, error } = await (editingRule ? db.from('apu_rules').update(rule).eq('id',editingRule).eq('user_id',userId).is('deleted_at',null) : db.from('apu_rules').insert({user_id:userId,...rule})).select().single();
    if (error) setNotice('ذخیرهٔ قانون انجام نشد. دوباره تلاش کن.');
    else { setRules(items=>editingRule?items.map(i=>i.id===editingRule?data:i):[data,...items]); setEditingRule(null); setRule({ name: '', rule_type: 'maximum_change_percent', value: '' }); setRuleForm(false); setNotice('قانون اختصاصی ذخیره شد.'); }
    setBusy(false);
  }

  async function toggleRecord(table, item, setter, collection) {
    setBusy(true); setNotice('');
    const { data, error } = await db.from(table).update({ enabled: !item.enabled }).eq('id', item.id).eq('user_id', userId).is('deleted_at', null).select().single();
    if (error) setNotice('تغییر وضعیت ذخیره نشد.');
    else setter(collection.map((row) => row.id === item.id ? data : row));
    setBusy(false);
  }

  async function removeRecord(table, id, setter, collection) {
    if (!window.confirm('این مورد حذف شود؟')) return;
    setBusy(true); setNotice('');
    const { error } = await db.from(table).update({ deleted_at: new Date().toISOString(), enabled: false }).eq('id', id).eq('user_id', userId).select('id').single();
    if (error) setNotice('حذف انجام نشد.'); else setter(collection.filter((row) => row.id !== id));
    setBusy(false);
  }

  async function messageAction(item,action,body) {
    const {error}=await db.rpc('support_message_action',{p_kind:'customer',p_id:item.id,p_action:action,p_body:body});
    if(error)throw error;
    const result=await db.from('support_messages').select('*').eq('user_id',userId).order('created_at',{ascending:true}).limit(500);
    if(result.error)throw result.error;setMessages(result.data.filter(m=>!m.hidden_by?.includes(userId)));
  }

  async function sendMessage(event) {
    event.preventDefault();
    const body = message.trim(); if (!body || busy) return;
    setBusy(true); setNotice('');
    const { data, error } = await db.from('support_messages').insert({ user_id: userId, sender_id: userId, sender_role: 'customer', body }).select().single();
    if (error) setNotice('پیام ارسال نشد. کمی بعد دوباره تلاش کن.');
    else { setMessages((items) => [...items, data]); setMessage(''); }
    setBusy(false);
  }

  return <main className="customer-shell">
    <aside className="customer-sidebar">
      <Link href="/" className="brand"><img className="brand-mark" src="/delsa-mark.svg" alt=""/><span className="brand-word">DELSA</span></Link>
      <div className="customer-account"><span className="customer-avatar">{name?.trim()?.[0] || 'د'}</span><span><strong>{name}</strong><small dir="ltr">{phone}</small></span></div>
      <span className="customer-nav-title">پنل مشتری</span>
      <nav>
        {dashboardNav.map(([id, label, Icon]) => <button key={id} onClick={() => { setTab(id); setNotice(''); }} className={tab === id ? 'active' : ''}><Icon size={19}/>{navLabel(id,label)}{id === 'support' && <span className="nav-new">پیام</span>}</button>)}
        {productGroups.active.map(renderProductMenuItem)}
        {productGroups.other.length>0&&<div className="customer-nav-group">
          <button type="button" aria-expanded={otherProductsOpen} onClick={()=>setOtherProductsOpen(v=>!v)}><WalletCards size={19}/>{productGroups.label}<span className="nav-new">{otherProductsOpen?'−':'+'}</span></button>
          {otherProductsOpen&&<div className="customer-nav-children">{productGroups.other.map(renderProductMenuItem)}</div>}
        </div>}
      </nav>
      <div className="customer-sidebar-bottom"><div className="customer-help"><ShieldCheck size={19}/><strong>اطلاعات حساب امن است</strong><p>داده‌ها فقط برای حساب خودت در دسترس هستند.</p></div><form action="/auth/signout" method="post"><button className="customer-logout"><LogOut size={18}/>خروج از حساب</button></form><Link href="/" className="customer-back"><ArrowLeft size={17}/>بازگشت به سایت</Link></div>
    </aside>
    <section className="customer-content">
      <header className="customer-topbar"><div><span>فضای مشتری</span><span className="customer-divider">/</span><strong>{currentLabel}</strong></div><span className="customer-status"><i/> {activeSubscriptions.length ? 'اشتراک فعال' : 'بدون اشتراک فعال'}</span></header>
      <div className={tab==='crm' ? 'customer-main customer-main--crm' : 'customer-main'}>
        {notice && <div className="customer-notice" role="status">{notice}<button onClick={() => setNotice('')} aria-label="بستن"><X size={17}/></button></div>}
        {tab!=='builder'&&!(tab==='overview'&&crmAccess)&&<div className="customer-heading"><div><span className="customer-eyebrow">{['apu','sources','rules'].includes(tab)?'DELSA · APU':'DELSA · فضای کاری'}</span><h1>{tab === 'overview' ? `سلام ${name?.split(' ')[0] || 'خوش آمدی'}،` : currentNav?.[1]}</h1><p>{tab === 'overview' ? 'محصولات، اشتراک‌ها و فعالیت سرویس‌های خودت را از یک جا مدیریت کن.' : tab === 'account' ? 'محصولات فعال، زمان اشتراک و اطلاعات فروشگاهت را ببین.' : tab === 'apu' ? 'صنف، سرویس‌دهنده و منبع فروشگاه را انتخاب کن.' : tab === 'sources' ? 'منابع قیمت و اشتراک‌های ریالی یا دلاری را تعریف کن.' : tab === 'rules' ? 'محدودیت‌ها و منطق اختصاصی قیمت‌گذاری خودت را ثبت کن.' : tab === 'crm' ? 'اشتراک و حساب‌های کاری سیما را مدیریت کنید.' : tab === 'reports' ? 'فعالیت و گزارش‌های واقعی هر یک از سرویس‌های خودت را ببین.' : 'پیامت را برای تیم پشتیبانی بفرست و پاسخ را همین‌جا پیگیری کن.'}</p></div>{(tab === 'sources' || tab === 'rules') && <button className="customer-primary" onClick={() => {if(tab==='sources'){setEditingSource(null);setSource({name:'',url:'',pricing_model:'source_price',currency:'IRR',subscription_amount:''});setSourceForm(!sourceForm)}else{setEditingRule(null);setRule({name:'',rule_type:'maximum_change_percent',value:''});setRuleForm(!ruleForm)}}}><Plus size={18}/>{tab === 'sources' ? 'افزودن منبع' : 'افزودن قانون'}</button>}</div>}
        <Activity mode={tab==='builder'?'visible':'hidden'}><InlineSiteBuilder userId={userId}/></Activity>

        {(tab==='crm'&&!crmAccess||tab==='overview'&&(crmAccess||subscription.state==='expired'||subscription.state==='upcoming'))&&
         <CrmOnboarding access={access} connection={crmConnection} onAccount={()=>setTab('account')}
          onConnect={()=>openCrm('connections')} onRetry={()=>{setCrmRetry(x=>x+1);crmConnection.reload();}}
          onSupport={()=>setTab('support')}/>}
        {tab==='overview'&&crmAccess&&<TodayBoard db={db} userId={userId} name={name} onOpen={openCrm}/>}

        {((tab==='overview'&&!crmAccess)||tab==='reports')&&<CustomerServiceOverview mode={tab} subscriptions={activeSubscriptions} hasApu={apuAccess} runs={runs} sources={sources} rules={rules} db={db} userId={userId} onOpen={id=>{setTab(id);if(['apu','sources','rules'].includes(id))setTab('apu')}}/>}

        {tab === 'account' && <div className="customer-overview-grid customer-account-grid"><section className="customer-panel"><div className="customer-panel-title"><div><span>محصولات من</span><h2>اشتراک‌ها</h2></div><span className="customer-count">{number(subscriptionRows.length)} مورد</span></div>{subscriptionRows.length ? subscriptionRows.map((item) => { const period=subscriptionPeriod(item,now); const remaining=period==='active'?daysRemainingIran(item.expires_at,now):0;
          const stateText=period==='upcoming'?'در انتظار شروع':period==='expired'?'پایان‌یافته':period==='unavailable'?'زمان نامشخص':remaining?`${number(remaining)} روز باقی‌مانده`:'فعال تا پایان امروز';
          return <article className="customer-subscription" key={item.id}><strong>{item.store_products?.name || 'محصول'}</strong><span>{planLabels[item.plan] || item.plan}</span><b className={period==='expired'?'expired':''}>{stateText}</b>{period==='upcoming'?<small>شروع اشتراک: {dateTime(item.starts_at)}</small>:period!=='unavailable'&&<small>پایان اشتراک: {dateTime(item.expires_at)}</small>}</article>; }) : <div className="customer-empty"><WalletCards size={27}/><strong>اشتراکی ثبت نشده</strong><p>محصولات خریداری‌شده پس از فعال‌سازی مدیر اینجا نمایش داده می‌شوند.</p></div>}</section><section className="customer-panel"><div className="customer-panel-title"><div><span>اطلاعات ثبت‌شده</span><h2>فروشگاه من</h2></div></div>{store ? <div className="customer-store"><strong>{store.name || 'فروشگاه بدون نام'}</strong>{store.website && <a href={store.website} target="_blank" rel="noopener noreferrer" dir="ltr">{store.website}<ExternalLink size={15}/></a>}<p>تنظیمات اتصال فروشگاه توسط تیم دلسا تکمیل می‌شود.</p></div> : <div className="customer-empty"><Database size={27}/><strong>فروشگاهی ثبت نشده</strong><p>پس از ثبت اطلاعات فروشگاه توسط مدیر، جزئیات آن اینجا نشان داده می‌شود.</p></div>}</section></div>}


        {tab==='crm'&&crmAccess&&<SimaWorkspace userId={userId} request={crmRequest} connection={crmConnection} onAccount={()=>setTab('account')} onSupport={()=>setTab('support')}/>}
        {tab === 'apu' && (apuAccess?<ApuBookstoreSetup db={db} userId={userId} preview={apuSetupPreview}/>:<section className="customer-panel">اشتراک APU فعال نیست. برای ادامه، اشتراک را تمدید کنید.</section>)}



        {tab === 'support' && <section className="customer-panel customer-support-panel"><div className="customer-panel-title"><div><span>ارتباط مستقیم</span><h2>گفت‌وگو با پشتیبانی</h2></div><span className="support-online"><i/> پشتیبانی دلسا</span></div><div className="support-chat"><div className="support-welcome"><span><MessageCircle size={21}/></span><div><strong>سلام، چطور می‌تونیم کمکت کنیم؟</strong><p>پیامت برای تیم پشتیبانی ارسال می‌شود و پاسخ همین‌جا نمایش داده می‌شود.</p></div></div>{messages.length ? messages.filter(item=>!item.hidden_by?.includes(userId)).map((item) => <article key={item.id} className={'support-message ' + (item.sender_role === 'customer' ? 'mine' : 'theirs')}><span>{item.sender_role === 'customer' ? 'شما' : 'پشتیبانی دلسا'}</span><ChatMessage message={item} canEdit={item.sender_id===userId} canDeleteAll={item.sender_id===userId} onAction={(action,value)=>messageAction(item,action,value)}/><time>{dateTime(item.created_at)}</time></article>) : <div className="support-empty">هنوز پیامی ثبت نشده. هر زمان خواستی پیام بده.</div>}</div><form className="support-compose" onSubmit={sendMessage}><textarea rows={2} maxLength={4000} value={message} onChange={(e) => setMessage(e.target.value)} placeholder="پیامت را اینجا بنویس…" aria-label="متن پیام"/><button className="customer-primary" disabled={!message.trim() || busy}><Send size={17}/>{busy ? 'در حال ارسال…' : 'ارسال پیام'}</button></form></section>}
        <footer className="customer-footer"><span>DELSA · فرصت بیشتر برای کارهای مهم‌تر</span><span>اطلاعات حساب تو با دسترسی اختصاصی ذخیره می‌شود.</span></footer>
      </div>
    </section>
  </main>;
}
