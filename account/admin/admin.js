"use strict";
const el=id=>document.getElementById(id);
async function api(path,method="GET",body){
 const response=await fetch("/api/members/"+path,{method,credentials:"same-origin",cache:"no-store",headers:body?{"Content-Type":"application/json"}:{},body:body?JSON.stringify(body):undefined});
 if(!response.ok)throw new Error("HTTP "+response.status);
 return response.json();
}
function card(root,lines){
 const item=document.createElement("article");
 for(const line of lines){const p=document.createElement("p");p.textContent=line;item.append(p);}
 root.append(item);return item;
}
function action(root,label,path,body){
 const button=document.createElement("button");button.textContent=label;
 button.onclick=async()=>{if(!confirm(label+"?"))return;button.disabled=true;try{await api(path,"PATCH",body);await load();}catch(e){el("status").textContent="Action failed / 처리 실패: "+e.message;}finally{button.disabled=false;}};
 root.append(button);
}
async function load(){
 el("dashboard").hidden=true;
 for(const id of ["users","posts","reports","audit"])el(id).replaceChildren();
 try{
 const me=await api("me");
 if(!me.authenticated||me.role!=="ADMIN"){el("status").textContent="Administrator access required / 관리자 권한이 필요합니다.";return;}
 const [users,posts,reports,audit]=await Promise.all([api("admin/users"),api("admin/posts"),api("admin/reports"),api("admin/audit")]);
 for(const u of users.users)card(el("users"),[u.name,u.email,u.role]);
 for(const p of posts.posts){const item=card(el("posts"),[p.title,p.status,p.created_at]);action(item,p.status==="hidden"?"Restore / 복원":"Hide / 숨김","manage/posts/"+encodeURIComponent(p.id),{status:p.status==="hidden"?"published":"hidden"});}
 for(const r of reports.reports){const item=card(el("reports"),[r.title,r.reason,r.status,r.created_at]);if(r.status==="pending"){action(item,"Resolve / 처리","admin/reports/"+encodeURIComponent(r.id),{status:"resolved"});action(item,"Dismiss / 기각","admin/reports/"+encodeURIComponent(r.id),{status:"dismissed"});}}
 for(const log of audit.logs)card(el("audit"),[log.action,log.actor_id,log.target_id,log.created_at]);
 el("status").textContent="Administrator verified / 관리자 인증 완료 · Latest 100 records per section";
 el("dashboard").hidden=false;
 }catch(e){el("status").textContent="Unable to load / 조회 실패: "+e.message;}
}
el("refresh").addEventListener("click",load);load();