import {notFound} from 'next/navigation';
import TopicsWorkspace from '../../../../components/crm/TopicsWorkspace';

export const dynamic='force-dynamic';
export const metadata={title:'CIMA simulation QA',robots:{index:false,follow:false}};

const fixture={
 data:{fields:[],topics:[{
  id:'qa-hours',label:'ساعات پشتیبانی',status:'active',stage:'suggest',
  confidence_threshold:.9,confidence_floor:.9,requiredFields:[],
  readiness:{reason:'PROSPECTIVE_EVIDENCE_REQUIRED'},
  confidence:{status:'insufficient',reviewEvidence:{samples:2,lowerBound:.55},deliveryEvidence:{samples:1,lowerBound:.35}},
 }]},
 summary:{dryRun:1,blocked:1,sent:0}
};

export default async function Page({searchParams}){
 if(process.env.VERCEL_ENV!=='preview'&&process.env.NODE_ENV!=='development')notFound();
 const {mobile}=await searchParams;
 if(mobile==='1')return <iframe src="/cima-qa/autonomy" title="نمای موبایل آزمایش سیما"
  style={{display:'block',width:390,maxWidth:'100%',height:850,marginInline:'auto',border:0}}/>;
 return <main style={{maxWidth:1000,marginInline:'auto',paddingInline:12}}><TopicsWorkspace fixture={fixture}/></main>;
}
