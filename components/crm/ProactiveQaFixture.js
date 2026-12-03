'use client';
import {useState} from 'react';
import ProactiveWorkspace,{CustomerLifecycle} from './ProactiveWorkspace';
import {proactiveRecommendations} from '../../lib/crm/proactive.mjs';
import styles from './SimaWorkspace.module.css';

const customers=[
 {id:'demo-a',name:'مریم آزمایشی',status:'active',do_not_contact:false},
 {id:'demo-b',name:'آرمان آزمایشی',status:'new',do_not_contact:true},
];
const at='2026-11-28T07:00:00Z';
const interactions=customers.map(c=>({id:'msg-'+c.id,customer_id:c.id,direction:'outbound',kind:'offer',occurred_at:at}));
const leads=customers.map(c=>({id:'lead-'+c.id,customer_id:c.id,title:'پیشنهاد بستهٔ فروشگاهی',stage:'offered',amount:1500000}));
const data={customers,interactions,leads,orders:[]};
export default function ProactiveQaFixture(){
 const [tasks,setTasks]=useState([]),[page,setPage]=useState('daily'),[customerId,setCustomerId]=useState('');
 const selected=customers.find(c=>c.id===customerId);
 async function saveTask({customerId,title,due}){
  if(tasks.some(task=>task.customer_id===customerId&&task.status==='scheduled'))return {created:false};
  setTasks(rows=>[...rows,{id:'fixture-task',customer_id:customerId,title,due_at:due,status:'scheduled'}]);
  return {created:true};
 }
 return <main className={styles.workspace} style={{maxWidth:1180,marginInline:'auto',padding:12}} dir="rtl">
  <h1>آزمون فضای کاری سیما</h1><p>داده‌های ساختگی. تمام تغییرات فقط در همین صفحه می‌مانند.</p>
  <div className={styles.actions}><button type="button" onClick={()=>setPage('daily')}>نمای امروز</button><button type="button" onClick={()=>setPage('pipeline')}>فرصت‌های فروش</button></div>
  <p>وظیفهٔ ثبت‌شده در نمونه: {tasks.length.toLocaleString('fa-IR')}</p>
  {page==='customers'&&selected?<section><h2>{selected.name}</h2><CustomerLifecycle status={selected.status}/></section>:
   page==='tasks'?<section><h2>پیگیری‌های نمونه</h2>{tasks.map(task=><p key={task.id}>{task.title}</p>)}</section>:
   <ProactiveWorkspace key={page} mode={page} data={{...data,tasks}} recommendations={proactiveRecommendations({...data,tasks})}
    onNavigate={section=>setPage(section==='leads'?'pipeline':section==='tasks'?'tasks':'daily')}
    onCustomer={id=>{setCustomerId(id);setPage('customers');}} onEditLead={()=>{}} onSaveTask={saveTask}/>}
 </main>;
}
