(()=>{"use strict";
const root=document.querySelector("[data-home-promotion]");if(!root)return;
const slides=[...root.querySelectorAll(".sss-promo-slide")],dots=root.querySelector(".sss-promo-dots"),controls=root.querySelector(".sss-promo-controls"),toggle=root.querySelector("[data-promo-pause]"),en=document.documentElement.lang.startsWith("en"),motion=matchMedia("(prefers-reduced-motion: reduce)");
if(slides.length<2||!dots||!controls)return;
const duration=5000;
let index=0,frame=0,elapsed=0,last=null,paused=false,hover=false,focused=false,inView=false;
const buttons=slides.map((_,i)=>{const b=document.createElement("button");b.type="button";b.setAttribute("aria-label",en?"Slide "+(i+1):"슬라이드 "+(i+1));b.onclick=()=>show(i);dots.append(b);return b;});
function paint(){dots.style.setProperty("--sss-progress",String(Math.min(1,elapsed/duration)));}
function eligible(){return !paused&&!motion.matches&&!hover&&!focused&&inView&&!document.hidden;}
function tick(now){frame=0;if(!eligible()){last=null;return;}if(last!==null)elapsed+=now-last;last=now;paint();if(elapsed>=duration){show(index+1);return;}frame=requestAnimationFrame(tick);}
function sync(){if(!eligible()){if(frame)cancelAnimationFrame(frame);frame=0;last=null;return;}if(!frame){last=null;frame=requestAnimationFrame(tick);}}
function show(i){index=(i+slides.length)%slides.length;elapsed=0;last=null;slides.forEach((s,n)=>{const active=n===index;s.classList.toggle("is-active",active);s.setAttribute("aria-hidden",String(!active));s.tabIndex=active?0:-1;buttons[n].setAttribute("aria-current",String(active));});paint();sync();}
function syncPause(){if(toggle){toggle.textContent=paused?"▶":"Ⅱ";toggle.setAttribute("aria-label",paused?(en?"Play slideshow":"슬라이드 재생"):(en?"Pause slideshow":"슬라이드 일시정지"));}sync();}
root.querySelector("[data-promo-prev]").onclick=()=>show(index-1);
root.querySelector("[data-promo-next]").onclick=()=>show(index+1);
if(toggle)toggle.onclick=()=>{paused=!paused;syncPause();};
root.addEventListener("mouseenter",()=>{hover=true;sync();});
root.addEventListener("mouseleave",()=>{hover=false;sync();});
root.addEventListener("focusin",()=>{focused=true;sync();});
root.addEventListener("focusout",e=>{if(!root.contains(e.relatedTarget)){focused=false;sync();}});
document.addEventListener("visibilitychange",sync);
motion.addEventListener("change",sync);
if("IntersectionObserver" in window)new IntersectionObserver(entries=>{inView=entries[0].isIntersecting&&entries[0].intersectionRatio>=.25;sync();},{threshold:.25}).observe(root);else inView=true;
controls.hidden=false;show(0);syncPause();
})();