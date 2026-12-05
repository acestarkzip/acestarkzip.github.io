(() => {
  "use strict";
  const nav = document.querySelector(".primary-nav");


  const isEnglish = new URLSearchParams(location.search).get("lang") === "en" || (document.documentElement.lang || "ko").toLowerCase().startsWith("en");
  const languageSwitch = nav?.querySelector(".language-switch");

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

  fetch("/api/members/me", {
    method: "GET",
    credentials: "same-origin",
    cache: "no-store",
    headers: { "Accept": "application/json" }
  }).then((response) => response.ok ? response.json() : null)
    .then((data) => {
      if (data && data.authenticated) {
        if (accountLink) accountLink.textContent = isEnglish ? "MY ACCOUNT" : "내 계정";
      }
    })
    .catch(() => {
      // Public navigation remains usable before the member API is deployed.
    });

  let dialog, trigger, authenticated = false;
  const tr = (ko,en) => isEnglish ? en : ko;
  const api = async (path,body) => {
    const response = await fetch(path, {credentials:"same-origin",cache:"no-store", ...(body ? {method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(body)} : {})});
    if (!response.ok) throw new Error(tr("요청을 처리하지 못했습니다. 다시 시도해 주세요.","Unable to complete the request. Please try again."));
    return response.json();
  };
  api("/api/members/me").then(data=>{authenticated=!!data.authenticated;}).catch(()=>{});
  async function openModal() {
    if (dialog?.open) return;
    trigger = document.activeElement;
    if (!dialog) {
      const style = document.createElement("style");
      style.textContent = ".sss-auth-dialog{box-sizing:border-box;width:min(400px,calc(100% - 32px));max-height:calc(100dvh - 32px);overflow:auto;margin:auto;padding:26px;border:1px solid #333c35;border-radius:22px;background:#191d1a;color:#edf3ed;box-shadow:0 24px 100px #0008;font:14px/1.6 system-ui,sans-serif}.sss-auth-dialog::backdrop{background:#000b;backdrop-filter:blur(3px)}.sss-auth-dialog [hidden]{display:none!important}.sss-auth-dialog h2{font-size:23px;line-height:1.3;margin:14px 0 6px;color:inherit}.sss-auth-dialog p{margin:8px 0;color:#b3bdb5}.sss-auth-dialog button,.sss-auth-dialog input{box-sizing:border-box;font:inherit;border-radius:10px;min-height:46px}.sss-auth-dialog button{cursor:pointer}.sss-auth-dialog button:disabled{opacity:.5;cursor:default}.sss-auth-dialog .sss-close{float:right;background:transparent;border:0;color:#dce4dd;font-size:24px;min-width:44px}.sss-auth-dialog .sss-google{width:100%;background:#f5f5f5;color:#222;border:0;font-weight:600;margin:16px 0 8px}.sss-auth-dialog .sss-email{width:100%;background:#101511;color:white;border:1px solid #465149;padding:10px;margin:6px 0 10px}.sss-auth-dialog .sss-send{width:100%;background:#a3e635;color:#152006;border:0;font-weight:650}.sss-auth-dialog .sss-legal{border-top:1px solid #343c35;padding-top:16px;margin-top:20px;text-align:center;font-size:12px}.sss-auth-dialog a{color:#d8e3d9;text-decoration:underline;text-underline-offset:3px}.sss-auth-dialog .sss-legal a::after,.sss-auth-dialog .sss-legal a::before{content:none!important;display:none!important}.sss-auth-dialog .sss-legacy{display:block;text-align:center;font-size:12px;margin-top:14px}.sss-auth-dialog :focus-visible{outline:2px solid #a3e635;outline-offset:3px}";
      document.head.append(style);
      dialog=document.createElement("dialog");dialog.className="sss-auth-dialog";dialog.setAttribute("aria-labelledby","sss-auth-title");
      dialog.innerHTML='<button type="button" class="sss-close" aria-label="'+tr("닫기","Close")+'">×</button><h2 id="sss-auth-title">'+tr("S급로봇연구소 시작하기.","Get started with SSSRobotics.")+'</h2><p>'+tr("로그인하거나 새로운 계정을 만들어 보세요.","Sign in or create an account.")+'</p><button type="button" class="sss-google" disabled>G &nbsp; '+tr("Google 계정으로 계속하기","Continue with Google")+'</button><form class="sss-magic" hidden><label>'+tr("이메일","Email")+'<input class="sss-email" type="email" autocomplete="email" required maxlength="254" placeholder="name@example.com"></label><button class="sss-send" type="submit">'+tr("이메일로 계속하기","Continue with email")+'</button></form><p role="status" class="sss-status" aria-live="polite"></p><a class="sss-legacy" hidden href="/account/'+(isEnglish?'?lang=en':'')+'">'+tr("기존 비밀번호로 로그인","Use an existing password")+'</a><p class="sss-legal">'+(isEnglish?'By continuing, you agree to the SSSRobotics <a href="/en/terms/" target="_blank" rel="noopener">Terms of Use</a> and <a href="/en/privacy/" target="_blank" rel="noopener">Privacy Policy</a>.':'계속 진행하면 S급로봇연구소의 <a href="/terms/" target="_blank" rel="noopener">이용약관</a>과 <a href="/privacy/" target="_blank" rel="noopener">개인정보처리방침</a>에 동의하게 됩니다.')+'</p>';
      document.body.append(dialog);
      const q=s=>dialog.querySelector(s);
      const status=q(".sss-status");
      q(".sss-close").onclick=()=>dialog.close();
      dialog.addEventListener("click",e=>{if(e.target===dialog){const r=dialog.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)dialog.close();}});
      dialog.addEventListener("close",()=>{trigger?.focus();});
      const callback=()=>location.pathname+location.search+location.hash;
      q(".sss-google").onclick=async()=>{q(".sss-google").disabled=true;try{const data=await api("/api/auth/sign-in/social",{provider:"google",callbackURL:callback()});if(!data.url)throw new Error(tr("인증 주소를 확인할 수 없습니다.","Sign-in URL unavailable."));location.assign(data.url);}catch(e){status.textContent=e.message;q(".sss-google").disabled=false;}};
      q(".sss-magic").onsubmit=async e=>{e.preventDefault();const b=q(".sss-send");b.disabled=true;try{await api("/api/auth/sign-in/magic-link",{email:q(".sss-email").value.trim(),callbackURL:callback()});status.textContent=tr("이메일로 전송된 인증 링크를 확인해 주세요.","Check your inbox for a sign-in link.");}catch(e){status.textContent=e.message;}finally{b.disabled=false;}};
    }
    dialog.showModal();
    const q=s=>dialog.querySelector(s);
    q(".sss-status").textContent="";
    try{const config=await api("/api/members/config");q(".sss-google").disabled=!config.googleEnabled;q(".sss-google").hidden=!config.googleEnabled;q(".sss-magic").hidden=!config.magicLinkEnabled;q(".sss-legacy").hidden=!config.emailPasswordEnabled;if(!config.googleEnabled&&!config.magicLinkEnabled&&!config.emailPasswordEnabled)q(".sss-status").textContent=tr("인증 서비스 준비 중입니다.","Sign-in is not configured yet.");}catch(e){q(".sss-status").textContent=e.message;}
  }
  window.sssOpenMemberLogin=openModal;
  document.addEventListener("click",e=>{
    const a=e.target.closest?.("a[href]");
    if(!a||authenticated||e.button!==0||e.metaKey||e.ctrlKey||e.shiftKey||e.altKey||a.closest(".sss-auth-dialog")||location.pathname.startsWith("/account/"))return;
    const u=new URL(a.href,location.href);
    if(u.origin===location.origin && u.pathname==="/account/"){e.preventDefault();openModal();}
  });
})();
