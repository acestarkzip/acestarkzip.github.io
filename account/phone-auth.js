export function mountPhoneAuth(config, isEnglish) {
  const $ = id => document.getElementById(id);
  if (!config.phoneEnabled || !config.firebasePhoneApiKey || location.protocol !== "https:") return;
  const say = (ko,en) => $("phoneStatus").textContent = isEnglish ? en : ko;
  let auth, sdk, verifier, confirmation, token, busy=false;
  const clear = async () => {
    confirmation=null; token=null;
    verifier?.clear(); verifier=null;
    $("phoneCode").value=""; $("phoneNumber").value=""; $("phoneName").value="";
    $("phoneConsent").checked=false; $("phoneCodeFields").hidden=true; $("phoneRegistration").hidden=true;
    $("phoneNumber").disabled=false; $("phoneSend").disabled=false; $("phoneStatus").textContent="";
    if(auth) await sdk.signOut(auth).catch(()=>{});
  };
  const run = async fn => {
    if(busy)return; busy=true;
    try {await fn();} catch(e){say("인증 요청을 완료하지 못했습니다. 다시 시도해 주세요.","Verification could not be completed. Please retry.");}
    finally {busy=false;}
  };
  const exchange = async (register=false) => {
    const response=await fetch("/api/auth/sss-phone/sign-in",{method:"POST",credentials:"same-origin",cache:"no-store",headers:{"Content-Type":"application/json"},body:JSON.stringify({idToken:token,register,consent:register && $("phoneConsent").checked,name:register?$("phoneName").value.trim():undefined})});
    if(!response.ok)throw Error("exchange_failed");
    const data=await response.json();
    if(data.status==="registration_required"){
      $("phoneRegistration").hidden=false; $("phoneCodeFields").hidden=true;
      say("가입을 완료하려면 이름과 약관 동의를 입력해 주세요.","Enter your name and accept the terms to complete registration.");
    }else if(data.status==="authenticated"){
      await clear(); location.reload();
    }else throw Error("unexpected_response");
  };
  $("phoneButton").hidden=false; $("phoneButton").disabled=false;
  $("phoneButton").onclick=()=>{if(busy)return;$("phoneForm").hidden=false;$("magicForm").hidden=true;$("phoneNumber").focus();};
  $("phoneCancel").onclick=()=>run(async()=>{await clear();$("phoneForm").hidden=true;});
  $("phoneSend").onclick=()=>run(async()=>{
    const raw=$("phoneNumber").value.trim().replace(/[\s-]/g,"");
    const phone=raw.startsWith("010")?"+82"+raw.slice(1):raw;
    if(!/^\+8210\d{8}$/.test(phone)){say("한국 휴대폰 번호를 입력해 주세요.","Enter a Korean mobile number.");return;}
    $("phoneSend").disabled=true;
    try{
      if(!auth){
        const app=await import("https://www.gstatic.com/firebasejs/11.10.0/firebase-app.js");
        sdk=await import("https://www.gstatic.com/firebasejs/11.10.0/firebase-auth.js");
        auth=sdk.getAuth(app.initializeApp({apiKey:config.firebasePhoneApiKey,authDomain:"sssrobotics-auth.firebaseapp.com",projectId:"sssrobotics-auth"},"sss-phone"));
        await sdk.setPersistence(auth,sdk.inMemoryPersistence);
      }
      verifier?.clear();verifier=new sdk.RecaptchaVerifier(auth,"phoneCaptcha",{size:"normal"});
      confirmation=await sdk.signInWithPhoneNumber(auth,phone,verifier);
      $("phoneNumber").disabled=true;$("phoneCodeFields").hidden=false;$("phoneCode").focus();
      say("문자로 받은 6자리 인증번호를 입력해 주세요.","Enter the six-digit code sent by SMS.");
    }catch(e){verifier?.clear();verifier=null;$("phoneSend").disabled=false;throw e;}
  });
  $("phoneVerify").onclick=()=>run(async()=>{
    if(!confirmation||!/^\d{6}$/.test($("phoneCode").value)){say("6자리 인증번호를 입력해 주세요.","Enter a six-digit code.");return;}
    const result=await confirmation.confirm($("phoneCode").value);
    $("phoneCode").value="";token=await result.user.getIdToken();await exchange();
  });
  $("phoneRegister").onclick=()=>run(async()=>{
    if(!token||!$("phoneConsent").checked||$("phoneName").value.trim().length<2){say("이름과 약관 동의를 확인해 주세요.","Check your name and agreement to the terms.");return;}
    await exchange(true);
  });
}
