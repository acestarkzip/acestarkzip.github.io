function kstDate(date = new Date()) {
  const p = new Intl.DateTimeFormat("en-CA", { timeZone:"Asia/Seoul", year:"numeric", month:"2-digit", day:"2-digit" }).formatToParts(date);
  const v = Object.fromEntries(p.map(x => [x.type, x.value]));
  return v.year + "-" + v.month + "-" + v.day;
}
function shiftDate(s, n) {
  const p = s.split("-").map(Number);
  return new Date(Date.UTC(p[0], p[1]-1, p[2]+n)).toISOString().slice(0,10);
}
function json(data, status=200) {
  return new Response(JSON.stringify(data), { status, headers:{
    "Content-Type":"application/json; charset=utf-8", "Cache-Control":"no-store",
    "X-Content-Type-Options":"nosniff"
  }});
}
function esc(s) {
  return String(s).replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
}
async function authorized(ctx, env) {
  if (!ctx || !ctx.access) return null;
  const id = await ctx.access.getIdentity();
  const email = String(id && id.email || "").trim().toLowerCase();
  const allowed = String(env.ADMIN_EMAIL || "").split(/[;,\s]+/).map(x=>x.trim().toLowerCase()).filter(Boolean);
  return email && allowed.includes(email) ? email : null;
}
async function getStats(db, days) {
  const today=kstDate(), yesterday=shiftDate(today,-1), start=shiftDate(today,-(days-1));
  const q=[
    db.prepare("SELECT COUNT(*) n FROM visitors"),
    db.prepare("SELECT COUNT(*) n FROM daily_visitors WHERE visit_date=?").bind(today),
    db.prepare("SELECT COUNT(*) n FROM daily_visitors WHERE visit_date=?").bind(yesterday),
    db.prepare("SELECT COUNT(*) n FROM page_views"),
    db.prepare("SELECT COUNT(*) n FROM page_views WHERE date(visited_at,'+9 hours')=?").bind(today),
    db.prepare("SELECT visit_date d,COUNT(*) n FROM daily_visitors WHERE visit_date>=? AND visit_date<=? GROUP BY visit_date").bind(start,today),
    db.prepare("SELECT date(visited_at,'+9 hours') d,COUNT(*) n FROM page_views WHERE date(visited_at,'+9 hours')>=? AND date(visited_at,'+9 hours')<=? GROUP BY date(visited_at,'+9 hours')").bind(start,today),
    db.prepare("SELECT page_path p,COUNT(*) n FROM page_views GROUP BY page_path ORDER BY n DESC LIMIT 12"),
    db.prepare("SELECT CASE WHEN page_path='/en' OR page_path LIKE '/en/%' THEN 'English' ELSE 'Korean' END lang,COUNT(*) n FROM page_views GROUP BY lang")
  ];
  const r=await db.batch(q), n=i=>Number(r[i].results[0] && r[i].results[0].n || 0);
  const vd=new Map((r[5].results||[]).map(x=>[x.d,Number(x.n)]));
  const pv=new Map((r[6].results||[]).map(x=>[x.d,Number(x.n)]));
  const daily=[];
  for(let i=0;i<days;i++){const d=shiftDate(start,i);daily.push({date:d,visitors:vd.get(d)||0,pageViews:pv.get(d)||0});}
  return {date:today,timeZone:"Asia/Seoul",generatedAt:new Date().toISOString(),
    summary:{totalVisitors:n(0),todayVisitors:n(1),yesterdayVisitors:n(2),totalPageViews:n(3),todayPageViews:n(4)},
    daily,topPages:(r[7].results||[]).map(x=>({path:String(x.p||"/"),pageViews:Number(x.n)})),
    languageBreakdown:(r[8].results||[]).map(x=>({language:String(x.lang),pageViews:Number(x.n)}))};
}
function dashboard(email) {
  const html=[
'<!doctype html><html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,nofollow"><title>SSS Robotics Admin Analytics</title>',
'<style>:root{color-scheme:dark;--bg:#080b09;--p:#101611;--line:#27372a;--muted:#89958b;--green:#76b900;--lime:#a3e635}*{box-sizing:border-box}body{margin:0;background:radial-gradient(ellipse at 15% 0%,#18260d,var(--bg) 45%);color:#edf3ed;font:14px/1.5 system-ui,sans-serif}.wrap{width:min(1160px,calc(100% - 32px));margin:auto}header{border-bottom:1px solid var(--line);padding:20px 0}.head{display:flex;justify-content:space-between;align-items:center;gap:16px}.brand{font-weight:800;letter-spacing:.1em}.brand small{display:block;color:var(--muted);font:9px monospace}.who{color:var(--muted);font-size:11px;text-align:right}main{padding:32px 0 56px}.top{display:flex;justify-content:space-between;align-items:end;gap:16px;margin-bottom:18px}.eyebrow{font:10px monospace;color:var(--lime);letter-spacing:.15em}h1{font-size:clamp(26px,4vw,38px);margin:8px 0}p{color:var(--muted);margin:0}.controls{display:flex;gap:8px}select,button{background:#111a13;color:#edf3ed;border:1px solid var(--line);border-radius:8px;padding:9px 12px}button{cursor:pointer;color:var(--lime)}#msg{min-height:24px;color:var(--muted);font-size:11px}.grid{display:grid;grid-template-columns:repeat(5,1fr);gap:10px}.card,.panel{background:linear-gradient(145deg,#121b14,#0a100c);border:1px solid var(--line);border-radius:11px}.card{padding:15px;min-height:112px}.label{font:9px monospace;color:var(--muted);letter-spacing:.08em}.num{font:600 clamp(23px,3vw,32px) monospace;color:var(--lime);margin-top:12px}.sub{font-size:10px;color:var(--muted)}.panels{display:grid;grid-template-columns:1.5fr 1fr;gap:12px;margin-top:12px}.panel{padding:16px}.panel h2{font-size:13px;margin:0 0 14px}.chart{height:190px;display:flex;align-items:end;gap:4px;border-bottom:1px solid var(--line);padding:6px 0}.col{flex:1;min-width:0;height:100%;display:flex;flex-direction:column;justify-content:end;align-items:center;gap:5px}.bar{width:min(100%,14px);min-height:2px;background:linear-gradient(var(--lime),var(--green));border-radius:4px 4px 0 0}.col small{font:8px monospace;color:var(--muted);transform:rotate(-35deg)}.lang{display:flex;justify-content:space-between;margin:16px 0 6px;font-size:12px}.track{height:8px;background:#1b281e;border-radius:8px;overflow:hidden}.fill{height:100%;background:var(--lime)}table{width:100%;border-collapse:collapse;font-size:12px}td,th{padding:10px 6px;border-bottom:1px solid var(--line);text-align:left}th{font:9px monospace;color:var(--muted)}td:last-child,th:last-child{text-align:right;font-family:monospace}code{overflow-wrap:anywhere;color:#c9dfc9}.note{margin-top:14px;padding:12px;border:1px solid #33442b;border-radius:8px;color:var(--muted);font-size:11px}footer{border-top:1px solid var(--line);padding:16px 0;color:var(--muted);font:9px monospace}@media(max-width:900px){.grid{grid-template-columns:repeat(3,1fr)}.panels{grid-template-columns:1fr}}@media(max-width:560px){.top{display:block}.controls{margin-top:14px}.grid{grid-template-columns:repeat(2,1fr);gap:7px}.card{padding:12px}.panels{grid-template-columns:1fr}.who{max-width:120px;overflow-wrap:anywhere}}</style></head><body>',
'<header><div class="wrap head"><div class="brand">S³ ROBOTICS<small>PRIVATE ADMIN ANALYTICS</small></div><div class="who">'+esc(email)+'<br><span style="color:var(--lime)">● AUTHENTICATED</span></div></div></header>',
'<main class="wrap"><div class="top"><div><div class="eyebrow">PRIVATE ANALYTICS / KST</div><h1>VISITOR OVERVIEW.</h1><p>SSS Robotics 웹사이트 통계 대시보드</p></div><div class="controls"><select id="days"><option value="7">최근 7일</option><option value="30" selected>최근 30일</option><option value="90">최근 90일</option></select><button id="refresh">새로고침 ↻</button></div></div>',
'<div id="msg">통계 데이터를 불러오는 중입니다.</div><section class="grid">',
'<article class="card"><div class="label">TOTAL VISITORS</div><div class="num" id="total">—</div><div class="sub">누적 순방문 브라우저</div></article>',
'<article class="card"><div class="label">TODAY VISITORS</div><div class="num" id="today">—</div><div class="sub">오늘 순방문 브라우저</div></article>',
'<article class="card"><div class="label">YESTERDAY</div><div class="num" id="yesterday">—</div><div class="sub">어제 순방문 브라우저</div></article>',
'<article class="card"><div class="label">TOTAL PAGE VIEWS</div><div class="num" id="views">—</div><div class="sub">전체 페이지 조회</div></article>',
'<article class="card"><div class="label">TODAY PAGE VIEWS</div><div class="num" id="todayViews">—</div><div class="sub">오늘 페이지 조회</div></article></section>',
'<section class="panels"><article class="panel"><h2>DAILY VISITORS · <span id="rangeLabel">30 DAYS</span></h2><div class="chart" id="chart"></div></article>',
'<article class="panel"><h2>LANGUAGE DISTRIBUTION</h2><div id="langs"></div><div class="note">페이지 경로의 /en/ 여부로 한국어·영어를 구분합니다.</div></article>',
'<article class="panel" style="grid-column:1/-1"><h2>TOP PAGES</h2><table><thead><tr><th>PAGE PATH</th><th>PAGE VIEWS</th></tr></thead><tbody id="top"><tr><td colspan="2">데이터를 불러오는 중입니다.</td></tr></tbody></table></article></section>',
'<div class="note">현재 D1은 IP, User-Agent, 기기 유형을 저장하지 않습니다. 따라서 이 대시보드는 익명 브라우저 집계와 페이지 경로 기반 통계만 표시하며 PC/모바일 비율은 제공하지 않습니다.</div></main><footer><div class="wrap">SSS ROBOTICS · ADMIN AREA · ASIA/SEOUL</div></footer>',
'<script>(()=>{const $=id=>document.getElementById(id),fmt=n=>new Intl.NumberFormat("ko-KR").format(Number(n||0));',
'function chart(rows){const root=$("chart");root.replaceChildren();const max=Math.max(1,...rows.map(x=>Number(x.visitors||0)));rows.forEach(x=>{const col=document.createElement("div");col.className="col";const bar=document.createElement("div");bar.className="bar";bar.style.height=Math.max(2,Number(x.visitors||0)/max*100)+"%";bar.title=x.date+" : "+x.visitors;const label=document.createElement("small");label.textContent=x.date.slice(5);col.append(bar,label);root.append(col);});}',
'function langs(rows){const root=$("langs");root.replaceChildren();const total=rows.reduce((a,x)=>a+Number(x.pageViews||0),0);["Korean","English"].forEach(k=>{const x=rows.find(y=>y.language===k),n=Number(x&&x.pageViews||0),pct=total?Math.round(n/total*100):0;const row=document.createElement("div");row.className="lang";const a=document.createElement("span");a.textContent=k==="Korean"?"한국어":"English";const b=document.createElement("b");b.textContent=fmt(n)+" · "+pct+"%";row.append(a,b);const track=document.createElement("div");track.className="track";const fill=document.createElement("div");fill.className="fill";fill.style.width=pct+"%";track.append(fill);root.append(row,track);});}',
'function topPages(rows){const root=$("top");root.replaceChildren();rows.forEach(x=>{const tr=document.createElement("tr"),a=document.createElement("td"),code=document.createElement("code"),b=document.createElement("td");code.textContent=x.path;a.append(code);b.textContent=fmt(x.pageViews);tr.append(a,b);root.append(tr);});}',
'async function load(){const days=Number($("days").value);$("msg").textContent="통계 갱신 중…";try{const res=await fetch("/api/analytics?days="+days,{cache:"no-store",credentials:"same-origin"});if(!res.ok)throw new Error("HTTP "+res.status);const d=await res.json(),s=d.summary;$("total").textContent=fmt(s.totalVisitors);$("today").textContent=fmt(s.todayVisitors);$("yesterday").textContent=fmt(s.yesterdayVisitors);$("views").textContent=fmt(s.totalPageViews);$("todayViews").textContent=fmt(s.todayPageViews);$("rangeLabel").textContent=days+" DAYS";chart(d.daily||[]);langs(d.languageBreakdown||[]);topPages(d.topPages||[]);$("msg").textContent="마지막 업데이트 "+new Date(d.generatedAt).toLocaleString("ko-KR",{timeZone:"Asia/Seoul"})+" · KST";}catch(e){$("msg").textContent="조회 실패: "+e.message;}}',
'$("refresh").addEventListener("click",load);$("days").addEventListener("change",load);load();})();</script></body></html>'
  ].join("");
  return new Response(html, { headers:{
    "Content-Type":"text/html; charset=utf-8","Cache-Control":"no-store",
    "X-Content-Type-Options":"nosniff","X-Frame-Options":"DENY","Referrer-Policy":"no-referrer",
    "Content-Security-Policy":"default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; connect-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'"
  }});
}
export default {
  async fetch(request, env, ctx) {
    const email = await authorized(ctx, env);
    if (!email) return new Response("Access denied. Configure Cloudflare Access and ADMIN_EMAIL.", {
      status:403,headers:{"Content-Type":"text/plain; charset=utf-8","Cache-Control":"no-store"}
    });
    if (request.method !== "GET") return json({error:"method_not_allowed"},405);
    const url = new URL(request.url);
    if (url.pathname === "/" || url.pathname === "/admin/analytics" || url.pathname === "/admin/analytics/") return dashboard(email);
    if (url.pathname === "/api/analytics") {
      if (!env.DB) return json({error:"database_binding_missing"},503);
      const value = Number(url.searchParams.get("days") || 30);
      const days = [7,30,90].includes(value) ? value : 30;
      try { return json(await getStats(env.DB, days)); }
      catch (error) { console.error("Analytics query failed", error); return json({error:"analytics_query_failed"},500); }
    }
    return json({error:"not_found"},404);
  }
};
