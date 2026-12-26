'use client';
import {useEffect,useRef,useState} from 'react';

// Manual editorial carousel: no unsolicited autoplay, keeps reduced-motion preference meaningful.
export default function BuilderArastehLookbook({images,title,preview=false}){
 const [index,setIndex]=useState(0); const touch=useRef(null);
 useEffect(()=>{setIndex(0)},[images.join('|')]);
 const current=images[index]||images[0];
 return <div data-part="arasteh-lookbook" onTouchStart={e=>{touch.current=e.touches[0]?.clientX}} onTouchEnd={e=>{const x=e.changedTouches[0]?.clientX;if(!preview&&touch.current!=null&&x!=null&&Math.abs(x-touch.current)>38)setIndex(i=>(i+(x-touch.current>0?1:images.length-1))%images.length);touch.current=null}}>
  <img key={current} src={current} alt={title} referrerPolicy="no-referrer" />
  {images.length>1&&<div data-part="arasteh-steps" onClick={e=>e.stopPropagation()} onKeyDown={e=>e.stopPropagation()}>
    <span aria-live="polite" aria-atomic="true">{String(index+1).padStart(2,'0')} / {String(images.length).padStart(2,'0')}</span>
    <div>{images.map((url,i)=><button type="button" key={url} aria-label={'نمایش تصویر '+(i+1)} aria-pressed={i===index} disabled={preview} onClick={()=>setIndex(i)}><i aria-hidden="true"/></button>)}</div>
    <span>LOOKBOOK</span>
  </div>}
 </div>
}
