(()=>{"use strict";const form=document.querySelector("[data-sss-contact-form]");if(!form)return;const en=document.documentElement.lang.startsWith("en")||location.pathname.startsWith("/en/");const t=(ko,eng)=>en?eng:ko;const msg=form.elements.message,counter=form.querySelector("[data-count]"),status=form.querySelector("[data-status]"),button=form.querySelector("button[type=submit]");const count=()=>{counter.textContent=msg.value.length.toLocaleString()+" / 2,000";};msg.addEventListener("input",count);count();
let mode="reply",busy=false,modeTouched=false;
const submitLabel=button.querySelector("[data-submit-label]");
function updateSubmitLabel(){if(submitLabel)submitLabel.textContent=mode==="feedback"?t("피드백 보내기","SEND FEEDBACK"):t("문의 보내기","SEND MESSAGE");}
const replyFields=form.querySelector("[data-reply-fields]"),feedbackFields=form.querySelector("[data-feedback-fields]"),modeTabs=form.querySelector("[data-contact-modes]"),feedback=form.elements.feedback;
let feedbackDetailsEnabled=false;
const detailRows=[["useful","콘텐츠가 유용합니다.","The content is useful.",[["articles","기술 아카이브","Technical articles"],["examples","코드 예제","Code examples"],["explanations","개념 설명","Concept explanations"]]],["more-tutorials","기술 자료가 더 필요합니다.","More tutorials are needed.",[["simulation","Isaac Sim 및 시뮬레이션","Isaac Sim / simulation"],["openusd","OpenUSD","OpenUSD"],["ros","ROS 2","ROS 2"],["physical","Physical AI 및 강화학습","Physical AI / reinforcement learning"]]],["navigation","메뉴 및 탐색 개선이 필요합니다.","Navigation needs improvement.",[["menu","메뉴 구성","Menu structure"],["search","검색 기능","Search"],["archive","아카이브 탐색","Archive navigation"]]],["mobile","모바일 화면 개선이 필요합니다.","The mobile layout needs improvement.",[["layout","화면 배치 및 간격","Layout and spacing"],["keyboard","키보드 및 입력창","Keyboard and input"],["readability","텍스트 가독성","Text readability"]]],["bug","홈페이지 오류 개선이 필요합니다.","A website issue needs attention.",[["links","링크 오류","Broken links"],["login","로그인 및 계정","Login or account"],["community","커뮤니티","Community"],["contact","문의 양식","Inquiry form"]]],["performance","성능 개선이 필요합니다.","Performance needs improvement.",[["loading","첫 페이지 로딩","Initial page load"],["scroll","스크롤 및 애니메이션","Scrolling and animations"],["images","이미지 로딩","Image loading"],["assistant","챗봇 실행 및 응답","Assistant response or opening"],["archive","아카이브 로딩","Archive loading"]]]];
const detailGroup=form.querySelector("[data-feedback-detail]"),detailSelect=form.elements.detail;
function updateDetail(){
 if(!detailGroup||!detailSelect)return;
 const options=detailRows.find(row=>row[0]===feedback.value)?.[3]||[];
 detailGroup.hidden=!feedbackDetailsEnabled||!options.length;detailSelect.disabled=detailGroup.hidden;
 detailSelect.replaceChildren(new Option(t("세부 항목 선택 (선택)","Select an area (optional)"),""));
 for(const [id,ko,eng] of options)detailSelect.add(new Option(t(ko,eng),id));
}
feedback?.addEventListener("change",updateDetail);
function setMode(next){
 if(busy||!replyFields||!feedbackFields)return;
 mode=next;const quick=next==="feedback";updateSubmitLabel();
 for(const [group,hidden] of [[replyFields,quick],[feedbackFields,!quick]]){group.hidden=hidden;group.disabled=hidden;}
 modeTabs.querySelectorAll("button").forEach(b=>b.setAttribute("aria-pressed",String(b.dataset.mode===next)));
 status.textContent="";
}
if(modeTabs&&replyFields&&feedbackFields){
 form.addEventListener("input",()=>{modeTouched=true;});
 form.addEventListener("change",()=>{modeTouched=true;});
 modeTabs.querySelectorAll("button").forEach(b=>b.addEventListener("click",()=>{modeTouched=true;setMode(b.dataset.mode);}));
 modeTabs.hidden=false;
 setMode("feedback");
 const capabilityNotice=document.createElement("p");capabilityNotice.className="sss-contact-note";capabilityNotice.setAttribute("role","status");capabilityNotice.hidden=true;modeTabs.after(capabilityNotice);
 const checkCapability=()=>fetch("/api/support/inquiries",{cache:"no-store",credentials:"omit"}).then(r=>{if(!r.ok)throw Error("Unavailable");return r.json();}).then(d=>{if(d?.structuredFeedback!==true)throw Error("Unavailable");feedbackDetailsEnabled=d.feedbackDetails===true;updateDetail();capabilityNotice.hidden=true;}).catch(()=>{capabilityNotice.textContent=t("익명 피드백 서비스 연결을 확인하지 못했습니다. 전송에 실패하면 잠시 후 다시 시도해 주세요.","Could not verify feedback service availability. If submission fails, please try again later.");capabilityNotice.hidden=false;});
 checkCapability();
}
function showSuccess(quick){
 const result=document.createElement("section");result.className="sss-contact-result";result.setAttribute("role","status");result.setAttribute("aria-live","polite");result.tabIndex=-1;
 const icon=document.createElement("span");icon.className="sss-contact-result-icon";icon.setAttribute("aria-hidden","true");icon.innerHTML='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m5 12 4 4L19 6"/></svg>';
 const kicker=document.createElement("p");kicker.className="sss-contact-result-kicker";kicker.textContent=quick?"FEEDBACK RECEIVED":"MESSAGE RECEIVED";
 const title=document.createElement("h3");title.textContent=quick?t("피드백이 전달되었습니다.","Feedback received."):t("메시지가 전달되었습니다.","Message received.");
 const description=document.createElement("p");description.className="sss-contact-result-description";description.textContent=quick?t("소중한 의견 감사합니다. 더 나은 서비스를 만드는 데 참고하겠습니다.","Thank you for helping us improve."):t("문의가 정상적으로 접수되었습니다. 확인 후 입력하신 이메일로 안내드리겠습니다.","Your inquiry has been received. We will respond to the email you provided.");
 const again=document.createElement("button");again.type="button";again.className="sss-contact-result-again";again.textContent=quick?t("새로운 피드백 보내기","Send another feedback"):t("새로운 문의 보내기","Send another message");
 const children=Array.from(form.children);const originalHidden=children.map(el=>el.hidden);
 for(const el of children)el.hidden=true;
 form.classList.add("is-complete");result.append(icon,kicker,title,description,again);form.append(result);
 again.addEventListener("click",()=>{result.remove();form.classList.remove("is-complete");children.forEach((el,i)=>el.hidden=originalHidden[i]);setMode(quick?"feedback":"reply");if(modeTabs&&!modeTabs.hidden)modeTabs.querySelector('[aria-pressed="true"]')?.focus({preventScroll:true});else form.elements.category?.focus({preventScroll:true});});
 result.focus({preventScroll:true});result.scrollIntoView({block:"nearest",behavior:matchMedia("(prefers-reduced-motion: reduce)").matches?"auto":"smooth"});
}
form.addEventListener("submit",async e=>{e.preventDefault();if(button.disabled||!form.reportValidity())return;const f=new FormData(form);const quick=mode==="feedback";const payload=quick?{mode:"feedback",feedback:String(f.get("feedback")||""),botcheck:Boolean(f.get("botcheck")),...(feedbackDetailsEnabled&&f.get("detail")?{detail:String(f.get("detail"))}:{})}:{name:String(f.get("name")).trim(),email:String(f.get("email")).trim(),category:String(f.get("category")),message:t("제목: ","Subject: ")+String(f.get("subject")).trim()+"\n"+(String(f.get("company")).trim()?t("소속: ","Organization: ")+String(f.get("company")).trim()+"\n":"")+"\n"+String(f.get("message")).trim(),consent:f.has("consent"),overseasConsent:f.has("overseasConsent"),botcheck:String(f.get("botcheck")||"")};if(quick?!payload.feedback:(!payload.email||!String(f.get("subject")).trim()||!String(f.get("message")).trim())){status.textContent=t("필수 항목을 입력해 주세요.","Please fill in all required fields.");return;}busy=true;button.disabled=true;if(modeTabs)modeTabs.querySelectorAll("button").forEach(b=>b.disabled=true);status.textContent=t("문의 접수 중…","Sending inquiry…");try{const res=await fetch("/api/support/inquiries",{method:"POST",headers:{"Content-Type":"application/json"},credentials:quick?"omit":"same-origin",body:JSON.stringify(payload)});const data=await res.json();if(!res.ok||data.success!==true){status.textContent=res.status===429?t("요청이 너무 많습니다. 잠시 후 다시 시도해 주세요.","Too many requests. Please try again later."):t("접수하지 못했습니다. 입력 정보를 확인하거나 잠시 후 다시 시도해 주세요.","Could not submit. Check your details or try again later.");return;}form.reset();count();updateDetail();status.textContent="";showSuccess(quick);}catch{status.textContent=t("연결 오류가 발생했습니다. 다시 시도해 주세요.","Connection error. Please try again.");}finally{busy=false;button.disabled=false;if(modeTabs)modeTabs.querySelectorAll("button").forEach(b=>b.disabled=false);}});})();