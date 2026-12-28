(() => {
  "use strict";
  const nav = document.querySelector(".primary-nav");
  if (nav) document.documentElement.classList.add("sss-shared-header");


  const isMemberPage = /^\/(account|community)(\/|$)/.test(location.pathname);
  const isEnglish = isMemberPage ? new URLSearchParams(location.search).get("lang") === "en" : /^\/en(\/|$)/.test(location.pathname);
  const languageSwitch = nav?.querySelector(".language-switch");
  // Keep the gallery item on restored pages and use the homepage section like Archive.
  const ensureGalleryLink = () => {
    if (!nav) return;
    const home = isEnglish ? "/en/" : "/";
    const onHome = /^(?:\/en)?\/(?:index\.html)?$/.test(location.pathname);
    // Only top-level menu links count; the language pair also links to /archive/ on archive pages.
    const menuLinks = () => [...nav.children].filter(a => a.matches && a.matches("a:not(.language-switch)"));
    let archive = menuLinks().find(a => a.matches('a[href="/#archive"],a[href="/en/#archive"],a[data-member-section="archive"],a[href="/archive/"],a[href="/en/archive/"]'));
    let gallery = menuLinks().find(a => a.matches("[data-gallery-link]"));
    // Gallery pages keep the Archive entry so every page shows the same menu.
    if (!archive && gallery) {
      archive = document.createElement("a");
      archive.href = home + "#archive";
      archive.textContent = isEnglish ? "ARCHIVE" : "아카이브";
      gallery.after(archive);
    }
    if (!gallery && archive) {
      gallery = document.createElement("a");
      gallery.dataset.galleryLink = "true";
      gallery.textContent = isEnglish ? "GALLERY" : "갤러리";
      archive.before(gallery);
    }
    if (!gallery) return;
    if (archive && gallery.nextElementSibling !== archive) archive.before(gallery);
    // A stale pre-release homepage without the section retains a working link.
    gallery.href = onHome && !document.getElementById("gallery") ? home + "gallery/" : home + "#gallery";
  };
  ensureGalleryLink();
  window.addEventListener("pageshow", ensureGalleryLink);

  if (nav && !nav.querySelector("[data-community-link]")) {
    const community = document.createElement("a");
    community.href = isEnglish ? "/community/?lang=en" : "/community/";
    community.dataset.communityLink = "true";
    community.textContent = isEnglish ? "COMMUNITY" : "커뮤니티";
    nav.insertBefore(community, languageSwitch || null);
  }

  let accountLink = nav?.querySelector("[data-member-auth-link]");
  if (nav && !accountLink) {
    accountLink = document.createElement("a");
    accountLink.href = isEnglish ? "/account/?lang=en" : "/account/";
    accountLink.className = "member-auth-nav-link";
    accountLink.dataset.memberAuthLink = "true";
    accountLink.textContent = isEnglish ? "SIGN IN" : "로그인";
    nav.insertBefore(accountLink, languageSwitch || null);
  }


  const tr=(ko,en)=>isEnglish?en:ko;
  const accountURL=isEnglish?"/account/?lang=en":"/account/";
  let dialog, trigger, authenticated=false, mode="login", config=null, busy=false;
  const api=async(path,body)=>{
    const response=await fetch(path,{credentials:"same-origin",cache:"no-store",...(body?{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(body)}:{})});
    if(!response.ok)throw new Error(tr("요청을 처리하지 못했습니다. 다시 시도해 주세요.","Unable to complete the request. Please try again."));
    return response.json();
  };
  if(nav&&accountLink){
    accountLink.dataset.authMode="login";
    const communityLink = nav.querySelector("[data-community-link]");
    nav.prepend(accountLink);
    if (communityLink) accountLink.after(communityLink);
  }
  if(nav && document.body.matches(".member-account-page, .member-community-page")){
    const home=isEnglish?"/en/":"/";
    const labels={about:["소개","ABOUT"],domains:["연구분야","RESEARCH"],projects:["프로젝트","PROJECTS"],archive:["아카이브","ARCHIVE"],contact:["문의","CONTACT"]};
    nav.querySelectorAll("[data-member-section]").forEach(a=>{
      const key=a.dataset.memberSection;
      a.href=home+"#"+key;
      a.textContent=labels[key][isEnglish?1:0];
    });
    const brand=document.querySelector(".header-brand");
    brand.href=home;
    document.documentElement.lang=tr("ko","en");
    brand.querySelector(".brand-name").textContent=tr("S급로봇연구소","SSS Robotics");
    brand.querySelector(".brand-tagline").textContent=tr("로봇과 인간이 공존할 미래를 준비합니다.","Robotics Simulation & Physical AI Engineering");
    accountLink.href=accountURL;
    accountLink.textContent=tr("로그인","SIGN IN");
    const community=nav.querySelector("[data-community-link]");
    community.href=isEnglish?"/community/?lang=en":"/community/";
    community.textContent=tr("커뮤니티","COMMUNITY");
    languageSwitch.textContent=tr("ENGLISH","한국어");
    languageSwitch.lang=tr("en","ko");
    const toggle=document.querySelector(".menu-toggle");
    const setOpen=open=>{nav.classList.toggle("is-open",open);toggle.setAttribute("aria-expanded",String(open));toggle.setAttribute("aria-label",open?tr("메뉴 닫기","Close menu"):tr("메뉴 열기","Open menu"));};
    setOpen(false);
    toggle.addEventListener("click",()=>setOpen(!nav.classList.contains("is-open")));
    nav.addEventListener("click",e=>{if(e.target.closest("a"))setOpen(false);});
    document.addEventListener("keydown",e=>{if(e.key==="Escape"&&nav.classList.contains("is-open")){setOpen(false);toggle.focus();}});
    document.addEventListener("click",e=>{if(!e.target.closest(".site-header"))setOpen(false);});
  }
  // Responsive header: preserve mobile participation order, prioritize research on desktop.
  if (nav && accountLink) {
    const community = nav.querySelector("[data-community-link]");
    const labels = {ABOUT:"소개",INTRO:"소개",DOMAINS:"연구분야",RESEARCH:"연구분야",PROJECTS:"프로젝트",ARCHIVE:"아카이브",CONTACT:"문의",COMMUNITY:"커뮤니티",LOGIN:"로그인","SIGN IN":"로그인","MY ACCOUNT":"내 계정",DASHBOARD:"대시보드","MY POSTS":"내 게시글","MY COMMENTS":"내 댓글",BOOKMARKS:"북마크",NOTIFICATIONS:"알림",PROFILE:"프로필",SETTINGS:"계정 설정",HOME:"홈페이지","ALL POSTS":"전체 게시글","POPULAR DISCUSSIONS":"인기 토론","TECHNICAL Q&A":"기술 Q&A",SHOWCASE:"프로젝트 공유",WRITE:"글쓰기"};
    if (!isEnglish) nav.querySelectorAll("a").forEach(a => {
      const label = a.textContent.trim().toUpperCase();
      if (labels[label]) a.textContent = labels[label];
    });
    if (isEnglish) accountLink.textContent = "LOGIN";
    if (languageSwitch) languageSwitch.textContent = isEnglish ? "한국어" : "ENGLISH";
    nav.classList.add("sss-unified-nav");
    const desktop = matchMedia("(min-width: 681px)");
    const layout = () => {
      // On mobile the end separator sits at the top of the menu, so use it only when it is beside the language switch.
      const separator=nav.querySelector(".sss-header-separator-end");
      const end=separator&&(!languageSwitch||separator.nextElementSibling===languageSwitch)?separator:languageSwitch||null;
      if (community) nav.insertBefore(community, end);
      nav.insertBefore(accountLink, end);
      const start=nav.querySelector(".sss-header-separator-start");
      if(start&&community)community.before(start);
      const pair=nav.querySelector(".sss-language-pair");
      if(pair) nav.append(pair);
    };
    const style = document.createElement("style");
    style.textContent = `
      @media (min-width: 681px) {
        .site-header .header-inner { position: relative; }
        .site-header .primary-nav.sss-unified-nav { padding-top: 20px; gap: 3px; }
        html[lang] .site-header .primary-nav.sss-unified-nav > a:not(.language-switch) {
          font-family: "Pretendard Variable", Pretendard, Arial, sans-serif;
          font-size: 13px; font-weight: 600; letter-spacing: 0;
          line-height: 1.2; padding: 0 9px; min-height: 36px;
        }
        .site-header .primary-nav.sss-unified-nav > [data-community-link] {
          margin-left: 9px; position: relative;
        }
        .site-header .primary-nav.sss-unified-nav > [data-community-link]::before {
          content: ""; position: absolute; left: -7px; top: 9px; bottom: 9px;
          width: 1px; height: auto; background: rgba(190,210,180,.22);
        }
        @media (max-width: 1050px) {
          html[lang] .site-header .primary-nav.sss-unified-nav > a:not(.language-switch) {
            font-size: 11px; padding-inline: 6px;
          }
        }
        @media (min-width: 1051px) {
          html[lang^="ko"] .site-header .primary-nav.sss-unified-nav {
            gap: 8px !important;
          }
          html[lang^="ko"] .site-header .primary-nav.sss-unified-nav > a:not(.language-switch) {
            font-size: 15px !important;
            font-weight: 600;
            padding-inline: 13px !important;
          }
        }
        .site-header .primary-nav.sss-unified-nav .language-switch {
          position: absolute; top: 5px; right: 0; margin: 0;
          padding: 0 4px; min-height: 18px; border: 0;
          background: transparent; font-size: 10px; color: #a8b7aa;
        }
        .site-header .primary-nav.sss-unified-nav .language-switch::before {
          content: "◎"; position: static; width: auto; height: auto;
          background: none; margin-right: 5px;
        }
        .site-header .primary-nav.sss-unified-nav .language-switch::after { content: none; }
      }
    `;
    document.head.append(style);
    layout();
    desktop.addEventListener("change", layout);
  }

  if(languageSwitch){
    const mobile=matchMedia("(max-width: 680px)");
    const original=languageSwitch.getAttribute("href");
    const group=document.createElement("span");group.className="sss-language-pair";
    const current=document.createElement("a"),other=document.createElement("a");
    current.href=location.pathname+location.search+location.hash;current.textContent=tr("한국어","ENGLISH");current.setAttribute("aria-current","page");
    other.href=original;other.textContent=tr("ENGLISH","한국어");
    group.append(...(isEnglish?[other,current]:[current,other]));languageSwitch.after(group);
    const style=document.createElement("style");style.textContent=".sss-language-pair{display:none}@media(max-width:680px){.site-header .primary-nav .language-switch{display:none!important}.sss-language-pair{display:flex;justify-content:center;align-items:center;gap:12px;border-top:1px solid #304337;padding-top:10px}.site-header .primary-nav .sss-language-pair a{display:inline-flex!important;min-height:36px;padding:5px 10px!important;border:0!important;background:none!important}.sss-language-pair a::before,.sss-language-pair a::after{content:none!important}.sss-language-pair a[aria-current=page]{color:#78dc9a!important}}";document.head.append(style);
    const mobileStyle=document.createElement("style");
    mobileStyle.textContent=`
    @media(max-width:680px){
      .site-header .primary-nav .sss-language-pair{position:relative;display:grid;grid-template-columns:1fr 1fr;gap:0;align-self:center;justify-self:center;width:min(240px,100%);margin:10px auto;padding:3px;border:1px solid #354438;border-radius:999px;background:#141c16;isolation:isolate;box-sizing:border-box}
      .site-header .primary-nav .sss-language-pair::before{content:"";position:absolute;top:3px;bottom:3px;left:3px;width:calc((100% - 6px)/2);border-radius:999px;background:#293e1d;box-shadow:inset 0 0 0 1px #607b40;transform:translateX(${isEnglish?"100%":"0"});transition:transform 230ms cubic-bezier(.22,.8,.24,1);z-index:-1;pointer-events:none}
      .site-header .primary-nav .sss-language-pair[data-slide=ko]::before{transform:translateX(0)}
      .site-header .primary-nav .sss-language-pair[data-slide=en]::before{transform:translateX(100%)}
      .site-header .primary-nav .sss-language-pair a{justify-content:center;align-items:center;min-height:44px;font-size:14px;font-weight:600;letter-spacing:0;color:#a8b7aa!important;transition:color 230ms}
      .site-header .primary-nav .sss-language-pair a[aria-current=page]{color:#d0efa0!important}
      @media(prefers-reduced-motion:reduce){.site-header .primary-nav .sss-language-pair::before,.site-header .primary-nav .sss-language-pair a{transition:none}}
    }`;document.head.append(mobileStyle);
    current.addEventListener("click",e=>{e.preventDefault();e.stopPropagation();});
    const scrollKey="sss-language-scroll-v1";
    const saveLanguageScroll=()=>{
      try{const target=new URL(other.href,location.href);if(target.origin!==location.origin)return;
        const sections=Array.from(document.querySelectorAll("main section[id]"));
        const section=sections.filter(s=>s.getBoundingClientRect().top<=100).pop();
        const aliases={blog:"library",library:"blog"};
        sessionStorage.setItem(scrollKey,JSON.stringify({path:target.pathname,search:target.search,y:window.scrollY,section:section?(aliases[section.id]||section.id):null,offset:section?-section.getBoundingClientRect().top:0,time:Date.now()}));
      }catch(_){}
    };
    const restoreLanguageScroll=()=>{
      let saved;try{saved=JSON.parse(sessionStorage.getItem(scrollKey)||"null");if(!saved||saved.path!==location.pathname||saved.search!==location.search||Date.now()-saved.time>30000)return;sessionStorage.removeItem(scrollKey);}catch(_){return;}
      if(mobile.matches&&document.documentElement.classList.contains("sss-language-scroll-restored"))return;
      let cancelled=false;const cancel=()=>{cancelled=true;};
      for(const event of ["wheel","touchstart","pointerdown","keydown"])window.addEventListener(event,cancel,{once:true,passive:true});
      const restore=()=>{if(cancelled)return;const section=saved.section&&document.getElementById(saved.section);const y=section?window.scrollY+section.getBoundingClientRect().top+saved.offset:saved.y;window.scrollTo({top:Math.max(0,y),behavior:"instant"});};
      if(mobile.matches){restore();return;}
      requestAnimationFrame(()=>{restore();requestAnimationFrame(restore);});
      if(document.readyState!=="complete")window.addEventListener("load",restore,{once:true});
      if(document.fonts?.ready)document.fonts.ready.then(restore);
    };
    restoreLanguageScroll();
    let languageNavigating=false;
    other.addEventListener("click",e=>{
      if(e.defaultPrevented||e.button!==0||e.ctrlKey||e.metaKey||e.shiftKey||e.altKey)return;
      if(mobile.matches)e.stopImmediatePropagation();
      saveLanguageScroll();
      if(mobile.matches&&nav?.classList.contains("is-open")){
        try{const target=new URL(other.href,location.href);if(target.origin===location.origin)sessionStorage.setItem("sss-language-menu-v1",JSON.stringify({path:target.pathname,search:target.search,time:Date.now()}));}catch(_){}
      }
      if(matchMedia("(prefers-reduced-motion:reduce)").matches)return;
      e.preventDefault();if(languageNavigating)return;languageNavigating=true;
      group.dataset.slide=isEnglish?"ko":"en";
      current.removeAttribute("aria-current");other.setAttribute("aria-current","page");
      setTimeout(()=>location.assign(other.href),230);
    },true);
    window.addEventListener("pageshow",()=>{languageNavigating=false;delete group.dataset.slide;other.removeAttribute("aria-current");current.setAttribute("aria-current","page");});
  }
  // Own mobile menu toggling synchronously during the trusted click.
  if(nav && document.querySelector(".menu-toggle")){
    const toggle=document.querySelector(".menu-toggle");
    const marker="sssMobileMenuV2";
    const marked=()=>history.state?.[marker]===true;
    const visible=()=>getComputedStyle(toggle).display!=="none";
    const setOpen=open=>{
      nav.classList.toggle("is-open",open);
      toggle.setAttribute("aria-expanded",String(open));
      toggle.setAttribute("aria-label",open?tr("메뉴 닫기","Close menu"):tr("메뉴 열기","Open menu"));
    };
    let pending=false;
    function close(){
      setOpen(false);
      if(marked()&&!pending){pending=true;history.back();}
    }
    toggle.addEventListener("click",e=>{
      if(!visible())return;
      e.preventDefault();e.stopImmediatePropagation();
      if(pending)return;
      if(nav.classList.contains("is-open")){close();return;}
      if(!marked())history.pushState({...history.state,[marker]:true},"",location.href);
      setOpen(true);
    },true);
    window.addEventListener("popstate",()=>{
      pending=false;setOpen(marked()&&visible());
    });
    document.addEventListener("keydown",e=>{if(e.key==="Escape"&&nav.classList.contains("is-open")){close();toggle.focus();}},true);
    nav.addEventListener("click",e=>{
      if(e.target.closest(".sss-language-pair"))return;
      if(!e.target.closest("a[href]")||!marked())return;
      const state={...history.state};delete state[marker];history.replaceState(state,"",location.href);setOpen(false);
    },true);
    new MutationObserver(()=>{if(!nav.classList.contains("is-open")&&marked()&&!pending)close();}).observe(nav,{attributes:true,attributeFilter:["class"]});
    // Dismiss the mobile menu on outside taps and intentional vertical swipes.
    const isOpen=()=>visible()&&nav.classList.contains("is-open");
    document.addEventListener("click",e=>{
      if(isOpen()&&!nav.contains(e.target)&&!toggle.contains(e.target)){
        const brand=e.target.closest(".site-header a.header-brand, .site-header a.brand");
        if(brand&&brand.hasAttribute("href")){
          if(marked()){const state={...history.state};delete state[marker];history.replaceState(state,"",location.href);}
          setOpen(false);
          return;
        }
        e.preventDefault();e.stopImmediatePropagation();close();
      }
    },true);
    let gesture=null;
    document.addEventListener("touchstart",e=>{
      gesture=isOpen()&&e.touches.length===1?
        {x:e.touches[0].clientX,y:e.touches[0].clientY}:null;
    },{passive:true,capture:true});
    document.addEventListener("touchmove",e=>{
      if(!gesture||!isOpen()||e.touches.length!==1)return;
      const t=e.touches[0],dx=Math.abs(t.clientX-gesture.x),dy=Math.abs(t.clientY-gesture.y);
      if(dy>=24&&dy>dx){gesture=null;close();}
    },{passive:true,capture:true});
    const resetGesture=()=>{gesture=null;};
    document.addEventListener("touchend",resetGesture,{passive:true});
    document.addEventListener("touchcancel",resetGesture,{passive:true});
    window.addEventListener("resize",()=>{if(!visible()&&marked())close();});
    try{
      const saved=JSON.parse(sessionStorage.getItem("sss-language-menu-v1")||"null");
      if(saved&&saved.path===location.pathname&&saved.search===location.search){
        sessionStorage.removeItem("sss-language-menu-v1");
        if(visible()&&Date.now()-saved.time<30000&&!marked())history.pushState({...history.state,[marker]:true},"",location.href);
      }
    }catch(_){}
    if(marked()||document.documentElement.classList.contains("sss-language-menu-restore"))setOpen(visible());
    if(document.documentElement.classList.contains("sss-language-menu-restore")){requestAnimationFrame(()=>requestAnimationFrame(()=>document.documentElement.classList.remove("sss-language-menu-restore")));}
  }

  let checkingSession=false;
  const checkSession=async()=>{
    if(checkingSession)return;
    checkingSession=true;
    try{
      const data=await api("/api/members/me");
      if(typeof data.authenticated!=="boolean")return;
      const ended=authenticated&&!data.authenticated;
      authenticated=data.authenticated;
      if(accountLink)accountLink.textContent=authenticated?tr("내 계정","MY ACCOUNT"):tr("로그인","LOGIN");
      if(ended){
        if(location.pathname.startsWith("/account/")||location.pathname.startsWith("/community/")){
          const next=new URL(accountURL,location.origin);next.searchParams.set("session","ended");location.replace(next.href);
        }else{
          const notice=document.createElement("div");notice.setAttribute("role","status");
          notice.style.cssText="position:fixed;bottom:24px;left:50%;transform:translateX(-50%);z-index:10000;background:#17221a;color:#e4eee1;border:1px solid #526b38;border-radius:10px;padding:16px;max-width:90vw;box-shadow:0 8px 30px #0008";
          notice.textContent=tr("로그인 세션이 종료되었습니다. 다른 기기에서 로그인했거나 세션이 만료되었을 수 있습니다. 다시 로그인해 주세요.","Your session has ended. You may have signed in on another device or your session may have expired. Please sign in again.");
          const close=document.createElement("button");close.type="button";close.textContent=tr("닫기","Close");close.style.cssText="margin-left:12px;color:inherit;background:transparent;border:1px solid #526b38;border-radius:4px;cursor:pointer";close.onclick=()=>notice.remove();notice.append(close);document.body.append(notice);
        }
      }
    }catch(_){}finally{checkingSession=false;}
  };
  const session=checkSession();
  setInterval(()=>{if(authenticated&&!document.hidden)checkSession();},60000);
  document.addEventListener("visibilitychange",()=>{if(!document.hidden)checkSession();});
  window.addEventListener("focus",checkSession);
  window.addEventListener("pageshow",checkSession);
  window.addEventListener("online",checkSession);
  const googleIcon='<svg viewBox="0 0 48 48" width="19" height="19" aria-hidden="true"><path fill="#4285F4" d="M43 24c0-1.4-.1-2.8-.4-4H24v8h10.6a9 9 0 0 1-4 5.9v5.2h6.8C41 35.8 43 30.4 43 24Z"/><path fill="#34A853" d="M24 44c5.4 0 10-1.8 13.4-4.9l-6.8-5.2c-1.8 1.2-3.9 1.9-6.6 1.9-5.2 0-9.6-3.5-11.2-8.2h-7v5.4A20 20 0 0 0 24 44Z"/><path fill="#FBBC05" d="M12.8 27.6a12 12 0 0 1 0-7.2V15h-7a20 20 0 0 0 0 18Z"/><path fill="#EA4335" d="M24 12.2c3 0 5.5 1 7.6 3l5.9-5.9A19.4 19.4 0 0 0 24 4 20 20 0 0 0 6 15l7 5.4c1.6-4.7 6-8.2 11-8.2Z"/></svg>';
  const mailIcon='<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><rect x="3" y="5" width="18" height="14" rx="3"/><path d="m4 7 8 6 8-6"/></svg>';
  const q=s=>dialog.querySelector(s);
  const callback=()=>isEnglish?"/account/?lang=en":"/account/";
  let authResizeAnimation=null;
  function render(next){
    const nextMode=next==="signup"?"signup":"login";
    const animate=dialog.open&&mode!==nextMode&&!matchMedia("(prefers-reduced-motion: reduce)").matches&&typeof dialog.animate==="function";
    const from=animate?dialog.getBoundingClientRect().height:0;
    if(authResizeAnimation){authResizeAnimation.cancel();authResizeAnimation=null;}
    mode=nextMode;
    dialog.dataset.mode=mode;
    q(".sss-title").textContent=mode==="signup"?tr("S급로봇연구소에 합류하세요.","Join SSS Robotics."):tr("다시 만나 반갑습니다.","Welcome back.");
    q(".sss-mode-kicker").textContent=mode==="signup"?"JOIN THE COMMUNITY":"WELCOME BACK";
    q(".sss-benefits").hidden=mode!=="signup";
    q(".sss-google-label").textContent=mode==="signup"?tr("Google 계정으로 가입하기","Sign up with Google"):tr("Google 계정으로 로그인","Sign in with Google");
    dialog.querySelectorAll("[data-mode]").forEach(b=>{const active=b.dataset.mode===mode;b.setAttribute("aria-pressed",String(active));});
    q(".sss-description").textContent=mode==="signup"?tr("로보틱스 연구와 기술을 함께 나누는 연구원이 되어보세요.","Become part of a community sharing robotics research."):tr("가입한 계정으로 로그인하여 연구 활동을 이어가세요.","Sign in to continue your research activity.");
    q(".sss-switch-copy").textContent=mode==="signup"?tr("이미 계정이 있으신가요? ","Already have an account? "):tr("아직 계정이 없으신가요? ","New to SSSRobotics? ");
    q(".sss-switch").textContent=mode==="signup"?tr("로그인","Sign in"):tr("가입하기","Join");
    q(".sss-email-label").textContent=mode==="signup"?tr("이메일로 가입하기","Sign up with email"):tr("이메일로 로그인하기","Sign in with email");
    q(".sss-magic").hidden=true;q(".sss-email-toggle").hidden=false;q(".sss-status").textContent="";
    q(".sss-legacy").hidden=mode!=="login"||!config?.emailPasswordEnabled;
    q(".sss-google").disabled=busy||!config?.googleEnabled;
    q(".sss-email-toggle").disabled=busy||!config?.magicLinkEnabled;
    q(".sss-email-note").hidden=!config||!!config.magicLinkEnabled;
    if(animate){
      const to=dialog.getBoundingClientRect().height;
      if(Math.abs(to-from)>1){
        const animation=dialog.animate([{height:from+"px"},{height:to+"px"}],{duration:300,easing:"cubic-bezier(.22,.8,.24,1)"});
        authResizeAnimation=animation;
        animation.onfinish=()=>{if(authResizeAnimation===animation)authResizeAnimation=null;};
      }
    }
  }
  function create(){
    const style=document.createElement("style");
    style.textContent=`
      dialog.sss-auth-dialog{box-sizing:border-box;position:fixed;inset:0;margin:auto;width:min(380px,calc(100vw - 32px));max-height:calc(100dvh - 32px);overflow:auto;padding:0;border:1px solid #343434;border-radius:24px;background:#202020;color:#f5f5f5;box-shadow:0 24px 90px #0009;font:14px/1.55 system-ui,-apple-system,BlinkMacSystemFont,sans-serif;letter-spacing:normal;text-align:left}
      .sss-auth-dialog::backdrop{background:rgba(0,0,0,.72);backdrop-filter:blur(2px)}
      .sss-auth-dialog[open]{animation:sss-auth-in .18s ease-out}
      @keyframes sss-auth-in{from{opacity:0;transform:translateY(8px) scale(.985)}to{opacity:1;transform:none}}
      @media(prefers-reduced-motion:reduce){.sss-auth-dialog[open]{animation:none}}
      .sss-auth-dialog [hidden]{display:none!important}
      .sss-auth-dialog .sss-body{padding:24px}
      .sss-auth-dialog .sss-top{display:flex;align-items:center;justify-content:space-between;margin-bottom:16px}
      .sss-auth-dialog .sss-logo{width:54px;height:54px;object-fit:contain;background:#292929;border-radius:16px;padding:5px;box-sizing:border-box}
      .sss-auth-dialog h2.sss-title{font-size:21px;font-weight:700;letter-spacing:-.045em;line-height:1.3;margin:0 0 7px;color:#f5f5f5}
      .sss-auth-dialog p{margin:0;color:#b8b8b8;font-size:13px;line-height:1.65}
      .sss-auth-dialog .sss-actions{display:grid;gap:9px;margin-top:22px}
      .sss-auth-dialog button,.sss-auth-dialog input{box-sizing:border-box;font:inherit;letter-spacing:normal}
      .sss-auth-dialog button{cursor:pointer}
      .sss-auth-dialog button:disabled{cursor:not-allowed;opacity:.55}
      .sss-auth-dialog .sss-close{display:grid;place-items:center;width:38px;height:38px;border:0;border-radius:50%;background:transparent;color:#bdbdbd}
      .sss-auth-dialog .sss-close:hover{background:#333}
      .sss-auth-dialog .sss-action{display:flex;align-items:center;justify-content:center;gap:10px;width:100%;min-height:46px;border-radius:10px;font-size:14px;font-weight:600;line-height:1.3}
      .sss-auth-dialog .sss-google,.sss-auth-dialog .sss-send{background:#f4f4f4;color:#202124;border:1px solid #f4f4f4}
      .sss-auth-dialog .sss-google:enabled:hover,.sss-auth-dialog .sss-send:enabled:hover{background:#dedede}
      .sss-auth-dialog .sss-email-toggle{border:1px solid #606060;background:transparent;color:#e8e8e8}
      .sss-auth-dialog .sss-email-toggle:enabled:hover{background:#303030}
      .sss-auth-dialog .sss-magic label{display:block;color:#d4d4d4;font-size:12px}
      .sss-auth-dialog .sss-email{display:block;width:100%;min-height:46px;margin:6px 0 10px;padding:0 13px;background:#191919;color:#fff;border:1px solid #555;border-radius:10px}
      .sss-auth-dialog .sss-status:not(:empty),.sss-auth-dialog .sss-email-note{margin-top:10px;font-size:12px}
      .sss-auth-dialog .sss-status:empty{display:none}
      .sss-auth-dialog .sss-switch-row{text-align:center;margin-top:18px;font-size:12px}
      .sss-auth-dialog .sss-switch{border:0;background:none;color:#f2f2f2;text-decoration:underline;text-underline-offset:3px;padding:4px;font-size:12px}
      .sss-auth-dialog .sss-legal{border-top:1px solid #363636;padding:16px 24px 18px;text-align:center;font-size:11.5px;color:#a9a9a9;line-height:1.8}
      .sss-auth-dialog a{color:inherit;text-decoration:underline;text-underline-offset:3px}
      .sss-auth-dialog a::before,.sss-auth-dialog a::after{content:none!important;display:none!important}
      .sss-auth-dialog .sss-legacy{display:block;text-align:center;margin-top:10px;color:#bdbdbd;font-size:12px}
      dialog.sss-auth-dialog{width:min(420px,calc(100vw - 28px));background:#151917;border-color:#354139;border-radius:22px}
      dialog.sss-auth-dialog[data-mode="signup"]{background:radial-gradient(ellipse at 15% 0%,#25391b 0%,#151917 54%);border-color:#4d6634}
      .sss-auth-dialog .sss-top{margin-bottom:18px}
      .sss-auth-dialog .sss-logo{background:#202920}
      .sss-auth-dialog .sss-mode-tabs{display:grid;grid-template-columns:1fr 1fr;gap:4px;padding:4px;border:1px solid #343f36;border-radius:12px;background:#0f1310;margin-bottom:22px}
      .sss-auth-dialog .sss-mode-tabs button{min-height:40px;border:0;border-radius:8px;background:transparent;color:#9ba69c;font-weight:600}
      .sss-auth-dialog .sss-mode-tabs{position:relative;isolation:isolate}
      .sss-auth-dialog .sss-mode-tabs::before{content:"";position:absolute;top:4px;bottom:4px;left:4px;width:calc((100% - 12px)/2);border-radius:8px;background:#29372a;box-shadow:inset 0 0 0 1px #4b6541;z-index:0;pointer-events:none;transition:transform 300ms cubic-bezier(.22,.8,.24,1),background-color 300ms}
      .sss-auth-dialog[data-mode="signup"] .sss-mode-tabs::before{transform:translateX(calc(100% + 4px));background:#344b20}
      .sss-auth-dialog .sss-mode-tabs button{position:relative;z-index:1;transition:color 220ms;background:transparent}
      .sss-auth-dialog .sss-mode-tabs button[aria-pressed="true"]{background:transparent;color:#d6edc3;box-shadow:none}
      .sss-auth-dialog[data-mode="signup"] .sss-mode-tabs button[aria-pressed="true"]{background:transparent;color:#dbf5b2}
      @media(prefers-reduced-motion:reduce){.sss-auth-dialog .sss-mode-tabs::before,.sss-auth-dialog .sss-mode-tabs button{transition:none}}
      .sss-auth-dialog .sss-mode-kicker{font-size:10px;font-weight:700;letter-spacing:.14em;color:#a4c981;margin-bottom:9px}
      .sss-auth-dialog h2.sss-title{font-size:clamp(22px,5vw,27px);letter-spacing:-.045em;margin-bottom:9px;word-break:keep-all}
      .sss-auth-dialog .sss-description{color:#b1bdb2;word-break:keep-all}
      .sss-auth-dialog .sss-benefits{display:flex;flex-wrap:wrap;gap:7px;margin-top:17px}
      .sss-auth-dialog .sss-benefits span{font-size:11px;color:#c6e5ad;border:1px solid #42573a;background:#1d2b1b;border-radius:7px;padding:5px 8px}
      .sss-auth-dialog .sss-action{min-height:49px;border-radius:11px}
      .sss-auth-dialog .sss-email-toggle{border-color:#465448}
      .sss-auth-dialog .sss-email-note{text-align:center}
      .sss-auth-dialog .sss-legal{border-color:#303b32;word-break:keep-all}
      .sss-auth-dialog .sss-legal .sss-legal-line{display:block}
      .sss-auth-dialog :focus-visible{outline:2px solid #a3e635;outline-offset:3px}
    `;
    document.head.append(style);
    dialog=document.createElement("dialog");dialog.className="sss-auth-dialog";dialog.setAttribute("aria-labelledby","sss-auth-title");
    dialog.innerHTML='<div class="sss-body"><div class="sss-top"><img class="sss-logo" src="/images/optimized/sss-robotics-logo-96.webp" alt="" width="54" height="54"><button class="sss-close" type="button" aria-label="'+tr("닫기","Close")+'"><svg viewBox="0 0 24 24" width="18" height="18" stroke="currentColor" stroke-width="1.7" fill="none" aria-hidden="true"><path d="m6 6 12 12M18 6 6 18"/></svg></button></div><div class="sss-mode-tabs" role="group" aria-label="'+tr("인증 방식","Authentication mode")+'"><button type="button" data-mode="login">'+tr("로그인","Sign in")+'</button><button type="button" data-mode="signup">'+tr("가입하기","Sign up")+'</button></div><div class="sss-hero"><p class="sss-mode-kicker"></p><h2 id="sss-auth-title" class="sss-title"></h2><p class="sss-description"></p></div><div class="sss-benefits" hidden><span>✓ '+tr("커뮤니티 참여","Join discussions")+'</span><span>✓ '+tr("북마크 저장","Save bookmarks")+'</span><span>✓ '+tr("활동 기록","Track activity")+'</span></div><div class="sss-actions"><button type="button" class="sss-action sss-google" disabled>'+googleIcon+'<span class="sss-google-label"></span>'+'</button><button type="button" class="sss-action sss-email-toggle" disabled>'+mailIcon+'<span class="sss-email-label"></span></button><form class="sss-magic" hidden><label>'+tr("이메일","Email")+'<input class="sss-email" type="email" autocomplete="email" maxlength="254" required placeholder="name@example.com"></label><button class="sss-action sss-send" type="submit">'+tr("인증 링크 받기","Send sign-in link")+'</button></form></div><p class="sss-email-note" hidden>'+tr("이메일 인증은 준비 중입니다.","Email sign-in is coming soon.")+'</p><p class="sss-status" role="status" aria-live="polite"></p><p class="sss-switch-row"><span class="sss-switch-copy"></span><button type="button" class="sss-switch"></button></p><a class="sss-legacy" hidden href="'+accountURL+'">'+tr("기존 비밀번호로 로그인","Use an existing password")+'</a></div><p class="sss-legal">'+(isEnglish?'By continuing, you agree to the SSSRobotics <a href="/en/terms/" target="_blank" rel="noopener">Terms of Use</a> and<br><a href="/en/privacy/" target="_blank" rel="noopener">Privacy Policy</a>.':'<span class="sss-legal-line">계속 진행하면 S급로봇연구소의 <a href="/terms/" target="_blank" rel="noopener">이용약관</a>과</span><span class="sss-legal-line"><a href="/privacy/" target="_blank" rel="noopener">개인정보처리방침</a>에 동의하게 됩니다.</span>')+'</p>';
    document.body.append(dialog);
    q(".sss-close").onclick=()=>dialog.close();
    dialog.addEventListener("click",e=>{if(e.target===dialog){const r=dialog.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)dialog.close();}});
    dialog.addEventListener("close",()=>{if(authResizeAnimation){authResizeAnimation.cancel();authResizeAnimation=null;}trigger?.focus();});
    dialog.querySelectorAll("[data-mode]").forEach(b=>b.addEventListener("click",()=>{if(!busy)render(b.dataset.mode);}));
    q(".sss-switch").onclick=()=>{if(!busy)render(mode==="signup"?"login":"signup");};
    q(".sss-email-toggle").onclick=()=>{q(".sss-email-toggle").hidden=true;q(".sss-magic").hidden=false;q(".sss-email").focus();};
    q(".sss-google").onclick=async()=>{busy=true;q(".sss-google").disabled=true;q(".sss-email-toggle").disabled=true;try{const data=await api("/api/auth/sign-in/social",{provider:"google",callbackURL:callback()});if(!data.url)throw new Error(tr("인증 주소를 확인할 수 없습니다.","Sign-in URL unavailable."));location.assign(data.url);}catch(e){busy=false;render(mode);q(".sss-status").textContent=e.message;}};
    q(".sss-magic").onsubmit=async e=>{e.preventDefault();if(busy)return;busy=true;const b=q(".sss-send");b.disabled=true;q(".sss-google").disabled=true;try{await api("/api/auth/sign-in/magic-link",{email:q(".sss-email").value.trim(),callbackURL:callback()});q(".sss-status").textContent=tr("이메일로 전송된 인증 링크를 확인해 주세요.","Check your inbox for a sign-in link.");}catch(e){q(".sss-status").textContent=e.message;}finally{busy=false;b.disabled=false;q(".sss-google").disabled=!config?.googleEnabled;}};
  }
  async function openModal(next="login"){
    if(dialog?.open)return;
    trigger=document.activeElement;
    if(!dialog)create();
    config=null;render(next);dialog.showModal();
    try{config=await api("/api/members/config");render(mode);if(!config.googleEnabled&&!config.magicLinkEnabled&&!config.emailPasswordEnabled)q(".sss-status").textContent=tr("인증 서비스 준비 중입니다.","Sign-in is not configured yet.");}catch(e){q(".sss-status").textContent=e.message;}
  }
  window.sssOpenMemberLogin=openModal;
  document.addEventListener("click",async e=>{
    const a=e.target.closest?.("a[href]");
    if(!a||e.button!==0||e.metaKey||e.ctrlKey||e.shiftKey||e.altKey||a.closest(".sss-auth-dialog")||location.pathname.startsWith("/account/"))return;
    const u=new URL(a.href,location.href);
    if(u.origin!==location.origin||u.pathname!=="/account/")return;
    e.preventDefault();await session;
    if(authenticated){location.assign(u.href);return;}
    openModal(a.dataset.authMode==="signup"||a.id==="joinLink"?"signup":"login");
  });
})();

