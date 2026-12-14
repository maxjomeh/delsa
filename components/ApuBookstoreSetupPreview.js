'use client';

import { useMemo } from 'react';
import ApuBookstoreSetup from './ApuBookstoreSetup';

export default function ApuBookstoreSetupPreview() {
 const db=useMemo(()=>{
  let mockRow=null;
  return {from(name){
   if(name!=='apu_customer_setup') throw new Error('Preview table unavailable');
   return {select:()=>({eq:()=>({maybeSingle:async()=>({data:mockRow,error:null})})}),
     upsert:async(row)=>{mockRow={...row};return {error:null};}};
  }};
 },[]);
 return <ApuBookstoreSetup db={db} userId="preview-only"/>;
}
