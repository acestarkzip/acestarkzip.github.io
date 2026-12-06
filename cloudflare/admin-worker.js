function kstDate(date = new Date()) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Seoul", year: "numeric", month: "2-digit", day: "2-digit"
  }).formatToParts(date);
  const v = Object.fromEntries(parts.map(x => [x.type, x.value]));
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
// Cache aggregate results only; never cache authenticated responses or sessions.
const aggregateCache = new WeakMap();
async function getStats(db, days) {
  let entries = aggregateCache.get(db);
  if (!entries) { entries = new Map(); aggregateCache.set(db, entries); }
  const key = kstDate() + ':' + days;
  const now = Date.now();
  const existing = entries.get(key);
  if (existing && existing.expires > now) return existing.promise;
  for (const [k, entry] of entries) if (entry.expires <= now) entries.delete(k);
  const promise = getStatsUncached(db, days);
  const entry = { expires: now + 120 * 1000, promise };
  entries.set(key, entry);
  try { return await promise; }
  catch (error) { if (entries.get(key) === entry) entries.delete(key); throw error; }
}

function koreaMidnightUtc(day) {
  return new Date(Date.parse(day + "T00:00:00+09:00")).toISOString();
}
async function getStatsUncached(db, days) {
  const today = kstDate();
  const yesterday = shiftDate(today, -1);
  const start = shiftDate(today, -(days - 1));
  const rollingCutoff = new Date(Date.now() - 365 * 24 * 60 * 60 * 1000).toISOString();

  const categoryExpr = "CASE " +
    "WHEN LOWER(page_path) LIKE '%dli-%' THEN 'NVIDIA DLI' " +
    "WHEN LOWER(page_path) LIKE '%openusd%' THEN 'OpenUSD' " +
    "WHEN LOWER(page_path) LIKE '%isaac-sim%' THEN 'Isaac Sim' " +
    "WHEN LOWER(page_path) LIKE '%ros2%' OR LOWER(page_path) LIKE '%ros-2%' THEN 'ROS 2' " +
    "WHEN LOWER(page_path) LIKE '%physical-ai%' THEN 'Physical AI' " +
    "WHEN LOWER(page_path) LIKE '%deep-learning%' THEN 'Deep Learning' " +
    "WHEN LOWER(page_path) LIKE '%machine-learning%' THEN 'Machine Learning' " +
    "WHEN LOWER(page_path) LIKE '%python%' THEN 'Python' " +
    "WHEN LOWER(page_path) LIKE '%linux%' THEN 'Linux' " +
    "WHEN LOWER(page_path) LIKE '%llm%' THEN 'LLM / AI' " +
    "WHEN LOWER(page_path) LIKE '%cpp%' OR LOWER(page_path) LIKE '%c-plus-plus%' THEN 'C++' " +
    "WHEN LOWER(page_path) LIKE '%project%' THEN 'Projects' " +
    "WHEN LOWER(page_path) LIKE '%nvidia%' THEN 'NVIDIA' " +
    "ELSE 'Other' END";

  const rangeFilter = "visited_at >= ? AND visited_at < ?";
  const rangeStart = koreaMidnightUtc(start), rangeEnd = koreaMidnightUtc(shiftDate(today, 1));
  const archiveFilter = "(page_path LIKE '/archive/%' OR page_path LIKE '/en/archive/%') AND page_path NOT IN ('/archive/','/en/archive/')";
  const q = [
    db.prepare("SELECT COUNT(*) n FROM visitors WHERE last_seen >= ?").bind(rollingCutoff),
    db.prepare("SELECT COUNT(*) n FROM daily_visitors WHERE visit_date=?").bind(today),
    db.prepare("SELECT COUNT(*) n FROM daily_visitors WHERE visit_date=?").bind(yesterday),
    db.prepare("SELECT COUNT(*) n FROM page_views WHERE visited_at >= ?").bind(rollingCutoff),
    db.prepare("SELECT COUNT(*) n FROM page_views WHERE visited_at >= ? AND visited_at < ?").bind(koreaMidnightUtc(today), rangeEnd),
    db.prepare("SELECT visit_date d,COUNT(*) n FROM daily_visitors WHERE visit_date>=? AND visit_date<=? GROUP BY visit_date").bind(start,today),
    db.prepare("SELECT date(visited_at,'+9 hours') d,COUNT(*) n FROM page_views WHERE " + rangeFilter + " GROUP BY date(visited_at,'+9 hours')").bind(rangeStart,rangeEnd),
    db.prepare("SELECT page_path p,COUNT(*) n FROM page_views WHERE " + rangeFilter + " GROUP BY page_path ORDER BY n DESC LIMIT 12").bind(rangeStart,rangeEnd),
    db.prepare("SELECT CASE WHEN page_path='/en' OR page_path LIKE '/en/%' THEN 'English' ELSE 'Korean' END lang,COUNT(*) n FROM page_views WHERE " + rangeFilter + " GROUP BY lang").bind(rangeStart,rangeEnd),
    db.prepare("SELECT country,COUNT(DISTINCT visitor_id) visitors,COUNT(*) pageViews FROM page_views WHERE country IS NOT NULL AND country<>'XX' AND " + rangeFilter + " GROUP BY country ORDER BY visitors DESC,pageViews DESC LIMIT 15").bind(rangeStart,rangeEnd),
    db.prepare("SELECT country,region,city,COUNT(DISTINCT visitor_id) visitors,COUNT(*) pageViews FROM page_views WHERE city IS NOT NULL AND city<>'' AND " + rangeFilter + " GROUP BY country,region,city ORDER BY visitors DESC,pageViews DESC LIMIT 15").bind(rangeStart,rangeEnd),
    db.prepare("SELECT device_type device,COUNT(DISTINCT visitor_id) visitors,COUNT(*) pageViews FROM page_views WHERE device_type IS NOT NULL AND " + rangeFilter + " GROUP BY device_type ORDER BY visitors DESC").bind(rangeStart,rangeEnd),
    db.prepare("SELECT browser,COUNT(DISTINCT visitor_id) visitors,COUNT(*) pageViews FROM page_views WHERE browser IS NOT NULL AND " + rangeFilter + " GROUP BY browser ORDER BY visitors DESC").bind(rangeStart,rangeEnd),
    db.prepare("SELECT operating_system os,COUNT(DISTINCT visitor_id) visitors,COUNT(*) pageViews FROM page_views WHERE operating_system IS NOT NULL AND " + rangeFilter + " GROUP BY operating_system ORDER BY visitors DESC").bind(rangeStart,rangeEnd),
    db.prepare("SELECT CASE WHEN utm_source IS NOT NULL AND utm_source<>'' THEN utm_source || CASE WHEN utm_medium IS NOT NULL AND utm_medium<>'' THEN ' / ' || utm_medium ELSE '' END WHEN referrer_host IS NOT NULL AND referrer_host<>'' THEN referrer_host ELSE 'No external referrer / Unattributed' END source,COUNT(DISTINCT visitor_id) visitors,COUNT(*) pageViews FROM page_views WHERE " + rangeFilter + " GROUP BY source ORDER BY visitors DESC,pageViews DESC LIMIT 15").bind(rangeStart,rangeEnd),
    db.prepare("SELECT utm_source source,utm_medium medium,utm_campaign campaign,COUNT(DISTINCT visitor_id) visitors,COUNT(*) pageViews FROM page_views WHERE utm_campaign IS NOT NULL AND utm_campaign<>'' AND " + rangeFilter + " GROUP BY utm_source,utm_medium,utm_campaign ORDER BY pageViews DESC LIMIT 15").bind(rangeStart,rangeEnd),
    db.prepare("SELECT " + categoryExpr + " category,COUNT(DISTINCT visitor_id) visitors,COUNT(*) pageViews FROM page_views WHERE " + archiveFilter + " AND " + rangeFilter + " GROUP BY category ORDER BY pageViews DESC,visitors DESC").bind(rangeStart,rangeEnd),
    db.prepare("SELECT page_path path," + categoryExpr + " category,COUNT(DISTINCT visitor_id) visitors,COUNT(*) pageViews FROM page_views WHERE " + archiveFilter + " AND " + rangeFilter + " GROUP BY page_path ORDER BY pageViews DESC LIMIT 15").bind(rangeStart,rangeEnd),
    db.prepare("SELECT COUNT(*) total, SUM(CASE WHEN device_type IS NOT NULL AND device_type<>'' AND device_type<>'unknown' THEN 1 ELSE 0 END) device, SUM(CASE WHEN country IS NOT NULL AND country<>'' AND country<>'XX' THEN 1 ELSE 0 END) geo, SUM(CASE WHEN (referrer_host IS NOT NULL AND referrer_host<>'') OR (utm_source IS NOT NULL AND utm_source<>'') THEN 1 ELSE 0 END) attributed FROM page_views WHERE " + rangeFilter).bind(rangeStart,rangeEnd)
  ];

  const r = await db.batch(q);
  const n = index => Number(r[index].results[0] && r[index].results[0].n || 0);
  const vd = new Map((r[5].results || []).map(x => [x.d, Number(x.n)]));
  const pv = new Map((r[6].results || []).map(x => [x.d, Number(x.n)]));
  const daily = [];
  for (let i = 0; i < days; i++) {
    const date = shiftDate(start, i);
    daily.push({ date, visitors: vd.get(date) || 0, pageViews: pv.get(date) || 0 });
  }
  const deviceRows = (r[11].results || []).map(x => ({
    device: String(x.device || "unknown"),
    visitors: Number(x.visitors || 0),
    pageViews: Number(x.pageViews || 0)
  }));
  const periodPageViews = Number(r[18].results[0] && r[18].results[0].total || 0);
  const classifiedDevicePageViews = Number(r[18].results[0] && r[18].results[0].device || 0);
  const mobilePageViews = deviceRows.filter(row => row.device === "mobile").reduce((sum, row) => sum + row.pageViews, 0);
  const geoPageViews = Number(r[18].results[0] && r[18].results[0].geo || 0);
  const attributedPageViews = Number(r[18].results[0] && r[18].results[0].attributed || 0);

  return {
    date: today, timeZone: "Asia/Seoul", generatedAt: new Date().toISOString(),
    rangeDays: days, retentionDays: 365,
    summary: {
      totalVisitors: n(0), todayVisitors: n(1), yesterdayVisitors: n(2),
      totalPageViews: n(3), todayPageViews: n(4)
    },
    daily,
    topPages: (r[7].results || []).map(x => ({ path: String(x.p || "/"), pageViews: Number(x.n) })),
    languageBreakdown: (r[8].results || []).map(x => ({ language: String(x.lang), pageViews: Number(x.n) })),
    countries: (r[9].results || []).map(x => ({ country: String(x.country || "XX"), visitors: Number(x.visitors || 0), pageViews: Number(x.pageViews || 0) })),
    cities: (r[10].results || []).map(x => ({ country: String(x.country || "XX"), region: String(x.region || ""), city: String(x.city || ""), visitors: Number(x.visitors || 0), pageViews: Number(x.pageViews || 0) })),
    devices: deviceRows,
    deviceSummary: {
      periodPageViews,
      classifiedDevicePageViews,
      mobilePageViews,
      mobileSharePercent: classifiedDevicePageViews ? Math.round(mobilePageViews / classifiedDevicePageViews * 100) : 0,
      deviceCoveragePercent: periodPageViews ? Math.round(classifiedDevicePageViews / periodPageViews * 100) : 0,
      geoPageViews,
      geoCoveragePercent: periodPageViews ? Math.round(geoPageViews / periodPageViews * 100) : 0,
      attributedPageViews,
      attributionCoveragePercent: periodPageViews ? Math.round(attributedPageViews / periodPageViews * 100) : 0
    },
    browsers: (r[12].results || []).map(x => ({ browser: String(x.browser || "unknown"), visitors: Number(x.visitors || 0), pageViews: Number(x.pageViews || 0) })),
    operatingSystems: (r[13].results || []).map(x => ({ os: String(x.os || "unknown"), visitors: Number(x.visitors || 0), pageViews: Number(x.pageViews || 0) })),
    trafficSources: (r[14].results || []).map(x => ({ source: String(x.source || "Direct / Unknown"), visitors: Number(x.visitors || 0), pageViews: Number(x.pageViews || 0) })),
    campaigns: (r[15].results || []).map(x => ({ source: String(x.source || ""), medium: String(x.medium || ""), campaign: String(x.campaign || ""), visitors: Number(x.visitors || 0), pageViews: Number(x.pageViews || 0) })),
    categoryBreakdown: (r[16].results || []).map(x => ({ category: String(x.category || "Other"), visitors: Number(x.visitors || 0), pageViews: Number(x.pageViews || 0) })),
    topArticles: (r[17].results || []).map(x => ({ path: String(x.path || ""), category: String(x.category || "Other"), visitors: Number(x.visitors || 0), pageViews: Number(x.pageViews || 0) }))
  };
}
function dashboard(email) {
  const html=[
'<!doctype html><html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,nofollow"><title>SSS Robotics Admin Analytics</title>',
'<style>:root{color-scheme:dark;--bg:#080b09;--line:#27372a;--muted:#89958b;--green:#76b900;--lime:#a3e635}*{box-sizing:border-box}body{margin:0;background:radial-gradient(ellipse at 15% 0%,#18260d,var(--bg) 45%);color:#edf3ed;font:14px/1.5 system-ui,sans-serif}.wrap{width:min(1240px,calc(100% - 32px));margin:auto}header{border-bottom:1px solid var(--line);padding:20px 0}.head{display:flex;justify-content:space-between;align-items:center;gap:16px}.brand{font-weight:800;letter-spacing:.1em}.brand small{display:block;color:var(--muted);font:9px monospace}.who{color:var(--muted);font-size:11px;text-align:right}main{padding:32px 0 56px}.top{display:flex;justify-content:space-between;align-items:end;gap:16px;margin-bottom:18px}.eyebrow{font:10px monospace;color:var(--lime);letter-spacing:.15em}h1{font-size:clamp(26px,4vw,38px);margin:8px 0}p{color:var(--muted);margin:0}.controls{display:flex;gap:8px}select,button{background:#111a13;color:#edf3ed;border:1px solid var(--line);border-radius:8px;padding:9px 12px}button{cursor:pointer;color:var(--lime)}#msg{min-height:24px;color:var(--muted);font-size:11px}.grid{display:grid;grid-template-columns:repeat(6,1fr);gap:10px}.card,.panel{background:linear-gradient(145deg,#121b14,#0a100c);border:1px solid var(--line);border-radius:11px}.card{padding:15px;min-height:112px}.label{font:9px monospace;color:var(--muted);letter-spacing:.08em}.num{font:600 clamp(23px,3vw,32px) monospace;color:var(--lime);margin-top:12px}.sub{font-size:10px;color:var(--muted)}.panels{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px;margin-top:12px}.panel{padding:16px;min-width:0}.panel h2{font-size:13px;margin:0 0 14px}.chart{height:190px;display:flex;align-items:end;gap:4px;border-bottom:1px solid var(--line);padding:6px 0}.col{flex:1;min-width:0;height:100%;display:flex;flex-direction:column;justify-content:end;align-items:center;gap:5px}.bar{width:min(100%,14px);min-height:2px;background:linear-gradient(var(--lime),var(--green));border-radius:4px 4px 0 0}.col small{font:8px monospace;color:var(--muted);transform:rotate(-35deg)}.lang{display:flex;justify-content:space-between;margin:16px 0 6px;font-size:12px}.track{height:8px;background:#1b281e;border-radius:8px;overflow:hidden}.fill{height:100%;background:var(--lime)}table{width:100%;border-collapse:collapse;font-size:12px}td,th{padding:10px 6px;border-bottom:1px solid var(--line);text-align:left}th{font:9px monospace;color:var(--muted)}td:last-child,th:last-child{text-align:right;font-family:monospace}code{overflow-wrap:anywhere;color:#c9dfc9}.note{margin-top:14px;padding:12px;border:1px solid #33442b;border-radius:8px;color:var(--muted);font-size:11px}.wide{grid-column:1/-1}.empty{color:var(--muted);text-align:center;padding:15px}@media(max-width:900px){.grid{grid-template-columns:repeat(3,1fr)}}@media(max-width:620px){.top{display:block}.controls{margin-top:14px}.grid{grid-template-columns:repeat(2,1fr);gap:7px}.card{padding:12px}.panels{grid-template-columns:1fr}.who{max-width:120px;overflow-wrap:anywhere}.wide{grid-column:auto}}.panel{overflow:hidden}.panel table{max-width:100%}@media(max-width:620px){.panel{padding:12px}.panel table{display:block;width:100%;overflow-x:auto;-webkit-overflow-scrolling:touch;overscroll-behavior-x:contain}.panel th,.panel td{white-space:nowrap}.panel td code{white-space:normal;overflow-wrap:anywhere}.chart{height:155px}}</style></head><body>',
'<header><div class="wrap head"><div class="brand">S³ ROBOTICS<small>PRIVATE ADMIN ANALYTICS</small></div><div class="who">'+esc(email)+'<br><span style="color:var(--lime)">● AUTHENTICATED</span></div></div></header>',
'<main class="wrap"><div class="top"><div><div class="eyebrow">PRIVATE ANALYTICS / KST</div><h1>VISITOR OVERVIEW.</h1><p>SSS Robotics 웹사이트 방문 및 페이지 이용 현황</p></div><div class="controls"><select id="days"><option value="7">최근 7일</option><option value="30" selected>최근 30일</option><option value="90">최근 90일</option></select><button id="refresh">새로고침 ↻</button></div></div>',
'<div id="msg">통계 데이터를 불러오는 중입니다.</div><section class="grid">',
'<article class="card"><div class="label">LAST 12 MONTHS · VISITORS</div><div class="num" id="total">—</div><div class="sub">최근 12개월 순방문 브라우저</div></article>',
'<article class="card"><div class="label">TODAY VISITORS</div><div class="num" id="today">—</div><div class="sub">오늘 순방문 브라우저</div></article>',
'<article class="card"><div class="label">YESTERDAY</div><div class="num" id="yesterday">—</div><div class="sub">어제 순방문 브라우저</div></article>',
'<article class="card"><div class="label">LAST 12 MONTHS · VIEWS</div><div class="num" id="views">—</div><div class="sub">최근 12개월 페이지 조회</div></article>',
'<article class="card"><div class="label">TODAY PAGE VIEWS</div><div class="num" id="todayViews">—</div><div class="sub">오늘 페이지 조회</div></article><article class="card"><div class="label">MOBILE VIEW SHARE</div><div class="num" id="mobileShare">—</div><div class="sub" id="mobileShareSub">기기 분류 표본을 확인 중입니다.</div></article></section>',
'<section class="panels"><article class="panel"><h2>DAILY VISITORS · <span id="rangeLabel">30 DAYS</span></h2><div class="chart" id="chart"></div></article>',
'<article class="panel"><h2>LANGUAGE DISTRIBUTION</h2><div id="langs"></div><div class="note">페이지 경로의 /en/ 여부로 한국어·영어를 구분합니다.</div></article>',
'<article class="panel"><h2>COUNTRIES · UNIQUE BROWSERS</h2><table><thead><tr><th>COUNTRY</th><th>VISITORS</th><th>VIEWS</th></tr></thead><tbody id="countries"></tbody></table><div class="note" id="geoCoverage">국가 정보가 확인된 조회 표본을 계산 중입니다.</div></article>',
'<article class="panel"><h2>CITIES / REGIONS</h2><table><thead><tr><th>LOCATION</th><th>VISITORS</th><th>VIEWS</th></tr></thead><tbody id="cities"></tbody></table></article>',
'<article class="panel"><h2>DEVICE TYPES</h2><table><thead><tr><th>DEVICE</th><th>VISITORS</th><th>VIEWS</th></tr></thead><tbody id="devices"></tbody></table></article>',
'<article class="panel"><h2>BROWSERS</h2><table><thead><tr><th>BROWSER</th><th>VISITORS</th><th>VIEWS</th></tr></thead><tbody id="browsers"></tbody></table></article>',
'<article class="panel"><h2>OPERATING SYSTEMS</h2><table><thead><tr><th>OS</th><th>VISITORS</th><th>VIEWS</th></tr></thead><tbody id="os"></tbody></table></article>',
'<article class="panel"><h2>TRAFFIC SOURCES</h2><table><thead><tr><th>SOURCE</th><th>VISITORS</th><th>VIEWS</th></tr></thead><tbody id="sources"></tbody></table></article>',
'<article class="panel"><h2>TECHNICAL TOPICS</h2><table><thead><tr><th>TOPIC</th><th>VISITORS</th><th>VIEWS</th></tr></thead><tbody id="categories"></tbody></table><div class="note">기술 아카이브 URL의 제목·경로를 기준으로 주제를 분류합니다.</div></article><article class="panel"><h2>MOBILE EXPERIENCE · CLASSIFIED SAMPLE</h2><div class="num" id="mobileShareLarge">—</div><div class="sub" id="mobileShareDetail">기기 분류 표본을 확인 중입니다.</div><div class="note">모바일 비율은 기기 유형이 확인된 페이지 조회 내에서 계산합니다. 전체 조회 중 기기 정보가 확인된 비율도 함께 표시하며, 과거에 기기 정보 없이 저장된 기록은 모바일·데스크톱 어느 쪽으로도 추정하지 않습니다.</div></article><article class="panel wide"><h2>TOP PAGES</h2><table><thead><tr><th>PAGE PATH</th><th>PAGE VIEWS</th></tr></thead><tbody id="top"><tr><td colspan="2">데이터를 불러오는 중입니다.</td></tr></tbody></table></article>',
'<article class="panel wide"><h2>TOP TECHNICAL ARTICLES</h2><div class="table-wrap"><table><thead><tr><th>ARTICLE PATH</th><th>TOPIC</th><th>VISITORS</th><th>VIEWS</th></tr></thead><tbody id="topArticles"></tbody></table></div></article><article class="panel wide"><h2>UTM CAMPAIGNS</h2><table><thead><tr><th>SOURCE / MEDIUM / CAMPAIGN</th><th>VISITORS</th><th>VIEWS</th></tr></thead><tbody id="campaigns"></tbody></table></article></section>',
'<div class="note">상세 방문 기록은 최근 12개월 기준으로 보관합니다. 국가·도시는 Cloudflare가 IP를 기반으로 추정한 대략적 위치입니다. 원본 IP, 정확한 GPS 좌표, 우편번호, 원본 User-Agent 및 전체 리퍼러 URL은 저장하지 않습니다. 방문자 수는 사람 수가 아닌 브라우저 ID 기준입니다. 통계 주제 분류는 URL 경로 기반이며, 목록에 표시되지 않은 문서는 Other로 분류될 수 있습니다.</div></main>',
'<footer style="border-top:1px solid var(--line);padding:16px 0;color:var(--muted);font:9px monospace"><div class="wrap">SSS ROBOTICS · PRIVATE ADMIN AREA · ASIA/SEOUL</div></footer>',
'<script>(()=>{const $=id=>document.getElementById(id),fmt=n=>new Intl.NumberFormat("ko-KR").format(Number(n||0));',
'function countryName(code){try{return new Intl.DisplayNames(["ko"],{type:"region"}).of(code)||code;}catch(_){return code;}}',
'function chart(rows){const root=$("chart");root.replaceChildren();const max=Math.max(1,...rows.map(x=>Number(x.visitors||0)));rows.forEach(x=>{const col=document.createElement("div");col.className="col";const bar=document.createElement("div");bar.className="bar";bar.style.height=Math.max(2,Number(x.visitors||0)/max*100)+"%";bar.title=x.date+" : "+x.visitors;const label=document.createElement("small");label.textContent=x.date.slice(5);col.append(bar,label);root.append(col);});}',
'function langs(rows){const root=$("langs");root.replaceChildren();const total=rows.reduce((a,x)=>a+Number(x.pageViews||0),0);["Korean","English"].forEach(k=>{const x=rows.find(y=>y.language===k),n=Number(x&&x.pageViews||0),pct=total?Math.round(n/total*100):0;const row=document.createElement("div");row.className="lang";const a=document.createElement("span");a.textContent=k==="Korean"?"한국어":"English";const b=document.createElement("b");b.textContent=fmt(n)+" · "+pct+"%";row.append(a,b);const track=document.createElement("div");track.className="track";const fill=document.createElement("div");fill.className="fill";fill.style.width=pct+"%";track.append(fill);root.append(row,track);});}',
'function fillTable(id,rows,firstKey,firstLabel){const root=$(id);root.replaceChildren();if(!rows||!rows.length){const tr=document.createElement("tr"),td=document.createElement("td");td.colSpan=3;td.className="empty";td.textContent="새 추적 데이터가 쌓이면 표시됩니다.";tr.append(td);root.append(tr);return;}rows.forEach(x=>{const tr=document.createElement("tr"),a=document.createElement("td"),label=firstLabel?firstLabel(x):String(x[firstKey]||"Unknown"),b=document.createElement("td"),c=document.createElement("td");a.textContent=label;b.textContent=fmt(x.visitors);c.textContent=fmt(x.pageViews);tr.append(a,b,c);root.append(tr);});}',
'function topPages(rows){const root=$("top");root.replaceChildren();if(!rows.length){const tr=document.createElement("tr"),td=document.createElement("td");td.colSpan=2;td.textContent="조회 데이터가 없습니다.";tr.append(td);root.append(tr);return;}rows.forEach(x=>{const tr=document.createElement("tr"),a=document.createElement("td"),code=document.createElement("code"),b=document.createElement("td");code.textContent=x.path;a.append(code);b.textContent=fmt(x.pageViews);tr.append(a,b);root.append(tr);});}',
'function fillArticles(rows){const root=$("topArticles");root.replaceChildren();if(!rows||!rows.length){const tr=document.createElement("tr"),td=document.createElement("td");td.colSpan=4;td.className="empty";td.textContent="기술 문서 조회 데이터가 쌓이면 표시됩니다.";tr.append(td);root.append(tr);return;}rows.forEach(x=>{const tr=document.createElement("tr"),a=document.createElement("td"),code=document.createElement("code"),b=document.createElement("td"),c=document.createElement("td"),d=document.createElement("td");code.textContent=x.path;a.append(code);b.textContent=x.category;c.textContent=fmt(x.visitors);d.textContent=fmt(x.pageViews);tr.append(a,b,c,d);root.append(tr);});}\nfunction campaigns(rows){const root=$("campaigns");root.replaceChildren();if(!rows.length){const tr=document.createElement("tr"),td=document.createElement("td");td.colSpan=3;td.className="empty";td.textContent="UTM 캠페인으로 유입된 방문이 아직 없습니다.";tr.append(td);root.append(tr);return;}rows.forEach(x=>{const tr=document.createElement("tr"),a=document.createElement("td"),b=document.createElement("td"),c=document.createElement("td");a.textContent=[x.source,x.medium,x.campaign].filter(Boolean).join(" / ");b.textContent=fmt(x.visitors);c.textContent=fmt(x.pageViews);tr.append(a,b,c);root.append(tr);});}',
'async function load(){const days=Number($("days").value);$("msg").textContent="통계 갱신 중…";try{const res=await fetch("/api/analytics?days="+days,{cache:"no-store",credentials:"same-origin"});if(!res.ok)throw new Error("HTTP "+res.status);const d=await res.json(),s=d.summary;$("total").textContent=fmt(s.totalVisitors);$("today").textContent=fmt(s.todayVisitors);$("yesterday").textContent=fmt(s.yesterdayVisitors);$("views").textContent=fmt(s.totalPageViews);$("todayViews").textContent=fmt(s.todayPageViews);$("rangeLabel").textContent=days+" DAYS";const ds=d.deviceSummary||{};const mobilePct=Number(ds.mobileSharePercent||0);const deviceCoverage=Number(ds.deviceCoveragePercent||0);const classified=Number(ds.classifiedDevicePageViews||0);const periodViews=Number(ds.periodPageViews||0);$("mobileShare").textContent=deviceCoverage<50?"표본 부족":fmt(mobilePct)+"%";$("mobileShareSub").textContent="기기 분류 "+fmt(classified)+"/"+fmt(periodViews)+"회 ("+fmt(deviceCoverage)+"%)";$("mobileShareLarge").textContent=classified?fmt(mobilePct)+"%":"—";$("mobileShareDetail").textContent="분류된 조회 중 모바일 "+fmt(ds.mobilePageViews||0)+"/"+fmt(classified)+"회 · 전체 조회의 "+fmt(deviceCoverage)+"%에 기기 정보 존재";$("geoCoverage").textContent="국가 정보 확인 "+fmt(ds.geoPageViews||0)+"/"+fmt(periodViews)+"회 ("+fmt(ds.geoCoveragePercent||0)+"%) · 이전 수집 기록에는 위치 정보가 없습니다.";chart(d.daily||[]);langs(d.languageBreakdown||[]);topPages(d.topPages||[]);fillTable("categories",d.categoryBreakdown||[],"category");fillArticles(d.topArticles||[]);fillTable("countries",d.countries||[],"country",x=>countryName(x.country)+" ("+x.country+")");fillTable("cities",d.cities||[],"city",x=>[x.city,x.region,x.country].filter(Boolean).join(", "));fillTable("devices",d.devices||[],"device",x=>({desktop:"데스크톱",mobile:"모바일",tablet:"태블릿",unknown:"알 수 없음"}[x.device]||x.device));fillTable("browsers",d.browsers||[],"browser");fillTable("os",d.operatingSystems||[],"os");fillTable("sources",d.trafficSources||[],"source");campaigns(d.campaigns||[]);$("msg").textContent="마지막 업데이트 "+new Date(d.generatedAt).toLocaleString("ko-KR",{timeZone:"Asia/Seoul"})+" · KST";}catch(e){$("msg").textContent="조회 실패: "+e.message+" · D1 마이그레이션과 Worker 배포를 확인하세요.";}}',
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
      const requestedDays = Number(url.searchParams.get("days") || 30);
      const days = [7,30,90].includes(requestedDays) ? requestedDays : 30;
      try { return json(await getStats(env.DB, days)); }
      catch (error) { console.error("Admin analytics query failed:", error); return json({error:"analytics_query_failed"},500); }
    }
    return json({error:"not_found"},404);
  }
};