/* Shared homepage card carousel (KO / EN). */
(()=>{
 if(document.body.classList.contains("archive-page"))return;

  const init=()=>{
    const grids=document.querySelectorAll("#domains .focus-grid, #domains .en-domain-grid, #projects .project-grid");
    if(!grids.length)return;
    const en=document.documentElement.lang.startsWith("en");
    const style=document.createElement("style");
    style.textContent=`
      .sss-card-controls{display:flex;align-items:center;justify-content:center;gap:12px;margin:12px 0 18px;color:#a8b7aa;font-size:12px}
      .sss-card-count{min-width:82px;text-align:center;font-variant-numeric:tabular-nums;font-size:14px;letter-spacing:.06em;color:#c6ef83}
      .sss-card-hint{text-align:center;color:#a8b7aa;font-size:11px;margin:-8px 0 16px}
      .sss-card-controls button{display:grid;place-items:center;width:42px;height:42px;border:1px solid #526b38;border-radius:9px;background:#111a13;color:#c6ef83;font-size:24px;cursor:pointer}
      .sss-card-controls button:disabled{opacity:.32;cursor:default}
      .sss-card-controls button:focus-visible{outline:2px solid #a4e44c;outline-offset:2px}
      #domains .sss-card-track,#projects .sss-card-track{display:grid!important;grid-template-columns:none!important;grid-auto-flow:column;grid-auto-columns:calc((100% - 48px)/3);gap:14px!important;overflow-x:auto;scroll-snap-type:x mandatory;overscroll-behavior-x:contain;scrollbar-width:thin;scrollbar-color:#526b38 transparent;margin-top:22px!important;padding-bottom:12px;cursor:grab;min-width:0}
      .sss-card-track>article{scroll-snap-align:start;min-width:0;max-width:none!important;margin:0!important}
      .sss-card-track.sss-dragging{scroll-snap-type:none!important;cursor:grabbing!important;user-select:none}
      @media(max-width:1000px){#domains .sss-card-track,#projects .sss-card-track{grid-auto-columns:calc((100% - 38px)/2)}}
      @media(max-width:680px){#domains .sss-card-track,#projects .sss-card-track{grid-auto-columns:85%;gap:12px!important}.sss-card-controls{margin-top:14px}}
    `;
    document.head.append(style);
    grids.forEach((grid,i)=>{
      if(grid.classList.contains("sss-card-track")||grid.children.length<2)return;
      grid.classList.add("sss-card-track");grid.id=grid.id||"sss-card-track-"+i;
      grid.tabIndex=0;grid.setAttribute("aria-label",en?"Scrollable cards":"가로 스크롤 카드");
      const controls=document.createElement("div");controls.className="sss-card-controls";
      const hint=document.createElement("span");hint.textContent=en?"Swipe or drag":"좌우로 넘기기";hint.className="sss-card-hint";
      const prev=document.createElement("button"),next=document.createElement("button");
      [[prev,"‹",en?"Previous card":"이전 카드"],[next,"›",en?"Next card":"다음 카드"]].forEach(([b,t,l])=>{b.type="button";b.textContent=t;b.setAttribute("aria-label",l);b.setAttribute("aria-controls",grid.id);});
      const count=document.createElement("span");count.className="sss-card-count";count.setAttribute("aria-live","polite");
      controls.append(prev,count,next);grid.after(controls,hint);
      const sync=()=>{
        if(grid.classList.contains("sss-native-loop"))return;
        const cards=Array.from(grid.children),left=grid.scrollLeft,max=grid.scrollWidth-grid.clientWidth;
        prev.disabled=left<=2;next.disabled=left>=max-2;
        const origin=cards[0].offsetLeft;
        let index=0;
        cards.forEach((card,i)=>{if(Math.abs(card.offsetLeft-origin-left)<Math.abs(cards[index].offsetLeft-origin-left))index=i;});
        const last=next.disabled?cards.length:Math.max(index+1,...cards.map((card,i)=>card.offsetLeft-origin+card.offsetWidth<=left+grid.clientWidth+2?i+1:0));
        const pad=n=>String(n).padStart(2,"0");
        const value=(last>index+1?pad(index+1)+"–"+pad(last):pad(index+1))+" / "+pad(cards.length);
        if(count.textContent!==value)count.textContent=value;
      };
      const step=dir=>{const a=grid.children[0],b=grid.children[1];grid.scrollBy({left:dir*Math.abs(b.offsetLeft-a.offsetLeft),behavior:matchMedia("(prefers-reduced-motion: reduce)").matches?"instant":"smooth"});};
      prev.onclick=()=>step(-1);next.onclick=()=>step(1);
      // Keep the legacy fallback until the native engine successfully builds.
      const legacy=new AbortController(),signal=legacy.signal;
      grid.addEventListener("scroll",sync,{passive:true,signal});
      const legacyResize=new ResizeObserver(sync);legacyResize.observe(grid);sync();
      let drag=null,suppress=false;
      // Native mouse dragging still needs the browser image drag suppressed.
      grid.addEventListener("dragstart",e=>e.preventDefault());
      grid.addEventListener("pointerdown",e=>{if(e.pointerType!=="mouse"||e.button!==0)return;suppress=false;drag={x:e.clientX,left:grid.scrollLeft,id:e.pointerId};},{signal});
      grid.addEventListener("pointermove",e=>{if(!drag||e.pointerId!==drag.id)return;const dx=e.clientX-drag.x;if(Math.abs(dx)>6&&!suppress){suppress=true;grid.classList.add("sss-dragging");grid.setPointerCapture(e.pointerId);}if(suppress){e.preventDefault();grid.scrollLeft=drag.left-dx;}},{signal});
      const end=()=>{if(!drag)return;drag=null;grid.classList.remove("sss-dragging");};
      window.addEventListener("pointerup",end,{signal});window.addEventListener("pointercancel",end,{signal});
      grid.addEventListener("click",e=>{if(suppress){e.preventDefault();e.stopImmediatePropagation();suppress=false;}},{capture:true,signal});
      grid.addEventListener("sss:carousel-ready",()=>{
        legacy.abort();legacyResize.disconnect();end();
        prev.onclick=next.onclick=null;
        // Remove only the superseded controls, not the track or its shared styles.
        controls.remove();hint.remove();
      },{once:true});
    });
  };
  if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",init,{once:true});else init();
})();

