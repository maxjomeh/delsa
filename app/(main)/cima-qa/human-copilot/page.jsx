import {notFound} from 'next/navigation';
import CopilotQaFixture from '../../../../components/crm/CopilotQaFixture';

export const dynamic='force-dynamic';
export const metadata={title:'CIMA Human Copilot QA',robots:{index:false,follow:false}};

export default function Page(){
 if(process.env.VERCEL_ENV!=='preview'&&process.env.NODE_ENV!=='development')notFound();
 return <CopilotQaFixture/>;
}
