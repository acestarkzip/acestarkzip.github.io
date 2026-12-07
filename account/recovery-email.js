// Opt-in recovery UI. Mount only after authenticated server capability check.
export function mountRecoveryEmail(host,isEnglish){
  if(!host||host.dataset.mounted)return;
  host.dataset.mounted="true";
  const tr=(ko,en)=>isEnglish?en:ko;
  const make=(tag,text)=>{const e=document.createElement(tag);if(text)e.textContent=text;return e;};
  const heading=make("h3",tr("복구 이메일","Recovery email"));
  const email=make("input");email.type="email";email.autocomplete="email";email.maxLength=254;email.placeholder=tr("이메일 주소","Email address");email.setAttribute("aria-label",email.placeholder);
  const token=make("input");token.type="text";token.autocomplete="off";token.maxLength=64;token.placeholder=tr("메일로 받은 인증 토큰","Verification token from email");token.setAttribute("aria-label",token.placeholder);
  const send=make("button",tr("인증 메일 발송","Send verification email"));
  const verify=make("button",tr("이메일 인증","Verify email"));
  const status=make("p");status.setAttribute("role","status");status.setAttribute("aria-live","polite");
  send.type=verify.type="button";token.hidden=verify.hidden=true;
  host.append(heading,email,send,token,verify,status);
  let busy=false;
  async function post(action,body){
    if(busy)return false;busy=true;send.disabled=verify.disabled=true;
    try{
      const r=await fetch("/api/auth/sss-phone/recovery/"+action,{method:"POST",credentials:"same-origin",cache:"no-store",headers:{"Content-Type":"application/json"},body:JSON.stringify(body)});
      if(!r.ok)throw Error("request_failed");
      const data=await r.json();return action==="request"?data.accepted===true:data.verified===true;
    }catch{status.textContent=tr("요청을 완료하지 못했습니다. 다시 로그인 후 시도해 주세요.","Request failed. Sign in again and retry.");return false;}
    finally{busy=false;send.disabled=verify.disabled=false;}
  }
  send.onclick=async()=>{if(!email.value||!email.checkValidity()){email.reportValidity();return;}if(await post("request",{email:email.value.trim()})){token.hidden=verify.hidden=false;status.textContent=tr("등록 가능한 주소라면 인증 메일이 발송됩니다.","If eligible, a verification email will be sent.");token.focus();}};
  verify.onclick=async()=>{if(!/^[a-f0-9]{64}$/.test(token.value.trim())){status.textContent=tr("인증 토큰을 확인해 주세요.","Check the verification token.");return;}if(await post("complete",{token:token.value.trim()})){token.value="";location.reload();}};
}
