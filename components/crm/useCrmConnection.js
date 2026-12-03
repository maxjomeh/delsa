'use client';
import {useCallback,useEffect,useRef,useState} from 'react';
import {connectionRecovery} from '../../lib/crm/commercial-readiness.mjs';

export default function useCrmConnection(active) {
 const seq=useRef(0);
 const [snapshot,setSnapshot]=useState({data:null,error:'',loading:false});
 const reload=useCallback(async()=>{
  if(!active)return null;
  const request=++seq.current;
  setSnapshot(previous=>({...previous,loading:true,error:''}));
  try{
   const response=await fetch('/api/crm/zernio',{cache:'no-store'});
   if(!response.ok)throw Error(connectionRecovery(response.status));
   const data=await response.json();
   if(request!==seq.current)return null;
   setSnapshot({data,error:'',loading:false});
   return data;
  }catch(e){
   if(request===seq.current)setSnapshot({data:null,error:e.message,loading:false});
   return null;
  }
 },[active]);
 useEffect(()=>{
  if(!active){setSnapshot({data:null,error:'',loading:false});return;}
  reload();
  return()=>{seq.current++;};
 },[active,reload]);
 return active?{...snapshot,reload}:{data:null,error:'',loading:false,reload};
}
