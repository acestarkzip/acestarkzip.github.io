(()=>{"use strict";
const root=document.querySelector("[data-home-promotion]");if(!root)return;
const slides=[...root.querySelectorAll(".sss-promo-slide")],dots=root.querySelector(".sss-promo-dots"),controls=root.querySelector(".sss-promo-controls"),toggle=root.querySelector("[data-promo-pause]"),en=document.documentElement.lang.startsWith("en"),motion=matchMedia("(prefers-reduced-motion: reduce)");
if(slides.length<2||!dots||!controls)return;
const duration=5000;
let index=0,frame=0,elapsed=0,last=null,lastPaintAt=0,paused=false,hover=false,focused=false,inView=false,resumeTimer=0,manualUntil=0,pageActive=true;
function manual(){manualUntil=performance.now()+1200;clearTimeout(resumeTimer);resumeTimer=setTimeout(()=>{manualUntil=0;sync();},1200);sync();}
const buttons=slides.map((_,i)=>{const b=document.createElement("button");b.type="button";b.setAttribute("aria-label",en?"Slide "+(i+1):"슬라이드 "+(i+1));b.onclick=()=>{manual();show(i);};dots.append(b);return b;});
function paint(){dots.style.setProperty("--sss-progress",String(Math.min(1,elapsed/duration)));}
function eligible(){return !paused&&!motion.matches&&!hover&&!focused&&performance.now()>=manualUntil&&inView&&!document.hidden&&pageActive;}
function tick(now){frame=0;if(!eligible()){last=null;return;}if(last!==null)elapsed+=now-last;last=now;if(now-lastPaintAt>=33||elapsed>=duration){lastPaintAt=now;paint();}if(elapsed>=duration){show(index+1);return;}frame=requestAnimationFrame(tick);}
function sync(){syncVideo();if(!eligible()){if(frame)cancelAnimationFrame(frame);frame=0;last=null;return;}if(!frame){last=null;frame=requestAnimationFrame(tick);}}
function show(i){index=(i+slides.length)%slides.length;elapsed=0;last=null;lastPaintAt=0;slides.forEach((s,n)=>{const active=n===index;s.classList.toggle("is-active",active);s.setAttribute("aria-hidden",String(!active));s.tabIndex=active?0:-1;buttons[n].setAttribute("aria-current",String(active));});paint();sync();}
function syncPause(){if(toggle){toggle.textContent=paused?"▶":"Ⅱ";toggle.setAttribute("aria-label",paused?(en?"Play slideshow":"슬라이드 재생"):(en?"Pause slideshow":"슬라이드 일시정지"));}sync();}
root.querySelector("[data-promo-prev]").onclick=()=>{manual();show(index-1);};
root.querySelector("[data-promo-next]").onclick=()=>{manual();show(index+1);};
if(toggle)toggle.onclick=()=>{paused=!paused;syncPause();};
const stage=root.querySelector(".sss-promo-stage");
const video=document.createElement("video");
video.className="sss-promo-video";video.muted=true;video.defaultMuted=true;video.loop=true;video.playsInline=true;video.preload="none";video.poster="/videos/robotics-promotion.jpg";video.setAttribute("aria-hidden","true");video.setAttribute("playsinline","");video.setAttribute("muted","");
stage.prepend(video);stage.classList.add("has-promo-video");
// Show the existing poster first; do not compete with initial page loading.
let videoReady=document.readyState==="complete";
if(!videoReady)window.addEventListener("load",()=>{videoReady=true;sync();},{once:true});
// Respect an explicitly enabled browser data-saving preference. Keep the poster and slideshow.
let playRequest=null;
function syncVideo(){
 const shouldPlay=videoReady&&navigator.connection?.saveData!==true&&!paused&&!motion.matches&&inView&&!document.hidden&&pageActive;
 if(!shouldPlay){
  // Invalidate pending requests before pausing; a later resume can retry.
  if(playRequest||!video.paused){playRequest=null;video.pause();}
  return;
 }
 if(!video.getAttribute("src"))video.src="/videos/robotics-promotion.mp4";
 if(video.paused&&!playRequest){
  const request=Promise.resolve(video.play());playRequest=request;
  const settled=()=>{if(playRequest===request)playRequest=null;};
  request.then(settled,settled);
 }
}

stage.addEventListener("pointerenter",e=>{if(e.pointerType==="mouse"){hover=true;sync();}});
stage.addEventListener("pointerleave",()=>{hover=false;sync();});
root.addEventListener("focusin",e=>{focused=stage.contains(e.target)&&e.target.matches(":focus-visible");sync();});
root.addEventListener("focusout",e=>{focused=!!e.relatedTarget&&stage.contains(e.relatedTarget)&&e.relatedTarget.matches(":focus-visible");sync();});
document.addEventListener("visibilitychange",sync);
window.addEventListener("pagehide",()=>{pageActive=false;sync();});
window.addEventListener("pageshow",()=>{pageActive=true;sync();});
motion.addEventListener("change",sync);
if(navigator.connection?.addEventListener)navigator.connection.addEventListener("change",sync);
if("IntersectionObserver" in window)new IntersectionObserver(entries=>{inView=entries[0].isIntersecting&&entries[0].intersectionRatio>=.25;sync();},{threshold:.25}).observe(root);else inView=true;
controls.hidden=false;show(0);syncPause();
})();