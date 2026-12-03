import {notFound} from 'next/navigation';
import CommercialQaFixture from '../../../../components/crm/CommercialQaFixture';

export const dynamic='force-dynamic';
export const metadata={title:'CIMA commercial onboarding QA',robots:{index:false,follow:false}};

export default async function Page({searchParams}){
 if(process.env.VERCEL_ENV!=='preview'&&process.env.NODE_ENV!=='development')notFound();
 const {mobile}=await searchParams;
 if(mobile==='1')return <iframe src="/cima-qa/commercial" title="نمای موبایل راه‌اندازی سیما"
  style={{display:'block',width:390,maxWidth:'100%',height:850,marginInline:'auto',border:0}}/>;
 return <CommercialQaFixture/>;
}