/* Desktop-only archive preview and account-aligned language control. */
(()=>{


  const init=()=>{
    const en=document.documentElement.lang.startsWith("en");
    const desktop=matchMedia("(min-width:681px)");
    const style=document.createElement("style");
    style.textContent=`
      .sss-desktop-archive-controls{display:none}
      @media(min-width:681px){
        .site-header .primary-nav.sss-unified-nav{position:relative;padding-top:0!important;align-items:center!important;flex-wrap:nowrap}
        .site-header .primary-nav.sss-unified-nav .language-switch{display:none!important}
        .site-header .primary-nav.sss-unified-nav .sss-language-pair{display:flex;position:relative;top:auto;left:auto;transform:none;flex:0 0 auto;align-self:center;align-items:center;gap:0;white-space:nowrap;padding:2px;border:1px solid #34432d;border-radius:999px;background:#111812;isolation:isolate}
        .site-header .primary-nav.sss-unified-nav .sss-language-pair a{display:inline-flex;align-items:center;justify-content:center;font-size:10px;font-weight:600;letter-spacing:.01em;min-height:18px;width:47px;box-sizing:border-box;position:relative;z-index:1;padding:0!important;border:0!important;border-radius:999px!important;background:transparent;color:#a5afa3;transition:background .18s,color .18s;text-decoration:none}
        .site-header .primary-nav.sss-unified-nav .sss-language-pair a[aria-current=page]{color:#d1f5a1!important;background:transparent!important;box-shadow:none} .site-header .primary-nav.sss-unified-nav .sss-language-pair a:hover{color:#e5f4d7;background:transparent} .site-header .primary-nav.sss-unified-nav .sss-language-pair a:focus-visible{outline:2px solid #a4e44c;outline-offset:2px}
        .site-header .primary-nav.sss-unified-nav .sss-language-pair::before{content:"";position:absolute;top:2px;bottom:2px;left:2px;width:47px;border-radius:999px;background:#293b1d;box-shadow:inset 0 0 0 1px #4d6634;transform:translateX(var(--sss-language-slide,0px));transition:transform 220ms cubic-bezier(.22,.8,.24,1);pointer-events:none;z-index:0}
        .site-header .primary-nav.sss-unified-nav .sss-language-pair{margin-left:18px!important;margin-right:0!important}
        .site-header .primary-nav.sss-unified-nav .sss-language-pair::after{content:"";position:absolute;left:-12px;top:50%;transform:translateY(-50%);height:25px;width:1px;background:rgba(190,210,180,.25)}
        .site-header .primary-nav.sss-unified-nav > [data-member-auth-link]{position:relative;margin-left:0!important;align-self:center}
        .site-header .primary-nav.sss-unified-nav > [data-member-auth-link]::before{content:none!important}
        .site-header .primary-nav.sss-unified-nav > [data-community-link]::before{content:"";position:absolute;left:-10px;top:50%;bottom:auto;transform:translateY(-50%);width:1px;height:25px;background:rgba(190,210,180,.25)}
        .site-header .primary-nav.sss-unified-nav > [data-community-link]{margin-left:12px!important;position:relative;background:transparent!important;border-color:transparent!important;color:inherit!important;box-shadow:none!important}
        .site-header .primary-nav.sss-unified-nav > a:not(.language-switch){display:inline-flex;align-items:center;justify-content:center;align-self:center;white-space:nowrap}
        @media(min-width:1051px){html[lang] .site-header .primary-nav.sss-unified-nav{gap:8px!important}html[lang] .site-header .primary-nav.sss-unified-nav > a:not(.language-switch){font-size:15px!important;padding-inline:13px!important}}
        html[lang^="en"] .site-header .primary-nav.sss-unified-nav{gap:4px!important}
        html[lang^="en"] .site-header .primary-nav.sss-unified-nav > a:not(.language-switch){font-size:13px!important;padding-inline:7px!important;letter-spacing:0!important}
        html[lang^="en"] .site-header .primary-nav.sss-unified-nav > [data-community-link]:hover{color:#a4e44c!important}
        @media(min-width:681px) and (max-width:1250px){html[lang] .site-header .primary-nav.sss-unified-nav{gap:3px!important}html[lang] .site-header .primary-nav.sss-unified-nav > a:not(.language-switch){font-size:12px!important;padding-inline:6px!important}.site-header .primary-nav.sss-unified-nav .sss-language-pair{margin-left:12px!important}}
        html[lang^="en"] .sss-language-pair{--sss-language-slide:47px}
        .sss-language-pair[data-slide="ko"]{--sss-language-slide:0px!important}
        .sss-language-pair[data-slide="en"]{--sss-language-slide:47px!important}
        @media(prefers-reduced-motion:reduce){.site-header .primary-nav.sss-unified-nav .sss-language-pair::before{transition:none}}
        .site-header .primary-nav.sss-unified-nav .sss-language-pair a::before,.site-header .primary-nav.sss-unified-nav .sss-language-pair a::after{content:none!important}
        body:not(.archive-page) #blog .blog-discovery{display:none}
        .sss-desktop-archive-track{display:grid!important;grid-template-columns:none!important;grid-auto-flow:column;grid-auto-columns:100%;gap:16px!important;overflow-x:auto;scroll-snap-type:x mandatory;scrollbar-width:thin;scrollbar-color:#526b38 transparent;padding-bottom:12px;min-width:0}
        .sss-desktop-archive-track .home-static-fallback{display:contents}
        .sss-desktop-archive-track a.post-item,.sss-desktop-archive-track a.en-article-card{display:flex!important;flex-direction:column;align-items:flex-start;justify-content:center;gap:14px;min-width:0;min-height:230px;padding:28px!important;margin:0!important;border:1px solid #394831;border-radius:10px;background:#151c13;scroll-snap-align:start;position:relative}
        .sss-desktop-archive-track .post-title{font-size:clamp(20px,2vw,30px);white-space:normal}
        .sss-desktop-archive-track .post-arrow{position:absolute;right:24px;top:24px}
        .sss-desktop-archive-track .post-memo{white-space:normal}
        .sss-desktop-archive-track .post-number{display:none}
        .sss-desktop-archive-controls{display:flex;flex-direction:column;align-items:center;gap:8px;margin:16px 0 24px}
        .sss-desktop-archive-controls .sss-card-controls{margin:0}
        .sss-desktop-archive-controls .sss-card-hint,.sss-card-hint{font-size:15px;color:#c6ef83;margin:0 0 12px;text-align:center}
        .sss-desktop-archive-controls .sss-card-count{font-size:18px}
        .sss-desktop-archive-dots{display:flex;gap:8px}
        .sss-desktop-archive-dots button{width:10px;height:10px;border:0;border-radius:10px;background:#526b38;cursor:pointer;padding:0}
        .sss-desktop-archive-dots button[aria-current=true]{width:25px;background:#a4e44c}
      }
    `;
    document.head.append(style);
    const nav=document.querySelector(".sss-unified-nav");
    const account=nav?.querySelector("[data-member-auth-link]");
    if(nav&&account){
      const align=()=>{if(desktop.matches)nav.style.setProperty("--sss-language-center",(account.getBoundingClientRect().left-nav.getBoundingClientRect().left+account.offsetWidth/2)+"px");};
      new ResizeObserver(align).observe(nav);new ResizeObserver(align).observe(account);desktop.addEventListener("change",align);align();
    }
    if(document.body.classList.contains("archive-page"))return;
    const grid=document.querySelector("#blog #post-list, #library .en-library-grid");
    if(!grid)return;
    grid.classList.add("sss-desktop-archive-track");
    grid.id=grid.id||"sss-home-archive-track";
    const controls=document.createElement("div");controls.className="sss-desktop-archive-controls";
    const hint=document.createElement("div");hint.className="sss-card-hint";hint.textContent=en?"Browse cards":"좌우로 넘기기";
    const row=document.createElement("div");row.className="sss-card-controls";
    const count=document.createElement("span");count.className="sss-card-count";count.setAttribute("aria-live","polite");
    const prev=document.createElement("button"),next=document.createElement("button");
    for(const [b,t,l] of [[prev,"‹",en?"Previous card":"이전 카드"],[next,"›",en?"Next card":"다음 카드"]]){b.type="button";b.textContent=t;b.setAttribute("aria-label",l);b.setAttribute("aria-controls",grid.id);}
    const dots=document.createElement("div");dots.className="sss-desktop-archive-dots";
    row.append(prev,count,next);controls.append(hint,row,dots);grid.after(controls);
    const cards=()=>Array.from(grid.querySelectorAll("a.post-item,a.en-article-card")).slice(0,5);
    const pos=card=>card.getBoundingClientRect().left-grid.getBoundingClientRect().left+grid.scrollLeft;
    let index=0;
    const go=i=>{const a=cards();if(!desktop.matches||!a.length)return;grid.scrollTo({left:pos(a[Math.max(0,Math.min(i,a.length-1))]),behavior:matchMedia("(prefers-reduced-motion: reduce)").matches?"auto":"smooth"});};
    const sync=()=>{
      if(grid.classList.contains("sss-native-loop")||!desktop.matches)return;
      const a=cards();controls.style.display=a.length?"":"none";if(!a.length)return;
      index=a.reduce((best,c,i)=>Math.abs(pos(c)-grid.scrollLeft)<Math.abs(pos(a[best])-grid.scrollLeft)?i:best,0);
      const pad=n=>String(n).padStart(2,"0");count.textContent=pad(index+1)+" / "+pad(a.length);
      prev.disabled=index===0;next.disabled=index===a.length-1;
      if(dots.children.length!==a.length){dots.replaceChildren();a.forEach((_,i)=>{const b=document.createElement("button");b.type="button";b.setAttribute("aria-label",(en?"Card ":"카드 ")+(i+1));b.onclick=()=>go(i);dots.append(b);});}
      Array.from(dots.children).forEach((b,i)=>b.setAttribute("aria-current",String(i===index)));
    };
    prev.onclick=()=>go(index-1);next.onclick=()=>go(index+1);
    grid.addEventListener("scroll",sync,{passive:true});new ResizeObserver(sync).observe(grid);
    new MutationObserver(sync).observe(grid,{childList:true,subtree:true});desktop.addEventListener("change",()=>{if(grid.classList.contains("sss-native-loop"))return;if(!desktop.matches){controls.style.display="";grid.scrollLeft=0;}else sync();});sync();
  };
  if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",init,{once:true});else init();
})();




