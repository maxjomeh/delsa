import {notFound} from 'next/navigation';
import Phase2QaFixture from '../../../../components/crm/Phase2QaFixture';

export const dynamic='force-dynamic';
export const metadata={title:'CIMA Phase 2 QA fixture',robots:{index:false,follow:false}};

export default function Page(){
 // Preview or local development only. Production always returns 404.
 if(process.env.VERCEL_ENV!=='preview'&&process.env.NODE_ENV!=='development')notFound();
 return <Phase2QaFixture/>;
}
