import {notFound} from 'next/navigation';
import KnowledgeQaFixture from '../../../../components/crm/KnowledgeQaFixture';

export const dynamic='force-dynamic';
export const metadata={title:'CIMA Phase 3 QA fixture',robots:{index:false,follow:false}};

export default function Page(){
 if(process.env.VERCEL_ENV!=='preview'&&process.env.NODE_ENV!=='development')notFound();
 return <KnowledgeQaFixture/>;
}