/* One native scrolling track per section, with circular navigation. */
(()=>{
 if(document.body.classList.contains("archive-page"))return;

 const init=()=>{
 const en=document.documentElement.lang.startsWith("en");
 const style=document.createElement("style");style.textContent=`
 .sss-unified-old{display:none!important}
 .sss-unified-footer{display:flex;flex-direction:column;align-items:center;gap:10px;margin:20px 0 24px}
 .sss-unified-footer .sss-card-hint{font-size:15px;color:#c6ef83;margin:0;text-align:center}
 .sss-unified-footer .sss-card-controls{margin:0}
 .sss-unified-footer .sss-card-count{font-size:18px}
 .sss-unified-footer .archive-cta{width:auto;min-width:220px;max-width:100%;min-height:44px;box-sizing:border-box;margin-top:12px;padding:10px 18px!important;display:inline-flex;align-items:center;justify-content:center;gap:16px;border:1px solid #354438!important;border-radius:8px;background:#141c16!important;box-shadow:none!important;color:#c3d3bd!important;text-decoration:none;transition:background .2s,border-color .2s}
 .sss-unified-footer .archive-cta:hover{background:#1c291d!important;border-color:#66854a!important}
 .sss-unified-footer .archive-cta::before,.sss-unified-footer .archive-cta::after{display:none!important}
 .sss-unified-footer .archive-cta .archive-cta-label{font-size:13px!important;letter-spacing:.04em;color:inherit!important}
 .sss-unified-footer .archive-cta .archive-cta-arrow{width:auto!important;height:auto!important;min-width:0!important;border:0!important;background:none!important;box-shadow:none!important;font-size:17px!important;color:#9bbd78!important}
 .sss-native-loop{touch-action:pan-x pan-y pinch-zoom;scroll-behavior:auto!important;overflow-anchor:none}
 #domains .sss-native-loop,#projects .sss-native-loop,#blog .sss-native-loop,#library .sss-native-loop,#gallery .sss-native-loop{scroll-snap-type:none!important}
 .sss-native-loop.sss-loop-reset [data-loop-index]{transition:none!important}
 .sss-native-loop [data-loop-index]{opacity:.78;transform:scale(.975);transform-origin:center;transition:transform 450ms cubic-bezier(.22,1,.36,1),opacity 450ms ease,border-color 450ms ease}
 .sss-native-loop [data-loop-index].sss-card-focused{opacity:1;transform:scale(1);border-color:#52643d}
 @media(prefers-reduced-motion:reduce){.sss-native-loop [data-loop-index]{transition:none!important}}
 .sss-native-loop>*{scroll-snap-stop:always}
 @media(max-width:680px){
 body:not(.archive-page) #blog .blog-discovery,#blog .sss-native-loop .post-title,#blog .sss-native-loop .post-tags,#library .sss-native-loop h3,#library .sss-native-loop .post-tags{display:none!important}
 #blog .sss-native-loop .post-main{min-height:0}
 #blog .sss-native-loop .post-item,#library .sss-native-loop .en-article-card{min-height:0!important}
 }
 .sss-unified-dots{display:flex;gap:6px;align-items:center}
 .sss-unified-footer .sss-card-controls button{width:36px;height:36px;min-width:36px;min-height:36px;border:1px solid #354438;border-radius:7px;background:#131b13;color:#c5d2bf;font-size:17px;transition:color .2s,border-color .2s}
 .sss-unified-footer .sss-card-controls button:hover{color:#a4e44c;border-color:#a4e44c}
 .sss-unified-footer .sss-card-controls button[data-loop-pause]{font-size:14px}
 .sss-unified-dots button{transition:width .35s ease,background .35s ease}
 @media(prefers-reduced-motion:reduce){.sss-unified-dots button{transition:none}}
 .sss-unified-dots button{width:10px;height:10px;border:0;border-radius:10px;background:#526b38;padding:0;cursor:pointer}
 .sss-unified-dots button[aria-current=true]{width:25px;background:#a4e44c}
 #domains .sss-native-loop,#projects .sss-native-loop,#blog .sss-native-loop,#library .sss-native-loop,#gallery .sss-native-loop{display:grid!important;grid-template-columns:none!important;grid-auto-flow:column;grid-auto-columns:calc((100% - 32px)/3)!important;gap:16px!important;overflow-x:auto;scroll-snap-type:none;scrollbar-width:none;overscroll-behavior-x:contain;min-width:0}
 .sss-native-loop>*{scroll-snap-align:center!important;min-width:0}
 .sss-native-loop .home-static-fallback{display:contents}
 .sss-native-loop a.post-item,.sss-native-loop a.en-article-card{scroll-snap-align:center!important}
 .sss-native-loop .sss-archive-visual{display:block;width:100%;aspect-ratio:2.15;object-fit:cover}
 @media(max-width:680px){
 #domains .sss-native-loop,#projects .sss-native-loop,#blog .sss-native-loop,#library .sss-native-loop,#gallery .sss-native-loop{grid-auto-columns:85%!important;gap:12px!important}
 .sss-native-loop a.post-item,.sss-native-loop a.en-article-card{display:flex!important;flex-direction:column;align-items:flex-start;gap:12px;min-width:0;padding:20px!important;border:1px solid #394831;background:#101710}
 }
 @media(min-width:681px){
 /* The global html scroll-padding already clears the sticky header. */
 #blog.blog-section,#library.en-library-preview{scroll-margin-top:0!important;padding-top:clamp(30px,3.4vw,40px)!important}
 #blog.blog-section > .section-heading,#gallery.sss-home-gallery > .section-heading{padding-top:0!important}
 #gallery.sss-home-gallery > .section-heading{gap:20px}
 #gallery.sss-home-gallery > .section-heading > div:first-child{min-width:0}
 #blog.blog-section .blog-toolbar{margin-top:24px}
 .sss-unified-footer{display:grid;grid-template-columns:minmax(0,1fr) auto minmax(0,1fr);grid-template-rows:auto auto auto;column-gap:12px;row-gap:8px;align-items:center;justify-items:center;margin:20px 0 24px}
 .sss-unified-footer > .sss-card-hint{grid-column:2;grid-row:1}
 .sss-unified-footer > .sss-card-controls{grid-column:2;grid-row:2}
 .sss-unified-footer > .sss-unified-dots{grid-column:2;grid-row:3}
 .sss-unified-footer > .archive-cta{grid-column:3;grid-row:1 / 4;justify-self:end;align-self:center;margin:0!important;min-width:0;max-width:100%;white-space:nowrap}
 #blog > .archive-cta-wrap:has(> .sss-unified-old),#library > .archive-cta-wrap:has(> .sss-unified-old){display:none!important}
 .sss-native-loop a.post-item,.sss-native-loop a.en-article-card{min-height:340px}
 .sss-native-loop{padding-top:10px!important;padding-bottom:10px!important}
 .sss-native-loop [data-loop-index]{opacity:.78;transform:scale(.975);transform-origin:center;transition:transform 450ms cubic-bezier(.22,1,.36,1),opacity 450ms ease,border-color 450ms ease;}
 .sss-native-loop [data-loop-index].sss-card-focused{opacity:1;transform:scale(1);border-color:#52643d}
 @media(prefers-reduced-motion:reduce){.sss-native-loop [data-loop-index]{transition:none}}
 #projects .project-section-footer,#blog .blog-footnote,#library .blog-footnote{display:none!important}
 .sss-unified-footer > .sss-footer-detail{grid-column:3;grid-row:1 / 4;justify-self:end;align-self:center;display:flex;flex-direction:column;align-items:flex-end;gap:8px;max-width:100%}
 .sss-unified-footer > .sss-footer-detail .archive-cta{margin:0!important;min-width:0;max-width:100%}
 .sss-footer-note{font-size:10px;line-height:1.5;color:#9aa79a;text-align:right;margin:0;max-width:280px;word-break:keep-all}
 #library .sss-en-archive-heading{display:flex;align-items:flex-end;justify-content:space-between;gap:20px}
 #library .sss-en-archive-heading .post-counter{display:flex;align-items:center;gap:14px;flex-shrink:0;padding-bottom:5px}
 #library .sss-en-archive-intro{font-size:14px;line-height:1.7;color:var(--muted);margin:14px 0 0}
 #library .sss-en-archive-toolbar + .sss-native-loop{margin-top:0!important}
 #library .sss-en-archive-heading .post-counter strong{font-size:clamp(64px,6.2vw,78px);font-weight:600;line-height:.9;color:var(--green-bright);letter-spacing:-.075em}
 #library .sss-en-archive-heading .post-counter span{font-family:var(--mono);font-size:9px;line-height:1.6;color:var(--muted-2)}
 
 @media(max-width:680px){.sss-footer-detail{display:contents}.sss-footer-note{display:none}.sss-en-archive-heading .post-counter{display:none}}
 @media(max-width:900px){.sss-unified-footer > .archive-cta{gap:6px;padding:8px!important}.sss-unified-footer > .archive-cta .archive-cta-label{font-size:10px!important;white-space:normal}}
 }
 
 `;document.head.append(style);
 document.querySelectorAll("#domains .sss-card-track,#projects .sss-card-track,.sss-desktop-archive-track,#home-gallery-track").forEach(grid=>{
 const section=grid.closest("section");if(!section)return;
 const archive=grid.classList.contains("sss-desktop-archive-track"),project=section.id==="projects",gallery=section.id==="gallery";
 if(archive&&en&&section.id==="library"){
 const heading=section.querySelector(":scope > h2");if(heading&&!section.querySelector(".sss-en-archive-heading")){
 const wrap=document.createElement("div");wrap.className="sss-en-archive-heading";heading.before(wrap);const copy=document.createElement("div");wrap.append(copy);copy.append(heading);heading.innerHTML="KNOWLEDGE <span class=\"green\">&amp; DOCUMENTATION.</span>";const intro=document.createElement("p");intro.className="sss-en-archive-intro";intro.textContent="Technical documents, implementation guides, experimental results, and engineering records.";copy.append(intro);const toolbar=document.createElement("div");toolbar.className="sss-section-toolbar sss-en-archive-toolbar";const left=document.createElement("span"),light=document.createElement("i"),right=document.createElement("span");light.className="status-light";left.append(light,"RECENT TECHNICAL RECORDS");right.textContent="ENGLISH TECHNICAL ARCHIVE";toolbar.append(left,right);grid.before(toolbar);
 const total=document.createElement("div");total.className="post-counter";const number=document.createElement("strong"),label=document.createElement("span");number.textContent="—";const archiveMix=document.createElement("small");archiveMix.id="home-archive-mix";archiveMix.textContent="DOCS — · TOPICS —";label.append("TOTAL",document.createElement("br"),"ARCHIVES",archiveMix);total.append(number,label);wrap.append(total);
 fetch("/en/archive/",{credentials:"same-origin"}).then(r=>{if(!r.ok)throw Error("archive");return r.text();}).then(html=>{const doc=new DOMParser().parseFromString(html,"text/html");const cards=doc.querySelectorAll("a.post-item");if(cards.length){number.textContent=String(cards.length);const topics=new Set(Array.from(doc.querySelectorAll("a.post-item .post-tag-chip"),chip=>chip.textContent.trim().toLowerCase()));archiveMix.textContent="DOCS "+cards.length+" · TOPICS "+topics.size;}}).catch(()=>{});
 }
 }
 const original=(archive||gallery)?section.querySelector(".archive-cta"):project?section.querySelector(".project-section-footer .text-link"):null;
 const footer=document.createElement("div");footer.className="sss-unified-footer";
 const hint=document.createElement("div");hint.className="sss-card-hint";hint.textContent=en?"Swipe or drag":"좌우로 넘기기";
 const row=document.createElement("div");row.className="sss-card-controls";
 const prev=document.createElement("button"),next=document.createElement("button");
 for(const [b,t,l] of [[prev,"←",en?"Previous card":"이전 카드"],[next,"→",en?"Next card":"다음 카드"]]){b.type="button";b.textContent=t;b.setAttribute("aria-label",l);b.setAttribute("aria-controls",grid.id);}
 const controlIcon=type=>`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${({prev:'<path d="M19 12H5m7 7-7-7 7-7"/>',next:'<path d="M5 12h14m-7-7 7 7-7 7"/>',pause:'<path d="M9 5v14m6-14v14"/>',play:'<path d="m9 5 11 7-11 7Z"/>'})[type]}</svg>`;prev.innerHTML=controlIcon("prev");next.innerHTML=controlIcon("next");
 const centerControls=document.createElement("div");centerControls.className="sss-carousel-center";const dots=document.createElement("div");dots.className="sss-unified-dots";dots.setAttribute("role","group");dots.setAttribute("aria-label",en?"Select slide":"슬라이드 선택");centerControls.append(dots,hint);row.append(prev,centerControls,next);footer.append(row);
 if(original){const link=document.createElement("a");link.className="archive-cta";link.href=original.href;const label=document.createElement("span");label.className="archive-cta-label";label.textContent=gallery?(en?"VIEW ALL GALLERY":"갤러리 전체보기"):archive?(en?"VIEW ALL ARCHIVE":"아카이브 전체보기"):(en?"VIEW ALL PROJECTS":"프로젝트 전체보기");const arrow=document.createElement("span");arrow.className="archive-cta-arrow";arrow.textContent="↗";arrow.setAttribute("aria-hidden","true");link.append(label,arrow);const detail=document.createElement("div");detail.className="sss-footer-detail";detail.append(link);const source=project?section.querySelector(".project-section-footer p"):section.querySelector(".blog-footnote");if(source){const note=document.createElement("p");note.className="sss-footer-note";note.textContent=source.textContent;detail.prepend(note);}footer.append(detail);if(gallery){link.dataset.galleryCta="true";original.closest(".archive-cta-wrap")?.remove();source?.remove();}else original.classList.add("sss-unified-old");}
 let old=grid.nextElementSibling;while(old?.matches(".sss-card-controls,.sss-card-hint,.sss-desktop-archive-controls")){old.classList.add("sss-unified-old");old=old.nextElementSibling;}
 grid.classList.add("sss-native-loop");grid.after(footer);
 if(section.id==="domains"){const items=Array.from(grid.querySelectorAll(":scope > article"));const rank=c=>{const t=c.querySelector("h3")?.textContent.replace(/\s/g,"").toLowerCase()||"";return ["physicalai","roboticssimulation","openusd","robotsoftware&control"].indexOf(t);};if(items.length===4&&items.every(c=>rank(c)>=0)){items.sort((a,b)=>rank(a)-rank(b));items.forEach((card,i)=>{const meta=card.querySelector(".mono-label")||card.querySelector(":scope > span");if(meta)meta.textContent=meta.textContent.replace(/^\d+/,String(i+1));grid.append(card);});}}
 const originals=()=>Array.from(grid.querySelectorAll(gallery?"a.sss-gallery-photo-card":archive?"a.post-item,a.en-article-card":project?":scope > article, :scope > a.project-card":":scope > article")).filter(c=>!c.hasAttribute("data-loop-copy")).slice(0,(archive||gallery)?5:100);
 const archiveCoverNames=["ivory","graphite","cobalt","sage","burgundy"];
 let a=[],items=[],index=0,timer=0,building=false;
 const geometry=()=>({left:grid.scrollLeft,width:grid.clientWidth,rect:null});
 const center=(c,g=geometry())=>{if(c.offsetParent===grid)return c.offsetLeft+c.offsetWidth/2-g.width/2;const rect=c.getBoundingClientRect();g.rect??=grid.getBoundingClientRect();return rect.left+rect.width/2-g.rect.left-g.width/2+g.left;};
 const nearest=()=>{const g=geometry();let best=null,distance=Infinity;for(const c of items){const d=Math.abs(center(c,g)-g.left);if(d<distance){best=c;distance=d;}}return best;};
 let target=null,frame=0,pendingDir=0,normalizing=false,settling=false;
 let pendingArchiveRender=null,archiveRenderTimer=0;
 let coverNear=false,coverWarmScheduled=false,coverWarmRunning=false;
 const warmedCoverUrls=new Set();
 const scheduleCoverWarm=()=>{
  if(!archive||!coverNear||document.hidden||coverWarmScheduled||coverWarmRunning)return;
  coverWarmScheduled=true;
  const run=()=>{
   coverWarmScheduled=false;
   if(!coverNear||document.hidden||archiveBusy()||pendingArchiveRender)return;
   const images=a.map(card=>card.querySelector("img.sss-report-cover")).filter(Boolean);
   // Prioritize the current card and its neighbors, using the existing full-quality art.
   const ordered=images.length?Array.from({length:images.length},(_,i)=>images[(index+i)%images.length]):[];
   const image=ordered.find(im=>im.getAttribute("src")&&!warmedCoverUrls.has(im.currentSrc||im.getAttribute("src")));
   if(!image)return;
   const url=image.currentSrc||image.getAttribute("src");warmedCoverUrls.add(url);
   coverWarmRunning=true;image.loading="eager";
   const done=()=>{coverWarmRunning=false;scheduleCoverWarm();};
   if(typeof image.decode==="function")image.decode().then(done,done);
   else done();
  };
  if(typeof requestIdleCallback==="function")requestIdleCallback(run,{timeout:800});
  else setTimeout(run,80);
 };
 const motion=matchMedia("(prefers-reduced-motion: reduce)");let hover=false,focused=false,inView=false,gesture=null,autoFrame=0,elapsed=0,last=null,resumeTimer=0,manualUntil=0,paused=false;
 const manual=()=>{manualUntil=performance.now()+1200;clearTimeout(resumeTimer);resumeTimer=setTimeout(()=>{manualUntil=0;restart();},1200);restart();};
 const gauge=()=>{dots.style.setProperty("--sss-progress",String(Math.max(0,Math.min(1,elapsed/5000))));};
 const eligible=()=>a.length>1&&!paused&&!motion.matches&&!hover&&!focused&&!gesture&&performance.now()>=manualUntil&&inView&&!document.hidden&&!target&&!settling&&!building&&!pendingArchiveRender;
 let lastGauge=0;
 const tickAuto=now=>{autoFrame=0;if(!eligible()){last=null;return;}if(last!==null)elapsed+=now-last;last=now;if(now-lastGauge>=33||elapsed>=5000){lastGauge=now;gauge();}if(elapsed>=5000){elapsed=0;last=null;go(1);return;}autoFrame=requestAnimationFrame(tickAuto);};
 const restart=()=>{scheduleCoverWarm();if(!eligible()){if(autoFrame)cancelAnimationFrame(autoFrame);autoFrame=0;last=null;return;}if(!autoFrame){last=null;autoFrame=requestAnimationFrame(tickAuto);}};
 const resetGauge=()=>{elapsed=0;last=null;gauge();restart();};
 // Keep the canonical update, but don't replace the active track mid-gesture.
 const archiveBusy=()=>!!(gesture||target||settling||building||normalizing||performance.now()<manualUntil);
 const flushArchiveRender=()=>{
  clearTimeout(archiveRenderTimer);archiveRenderTimer=0;
  if(!pendingArchiveRender)return;
  if(archiveBusy()){archiveRenderTimer=setTimeout(flushArchiveRender,180);return;}
  const apply=pendingArchiveRender;pendingArchiveRender=null;
  apply();restart();
 };
 if(archive){
  grid.addEventListener("sss:before-home-archive-render",e=>{
   if(typeof e.detail?.apply!=="function")return;
   clearTimeout(archiveRenderTimer);archiveRenderTimer=0;
   if(!archiveBusy()){pendingArchiveRender=null;return;}
   e.preventDefault();pendingArchiveRender=e.detail.apply;
   restart();archiveRenderTimer=setTimeout(flushArchiveRender,180);
  });
  // Suppress native HTML link/image dragging, not ordinary link clicks.
  grid.addEventListener("dragstart",e=>e.preventDefault(),true);
  if("IntersectionObserver" in window)new IntersectionObserver(entries=>{
   coverNear=entries[0].isIntersecting;if(coverNear)scheduleCoverWarm();
  },{rootMargin:"600px 0px",threshold:0}).observe(grid);
 }
 grid.addEventListener("pointerenter",e=>{if(e.pointerType==="mouse"){hover=true;restart();}});
 grid.addEventListener("pointerleave",()=>{hover=false;restart();});
 grid.addEventListener("focusin",e=>{focused=e.target.matches(":focus-visible");restart();});
 grid.addEventListener("focusout",e=>{focused=!!e.relatedTarget&&grid.contains(e.relatedTarget)&&e.relatedTarget.matches(":focus-visible");restart();});
 const syncPause=()=>{
  const pausedValue=String(paused);if(dots.dataset.paused!==pausedValue)dots.dataset.paused=pausedValue;
  Array.from(dots.children).forEach((b,i)=>{
   const current=i===index,selected=String(current),position=`${en?"Card":"카드"} ${i+1} / ${a.length}`;
   const action=current&&!motion.matches&&a.length>1?(paused?(en?"Resume automatic rotation":"자동 넘김 재생"):(en?"Pause automatic rotation":"자동 넘김 일시정지")):"";
   const label=action?`${position} — ${action}`:position,title=action||position;
   if(b.getAttribute("aria-current")!==selected)b.setAttribute("aria-current",selected);
   if(b.getAttribute("aria-label")!==label)b.setAttribute("aria-label",label);
   if(b.title!==title)b.title=title;
  });
 };

 footer.addEventListener("focusin",e=>{focused=e.target.matches(":focus-visible");restart();});footer.addEventListener("focusout",e=>{focused=!!e.relatedTarget&&(footer.contains(e.relatedTarget)||grid.contains(e.relatedTarget))&&e.relatedTarget.matches(":focus-visible");restart();});
 document.addEventListener("visibilitychange",restart);motion.addEventListener("change",()=>{syncPause();restart();});
 if("IntersectionObserver" in window)new IntersectionObserver(entries=>{inView=entries[0].isIntersecting&&entries[0].intersectionRatio>=.25;restart();},{threshold:.25}).observe(grid);else inView=true;
 const reduced=()=>motion.matches;
 let focusAt=-1;
 const setCinematicFocus=focus=>{
  const at=items.indexOf(focus);if(at<0||at===focusAt)return;
  const first=focusAt<0?0:Math.min(focusAt,at),last=focusAt<0?items.length-1:Math.max(focusAt,at);
  for(let i=first;i<=last;i++){const card=items[i];
   card.classList.toggle("sss-card-focused",i===at);card.classList.toggle("sss-card-left",i<at);card.classList.toggle("sss-card-right",i>at);
  }
  focusAt=at;
 };
 const paint=(focus=a[index])=>{syncPause();setCinematicFocus(focus);};
 const jump=c=>{if(!c)return;grid.scrollLeft=center(c);};
 const stopMotion=()=>{if(frame)cancelAnimationFrame(frame);frame=0;target=null;pendingDir=0;};
 let resetFrame=0;
 const clearLoopReset=()=>{if(resetFrame)cancelAnimationFrame(resetFrame);resetFrame=0;grid.classList.remove("sss-loop-reset");};
 const normalize=(c,force=false)=>{
  if(!c)return;index=Number(c.dataset.loopIndex);const original=a[index];if(!original)return;
  if(c===original&&!force){paint(original);return;}
  // Read the destination before changing focus/styles. Keep transitions disabled
  // through the next paint rather than forcing synchronous style/layout.
  const left=center(original);
  normalizing=true;if(resetFrame)cancelAnimationFrame(resetFrame);
  grid.classList.add("sss-loop-reset");paint(original);grid.scrollLeft=left;
  resetFrame=requestAnimationFrame(()=>{resetFrame=requestAnimationFrame(clearLoopReset);});
  normalizing=false;
 };
 const moveTo=dest=>{
  if(!dest)return;
  clearTimeout(timer);settling=false;
  if(frame)cancelAnimationFrame(frame);frame=0;
  const g=geometry(),from=g.left,to=Math.max(0,Math.min(grid.scrollWidth-g.width,center(dest,g)));
  const duration=reduced()?0:Math.min(340,Math.max(140,Math.abs(to-from)/Math.max(1,g.width)*700));
  clearLoopReset();target=dest;restart();
  const finishMove=()=>{
   normalize(dest);target=null;frame=0;
   const next=pendingDir;pendingDir=0;
   if(next){const wanted=((index+next)%a.length+a.length)%a.length;if(wanted!==index){select(wanted);return;}}resetGauge();
  };
  setCinematicFocus(dest);
  if(!duration||Math.abs(to-from)<1){grid.scrollLeft=to;finishMove();return;}
  const start=performance.now();
  const tick=now=>{const t=Math.min(1,Math.max(0,(now-start)/duration));const eased=1-Math.pow(1-t,3);grid.scrollLeft=from+(to-from)*eased;if(t<1){frame=requestAnimationFrame(tick);return;}finishMove();};
  frame=requestAnimationFrame(tick);
 };
 const go=d=>{
  if(a.length<2)return;
  const base=target||nearest()||a[index],at=items.indexOf(base);
  const dest=items[at+d];
  if(target&&pendingDir){pendingDir+=d;return;}
  if(!dest){if(target){pendingDir+=d;return;}normalize(base,true);moveTo(items[items.indexOf(a[index])+d]);return;}
  pendingDir=0;moveTo(dest);
 };
 const select=i=>{
  if(a.length<2)return;manual();pendingDir=0;
  const g=geometry(),left=g.left,max=grid.scrollWidth-g.width;
  let dest=null,distance=Infinity;
  for(const c of items){if(Number(c.dataset.loopIndex)!==i)continue;const pos=center(c,g);if(pos<-.5||pos>max+.5)continue;const d=Math.abs(pos-left);if(d<distance){dest=c;distance=d;}}
  moveTo(dest||a[i]);
 };
 const settle=()=>{
  if(target||normalizing||building||gesture)return;
  clearTimeout(timer);
  settling=true;restart();
  timer=setTimeout(()=>{
   if(target||building||gesture){settling=false;restart();return;}
   const card=nearest();settling=false;
   if(!card){restart();return;}
   if(Math.abs(center(card)-grid.scrollLeft)>1){moveTo(card);return;}
   if(card!==a[index]||card.hasAttribute("data-loop-copy")){normalize(card);resetGauge();}
   else restart();
  },140);
 };
 let blockClick=false;
 grid.addEventListener("pointerdown",e=>{
  if(e.button!==0||gesture)return;
  const interrupted=!!target;stopMotion();clearTimeout(timer);settling=false;
  gesture={x:e.clientX,y:e.clientY,left:grid.scrollLeft,id:e.pointerId,type:e.pointerType,dragging:false,interrupted};
  blockClick=false;restart();e.stopImmediatePropagation();
 },true);
 grid.addEventListener("pointermove",e=>{
  if(!gesture||e.pointerId!==gesture.id)return;
  const dx=e.clientX-gesture.x,dy=e.clientY-gesture.y;
  if(gesture.type==="mouse"&&(gesture.dragging||(Math.abs(dx)>8&&Math.abs(dx)>Math.abs(dy)))){
   if(!gesture.dragging){gesture.dragging=true;blockClick=true;try{grid.setPointerCapture(e.pointerId);}catch(_){}}
   if(e.cancelable)e.preventDefault();grid.scrollLeft=gesture.left-dx;
  }
  e.stopImmediatePropagation();
 },true);
 const finish=e=>{
  if(!gesture||e.pointerId!==gesture.id)return;
  const g=gesture;gesture=null;
  if(g.dragging||g.interrupted||g.type!=="mouse"){manual();settle();}else restart();
 };
 window.addEventListener("pointerup",finish,true);window.addEventListener("pointercancel",finish,true);
 grid.addEventListener("wheel",e=>{if(Math.abs(e.deltaX)>Math.abs(e.deltaY)||e.shiftKey){stopMotion();manual();settle();}},{passive:true});
 grid.addEventListener("click",e=>{if(blockClick){e.preventDefault();e.stopImmediatePropagation();blockClick=false;}},true);
 const loadGalleryPhotos=()=>{
  const status=section.querySelector(".sss-gallery-status"),loc=v=>typeof v==="string"?v:v?.[en?"en":"ko"]||v?.ko||v?.en||"";
  const make=(tag,cls,value)=>{const el=document.createElement(tag);el.className=cls;if(value)el.textContent=value;return el;};
  const safe=v=>{try{const u=new URL(v,location.origin);return typeof v==="string"&&!u.username&&!u.password&&(u.origin===location.origin||u.protocol==="https:")?u.href:null}catch{return null}};
  const valid=m=>m&&((["photo","video"].includes(m.type)&&safe(m.src))||(m.type==="youtube"&&/^[A-Za-z0-9_-]{11}$/.test(m.id||"")));
  /* Same image protection policy as the gallery: in-app WebViews offer "save image" for the element under a long press. */
  let shieldOn=false;const cfg=fetch("/api/gallery/config").then(r=>r.ok?r.json():null).then(c=>{const p=c&&c.protect;shieldOn=!!(p&&p.enabled===true&&(p.longpress===true||p.contextmenu===true))}).catch(()=>{});
  Promise.all([fetch("/api/gallery/albums",{cache:"no-store"}),cfg]).then(([r])=>{if(!r.ok)throw Error("gallery");return r.json()}).then(data=>{
   if(!Array.isArray(data))throw Error("schema");
   const photos=[];let photoCount=0,videoCount=0;
   for(const album of [...data].sort((a,b)=>String(b?.date||"").localeCompare(String(a?.date||"")))){
    if(!album||typeof album.id!=="string"||!album.title||!Array.isArray(album.media))continue;
    const albumPhotos=album.media.map((m,i)=>({m,i})).filter(({m})=>valid(m)&&m.type==="photo");
    photoCount+=albumPhotos.length;videoCount+=album.media.filter(m=>valid(m)&&m.type!=="photo").length;
    if(!albumPhotos.length)continue;
    const cover=safe(album.cover);
    const featured=albumPhotos.find(({m})=>cover&&[m.thumb,m.src].some(src=>safe(src)===cover))||albumPhotos[0];
    photos.push({album,...featured});
   }
   const count=section.querySelector("#home-gallery-photo-count");
   const nf=new Intl.NumberFormat(en?"en-US":"ko-KR"),mix=section.querySelector("#home-gallery-media-mix");
   if(count)count.textContent=nf.format(photoCount+videoCount);
   if(mix)mix.textContent=en?"PHOTOS "+nf.format(photoCount)+" · VIDEOS "+nf.format(videoCount):"사진 "+nf.format(photoCount)+" · 영상 "+nf.format(videoCount);
   const cards=photos.slice(0,5).map(({album,m,i})=>{
    const a=make("a","sss-design-card sss-gallery-photo-card"),url=new URL(en?"/en/gallery/":"/gallery/",location.origin);
    a.dataset.kind=album.media.some(item=>valid(item)&&item.type!=="photo")?"mixed":"photo";
    url.searchParams.set("album",album.id);url.searchParams.set("media",String(i));a.href=url.pathname+url.search;
    const title=loc(album.title)||(en?"Research album":"연구 앨범");
    const head=make("div","sss-design-meta"),cat=String(album.category||"research");
    head.append(make("span","sss-design-category",({simulation:"SIMULATION",robotics:"ROBOTICS",research:"RESEARCH",events:"EVENTS"})[cat]||"RESEARCH"));
    if(album.date)head.append(make("span","sss-design-status",String(album.date).replaceAll("-",".")));
    const arrow=make("span","sss-design-arrow","↗");arrow.setAttribute("aria-hidden","true");head.append(arrow);
    const visual=make("div","sss-design-visual"),img=document.createElement("img");img.src=safe(m.thumb)||safe(m.src);img.draggable=false;img.alt=loc(m.alt)||title;img.loading="lazy";img.decoding="async";img.width=800;img.height=500;img.style.webkitTouchCallout="none";visual.append(img);
    const body=make("div","sss-design-body"),tags=make("div","sss-design-tags");
    tags.append(make("span","sss-design-chip",en?"Photo":"사진"),make("span","sss-design-chip",({simulation:en?"Simulation":"시뮬레이션",robotics:en?"Robotics":"로봇",research:en?"Research":"연구",events:en?"Events":"행사"})[cat]||(en?"Research":"연구")));
    body.append(make("h3","sss-design-title",title),make("p","sss-design-description",loc(m.caption)||loc(album.description)||title),tags);a.append(head,visual,body);return a;
   });
   /* The HTML already holds the cards of the last daily sync (scripts/sync-gallery.mjs). Keep them when nothing has
      changed, so the photos are not drawn twice. */
   const signature=c=>[c.getAttribute("href"),c.dataset.kind,c.querySelector("img")?.src,c.querySelector("img")?.alt,c.textContent.replace(/\s+/g," ").trim()].join("|");
   const shown=originals(),same=cards.length>0&&shown.length===cards.length&&cards.every((c,i)=>signature(c)===signature(shown[i]));
   const protect=a=>{const visual=a.querySelector(".sss-design-visual");if(!shieldOn||!visual||visual.querySelector(".sss-gallery-shield"))return;const sh=make("span","sss-gallery-shield");sh.setAttribute("aria-hidden","true");sh.style.cssText="position:absolute;inset:0;z-index:1;background:transparent;-webkit-touch-callout:none;-webkit-user-select:none;user-select:none";visual.style.position="relative";visual.append(sh);a.addEventListener("contextmenu",e=>{if(e.target===sh)e.preventDefault()});};
   if(same)grid.querySelectorAll("a.sss-gallery-photo-card").forEach(protect);
   else{cards.forEach(protect);grid.replaceChildren(...cards);}
   if(status){status.hidden=cards.length>0;status.textContent=cards.length?"":en?"No published research photos yet.":"아직 공개된 연구 사진이 없습니다.";}
  }).catch(()=>{if(status&&!originals().length){status.hidden=false;status.textContent=en?"Research photos could not be loaded. View the gallery for details.":"연구 사진을 불러오지 못했습니다. 갤러리 전체보기에서 확인해 주세요.";}});
 };
 /* Homepage projects follow the administrator's project collection. The cards in the HTML are the
    fallback, and are reused (with their edited copy) when the same record is still in the collection. */
 const loadProjects=()=>{
  const get=url=>fetch(url,{cache:"no-store"}).then(r=>{if(!r.ok)throw Error(url);return r.json();});
  const loc=v=>typeof v==="string"?v:v?.[en?"en":"ko"]||v?.ko||v?.en||"";
  const local=v=>{try{const u=new URL(v,location.origin);return u.origin===location.origin?u:null;}catch{return null;}};
  const idOf=c=>{const u=local(c.getAttribute("href"));if(!u)return "";const album=c.dataset.albumId||u.searchParams.get("album");return album?"gallery:"+album:"archive:"+u.pathname.replace(/^\/en(?=\/archive\/)/,"");};
  const make=(tag,cls,text)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(text)n.textContent=text;return n;};
  /* English titles, summaries, topics and links come from the English archive list. */
  const englishPosts=()=>fetch("/en/archive/",{cache:"no-cache"}).then(r=>{if(!r.ok)throw Error("english archive");return r.text();}).then(html=>new Map([...new DOMParser().parseFromString(html,"text/html").querySelectorAll('a.post-item[href^="/en/archive/"]')].map(p=>["archive:"+p.getAttribute("href").slice(3),{url:p.getAttribute("href"),title:p.querySelector(".post-title")?.textContent||"",description:p.querySelector(".post-memo")?.textContent||"",topics:(p.dataset.topics||"").split("|").filter(Boolean)}])));
  Promise.all([get("/api/gallery/projects"),get("/api/gallery/albums").catch(()=>[]),en?{}:get("/TIL/blog-index.json").catch(()=>({})),en?englishPosts().catch(()=>new Map()):new Map()]).then(([data,albums,archiveIndex,translated])=>{
   if(!Array.isArray(data))return;
   const list=data.filter(x=>x&&typeof x.id==="string"&&(x.type==="archive"||x.type==="gallery")&&loc(x.title)&&local(x.url)).map(x=>({...x,addedAt:Date.parse(x.addedAt)||0}));
   const posts=list.filter(x=>x.type==="archive").length,nf=new Intl.NumberFormat(en?"en-US":"ko-KR");
   const count=section.querySelector("#home-project-count"),mix=section.querySelector("#home-project-mix");
   if(count)count.textContent=nf.format(list.length);
   if(mix)mix.textContent=en?"DOCS "+nf.format(posts)+" · ALBUMS "+nf.format(list.length-posts):"문서 "+nf.format(posts)+" · 앨범 "+nf.format(list.length-posts);
   if(!list.length)return;
   const albumById=new Map((Array.isArray(albums)?albums:[]).map(album=>["gallery:"+album?.id,album]));
   const covers=window.SSSProjectCovers?.assign(list);
   const known=new Map(originals().map(c=>[idOf(c),c]));
   /* The English home shows only posts that have an English edition. */
   const shown=list.filter(x=>!en||x.type!=="archive"||known.has(x.id)||translated.has(x.id));
   if(!shown.length)return;
   const cards=shown.sort((x,y)=>y.addedAt-x.addedAt).slice(0,5).map((item,i)=>{
    const post=item.type==="archive",album=post?null:albumById.get(item.id),media=Array.isArray(album?.media)?album.media:[];
    const photos=media.filter(m=>m?.type==="photo").length,videos=media.filter(m=>m?.type==="video"||m?.type==="youtube").length;
    const label=String(i+1).padStart(2,"0")+" / "+(post?"ARCHIVE POST":photos&&videos?"PHOTO + VIDEO":videos?"VIDEO ALBUM":photos?"PHOTO ALBUM":"GALLERY ALBUM");
    let card=known.get(item.id),image;
    if(card){image=card.querySelector("img");const meta=card.querySelector(".sss-design-category");if(meta)meta.textContent=label;if(!post&&image){const liveCover=local(album?.cover);if(liveCover){image.removeAttribute("srcset");image.src=liveCover.href;}}}
    else{
     const english=translated.get(item.id),url=local(english?.url||item.url),title=english?.title||loc(item.title);
     card=make("a","project-card");
     card.href=post?url.pathname:(en?"/en/gallery/":"/gallery/")+"?album="+encodeURIComponent(item.id.slice(8));
     card.setAttribute("aria-label",(post?(en?"Read post: ":"게시글 읽기: "):(en?"View album: ":"앨범 전체보기: "))+title);
     const visual=make("div","project-card-visual project-card-visual-image");image=make("img");image.alt="";image.width=720;image.height=405;image.loading="lazy";image.decoding="async";image.draggable=false;visual.append(image);
     const content=make("div","project-card-content"),meta=make("div","project-card-meta"),tags=make("div","project-tech-tags");
     meta.append(make("span","",label),make("span","project-status",String(item.date||"").replaceAll("-",".")));
     const names=post?english?english.topics.slice(0,3):((archiveIndex.posts||[]).find(p=>"archive:/archive/"+p.seo_slug+"/"===item.id)?.tags||[]).map(t=>t.name).slice(0,3)
      :[photos&&(en?photos+(photos>1?" PHOTOS":" PHOTO"):"사진 "+photos+"장"),videos&&(en?videos+(videos>1?" VIDEOS":" VIDEO"):"영상 "+videos+"개")].filter(Boolean);
     (names.length?names:[post?(en?"ARCHIVE":"아카이브"):(en?"GALLERY":"갤러리")]).forEach(name=>tags.append(make("span","",name)));
     content.append(meta,make("h3","",title),make("p","",english?.description||loc(item.description)||title),tags);card.append(visual,content);
     if(!post){const imageValue=album?.cover||item.image,src=local(imageValue);if(src)image.src=src.href;else if(/^https:\/\/i\.ytimg\.com\//.test(imageValue||""))image.src=imageValue;else image.remove();}
    }
    card.dataset.kind=post?"archive":photos&&videos?"mixed":videos?"video":"photo";
    if(post&&image&&covers)window.SSSProjectCovers.apply(image,covers.get(item.id));
    return card;
   });
   const show=()=>{
    if(gesture||target||settling){setTimeout(show,250);return;}
    grid.replaceChildren(...cards);build();
   };
   show();
  }).catch(()=>{});
 };
 const build=()=>{
 if(building)return;
 const previousHref=(archive||gallery||project)?a[index]?.getAttribute("href"):null;
 building=true;stopMotion();clearLoopReset();clearTimeout(timer);settling=false;grid.querySelectorAll("[data-loop-copy]").forEach(c=>c.remove());a=originals();items=[];focusAt=-1;
 index=previousHref?Math.max(0,a.findIndex(c=>c.getAttribute("href")===previousHref)):0;
 dots.replaceChildren();footer.hidden=!gallery&&!a.length;if(gallery)footer.classList.toggle("sss-gallery-no-media",!a.length);
 if(!a.length){building=false;restart();return;}
 const decorateCard=c=>{
 if(c.classList.contains("sss-design-card"))return;
 c.classList.add("sss-design-card");
 const make=(tag,cls)=>{const n=document.createElement(tag);n.className=cls;return n;};
 const head=make("div","sss-design-meta"),body=make("div","sss-design-body"),tags=make("div","sss-design-tags");
 let visual,title,desc,meta,status,oldTags;
 if(archive){
 const english=c.classList.contains("en-article-card");
 meta=c.querySelector(english?".en-card-meta":".post-category");status=english?null:c.querySelector(".post-date");
 title=c.querySelector(english?"h3":".post-title");desc=c.querySelector(english?"p":".post-memo");oldTags=c.querySelector(".post-tags");
 const source=c.querySelector("img");visual=make("div","sss-design-visual sss-design-document");
 if(source){visual.classList.remove("sss-design-document");visual.append(source);}
 else{
 const cover=document.createElement("img");
 cover.className="sss-report-cover";cover.alt="";cover.width=1280;cover.height=720;
 cover.loading="lazy";cover.decoding="async";
 visual.append(cover);visual.setAttribute("aria-hidden","true");
 }
 if(english&&!oldTags){const raw=meta?.textContent||"";raw.split("·")[0].split("/").map(v=>v.trim()).filter(Boolean).forEach(v=>{const chip=make("span","sss-design-chip");chip.textContent=v;tags.append(chip);});}
 if(english&&meta){const raw=meta.textContent;const parts=raw.split("·");if(parts.length>1){status=make("span","sss-design-status");status.textContent=parts.pop().trim();meta.textContent=parts.join("·").trim();}}
 }else if(project){
 visual=c.querySelector(".project-card-visual");meta=c.querySelector(".project-card-meta > span:first-child");status=c.querySelector(".project-status");title=c.querySelector("h3");desc=c.querySelector(".project-card-content p");oldTags=c.querySelector(".project-tech-tags");
 }else{
 visual=c.querySelector(".domain-art");meta=c.querySelector(".mono-label")||c.querySelector(":scope > span");title=c.querySelector("h3");desc=c.querySelector("p");oldTags=c.querySelector(".en-domain-tags,.focus-card-foot");
 }
 if(!visual||!title||!desc){c.classList.remove("sss-design-card");return;}
 const arrow=make("span","sss-design-arrow");arrow.textContent=archive||project?"↗":"";arrow.setAttribute("aria-hidden","true");
 if(meta){meta.classList.add("sss-design-category");head.append(meta);}
 if(status){status.classList.add("sss-design-status");head.append(status);}
 if(archive||project)head.append(arrow);
 visual.classList.add("sss-design-visual");title.classList.add("sss-design-title");desc.classList.add("sss-design-description");
 if(oldTags){const chips=oldTags.querySelectorAll("span");if(chips.length){chips.forEach(chip=>{chip.classList.add("sss-design-chip");tags.append(chip);});}else oldTags.textContent.split("·").map(v=>v.trim()).filter(Boolean).forEach(v=>{const chip=make("span","sss-design-chip");chip.textContent=v;tags.append(chip);});}
 if(archive){for(const node of [meta,status,title,desc,...tags.children]){if(!node)continue;for(const cls of Array.from(node.classList)){if(!cls.startsWith("sss-design-"))node.classList.remove(cls);}}}body.append(title,desc,tags);c.replaceChildren(head,visual,body);
 };
 a.forEach((c,i)=>{
 decorateCard(c);
 const cover=archive?c.querySelector(".sss-design-document .sss-report-cover"):null;
 if(cover){
 const src="/images/optimized/archive-covers/"+archiveCoverNames[i]+".webp?v=20261209-archive-covers-v2";
 const base="/images/optimized/archive-covers/"+archiveCoverNames[i];
 const version="?v=20261214-responsive-v31";
 const sizes="auto, (max-width: 600px) 85vw, 480px";
 const srcset=[480,640,960].map(w=>base+"-"+w+".webp"+version+" "+w+"w").concat(src+" 1280w").join(", ");
 if(cover.getAttribute("sizes")!==sizes)cover.sizes=sizes;
 if(cover.getAttribute("srcset")!==srcset)cover.srcset=srcset;
 if(cover.getAttribute("src")!==src)cover.src=src;
 }
 c.dataset.loopIndex=i;const dot=document.createElement("button");dot.type="button";dot.setAttribute("aria-controls",grid.id);dot.onclick=()=>{if(i===index&&!target&&!motion.matches&&a.length>1){paused=!paused;syncPause();restart();}else{select(i);}};dots.append(dot);});
 if(a.length>1){const copy=c=>{const n=c.cloneNode(true);if(archive)n.querySelectorAll("img.sss-report-cover").forEach(im=>{im.loading="lazy";});n.dataset.loopCopy="";n.removeAttribute("id");n.querySelectorAll("[id]").forEach(x=>x.removeAttribute("id"));n.setAttribute("aria-hidden","true");if(n.matches("a,button,[tabindex]"))n.tabIndex=-1;n.querySelectorAll("a,button,[tabindex]").forEach(x=>x.tabIndex=-1);return n;};const parent=a[0].parentNode;parent.prepend(...a.map(copy));parent.append(...a.map(copy));}
 items=Array.from(grid.querySelectorAll("[data-loop-index]"));
 prev.disabled=next.disabled=a.length<2;syncPause();normalize(a[index],true);building=false;resetGauge();
 };
 prev.onclick=()=>{manual();go(-1);};next.onclick=()=>{manual();go(1);};
 grid.addEventListener("scroll",settle,{passive:true});
 let observer;if(archive||gallery){observer=new MutationObserver(()=>{
  const current=originals();
  if(current.length===a.length&&current.every((card,i)=>card===a[i]))return;
  observer.disconnect();build();observer.observe(grid,{childList:true,subtree:true});
 });}
 build();if(observer)observer.observe(grid,{childList:true,subtree:true});
 let width=grid.clientWidth;new ResizeObserver(()=>{if(grid.clientWidth!==width){width=grid.clientWidth;stopMotion();clearTimeout(timer);settling=false;normalize(a[index],true);restart();}}).observe(grid);
 if(a.length>1)grid.dispatchEvent(new Event("sss:carousel-ready"));
 if(gallery)loadGalleryPhotos();
 if(project)loadProjects();
 });
 };
 if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",init,{once:true});else init();
})();


/* Shared desktop section headers and scroll-aware navigation. */
(()=>{
 if(document.body.classList.contains("archive-page"))return;

 const init=()=>{
 const domains=document.querySelector("#domains"),projects=document.querySelector("#projects"),archive=document.querySelector("#blog,#library");
 if(!domains||!projects||!archive)return;
 const desktop=matchMedia("(min-width:681px)");
 const style=document.createElement("style");style.textContent=`
 @media(min-width:681px){
 .site-header .primary-nav.sss-unified-nav > a.sss-section-current{background:rgba(180,220,150,.09)!important;color:var(--green-bright,#a4e44c)!important;border-radius:6px}
 .sss-section-heading{display:flex;justify-content:space-between;align-items:flex-end;gap:24px}
 .sss-section-heading > div:first-child{min-width:0}
 #domains .sss-section-heading h2{margin-top:17px}
 #domains .sss-section-heading .en-section-intro{max-width:740px}
 .sss-section-heading .post-counter{display:flex;align-items:center;gap:14px;flex:0 0 auto;padding-bottom:5px}
 .sss-section-heading .post-counter strong{color:var(--green-bright);font-size:clamp(64px,6.2vw,78px);font-weight:600;line-height:.9;letter-spacing:-.075em}
 .sss-section-heading .post-counter span{font-family:var(--mono);color:var(--muted-2);font-size:9px;line-height:1.65;letter-spacing:.10em}
 .sss-section-toolbar{display:flex;align-items:center;justify-content:space-between;gap:12px;margin-top:24px;padding:12px 0;border-top:1px solid var(--line-strong);color:var(--muted-2);font:9px/1.5 var(--mono);letter-spacing:.08em}
 .sss-section-toolbar > :first-child{display:flex;align-items:center;gap:8px}
 .sss-section-toolbar .status-light{display:inline-block;width:6px;height:6px;border-radius:50%;background:var(--green-bright)}
 #domains .sss-section-toolbar + .sss-native-loop,#projects .sss-section-toolbar + .sss-native-loop{margin-top:0!important}
 #blog.blog-section .blog-toolbar{border-bottom:0!important}
 #projects .project-heading-note{display:none}
 }
 @media(max-width:680px){#domains .sss-section-heading,#domains .sss-section-heading > div:first-child{display:contents}.sss-section-heading .post-counter,.sss-section-toolbar{display:none}}
 `;document.head.append(style);
 for(const [section,selector,label,sub,note] of [[domains,".focus-grid,.en-domain-grid","RESEARCH","DOMAINS","TECHNICAL RESEARCH AREAS"],[projects,".project-grid","FEATURED","PROJECTS","RESEARCH → IMPLEMENTATION → VALIDATION"]]){
 const grid=section.querySelector(selector);if(!grid)continue;
 let head=section.querySelector(".project-heading");
 if(!head){head=document.createElement("div");const copy=document.createElement("div");head.append(copy);const nodes=Array.from(section.children).filter(n=>n!==grid&&n.matches(".section-kicker,h2,.focus-section-intro,.en-section-intro"));if(!nodes.length)continue;nodes[0].before(head);copy.append(...nodes);}
 head.classList.add("sss-section-heading");
 if(!head.querySelector(".post-counter")){const counter=document.createElement("div");counter.className="post-counter";const number=document.createElement("strong"),caption=document.createElement("span");caption.append(label,document.createElement("br"),sub);counter.append(number,caption);head.append(counter);
 const update=()=>{const total=grid.querySelectorAll(":scope > article:not([data-loop-copy])").length;number.textContent=String(total);};update();new MutationObserver(update).observe(grid,{childList:true});}
 const toolbar=document.createElement("div");toolbar.className="sss-section-toolbar";const left=document.createElement("span"),light=document.createElement("i"),right=document.createElement("span");light.className="status-light";left.append(light,section===domains?"TECHNICAL DOMAINS":"FEATURED TECHNICAL WORK");right.textContent=note;toolbar.append(left,right);grid.before(toolbar);
 }
 const links=Array.from(document.querySelectorAll(".primary-nav > a")).map(link=>{const url=new URL(link.href,location.href);return {link,section:url.origin===location.origin&&url.pathname===location.pathname&&url.hash?document.getElementById(decodeURIComponent(url.hash.slice(1))):null};}).filter(x=>x.section);
 const header=document.querySelector(".site-header");let queued=false;
 const sync=()=>{queued=false;if(!desktop.matches){links.forEach(({link})=>{link.classList.remove("sss-section-current");if(link.getAttribute("aria-current")==="location")link.removeAttribute("aria-current");});return;}
 const threshold=(header?.getBoundingClientRect().bottom||0)+Math.min(120,innerHeight*.15);
 // Snapshot each section once before any navigation DOM writes.
 const sorted=links.map(item=>({item,top:item.section.getBoundingClientRect().top})).sort((a,b)=>a.top-b.top);
 let current=sorted[0]?.item;for(const entry of sorted){if(entry.top<=threshold)current=entry.item;}
 if(innerHeight+scrollY>=document.documentElement.scrollHeight-4)current=sorted[sorted.length-1]?.item;
 for(const item of links){
  const selected=item===current,link=item.link;
  if(link.classList.contains("sss-section-current")!==selected)link.classList.toggle("sss-section-current",selected);
  if(link.classList.contains("active")!==selected)link.classList.toggle("active",selected);
  const aria=link.getAttribute("aria-current");
  if(selected&&aria!=="location")link.setAttribute("aria-current","location");
  else if(!selected&&aria==="location")link.removeAttribute("aria-current");
 }
 };
 const schedule=()=>{if(!queued){queued=true;requestAnimationFrame(sync);}};window.addEventListener("scroll",schedule,{passive:true});window.addEventListener("resize",schedule);window.addEventListener("hashchange",schedule);window.addEventListener("pageshow",schedule);desktop.addEventListener("change",schedule);schedule();
 };
 if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",init,{once:true});else init();
})();

/* Mobile-only homepage footer and compact archive statistics. */
(()=>{
 if(document.body.classList.contains("archive-page"))return;

 const style=document.createElement("style");
 style.textContent=`
 @media(max-width:680px){
 #projects:has(.sss-unified-footer) .project-section-footer,#blog:has(.sss-unified-footer) .blog-footnote{display:none!important}
 #projects .sss-unified-footer,#blog .sss-unified-footer,#library .sss-unified-footer{display:flex!important;flex-direction:column;align-items:center!important;justify-content:center;gap:10px;margin:18px 0 8px}
 .sss-unified-footer > .sss-footer-detail{display:flex!important;flex-direction:column;align-items:center!important;width:100%;gap:10px}
 .sss-unified-footer .archive-cta{align-self:center!important;margin:8px auto 0!important;width:auto!important;min-width:0!important;max-width:100%;justify-content:center!important}
 .sss-unified-footer .sss-footer-note{display:block!important;text-align:center!important;font-size:11px;line-height:1.65;color:var(--muted-2);max-width:320px;margin:0;word-break:keep-all}
 #blog.blog-section > .section-heading,#library.en-library-preview .sss-en-archive-heading,#gallery.sss-home-gallery > .section-heading,#projects.project-section > .project-heading{display:flex!important;flex-direction:column;align-items:flex-start!important;gap:12px;padding-top:0!important}
 #blog.blog-section .section-heading > div:first-child,#gallery.sss-home-gallery .section-heading > div:first-child{width:100%}
 #blog.blog-section .section-description,#gallery.sss-home-gallery .section-description{max-width:100%;word-break:keep-all}
 #blog.blog-section .post-counter,#library.en-library-preview .sss-en-archive-heading .post-counter,#gallery.sss-home-gallery .post-counter,#projects.project-section .post-counter{display:inline-flex!important;align-items:center!important;align-self:flex-start!important;gap:8px!important;margin:0!important;padding:6px 10px!important;border:1px solid var(--line);border-radius:6px;background:rgba(118,185,0,.04);width:auto!important}
 #blog.blog-section .post-counter strong,#library.en-library-preview .post-counter strong,#gallery.sss-home-gallery .post-counter strong,#projects.project-section .post-counter strong{font-size:22px!important;line-height:1!important;letter-spacing:-.03em!important}
 #blog.blog-section .post-counter span,#library.en-library-preview .post-counter span,#gallery.sss-home-gallery .post-counter span,#projects.project-section .post-counter span{font-size:9px!important;line-height:1.4!important;letter-spacing:.04em}
 #blog.blog-section .post-counter br,#library.en-library-preview .post-counter br,#gallery.sss-home-gallery .post-counter br,#projects.project-section .post-counter br{display:none}
 #blog.blog-section .post-counter br::after,#library.en-library-preview .post-counter br::after,#gallery.sss-home-gallery .post-counter br::after,#projects.project-section .post-counter br::after{content:" "}
 #blog.blog-section .blog-toolbar,#library.en-library-preview .blog-toolbar{margin-top:16px!important;padding:10px 0!important}
 body:not(.archive-page) #blog.blog-section .blog-discovery{display:none!important}
 #blog.blog-section .section-heading{margin-bottom:0!important}
 }
 `;document.head.append(style);
 const init=()=>{document.querySelectorAll("#blog.blog-section .post-counter span,#library.en-library-preview .post-counter span,#gallery.sss-home-gallery .post-counter span,#projects.project-section .post-counter span").forEach(el=>{for(const br of el.querySelectorAll("br"))br.before(document.createTextNode(" "));});};
 if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",init,{once:true});else init();
})();

/* Mobile archive card metadata layout. */
(()=>{
 if(document.body.classList.contains("archive-page"))return;

 const style=document.createElement("style");style.textContent=`
 @media(max-width:680px){
 :is(#blog,#library) .sss-native-loop :is(a.post-item,a.en-article-card){position:relative!important;justify-content:flex-start!important;padding-top:20px!important}
 :is(#blog,#library) .sss-native-loop :is(.post-arrow,.en-card-link){position:absolute!important;top:16px!important;right:16px!important;left:auto!important;bottom:auto!important;margin:0!important;transform:none!important;color:#a4e44c!important;line-height:1!important}
 #library .sss-native-loop .en-card-link{font-size:0!important}
 #library .sss-native-loop .en-card-link::after{content:"↗";font-size:20px}
 :is(#blog,#library) .sss-native-loop :is(.post-number,.post-date,.en-card-meta){padding-right:26px;max-width:100%;box-sizing:border-box}
 :is(#blog,#library) .sss-native-loop .post-tags{display:flex!important;flex-wrap:wrap!important;align-items:center;gap:6px!important;order:99;margin-top:auto!important;padding-top:8px!important;width:100%}
 :is(#blog,#library) .sss-native-loop .post-tag-chip{font-size:11px;line-height:1.4;padding:4px 8px;border-radius:4px}
 #library .sss-native-loop .sss-en-mobile-tags .post-tag-chip{background:#263a24;color:#c0d9ad}
 }
 @media(min-width:681px){.sss-en-mobile-tags{display:none!important}}
 `;document.head.append(style);
 const init=()=>{const section=document.querySelector("#library");if(!section)return;const add=()=>{section.querySelectorAll("a.en-article-card").forEach(card=>{if(card.classList.contains("sss-design-card")||card.querySelector(".post-tags"))return;const meta=card.querySelector(".en-card-meta")?.textContent||"";const tags=meta.split("·")[0].split("/").map(x=>x.trim()).filter(Boolean);if(!tags.length)return;const row=document.createElement("span");row.className="post-tags sss-en-mobile-tags";for(const tag of tags){const chip=document.createElement("span");chip.className="post-tag-chip";chip.textContent=tag;row.append(chip);}card.append(row);});};add();new MutationObserver(add).observe(section,{childList:true,subtree:true});};
 if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",init,{once:true});else init();
})();

/* Account-specific navigation stays inside the signed-in workspace. */
(()=>{
 if(!document.body.matches(".member-account-page"))return;
 const panel=document.getElementById("memberPanel");if(!panel)return;
 const en=new URLSearchParams(location.search).get("lang")==="en";
 const local=document.createElement("nav");local.className="sss-workspace-nav";local.setAttribute("aria-label",en?"Account sections":"내 계정 메뉴");
 for(const [href,ko,english] of [["#memberDashboard","대시보드","Dashboard"],["#memberPosts","내 게시글","My posts"],["#memberComments","내 댓글","My comments"],["#memberNotifications","알림","Notifications"],["#memberBookmarks","북마크","Bookmarks"],["#profileForm","프로필","Profile"],["#signoutButton","계정 설정","Settings"]]){
  if(!document.querySelector(href))continue;const a=document.createElement("a");a.href=href;a.textContent=en?english:ko;local.append(a);
 }
 panel.prepend(local);
 const style=document.createElement("style");style.textContent=".sss-workspace-nav{display:flex;flex-wrap:wrap;gap:8px;margin:0 0 20px;padding:0 0 14px;border-bottom:1px solid #354438}.sss-workspace-nav a{padding:8px 12px;border:1px solid #354438;border-radius:7px;color:inherit;text-decoration:none;font-size:13px}.sss-workspace-nav a:hover,.sss-workspace-nav a:focus-visible{color:#a4e44c;border-color:#66854a}";document.head.append(style);
})();

/* Archive navigation and shared homepage CTA appearance, without changing archive content. */
(()=>{
 if(!document.body.classList.contains("archive-page"))return;
 const style=document.createElement("style");style.textContent=`
  body.archive-page .archive-actions .archive-cta{width:auto;min-width:220px;max-width:100%;min-height:44px;box-sizing:border-box;margin-top:12px;padding:10px 18px!important;display:inline-flex;align-items:center;justify-content:center;gap:16px;border:1px solid #354438!important;border-radius:8px;background:#141c16!important;box-shadow:none!important;color:#c3d3bd!important;text-decoration:none;transition:background .2s,border-color .2s}
  body.archive-page .archive-actions .archive-cta:hover{background:#1c291d!important;border-color:#66854a!important}
 body.archive-page .archive-actions .archive-cta::before,body.archive-page .archive-actions .archive-cta::after{display:none!important}
 body.archive-page .archive-actions .archive-cta .archive-cta-label{font-size:13px!important;letter-spacing:.04em;color:inherit!important}
 body.archive-page .archive-actions .archive-cta .archive-cta-arrow{width:auto!important;height:auto!important;min-width:0!important;border:0!important;background:none!important;box-shadow:none!important;font-size:17px!important;color:#9bbd78!important}
 body.archive-page .archive-actions .archive-cta{margin:8px auto 0!important;width:auto!important;min-width:0!important;max-width:100%;justify-content:center!important}
 body.archive-page .primary-nav a.active .nav-dot{display:inline-block!important;flex:0 0 5px;width:5px;height:5px;margin:0 0 0 6px;border-radius:50%;background:var(--green,#76b900);box-shadow:0 0 9px var(--green,#76b900);vertical-align:middle}
 `;document.head.append(style);
 const sync=()=>{const a=document.querySelector('.primary-nav a[href="/#archive"],.primary-nav a[href="/en/#archive"]');if(!a)return;a.classList.add("active");a.setAttribute("aria-current","page");if(!a.querySelector(".nav-dot")){const dot=document.createElement("span");dot.className="nav-dot";dot.setAttribute("aria-hidden","true");a.append(dot);}};
 sync();document.addEventListener("DOMContentLoaded",sync,{once:true});window.addEventListener("pageshow",sync);
})();

/* Current community navigation indicator, shared by both languages. */
(()=>{
 if(!document.body.classList.contains("member-community-page"))return;
 const style=document.createElement("style");style.textContent=`
 body.member-community-page .site-header .primary-nav > a[data-community-link].active{color:var(--green-bright,#a4e44c)!important}
 body.member-community-page .primary-nav a[data-community-link].active .nav-dot{display:inline-block!important;flex:0 0 5px;width:5px;height:5px;margin:0 0 0 6px;border-radius:50%;background:var(--green,#76b900);box-shadow:0 0 9px var(--green,#76b900);vertical-align:middle}
 `;document.head.append(style);
 const sync=()=>{const a=document.querySelector(".primary-nav a[data-community-link]");if(!a)return;a.classList.add("active");a.setAttribute("aria-current","page");if(!a.querySelector(".nav-dot")){const dot=document.createElement("span");dot.className="nav-dot";dot.setAttribute("aria-hidden","true");a.append(dot);}};
 sync();document.addEventListener("DOMContentLoaded",sync,{once:true});window.addEventListener("pageshow",sync);
 const nav=document.querySelector(".primary-nav");if(nav)new MutationObserver(sync).observe(nav,{childList:true,subtree:true});
})();


/* Shared mobile current-location indicator. */
(()=>{
 const init=()=>{
  const nav=document.querySelector(".site-header .primary-nav");if(!nav)return;
  const mobile=matchMedia("(max-width:680px)");
  const style=document.createElement("style");
  style.textContent=`
 html[lang] body .site-header .primary-nav > a.sss-mobile-current:not(.language-switch){position:relative!important;color:#96e400!important;background:#26341c!important;box-shadow:inset 0 0 0 1px #607e34!important;border-radius:8px!important}
 /* The light sits beside the label with no net width, so the label stays centred and never moves. */
 html[lang] body .site-header .primary-nav > a.sss-mobile-current:not(.language-switch){gap:0!important}
 html[lang] body .site-header .primary-nav > a.sss-mobile-current:not(.language-switch) > .sss-current-led{--led:6px;--led-gap:10px;display:block!important;position:static!important;order:-1!important;flex:0 0 var(--led)!important;width:var(--led)!important;height:var(--led)!important;margin:0 var(--led-gap) 0 calc(-1*(var(--led) + var(--led-gap)))!important;border-radius:50%!important;background:#96e400!important;box-shadow:0 0 9px #96e400!important;transform:none!important;pointer-events:none}
 html[lang] body .site-header .primary-nav > a.sss-mobile-current:not(.language-switch) .nav-dot{display:none!important}
 html[lang] body .site-header .primary-nav > a.sss-mobile-current:not(.language-switch)::before{content:none!important}
 @media(min-width:681px){html[lang] body .site-header .primary-nav > a.sss-mobile-current:not(.language-switch)::after{display:none!important}}
 @media(max-width:680px){html[lang] body .site-header .primary-nav > a.sss-mobile-current:not(.language-switch){padding-inline:42px!important}}
 `;
  document.head.append(style);
  const dividerStyle=document.createElement("style");
  dividerStyle.textContent="@media(max-width:680px){html[lang] body .site-header .primary-nav > .sss-member-divider{display:block!important;flex:0 0 1px;width:calc(100vw - 40px);max-width:100%;height:1px;min-height:1px;align-self:center;margin:8px 0;background:#354438;border:0;pointer-events:none}html[lang] body .site-header .primary-nav > a[data-community-link]{margin-top:0!important;border-top:0!important;box-shadow:none}html[lang] body .site-header .primary-nav > a[data-community-link].sss-mobile-current{box-shadow:inset 0 0 0 1px #607e34!important}}";
  document.head.append(dividerStyle);
  let queued=false;
  const normalize=p=>p.replace(/index\.html$/,"").replace(/\/$/,"")||"/";
  const sync=()=>{
   queued=false;
   const communityLink=nav.querySelector(":scope > a[data-community-link]");
   let divider=nav.querySelector(":scope > .sss-member-divider");
   if(mobile.matches&&communityLink){
    if(!divider){divider=document.createElement("span");divider.className="sss-member-divider";divider.setAttribute("aria-hidden","true");}
    if(divider.nextElementSibling!==communityLink)communityLink.before(divider);
   }else if(divider)divider.remove();
   const links=Array.from(nav.querySelectorAll(":scope > a:not(.language-switch)"));
   const path=normalize(location.pathname),route=path.replace(/^\/en(?=\/|$)/,"")||"/";
   const url=a=>new URL(a.href,location.href);
   let current=null;
   {
    if(/^\/(account|login|register|signup)(\/|$)/.test(route))current=links.find(a=>a.hasAttribute("data-member-auth-link"));
    else if(/^\/community(\/|$)/.test(route))current=links.find(a=>a.hasAttribute("data-community-link"));
    else if(/^\/gallery(\/|$)/.test(route))current=links.find(a=>a.hasAttribute("data-gallery-link"));
    else if(/^\/about(\/|$)/.test(route))current=links.find(a=>url(a).hash==="#about");
    else if(/^\/projects(\/|$)/.test(route))current=links.find(a=>url(a).hash==="#projects");
    else if(/^\/(archive|posts|articles)(\/|$)/.test(route)||document.body.classList.contains("archive-page"))current=links.find(a=>url(a).hash==="#archive"||/^\/(en\/)?archive\/?$/.test(url(a).pathname));
    else if(route==="/"){
     const sections=links.map(a=>({a,u:url(a)})).filter(x=>x.u.origin===location.origin&&normalize(x.u.pathname)===path&&x.u.hash).map(x=>({a:x.a,el:document.getElementById(x.u.hash.slice(1))})).filter(x=>x.el).sort((a,b)=>a.el.getBoundingClientRect().top-b.el.getBoundingClientRect().top);
     current=sections[0]?.a||null;
     for(const x of sections)if(x.el.getBoundingClientRect().top<=Math.min(160,innerHeight*.25))current=x.a;
     if(innerHeight+scrollY>=document.documentElement.scrollHeight-4&&sections.length)current=sections[sections.length-1].a;
    }else current=links.find(a=>url(a).origin===location.origin&&normalize(url(a).pathname)===path&&!url(a).hash);
   }
   for(const a of links){
    const selected=a===current;
    a.classList.toggle("sss-mobile-current",selected);
    const led=a.querySelector(".sss-current-led");
    if(selected&&!led){const dot=document.createElement("span");dot.className="sss-current-led";dot.setAttribute("aria-hidden","true");a.append(dot);}
    else if(!selected&&led)led.remove();
   }
  };
  const schedule=()=>{if(!queued){queued=true;requestAnimationFrame(sync);}};
  window.addEventListener("scroll",schedule,{passive:true});window.addEventListener("hashchange",schedule);window.addEventListener("pageshow",schedule);window.addEventListener("resize",schedule);mobile.addEventListener("change",schedule);
  new MutationObserver(schedule).observe(nav,{childList:true,subtree:true});schedule();
 };
 if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",init,{once:true});else init();
})();

/* Sitewide navigation contract: same menu, member group and dimensions on every route. */
(()=>{
 const init=()=>{
 const nav=document.querySelector(".site-header .primary-nav");if(!nav)return;
 const en=document.documentElement.lang.startsWith("en");
 const header=document.querySelector(".site-header");
 const brand=header.querySelector(".brand-logo");
 if(brand){brand.srcset="/images/optimized/sss-robotics-logo-96.webp 96w, /images/optimized/sss-robotics-logo-192.webp 192w, /images/optimized/sss-robotics-logo.webp 320w";brand.sizes="(max-width:380px) 64px, (max-width:680px) 70px, (max-width:1200px) 86px, 90px";}
 const member=nav.querySelector("[data-member-auth-link]");
 const community=nav.querySelector("[data-community-link]");
 const pair=nav.querySelector(".sss-language-pair");
 const language=nav.querySelector(".language-switch");
 if(member&&community&&language){nav.insertBefore(community,language);nav.insertBefore(member,language);if(pair)nav.append(pair);}
 const left=document.createElement("span"),right=document.createElement("span");
 left.className="sss-header-separator sss-header-separator-start";right.className="sss-header-separator sss-header-separator-end";
 for(const el of [left,right])el.setAttribute("aria-hidden","true");
 if(community)community.before(left);if(language)language.before(right);
 const mobileLanguageLayout=matchMedia("(max-width:680px)");
 const placeLanguage=()=>{if(!pair)return;if(mobileLanguageLayout.matches){nav.prepend(pair,right);}else{if(language)language.before(right);nav.append(pair);}};
 placeLanguage();mobileLanguageLayout.addEventListener("change",placeLanguage);
 const style=document.createElement("style");style.id="sss-shared-header-style";style.textContent=`
 html.sss-shared-header .site-header .header-inner.shell{box-sizing:border-box;width:min(1160px,calc(100% - 64px));max-width:1160px;margin-inline:auto;align-items:center}
 html.sss-shared-header .site-header .header-brand{display:flex;align-items:center;flex:0 0 auto;gap:12px}
 html.sss-shared-header .site-header .header-brand .brand-name{font-size:24px;line-height:1.15;font-weight:780;white-space:nowrap}
 html.sss-shared-header .site-header .header-brand .brand-tagline{font-size:11px;line-height:1.4;white-space:nowrap;max-width:none}
 html.sss-shared-header .site-header .primary-nav.sss-unified-nav > a[data-community-link]::before,html.sss-shared-header .site-header .primary-nav.sss-unified-nav > .sss-language-pair::after{content:none!important}
 html.sss-shared-header .site-header .primary-nav.sss-unified-nav > .sss-member-divider{display:none!important}
 html.sss-shared-header .site-header .primary-nav.sss-unified-nav > .sss-header-separator{display:block;flex:0 0 1px;width:1px;height:24px;background:rgba(190,210,180,.25);margin:0 6px;pointer-events:none}
 html.sss-shared-header .site-header .primary-nav.sss-unified-nav > a[data-community-link]{margin:0!important;border:1px solid transparent!important}
 html.sss-shared-header .site-header .primary-nav.sss-unified-nav > a[data-member-auth-link]{margin:0!important;background:rgba(154,230,0,.08)!important;border:1px solid rgba(154,230,0,.28)!important;color:#d8f2b8!important}
 html.sss-shared-header .site-header .primary-nav.sss-unified-nav > .sss-language-pair{margin:0!important}
 html.sss-shared-header .site-header .primary-nav.sss-unified-nav > a:is(.sss-mobile-current,.sss-section-current,.active,.sss-account-current){color:#a4e44c!important;background:#26341c!important;border-color:#607e34!important;box-shadow:inset 0 0 0 1px #607e34!important}
 html.sss-shared-header .site-header .primary-nav.sss-unified-nav > a:is(.sss-mobile-current,.sss-section-current,.active) .sss-current-led{display:block!important}
 /* Same header font on every page. Pages also preload it in <head>, so the menu does not change width while loading. */
 @font-face{font-family:"SSS Header";src:url(/fonts/sss-header.woff2?v=1) format("woff2");font-weight:400 800;font-display:swap}
 .site-header .header-brand,.site-header .header-brand span,.site-header .primary-nav,.site-header .primary-nav a{font-family:"SSS Header","Pretendard Variable",Pretendard,-apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif!important}
 /* Content-sized navigation prevents longer English labels and active LEDs from overlapping. */
 @media(min-width:681px){
 html.sss-shared-header .site-header .header-inner.shell{display:grid;grid-template-columns:minmax(0,1fr) auto;justify-content:space-between;align-items:center;min-height:90px;padding:0;gap:16px}
 html.sss-shared-header .site-header .header-brand{width:330px;min-width:0;max-width:330px}
 html.sss-shared-header .site-header .header-brand .brand-logo{width:90px;height:90px;min-width:90px;min-height:90px;max-width:90px;max-height:90px;flex-basis:90px}
 html.sss-shared-header .site-header .primary-nav.sss-unified-nav{display:flex!important;flex-wrap:nowrap;justify-content:flex-end;align-items:center;column-gap:3px!important;row-gap:6px!important;width:max-content;min-width:0;max-width:100%;padding:0!important;margin:0}
 html.sss-shared-header .site-header .primary-nav.sss-unified-nav > a:not(.language-switch){position:relative;box-sizing:border-box;display:flex!important;align-items:center;justify-content:center;width:auto;flex:0 0 auto;min-width:max-content;max-width:none;min-height:36px;height:36px;padding:0 8px!important;margin:0!important;gap:5px!important;font-family:var(--sans,Arial,sans-serif);font-size:13px!important;font-weight:600;line-height:1.2;letter-spacing:0!important;border:1px solid transparent;border-radius:7px;white-space:nowrap}
 html.sss-shared-header .site-header .primary-nav.sss-unified-nav > a[data-community-link]:hover{color:#a4e44c!important;background:rgba(154,230,0,.08)!important}
 html.sss-shared-header .site-header .primary-nav.sss-unified-nav > a[data-member-auth-link]{width:auto;min-width:max-content}
 html.sss-shared-header .site-header .primary-nav.sss-unified-nav > .sss-header-separator{width:1px;height:24px;margin:0;justify-self:center;align-self:center}
 html.sss-shared-header .site-header .primary-nav.sss-unified-nav > .sss-language-pair{--ko:48px;--en:64px;box-sizing:border-box;width:auto;min-width:max-content;height:26px;justify-self:center;align-self:center;justify-content:center}
 html.sss-shared-header .site-header .primary-nav.sss-unified-nav > .sss-language-pair a{width:var(--ko);flex:0 0 var(--ko);min-height:20px}
 html.sss-shared-header .site-header .primary-nav.sss-unified-nav > .sss-language-pair a:last-child{width:var(--en);flex-basis:var(--en)}
 html.sss-shared-header .site-header .primary-nav.sss-unified-nav > .sss-language-pair::before{width:var(--ko);transform:none;transition:transform 220ms cubic-bezier(.22,.8,.24,1),width 220ms cubic-bezier(.22,.8,.24,1)}
 html[lang^="en"].sss-shared-header .site-header .primary-nav.sss-unified-nav > .sss-language-pair:not([data-slide="ko"])::before,html.sss-shared-header .site-header .primary-nav.sss-unified-nav > .sss-language-pair[data-slide="en"]::before{width:var(--en);transform:translateX(var(--ko))}
 @media(prefers-reduced-motion:reduce){html.sss-shared-header .site-header .primary-nav.sss-unified-nav > .sss-language-pair::before{transition:none}}
 /* --nav-pad: normal item padding, --nav-edge: equal space inside both ends of the current pill (light + label sit in the middle).
    The pill grows into the space between items, so labels never move from page to page. */
 html.sss-shared-header .site-header .primary-nav.sss-unified-nav{--nav-pad:4px;--nav-gap:14px;--nav-edge:8px;--nav-led-gap:5px;--nav-left:calc(var(--nav-edge) + 5px + var(--nav-led-gap));column-gap:var(--nav-gap)!important}
 html.sss-shared-header .site-header .primary-nav.sss-unified-nav > a:not(.language-switch){padding:0 var(--nav-pad)!important}
 html.sss-shared-header .site-header .primary-nav.sss-unified-nav > a[data-member-auth-link]{padding:0 8px!important;margin-left:4px!important}
 html[lang].sss-shared-header body .site-header .primary-nav.sss-unified-nav > a.sss-mobile-current:not(.language-switch){padding:0 var(--nav-edge) 0 var(--nav-left)!important;margin:0 calc(var(--nav-pad) - var(--nav-edge)) 0 calc(var(--nav-pad) - var(--nav-left))!important;z-index:1}
 html.sss-shared-header .site-header .primary-nav.sss-unified-nav > a[data-community-link]{margin-left:4px!important}
 html[lang].sss-shared-header body .site-header .primary-nav.sss-unified-nav > a.sss-mobile-current:not(.language-switch)[data-community-link]{margin-left:calc(4px + var(--nav-pad) - var(--nav-left))!important}
 html[lang].sss-shared-header body .site-header .primary-nav.sss-unified-nav > a.sss-mobile-current:not(.language-switch)[data-member-auth-link]{margin:0 calc(8px - var(--nav-edge)) 0 calc(12px - var(--nav-left))!important}
 html[lang].sss-shared-header body .site-header .primary-nav.sss-unified-nav > a.sss-mobile-current:not(.language-switch) > .sss-current-led{--led:5px;--led-gap:var(--nav-led-gap)}
 html[lang^="en"].sss-shared-header .site-header .primary-nav.sss-unified-nav > a:not(.language-switch){font-size:12.5px!important}
 html.sss-shared-header .site-header .primary-nav.sss-unified-nav > a .nav-dot{display:none!important}
 }
 @media(min-width:850px){html[lang^="ko"].sss-shared-header .site-header .primary-nav.sss-unified-nav{--nav-pad:8px;--nav-gap:18px;--nav-edge:12px;--nav-led-gap:7px}}
 @media(min-width:850px) and (max-width:999px){html[lang^="en"].sss-shared-header .site-header .primary-nav.sss-unified-nav{--nav-gap:9px;--nav-edge:6px;--nav-led-gap:3px}}
 /* Longer English labels: fold the tagline to two lines so the menu keeps its breathing room. */
 @media(min-width:1281px){
 html[lang^="en"].sss-shared-header .site-header .primary-nav.sss-unified-nav{--nav-gap:14px;--nav-edge:9px;--nav-led-gap:5px}
 html[lang^="en"].sss-shared-header .site-header .primary-nav.sss-unified-nav > .sss-header-separator-start{margin-left:-4px!important}
 html[lang^="en"].sss-shared-header .site-header .primary-nav.sss-unified-nav > .sss-header-separator-end{margin:0 -4px!important}
 html[lang^="en"].sss-shared-header .site-header .header-brand{width:250px;max-width:250px}
 html[lang^="en"].sss-shared-header .site-header .header-brand .brand-tagline{display:block;width:134px;white-space:normal;line-height:1.3}
 html[lang^="en"].sss-shared-header .site-header .header-brand .brand-name{font-size:22px!important}
 }
 @media(min-width:1000px) and (max-width:1280px){html[lang^="en"].sss-shared-header .site-header .primary-nav.sss-unified-nav{--nav-pad:8px;--nav-gap:18px;--nav-edge:12px;--nav-led-gap:7px}}
 @media(min-width:681px) and (max-width:1280px){
 html.sss-shared-header .site-header .header-inner.shell{display:grid;grid-template-columns:minmax(0,1fr);justify-items:center;gap:0;min-height:0;padding-bottom:10px}
 html.sss-shared-header .site-header .header-brand{justify-self:center}
 html.sss-shared-header .site-header .primary-nav.sss-unified-nav{justify-self:center;justify-content:center}
 }
 @media(min-width:681px) and (max-width:849px){
 html.sss-shared-header .site-header .primary-nav.sss-unified-nav{width:100%;flex-wrap:wrap!important;justify-content:center}
 }
 @media(max-width:680px){
 html.sss-shared-header .site-header .header-inner.shell{width:calc(100% - 40px)}
 html.sss-shared-header .site-header .header-brand{gap:8px;flex:0 1 auto;min-width:0}
 html.sss-shared-header .site-header .header-brand .brand-name{font-size:19px}
 html.sss-shared-header .site-header .header-brand .brand-tagline{font-size:10px;white-space:normal}
 html.sss-shared-header .site-header .primary-nav.sss-unified-nav > .sss-header-separator{height:1px;min-height:1px;flex:0 0 1px;width:100%;margin:8px 0;align-self:center}
 html.sss-shared-header .site-header .primary-nav.sss-unified-nav > a[data-community-link]{box-shadow:none;min-height:46px}
 html.sss-shared-header .site-header .primary-nav.sss-unified-nav > a[data-member-auth-link]{min-height:46px;border-radius:8px!important}
 html.sss-shared-header .site-header .primary-nav.sss-unified-nav > .sss-language-pair{margin:4px auto!important}
 }
 `;document.head.append(style);
 };
 if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",init,{once:true});else init();
})();
