import {notFound} from 'next/navigation';
import ProactiveQaFixture from '../../../../components/crm/ProactiveQaFixture';

export const dynamic='force-dynamic';
export const metadata={title:'CIMA Proactive CRM QA',robots:{index:false,follow:false}};

export default async function Page({searchParams}){
 if(process.env.VERCEL_ENV!=='preview'&&process.env.NODE_ENV!=='development')notFound();
 const {mobile}=await searchParams;
 if(mobile==='1')return <iframe src="/cima-qa/proactive" title="نمای موبایل فضای کاری سیما"
  style={{display:'block',width:390,maxWidth:'100%',height:850,marginInline:'auto',border:0}}/>;
 return <ProactiveQaFixture/>;
}
