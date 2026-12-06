let disposePhoneAuth;
export function mountPhoneAuth(config, isEnglish, linking=false) {
  const $ = id => document.getElementById(id);
  if (!config.phoneEnabled || !config.firebasePhoneApiKey || location.protocol !== "https:") return;
  if(linking && !config.phoneLinkEnabled)return;
  disposePhoneAuth?.();
  const form = $("phoneForm");
  const home = document.getElementById("phoneFormHome") || (() => { const marker=document.createElement("span"); marker.id="phoneFormHome"; marker.hidden=true; form.before(marker); return marker; })();
  home.after(form);
  const nameLabel=$("phoneName").closest("label") || $("phoneName");
  nameLabel.hidden=false; $("phoneRegister").hidden=false;
  form.hidden=true; $("phoneRegistration").hidden=true;
  const say = (ko,en) => $("phoneStatus").textContent = isEnglish ? en : ko;
  let auth, sdk, verifier, confirmation, token, busy=false, resendAt=0, timer;
  const refreshSend = () => {
    const seconds=Math.max(0,Math.ceil((resendAt-Date.now())/1000));
    $("phoneSend").disabled=busy||seconds>0||Boolean(token);
    $("phoneSend").textContent=seconds ? (isEnglish ? `Resend in ${seconds}s` : `${seconds}초 후 재발송`) : (isEnglish ? "Send verification code" : "인증번호 발송");
    if(seconds===0){clearInterval(timer);timer=undefined;}
  };
  const clear = async () => {
    confirmation=null; token=null;
    verifier?.clear(); verifier=null;
    $("phoneCode").value=""; $("phoneNumber").value=""; $("phoneName").value="";
    $("phoneConsent").checked=false; $("phoneCodeFields").hidden=true; $("phoneRegistration").hidden=true;
    $("phoneNumber").disabled=false; refreshSend(); $("phoneStatus").textContent="";
    if(auth) await sdk.signOut(auth).catch(()=>{});
  };
  let disposed=false;
  disposePhoneAuth=()=>{disposed=true;clearInterval(timer);verifier?.clear();if(auth) sdk.signOut(auth).catch(()=>{});home.after(form);form.hidden=true;nameLabel.hidden=false;$("phoneRegister").hidden=false;};
  const run = async fn => {
    if(busy||disposed)return; busy=true;refreshSend();
    try {await fn();} catch(e){
      if(e.code==="auth/too-many-requests" || e.code==="auth/quota-exceeded") say("인증 요청 한도에 도달했습니다. 잠시 후 다시 시도해 주세요.","Verification request limit reached. Try again later.");
      else if(e.code==="auth/invalid-verification-code") say("인증번호가 올바르지 않습니다.","Incorrect verification code.");
      else if(e.code==="auth/code-expired" || e.code==="auth/session-expired") say("인증번호가 만료되었습니다. 다시 발송해 주세요.","Code expired. Request a new code.");
      else if(e.code==="auth/network-request-failed" || e instanceof TypeError) say("네트워크 연결을 확인하고 다시 시도해 주세요.","Check your network connection and retry.");
      else say("인증 요청을 완료하지 못했습니다. 다시 시도해 주세요.","Verification could not be completed. Please retry.");
    }
    finally {busy=false;refreshSend();}
  };
  const exchange = async (register=false) => {
    const response=await fetch(linking?"/api/auth/sss-phone/link":"/api/auth/sss-phone/sign-in",{method:"POST",credentials:"same-origin",cache:"no-store",headers:{"Content-Type":"application/json"},body:JSON.stringify({idToken:token,register,consent:(linking||register) && $("phoneConsent").checked,name:register?$("phoneName").value.trim():undefined})});
    if(!response.ok){if(response.status===409){say(linking?"번호가 이미 연결되어 있거나 최근 로그인 확인이 필요합니다.":"기존 계정에서 로그아웃하거나 번호를 연결해 주세요.",linking?"The number may already be linked or a recent sign-in may be required.":"Sign out or link the number to your existing account.");return;}throw Error("exchange_failed");}
    const data=await response.json();
    if(linking && data.linked===true){await clear();location.reload();return;}
    if(data.status==="registration_required"){
      $("phoneRegistration").hidden=false; $("phoneCodeFields").hidden=true;
      say("가입을 완료하려면 이름과 약관 동의를 입력해 주세요.","Enter your name and accept the terms to complete registration.");
    }else if(data.status==="authenticated"){
      await clear(); location.reload();
    }else throw Error("unexpected_response");
  };
  const trigger=$(linking?"memberPhoneLink":"phoneButton");
  trigger.hidden=false;trigger.disabled=false;
  trigger.onclick=()=>{if(busy)return;
    if(linking){
      $("memberPhoneFormHost").append($("phoneForm"));
      $("phoneRegistration").hidden=false;
      nameLabel.hidden=true;
      $("phoneRegister").hidden=true;
    }
    $("phoneForm").hidden=false;$("magicForm").hidden=true;$("phoneNumber").focus();
  };
  $("phoneCancel").onclick=()=>run(async()=>{await clear();$("phoneForm").hidden=true;home.after(form);nameLabel.hidden=false;$("phoneRegister").hidden=false;});
  $("phoneSend").onclick=()=>run(async()=>{
    if(Date.now()<resendAt || token)return;
    if(linking&&!$("phoneConsent").checked){say("개인정보 처리 안내 및 동의를 확인해 주세요.","Please review and accept the privacy notice.");return;}
    const raw=$("phoneNumber").value.trim().replace(/[\s-]/g,"");
    const phone=raw.startsWith("010")?"+82"+raw.slice(1):raw;
    if(!/^\+8210\d{8}$/.test(phone)){say("한국 휴대폰 번호를 입력해 주세요.","Enter a Korean mobile number.");return;}
    $("phoneSend").disabled=true;
    try{
      if(!auth){
        const app=await import("https://www.gstatic.com/firebasejs/11.10.0/firebase-app.js");
        sdk=await import("https://www.gstatic.com/firebasejs/11.10.0/firebase-auth.js");
        auth=sdk.getAuth(app.getApps().find(a=>a.name==="sss-phone") || app.initializeApp({apiKey:config.firebasePhoneApiKey,authDomain:"sssrobotics-auth.firebaseapp.com",projectId:"sssrobotics-auth"},"sss-phone"));
        await sdk.setPersistence(auth,sdk.inMemoryPersistence);
      }
      verifier?.clear();verifier=new sdk.RecaptchaVerifier(auth,"phoneCaptcha",{size:"normal"});
      confirmation=null;
      resendAt=Date.now()+60000;clearInterval(timer);timer=setInterval(refreshSend,1000);refreshSend();
      confirmation=await sdk.signInWithPhoneNumber(auth,phone,verifier);
      $("phoneNumber").disabled=true;$("phoneCodeFields").hidden=false;$("phoneCode").focus();
      say("문자로 받은 6자리 인증번호를 입력해 주세요.","Enter the six-digit code sent by SMS.");
    }catch(e){verifier?.clear();verifier=null;refreshSend();throw e;}
  });
  $("phoneVerify").onclick=()=>run(async()=>{
    if(linking&&!$("phoneConsent").checked){say("동의를 확인해 주세요.","Please confirm your consent.");return;}
    if(token){await exchange();return;}
    if(!confirmation||!/^\d{6}$/.test($("phoneCode").value)){say("6자리 인증번호를 입력해 주세요.","Enter a six-digit code.");return;}
    const result=await confirmation.confirm($("phoneCode").value);
    $("phoneCode").value="";token=await result.user.getIdToken();await exchange();
  });
  $("phoneRegister").onclick=()=>run(async()=>{
    if(!token||!$("phoneConsent").checked||$("phoneName").value.trim().length<2){say("이름과 약관 동의를 확인해 주세요.","Check your name and agreement to the terms.");return;}
    await exchange(true);
  });
}
