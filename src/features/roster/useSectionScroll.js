import { useEffect, useRef } from "react";

// Smoothly scrolls a results section into view inside the dashboard's scrolling
// `<main>`. Returns `scrollToSection(ref)`.
//
// The animation is hand-rolled rather than `scrollIntoView({behavior:"smooth"})`
// because it has to scroll the `<main>` ancestor, not the window. It honors
// prefers-reduced-motion by jumping, and cancels any in-flight animation on
// unmount and on a new request.
export function useSectionScroll(){
  const scrollAnimationRef=useRef(null);

  useEffect(()=>()=>{
    if(scrollAnimationRef.current!==null)cancelAnimationFrame(scrollAnimationRef.current);
  },[]);

  return function scrollToSection(ref){
    const target=ref.current;
    if(!target)return;
    if(scrollAnimationRef.current!==null)cancelAnimationFrame(scrollAnimationRef.current);
    const scrollParent=target.closest("main");
    if(!scrollParent){
      target.scrollIntoView({block:"start"});
      return;
    }
    const start=scrollParent.scrollTop;
    const maxScroll=scrollParent.scrollHeight-scrollParent.clientHeight;
    const targetTop=Math.min(maxScroll,Math.max(0,start+target.getBoundingClientRect().top-scrollParent.getBoundingClientRect().top));
    const distance=targetTop-start;
    if(window.matchMedia("(prefers-reduced-motion: reduce)").matches){
      scrollParent.scrollTop=targetTop;
      return;
    }
    const startedAt=performance.now();
    const duration=220;
    const animate=now=>{
      const progress=Math.min((now-startedAt)/duration,1);
      const eased=1-Math.pow(1-progress,3);
      scrollParent.scrollTop=start+distance*eased;
      if(progress<1)scrollAnimationRef.current=requestAnimationFrame(animate);
      else scrollAnimationRef.current=null;
    };
    scrollAnimationRef.current=requestAnimationFrame(animate);
  };
}
