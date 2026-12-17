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
  if (existing && existing.expires > now) return existing.value;
  for (const [k, entry] of entries) if (entry.expires <= now) entries.delete(k);
  const value = await getStatsUncached(db, days);
  entries.set(key, { expires: Date.now() + 120 * 1000, value });
  return value;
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
'<header><div class="wrap head"><div class="brand">S³ ROBOTICS<small>PRIVATE ADMIN CENTER</small></div><div class="who">'+esc(email)+'<br><span style="color:var(--lime)">● AUTHENTICATED</span></div></div></header>',
'<main class="wrap"><nav aria-label="서비스" style="display:flex;gap:10px;flex-wrap:wrap;margin-bottom:20px"><a aria-current="page" href="/admin/analytics" style="color:var(--lime)">공식 홈페이지 · 아카이브</a><a href="/admin/academy" style="color:#edf3ed">아카데미 →</a><a href="/admin/gallery" style="color:#a3e635">갤러리 관리</a></nav><div class="top"><div><div class="eyebrow">PRIVATE ANALYTICS / KST</div><h1>VISITOR OVERVIEW.</h1><p>SSS Robotics 웹사이트 방문 및 페이지 이용 현황</p></div><div class="controls"><select id="days"><option value="7">최근 7일</option><option value="30" selected>최근 30일</option><option value="90">최근 90일</option></select><button id="refresh">새로고침 ↻</button></div></div>',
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

/* Academy aggregate reporting: separate property and stream, read-only OAuth.
 * Credentials are Worker secrets; never accept a property or URL from a client. */
const ACADEMY_PROPERTY = "569371648";
const ACADEMY_STREAM = "16535027363";
const ACADEMY_FIRST_DAY = "2026-12-12";
const ACADEMY_TOKEN_URL = "https://oauth2.googleapis.com/token";
const academyCache = new WeakMap();
function base64url(bytes) {
  return btoa(Array.from(bytes, x=>String.fromCharCode(x)).join("")).replace(/\+/g,"-").replace(/\//g,"_").replace(/=+$/,"");
}
async function academyToken(env) {
  const account = JSON.parse(env.ACADEMY_GA_SERVICE_ACCOUNT);
  if (account.type !== "service_account" || !account.client_email || !account.private_key) throw Error("invalid_credentials");
  const now = Math.floor(Date.now()/1000);
  const enc = new TextEncoder();
  const encode = v=>base64url(enc.encode(JSON.stringify(v)));
  const unsigned = encode({alg:"RS256",typ:"JWT"})+"."+encode({iss:account.client_email,scope:"https://www.googleapis.com/auth/analytics.readonly",aud:ACADEMY_TOKEN_URL,iat:now,exp:now+3600});
  const pem = account.private_key.replace(/-----BEGIN PRIVATE KEY-----|-----END PRIVATE KEY-----|\s/g,"");
  const key = await crypto.subtle.importKey("pkcs8",Uint8Array.from(atob(pem),c=>c.charCodeAt(0)),{name:"RSASSA-PKCS1-v1_5",hash:"SHA-256"},false,["sign"]);
  const signature = await crypto.subtle.sign("RSASSA-PKCS1-v1_5",key,enc.encode(unsigned));
  const res = await fetch(ACADEMY_TOKEN_URL,{method:"POST",redirect:"error",headers:{"Content-Type":"application/x-www-form-urlencoded"},body:new URLSearchParams({grant_type:"urn:ietf:params:oauth:grant-type:jwt-bearer",assertion:unsigned+"."+base64url(new Uint8Array(signature))}),signal:AbortSignal.timeout(12000)});
  if (!res.ok) throw Error("token_unavailable");
  const token = await res.json();
  if (typeof token.access_token !== "string" || !token.access_token) throw Error("token_unavailable");
  return token.access_token;
}
const aExact=(fieldName,value)=>({filter:{fieldName,stringFilter:{matchType:"EXACT",value}}});
const aList=(fieldName,values)=>({filter:{fieldName,inListFilter:{values}}});
const aAnd=(...expressions)=>({andGroup:{expressions}});
const aOr=(...expressions)=>({orGroup:{expressions}});
const aMatch=(fieldName,value)=>({filter:{fieldName,stringFilter:{matchType:"FULL_REGEXP",value}}});
function aRead(data) {
  const metadata=data.metadata||{};
  if(metadata.subjectToThresholding || metadata.dataLossFromOtherRow || (metadata.samplingMetadatas||[]).length) return {status:"limited",rows:[]};
  if(metadata.timeZone && metadata.timeZone!=="Asia/Seoul") return {status:"timezone_mismatch",rows:[]};
  const rows=(data.rows||[]).map(r=>({d:(r.dimensionValues||[]).map(v=>String(v.value||"")),m:(r.metricValues||[]).map(v=>v.value!==""&&v.value!=null&&Number.isFinite(Number(v.value))?Number(v.value):null)}));
  return {status:"ok",rows};
}
function aValue(report,i=0) { return report.status==="ok" ? (report.rows.length?report.rows[0].m[i]??null:0) : null; }
async function aReport(token,method,body) {
  try {
    const stream=aExact("streamId",ACADEMY_STREAM);
    const query={...body,dimensionFilter:body.dimensionFilter?aAnd(stream,body.dimensionFilter):stream};
    const res=await fetch("https://analyticsdata.googleapis.com/v1beta/properties/"+ACADEMY_PROPERTY+":"+method,{method:"POST",redirect:"error",headers:{"Authorization":"Bearer "+token,"Content-Type":"application/json"},body:JSON.stringify(query),signal:AbortSignal.timeout(12000)});
    if(!res.ok)return {status:res.status===429?"quota":res.status===403?"permission":"unavailable",rows:[]};
    return aRead(await res.json());
  } catch (_) {return {status:"unavailable",rows:[]};}
}
async function getAcademyStats(env,days) {
  let entries=academyCache.get(env);
  if(!entries){entries=new Map();academyCache.set(env,entries);}
  const key=kstDate()+":"+days,old=entries.get(key);
  if(old&&old.expires>Date.now())return old.value;
  for(const [k,v] of entries)if(v.expires<=Date.now())entries.delete(k);
  const promise=buildAcademyStats(env,days);
  entries.set(key,{expires:Date.now()+120000,value:promise});
  try {const result=await promise;if(result.reports.summary.status!=="ok")entries.delete(key);return result;}
  catch(e){entries.delete(key);throw e;}
}
async function buildAcademyStats(env,days) {
  const token=await academyToken(env),end=kstDate(),start=days==="all"?ACADEMY_FIRST_DAY:[ACADEMY_FIRST_DAY,shiftDate(end,1-Number(days))].sort().pop();
  const dimensions=names=>names.map(name=>({name})),metrics=dimensions;
  const query=(dims,mets,filter,from=start,to=end,limit=100,orderBys)=>aReport(token,"runReport",{dateRanges:[{startDate:from,endDate:to}],dimensions:dimensions(dims),metrics:metrics(mets),...(filter?{dimensionFilter:filter}:{}),limit:String(limit),...(orderBys?{orderBys}:{})});
  const top=metricName=>[{metric:{metricName},desc:true}];
  const learning=aOr(aList("eventName",["lesson_complete","question_answered","question_result","practice_complete","mock_complete","translation_opened","vocabulary_saved"]),aAnd(aExact("eventName","page_view"),aMatch("pagePath","/(lesson/[0-9]+|bankSession|legacyQuestion|legacyMock|cards|glossary|expressions|resource|workspace)")));
  const events=["pwa_install_detected","pwa_standalone_launch","lesson_complete","question_answered","question_result","practice_complete","mock_complete","translation_opened","vocabulary_saved","language_changed"];
  const chartStart=[start,shiftDate(end,-89)].sort().pop();
  const retention=day=>{
    const cohorts=[];
    for(let i=0;i<7;i++){const date=shiftDate(end,-day-1-i);if(date>=ACADEMY_FIRST_DAY)cohorts.push({name:"acq"+i,dimension:"firstSessionDate",dateRange:{startDate:date,endDate:date}});}
    if(!cohorts.length)return Promise.resolve({status:"immature",rows:[]});
    return aReport(token,"runReport",{dimensions:dimensions(["cohort","cohortNthDay"]),metrics:metrics(["cohortActiveUsers","cohortTotalUsers"]),cohortSpec:{cohorts,cohortsRange:{granularity:"DAILY",startOffset:day,endOffset:day}}});
  };
  const requests={
    summary:()=>query([],["totalUsers","activeUsers","newUsers","sessions","userEngagementDuration"]),
    today:()=>query([],["activeUsers"],null,end,end),
    week:()=>query([],["activeUsers"],null,[ACADEMY_FIRST_DAY,shiftDate(end,-6)].sort().pop(),end),
    month:()=>query([],["activeUsers"],null,[ACADEMY_FIRST_DAY,shiftDate(end,-29)].sort().pop(),end),
    learners:()=>query([],["totalUsers"],learning),
    returning:()=>query([],["totalUsers"],aExact("newVsReturning","returning")),
    events:()=>query(["eventName"],["totalUsers","eventCount"],aList("eventName",events),start,end,30,top("eventCount")),
    daily:()=>query(["date"],["activeUsers","totalUsers"],null,chartStart,end,100,[{dimension:{dimensionName:"date"}}]),
    devices:()=>query(["deviceCategory","operatingSystem"],["totalUsers"],null,start,end,15,top("totalUsers")),
    countries:()=>query(["country"],["totalUsers"],null,start,end,15,top("totalUsers")),
    channels:()=>query(["sessionDefaultChannelGroup"],["sessions"],null,start,end,15,top("sessions")),
    lessons:()=>query(["pagePath"],["totalUsers","screenPageViews"],aAnd(aExact("eventName","page_view"),aMatch("pagePath","/lesson/[0-9]+")),start,end,30,top("totalUsers")),
    accuracy:()=>query(["customEvent:question_id"],["eventCount","customEvent:correct"],aExact("eventName","question_result"),start,end,50,top("eventCount")),
    languages:()=>query(["customEvent:language"],["eventCount"],aExact("eventName","language_changed"),start,end,10,top("eventCount")),
    realtime:()=>aReport(token,"runRealtimeReport",{metrics:metrics(["activeUsers"]),minuteRanges:[{name:"last30",startMinutesAgo:29,endMinutesAgo:0}]}),
    d1:()=>retention(1),d7:()=>retention(7),d30:()=>retention(30)
  };
  const reports={};
  // Limit concurrent Google subrequests and isolate individual report failures.
  const names=Object.keys(requests);
  for(let i=0;i<names.length;i+=4)await Promise.all(names.slice(i,i+4).map(async n=>{reports[n]=await requests[n]();}));
  const s=reports.summary, users=aValue(s),active=aValue(s,1),engagement=aValue(s,4);
  const event=(name,index)=>reports.events.status==="ok"?(reports.events.rows.find(r=>r.d[0]===name)?.m[index]??0):null;
  const rate=(a,b)=>a!==null&&b>0?a/b:null;
  const cohort=(name,day)=>{
    const r=reports[name];if(r.status!=="ok")return null;
    const rows=r.rows.filter(x=>Number(x.d[1])===day);
    if(!rows.length||rows.some(x=>x.m[0]===null||x.m[1]===null))return null;
    return rate(rows.reduce((s,x)=>s+x.m[0],0),rows.reduce((s,x)=>s+x.m[1],0));
  };
  return {state:Object.values(reports).every(r=>r.status==="ok"||r.status==="immature")?"ok":"partial",start,end,days,chartStart,generatedAt:new Date().toISOString(),
    summary:{users,active,newUsers:aValue(s,2),sessions:aValue(s,3),engagement:rate(engagement,active),today:aValue(reports.today),week:aValue(reports.week),month:aValue(reports.month),realtime:aValue(reports.realtime),learners:aValue(reports.learners),returnRate:rate(aValue(reports.returning),users),installs:event("pwa_install_detected",0),standalone:event("pwa_standalone_launch",0),mockUsers:event("mock_complete",0),lessonCompletions:event("lesson_complete",1),d1:cohort("d1",1),d7:cohort("d7",7),d30:cohort("d30",30)},reports};
}
function academyDashboard(email) {
  const html='<!doctype html><html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,nofollow"><title>SSS Robotics Admin Center | Academy</title><style>'+
  ':root{color-scheme:dark;--bg:#080b09;--line:#27372a;--muted:#a0ada2;--lime:#a3e635}*{box-sizing:border-box}body{margin:0;background:var(--bg);color:#edf3ed;font:14px/1.6 system-ui,sans-serif}.wrap{width:min(1240px,calc(100% - 32px));margin:auto}header{border-bottom:1px solid var(--line);padding:18px 0}header .wrap,.top,nav{display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap}.brand{font-weight:800;letter-spacing:.08em}small,p{color:var(--muted)}nav{justify-content:flex-start;margin:18px 0}a,button,select{color:#edf3ed;background:#111a13;border:1px solid var(--line);border-radius:8px;padding:9px 12px;text-decoration:none;font:inherit}a[aria-current]{color:var(--lime);border-color:var(--lime)}button{cursor:pointer}main{padding-bottom:40px}h1{font-size:clamp(25px,4vw,36px);margin:0}h2{font-size:15px}p{margin:6px 0}.grid{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:10px}.card,.panel{border:1px solid var(--line);border-radius:12px;background:#101812;padding:15px;min-width:0}.num{font:600 26px monospace;color:var(--lime);margin:8px 0}.panels{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px;margin-top:12px}.wide{grid-column:1/-1}.table-wrap{overflow-x:auto}table{width:100%;border-collapse:collapse}td,th{padding:8px;border-bottom:1px solid var(--line);text-align:left;overflow-wrap:anywhere}th{color:var(--muted)}#status{min-height:28px;margin:12px 0}#trend{display:flex;gap:3px;align-items:flex-end;min-height:140px;overflow-x:auto}.bar{flex:1;min-width:4px;background:var(--lime);border-radius:3px 3px 0 0}.note{color:var(--muted);margin-top:16px}a:focus-visible,button:focus-visible,select:focus-visible{outline:2px solid var(--lime);outline-offset:2px}@media(max-width:700px){.grid{grid-template-columns:repeat(2,minmax(0,1fr))}.panels{grid-template-columns:1fr}.card{padding:10px}.num{font-size:21px}}'+
  '</style></head><body><header><div class="wrap"><div class="brand">SSS ROBOTICS · ADMIN CENTER</div><small>'+esc(email)+'</small></div></header><main class="wrap"><nav aria-label="서비스"><a href="/admin/analytics">공식 홈페이지 · 아카이브</a><a aria-current="page" href="/admin/academy">아카데미</a><a href="/admin/gallery" style="color:#a3e635">갤러리 관리</a></nav><div class="top"><div><h1>ACADEMY ANALYTICS</h1><p>아카데미 전용 GA4 · 관리자 읽기 전용</p></div><div><label for="period">기간 </label><select id="period"><option value="7">최근 7일</option><option value="30" selected>최근 30일</option><option value="90">최근 90일</option><option value="all">전체 기간</option></select> <button id="refresh">새로고침</button></div></div><p id="status" role="status">통계 확인 중…</p><section class="grid" id="metrics" aria-label="주요 통계"></section><section class="panels" id="panels"><article class="panel wide"><h2>일별 활성 사용자 (최대 90일)</h2><div id="trend"></div><p id="trendStatus"></p></article></section><p class="note">동의 기반 GA4 데이터입니다. 방문자 수는 GA4 보고 ID 기준이며 회원 수나 실제 설치 대수와 다릅니다. PWA 설치 감지는 설치 이벤트를 보낸 사용자만 집계합니다. D1/D7/D30은 관찰이 끝난 코호트 기준이며, 데이터 제한·미성숙·API 실패는 —로 표시합니다. 기존 공식 홈페이지 D1 방문 통계와 합산하지 않습니다.</p></main>'+
  '<script>(()=>{const $=id=>document.getElementById(id);const metrics=[["users","기간 방문 사용자"],["newUsers","신규 사용자"],["active","기간 활성 사용자"],["today","DAU"],["week","WAU"],["month","MAU"],["realtime","실시간 활성 (30분)"],["learners","학습 기능 이용 사용자"],["sessions","세션"],["engagement","활성 사용자당 참여 시간","sec"],["returnRate","재방문 사용자 비율","pct"],["installs","PWA 설치 감지 사용자"],["standalone","PWA 단독 실행 사용자"],["mockUsers","모의고사 완료 사용자"],["lessonCompletions","레슨 완료 이벤트"],["d1","D1 유지율","pct"],["d7","D7 유지율","pct"],["d30","D30 유지율","pct"]];const tables=[["events","학습·PWA 이벤트"],["lessons","레슨 조회"],["devices","기기 · 운영체제"],["countries","국가"],["channels","유입 경로"],["languages","언어 변경"],["accuracy","문항별 제출 수 · 정답 합계"]];const make=(tag,txt)=>{const el=document.createElement(tag);if(txt!==undefined)el.textContent=txt;return el;};const fmt=(v,t)=>v==null?"—":t==="pct"?(v*100).toFixed(1)+"%":t==="sec"?Math.round(v)+"초":new Intl.NumberFormat("ko-KR").format(v);const values={};for(const [k,label,t] of metrics){const el=make("article");el.className="card";el.append(make("small",label));const n=make("div","—");n.className="num";values[k]=n;el.append(n);$("metrics").append(el);}const roots={};for(const [key,label] of tables){const el=make("article");el.className="panel";el.append(make("h2",label));const body=make("div");body.className="table-wrap";roots[key]=body;el.append(body);$("panels").append(el);}const states={limited:"GA4 데이터 제한",immature:"관찰 기간 부족",permission:"권한 확인 필요",quota:"GA4 할당량 제한",timezone_mismatch:"GA4 시간대 확인 필요",unavailable:"조회 실패"};function renderTable(key,r){const root=roots[key];root.replaceChildren();if(!r||r.status!=="ok"){root.append(make("p",states[r&&r.status]||"조회 대기"));return;}if(!r.rows.length){root.append(make("p","수집된 데이터 없음"));return;}const table=make("table"),head=make("thead"),hr=make("tr");const labels={events:["이벤트","사용자","횟수"],lessons:["레슨 경로","사용자","조회"],devices:["기기 / OS","사용자"],countries:["국가","사용자"],channels:["채널","세션"],languages:["언어","횟수"],accuracy:["문항","제출 수","정답 합계"]};for(const l of labels[key]){const th=make("th",l);th.scope="col";hr.append(th);}head.append(hr);table.append(head);const body=make("tbody");for(const row of r.rows){const tr=make("tr");tr.append(make("td",row.d.join(" / ")));for(const n of row.m)tr.append(make("td",fmt(n)));body.append(tr);}table.append(body);root.append(table);}function clear(){for(const n of Object.values(values))n.textContent="—";for(const r of Object.values(roots))r.replaceChildren(make("p","조회 대기"));$("trend").replaceChildren();$("trendStatus").textContent="";}let seq=0;async function load(){const id=++seq;clear();$("status").textContent="통계 갱신 중…";$("refresh").disabled=true;try{const res=await fetch("/api/academy/analytics?days="+encodeURIComponent($("period").value),{cache:"no-store",credentials:"same-origin"});const d=await res.json();if(id!==seq)return;if(!res.ok){$("status").textContent=d.error==="academy_credentials_missing"?"GA4 연결 설정 대기 · 관리자 Worker Secret 및 GA4 조회 권한 필요":"통계 조회 실패 · 관리자 권한 또는 GA4 연결 확인";return;}for(const [key,label,t] of metrics)values[key].textContent=fmt(d.summary[key],t);for(const [key] of tables)renderTable(key,d.reports[key]);const r=d.reports.daily;if(r.status==="ok"&&r.rows.length){const max=Math.max(1,...r.rows.map(x=>x.m[0]||0));for(const row of r.rows){if(row.m[0]==null)continue;const b=make("div");b.className="bar";b.style.height=Math.max(1,row.m[0]/max*135)+"px";b.title=row.d[0]+" : "+row.m[0];b.setAttribute("aria-label",b.title);$("trend").append(b);}$("trendStatus").textContent=d.chartStart+" ~ "+d.end+" · 날짜별 막대에 마우스를 올려 확인";}else $("trendStatus").textContent=r.status==="ok"?"수집된 데이터 없음":states[r.status]||"조회 불가";$("status").textContent=d.start+" ~ "+d.end+" · "+(d.state==="ok"?"조회 완료":"일부 조회 실패")+" · "+new Date(d.generatedAt).toLocaleString("ko-KR",{timeZone:"Asia/Seoul"})+" KST";}catch(_){if(id===seq)$("status").textContent="통계 조회 실패 · 연결 상태 확인";}finally{if(id===seq)$("refresh").disabled=false;}}$("period").addEventListener("change",load);$("refresh").addEventListener("click",load);load();})();</script></body></html>';
  return new Response(html,{headers:{"Content-Type":"text/html; charset=utf-8","Cache-Control":"no-store","X-Content-Type-Options":"nosniff","X-Frame-Options":"DENY","Referrer-Policy":"no-referrer","Content-Security-Policy":"default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; connect-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'"}});
}


/* Gallery: dedicated D1 and private R2; all routes called only after Access authorization. */
const GALLERY_MIME={"image/jpeg":20*1024*1024,"image/png":20*1024*1024,"image/webp":20*1024*1024,"video/mp4":25*1024*1024,"video/webm":25*1024*1024};
const galleryUUID=v=>typeof v==="string"&&/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/.test(v);
const galleryString=(v,n)=>typeof v==="string"?v.trim().slice(0,n):"";
const galleryLocale=(v,n)=>({ko:galleryString(v?.ko,n),en:galleryString(v?.en,n)});
function galleryYouTube(v){
 try {const u=new URL(v);if(u.protocol!=="https:"||u.username||u.password||u.port)return null;
 const h=u.hostname;let id=null;
 if(h==="youtu.be")id=u.pathname.split("/")[1];
 else if(["youtube.com","www.youtube.com","m.youtube.com"].includes(h))id=u.pathname==="/watch"?u.searchParams.get("v"):(/^\/(shorts|live|embed)\//.test(u.pathname)?u.pathname.split("/")[2]:null);
 return /^[A-Za-z0-9_-]{11}$/.test(id||"")?id:null;}catch{return null;}
}
async function galleryBody(request,limit){
 const declared=request.headers.get("content-length");if(declared!==null&&(!/^\d+$/.test(declared)||Number(declared)>limit))throw new Error("too_large");
 const reader=request.body?.getReader();if(!reader)throw new Error("invalid_body");
 const chunks=[];let total=0;try{while(true){const {done,value}=await reader.read();if(done)break;total+=value.byteLength;if(total>limit){await reader.cancel();throw new Error("too_large")}chunks.push(value)}}finally{reader.releaseLock()}
 const body=new Uint8Array(total);let offset=0;for(const c of chunks){body.set(c,offset);offset+=c.length}return body;
}
function gallerySignature(b,mime){
 const at=(i,s)=>Array.from(s).every((c,j)=>b[i+j]===c.charCodeAt(0));
 return mime==="image/jpeg"?b[0]===255&&b[1]===216&&b[2]===255:mime==="image/png"?b[0]===137&&at(1,"PNG")&&b[4]===13&&b[5]===10&&b[6]===26&&b[7]===10:mime==="image/webp"?at(0,"RIFF")&&at(8,"WEBP"):mime==="video/mp4"?at(4,"ftyp"):mime==="video/webm"?b[0]===26&&b[1]===69&&b[2]===223&&b[3]===163:false;
}
async function galleryNormalize(db,raw){
 const title=galleryLocale(raw?.title,160),description=galleryLocale(raw?.description,1500),date=galleryString(raw?.date,10);
 if(!title.ko||!title.en||!["simulation","robotics","research","events"].includes(raw?.category)||!/^\d{4}-\d{2}-\d{2}$/.test(date)||!Number.isFinite(Date.parse(date))||new Date(date).toISOString().slice(0,10)!==date||!Array.isArray(raw.media)||raw.media.length>40||!["draft","published"].includes(raw.status))throw Error("invalid_album");
 const archive={};for(const lang of ["ko","en"]){const path=galleryString(raw.archive?.[lang],300);if(path){const re=lang==="ko"?/^\/archive\/[a-z0-9-]+\/$/:/^\/en\/archive\/[a-z0-9-]+\/$/;if(!re.test(path))throw Error("invalid_archive");archive[lang]=path}}
 const media=[];for(const m of raw.media){const caption=galleryLocale(m?.caption,1000);if(m?.type==="youtube"){const id=galleryYouTube(m.url);if(!id)throw Error("invalid_youtube");media.push({type:"youtube",id,caption});continue}
 if(!galleryUUID(m?.assetId))throw Error("invalid_asset");const row=await db.prepare("SELECT mime FROM gallery_assets WHERE id=?").bind(m.assetId).first();if(!row)throw Error("unknown_asset");const type=row.mime.startsWith("image/")?"photo":"video";if(m.type!==type)throw Error("invalid_asset_type");
 const alt=galleryLocale(m.alt,200);if(type==="photo"&&(!alt.ko||!alt.en))throw Error("photo_alt_required");media.push({type,assetId:m.assetId,src:"/api/gallery/media/"+m.assetId,caption,alt});}
 if(raw.status==="published"&&!media.length)throw Error("media_required");
 const coverIndex=Number.isInteger(raw.coverIndex)&&raw.coverIndex>=0&&raw.coverIndex<media.length?raw.coverIndex:0;
 const coverMedia=media[coverIndex];const cover=coverMedia?.type==="photo"?coverMedia.src:coverMedia?.type==="youtube"?"https://i.ytimg.com/vi/"+coverMedia.id+"/hqdefault.jpg":undefined;
 return {title,description,date,category:raw.category,archive,media,coverIndex,...(cover?{cover}:{})};
}
async function galleryAdmin(request,env,url){
 const path=url.pathname,method=request.method,db=env.GALLERY_DB,bucket=env.GALLERY_MEDIA;
 if(!db||!bucket)return json({error:"gallery_bindings_missing"},503);
 if(!["GET","POST","PUT","DELETE"].includes(method))return json({error:"method_not_allowed"},405);
 if(method!=="GET"&&(request.headers.get("Origin")!==url.origin||request.headers.get("X-Gallery-Request")!=="1"))return json({error:"origin_not_allowed"},403);
 try{
 if(path==="/api/admin/gallery/albums"&&method==="GET"){const {results}=await db.prepare("SELECT id,status,payload,revision FROM gallery_albums ORDER BY updated_at DESC").all();return json(results.map(x=>({...JSON.parse(x.payload),id:x.id,status:x.status,revision:x.revision})))}
 if(path==="/api/admin/gallery/upload"&&method==="POST"){
 const mime=(request.headers.get("content-type")||"").toLowerCase();if(!Object.hasOwn(GALLERY_MIME,mime))return json({error:"unsupported_media"},415);
 const bytes=await galleryBody(request,GALLERY_MIME[mime]);if(!gallerySignature(bytes,mime))return json({error:"invalid_media_signature"},415);
 const id=crypto.randomUUID();await bucket.put(id,bytes,{httpMetadata:{contentType:mime}});
 try{await db.prepare("INSERT INTO gallery_assets(id,mime,bytes) VALUES(?,?,?)").bind(id,mime,bytes.byteLength).run()}catch(e){await bucket.delete(id);throw e}
 return json({assetId:id,type:mime.startsWith("image/")?"photo":"video"},201);
 }
 if(path==="/api/admin/gallery/albums"&&method==="POST"){
 const raw=JSON.parse(new TextDecoder().decode(await galleryBody(request,400000)));const payload=await galleryNormalize(db,raw);const id=crypto.randomUUID();await db.prepare("INSERT INTO gallery_albums(id,status,payload) VALUES(?,?,?)").bind(id,raw.status,JSON.stringify(payload)).run();return json({id,revision:1},201)}
 const id=path.match(/^\/api\/admin\/gallery\/albums\/([^/]+)$/)?.[1];
 if(galleryUUID(id)&&method==="PUT"){const raw=JSON.parse(new TextDecoder().decode(await galleryBody(request,400000)));if(!Number.isInteger(raw.revision)||raw.revision<1)return json({error:"invalid_revision"},400);const payload=await galleryNormalize(db,raw);const r=await db.prepare("UPDATE gallery_albums SET status=?,payload=?,revision=revision+1,updated_at=CURRENT_TIMESTAMP WHERE id=? AND revision=?").bind(raw.status,JSON.stringify(payload),id,raw.revision).run();return r.meta.changes?json({id,revision:raw.revision+1}):json({error:"revision_conflict"},409)}
 if(galleryUUID(id)&&method==="DELETE"){const rev=Number(url.searchParams.get("revision"));if(!Number.isInteger(rev)||rev<1)return json({error:"invalid_revision"},400);const r=await db.prepare("DELETE FROM gallery_albums WHERE id=? AND revision=?").bind(id,rev).run();return r.meta.changes?json({deleted:true}):json({error:"revision_conflict"},409)}
 return json({error:"not_found"},404);
 }catch(e){const known=["too_large","invalid_body","invalid_album","invalid_archive","invalid_youtube","invalid_asset","unknown_asset","invalid_asset_type","photo_alt_required","media_required"];if(e.message==="too_large")return json({error:"too_large"},413);if(known.includes(e.message)||e instanceof SyntaxError)return json({error:known.includes(e.message)?e.message:"invalid_json"},400);return json({error:"gallery_unavailable"},503)}
}

function galleryDashboard(){return new Response("<!doctype html><html lang=\"ko\"><head><meta charset=\"utf-8\"><meta name=\"viewport\" content=\"width=device-width,initial-scale=1\"><meta name=\"robots\" content=\"noindex,nofollow\"><title>갤러리 관리 | SSS Robotics</title><style>body{margin:0;background:#080b09;color:#edf3ed;font:15px/1.5 system-ui,sans-serif}main{max-width:960px;margin:auto;padding:24px}nav,section,.item{display:grid;gap:12px}nav{display:flex;flex-wrap:wrap;margin-bottom:24px}a{color:#a3e635}section,.item{border:1px solid #344538;border-radius:12px;padding:16px;margin-bottom:16px}label{display:grid;gap:5px}input,textarea,select,button{box-sizing:border-box;font:inherit;color:#edf3ed;background:#141d16;border:1px solid #52654c;border-radius:8px;padding:10px;min-width:0}button{cursor:pointer}button:disabled{opacity:.5}button:focus-visible,input:focus-visible,textarea:focus-visible{outline:2px solid #a3e635}#drop{padding:20px;border:1px dashed #729653;border-radius:8px}#media{display:grid;gap:10px}#message{min-height:2em;color:#b8e990;overflow-wrap:anywhere}.item strong{overflow-wrap:anywhere}.actions{display:flex;flex-wrap:wrap;gap:8px}#publish{background:#2c4419;color:#d8f6b3}.pair{display:grid;grid-template-columns:1fr 1fr;gap:12px}@media(max-width:640px){main{padding:16px}.pair{grid-template-columns:1fr}}</style></head><body><main><nav><a href=\"/admin/analytics\">공식 홈페이지 · 아카이브</a><a href=\"/admin/academy\">아카데미</a><a aria-current=\"page\" href=\"/admin/gallery\">갤러리 관리</a></nav><h1>갤러리 관리</h1><p>사진, YouTube 링크 및 직접 촬영한 영상을 앨범으로 관리합니다.</p><p id=\"message\" role=\"status\"></p><section><h2>등록된 앨범</h2><button id=\"new\" type=\"button\">+ 새 앨범</button><div id=\"albums\" class=\"actions\"></div></section><section><h2 id=\"editorTitle\">새 앨범</h2><form id=\"editor\"><div class=\"pair\"><label>한국어 제목<input id=\"titleKo\" maxlength=\"160\" required></label><label>영어 제목<input id=\"titleEn\" maxlength=\"160\" required></label><label>한국어 설명<textarea id=\"descriptionKo\" maxlength=\"1500\"></textarea></label><label>영어 설명<textarea id=\"descriptionEn\" maxlength=\"1500\"></textarea></label><label>날짜<input id=\"date\" type=\"date\" required></label><label>카테고리<select id=\"category\"><option value=\"simulation\">시뮬레이션</option><option value=\"robotics\">실물 로봇</option><option value=\"research\">연구 활동</option><option value=\"events\">현장·행사</option></select></label><label>한국어 연구노트 경로<input id=\"archiveKo\" placeholder=\"/archive/slug/\"></label><label>영어 연구노트 경로<input id=\"archiveEn\" placeholder=\"/en/archive/slug/\"></label></div><h3>사진 및 영상</h3><div id=\"drop\"><label>파일 선택 또는 드래그 앤 드롭<input id=\"files\" type=\"file\" multiple accept=\"image/jpeg,image/png,image/webp,video/mp4,video/webm\"></label><small>사진 20MB / 영상 25MB 이하 · 앨범당 최대 40개 · 사진은 웹용 WebP로 변환됩니다.</small></div><label>YouTube URL<input id=\"youtube\" type=\"url\" placeholder=\"https://www.youtube.com/watch?v=...\"></label><button id=\"addYoutube\" type=\"button\">+ YouTube 추가</button><div id=\"media\"></div><label>대표 미디어<select id=\"cover\"></select></label><div class=\"actions\"><button id=\"draft\" type=\"button\">임시 저장</button><button id=\"publish\" type=\"button\">갤러리 게시</button><button id=\"delete\" type=\"button\" hidden>앨범 삭제</button></div><p>공개 권한을 확인한 미디어만 등록하세요. 사진에는 한·영 대체 텍스트가 필요합니다. 파일은 앨범 게시 전까지 비공개입니다.</p></form></section></main><script>\n(()=>{\"use strict\";const $=id=>document.getElementById(id),list=$(\"albums\"),msg=$(\"message\"),form=$(\"editor\");let entries=[],current=null,media=[],busy=false;\nconst safe=(tag,t)=>{const e=document.createElement(tag);if(t)e.textContent=t;return e};\nconst notice=t=>msg.textContent=t;\nasync function api(path,options={}){const res=await fetch(\"/api/admin/gallery/\"+path,{...options,credentials:\"same-origin\",cache:\"no-store\",headers:{\"X-Gallery-Request\":\"1\",...(options.headers||{})}});const data=await res.json();if(!res.ok)throw Error(data.error||\"HTTP \"+res.status);return data}\nconst fields=[\"title\",\"description\",\"archive\"];function locale(key){return {ko:$(key+\"Ko\").value,en:$(key+\"En\").value}}\nfunction setBusy(v){busy=v;form.querySelectorAll(\"button,input,select,textarea\").forEach(x=>x.disabled=v);list.querySelectorAll(\"button\").forEach(x=>x.disabled=v);$(\"new\").disabled=v}\nfunction itemInput(label,val,fn){const l=safe(\"label\",label),i=safe(\"input\");i.value=val||\"\";i.maxLength=label.includes(\"대체\")?200:1000;i.addEventListener(\"input\",()=>fn(i.value));l.append(i);return l}\nfunction render(){const root=$(\"media\");root.replaceChildren();media.forEach((m,i)=>{const row=safe(\"div\");row.className=\"item\";row.append(safe(\"strong\",(i+1)+\". \"+m.type+\" · \"+(m.name||m.url||m.assetId)));const tools=safe(\"div\");for(const [label,fn] of [[\"↑\",()=>{if(i>0){[media[i-1],media[i]]=[media[i],media[i-1]];render()}}],[\"↓\",()=>{if(i<media.length-1){[media[i+1],media[i]]=[media[i],media[i+1]];render()}}],[\"제거\",()=>{media.splice(i,1);render()}]]){const b=safe(\"button\",label);b.type=\"button\";b.addEventListener(\"click\",fn);tools.append(b)}row.append(tools);for(const lang of [\"ko\",\"en\"]){m.caption||={};row.append(itemInput(\"설명 \"+lang,m.caption[lang],v=>m.caption[lang]=v));if(m.type===\"photo\"){m.alt||={};row.append(itemInput(\"대체 텍스트 \"+lang,m.alt[lang],v=>m.alt[lang]=v))}}root.append(row)});const sel=$(\"cover\"),old=Number(sel.value||0);sel.replaceChildren();media.forEach((m,i)=>{const o=safe(\"option\",(i+1)+\". \"+m.type);o.value=i;sel.append(o)});sel.value=String(Math.min(old,Math.max(0,media.length-1)));if(busy)setBusy(true)}\nfunction edit(a){current=a||null;for(const f of fields)for(const lang of [\"Ko\",\"En\"])$(f+lang).value=a?.[f]?.[lang.toLowerCase()]||\"\";$(\"date\").value=a?.date||new Intl.DateTimeFormat(\"sv-SE\",{timeZone:\"Asia/Seoul\",year:\"numeric\",month:\"2-digit\",day:\"2-digit\"}).format(new Date());$(\"category\").value=a?.category||\"simulation\";media=(a?.media||[]).map(m=>({...m,...(m.type===\"youtube\"?{url:\"https://www.youtube.com/watch?v=\"+m.id}:{})}));render();$(\"cover\").value=String(a?.coverIndex||0);$(\"editorTitle\").textContent=a?\"앨범 수정 · \"+a.status:\"새 앨범\";$(\"delete\").hidden=!a;notice(\"\")}\nasync function refresh(){entries=await api(\"albums\");list.replaceChildren();for(const a of entries){const b=safe(\"button\",a.title.ko+\" · \"+(a.status===\"published\"?\"공개\":\"임시 저장\"));b.type=\"button\";b.addEventListener(\"click\",()=>edit(a));list.append(b)}if(!entries.length)list.append(safe(\"p\",\"등록된 앨범 없음\"))}\n$(\"new\").addEventListener(\"click\",()=>edit(null));$(\"addYoutube\").addEventListener(\"click\",()=>{const url=$(\"youtube\").value.trim();if(!url||media.length>=40)return;media.push({type:\"youtube\",url,caption:{}});$(\"youtube\").value=\"\";render()});\nasync function optimize(file){if(!file.type.startsWith(\"image/\"))return file;const bitmap=await createImageBitmap(file);try{const scale=Math.min(1,1800/Math.max(bitmap.width,bitmap.height));const canvas=document.createElement(\"canvas\");canvas.width=Math.max(1,Math.round(bitmap.width*scale));canvas.height=Math.max(1,Math.round(bitmap.height*scale));canvas.getContext(\"2d\").drawImage(bitmap,0,0,canvas.width,canvas.height);const blob=await new Promise(resolve=>canvas.toBlob(resolve,\"image/webp\",.86));if(!blob)throw Error(\"image_encoding_failed\");return blob}finally{bitmap.close()}}\nasync function upload(files){if(busy||!files.length)return;if(media.length+files.length>40){notice(\"앨범당 최대 40개입니다.\");return}setBusy(true);try{for(const file of files){if(![\"image/jpeg\",\"image/png\",\"image/webp\",\"video/mp4\",\"video/webm\"].includes(file.type)||file.size>(file.type.startsWith(\"image/\")?20:25)*1024*1024)throw Error(\"지원 형식 또는 용량 초과: \"+file.name);notice(\"업로드 중: \"+file.name);const blob=await optimize(file);const data=await api(\"upload\",{method:\"POST\",headers:{\"Content-Type\":blob.type},body:blob});media.push({...data,name:file.name,caption:{},alt:{}});render()}notice(\"업로드 완료. 앨범을 저장해야 등록됩니다.\")}catch(e){notice(\"업로드 오류: \"+e.message)}finally{setBusy(false);$(\"files\").value=\"\"}}\n$(\"files\").addEventListener(\"change\",e=>upload([...e.target.files]));const drop=$(\"drop\");drop.addEventListener(\"dragover\",e=>e.preventDefault());drop.addEventListener(\"drop\",e=>{e.preventDefault();upload([...e.dataTransfer.files])});\nasync function save(status){if(busy||!form.reportValidity())return;if(status===\"published\"&&!confirm(\"이 앨범을 일반 방문자에게 공개할까요?\"))return;setBusy(true);try{const data=await api(\"albums\"+(current?\"/\"+current.id:\"\"),{method:current?\"PUT\":\"POST\",headers:{\"Content-Type\":\"application/json\"},body:JSON.stringify({title:locale(\"title\"),description:locale(\"description\"),archive:locale(\"archive\"),category:$(\"category\").value,date:$(\"date\").value,media,coverIndex:Number($(\"cover\").value||0),status,revision:current?.revision})});await refresh();edit(entries.find(a=>a.id===data.id));notice(status===\"published\"?\"공개 저장 완료\":\"임시 저장 완료\")}catch(e){notice(\"저장 실패: \"+e.message)}finally{setBusy(false)}}\nform.addEventListener(\"submit\",e=>e.preventDefault());$(\"draft\").addEventListener(\"click\",()=>save(\"draft\"));$(\"publish\").addEventListener(\"click\",()=>save(\"published\"));$(\"delete\").addEventListener(\"click\",async()=>{if(!current||busy||!confirm(\"앨범을 삭제할까요? 공개 목록에서 즉시 제거됩니다.\"))return;setBusy(true);try{await api(\"albums/\"+current.id+\"?revision=\"+current.revision,{method:\"DELETE\"});await refresh();edit(null);notice(\"앨범 삭제 완료\")}catch(e){notice(\"삭제 실패: \"+e.message)}finally{setBusy(false)}});edit(null);refresh().catch(e=>notice(\"불러오기 실패: \"+e.message));})();\n</script></body></html>",{headers:{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff','X-Frame-Options':'DENY','Content-Security-Policy':"default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'"}})}

export default {
  async fetch(request, env, ctx) {
    const email = await authorized(ctx, env);
    if (!email) return new Response("Access denied. Configure Cloudflare Access and ADMIN_EMAIL.", {
      status:403,headers:{"Content-Type":"text/plain; charset=utf-8","Cache-Control":"no-store"}
    });
    const url = new URL(request.url);
    if (url.pathname.startsWith("/api/admin/gallery/")) return galleryAdmin(request,env,url);
    if (request.method !== "GET") return json({error:"method_not_allowed"},405);
    if (["/admin/gallery","/admin/gallery/"].includes(url.pathname)) return galleryDashboard();
    if (url.pathname === "/" || url.pathname === "/admin/analytics" || url.pathname === "/admin/analytics/") return dashboard(email);
    if (url.pathname === "/admin/academy" || url.pathname === "/admin/academy/") return academyDashboard(email);
    if (url.pathname === "/api/academy/analytics") {
      const days = url.searchParams.get("days") || "30";
      if (!["7","30","90","all"].includes(days)) return json({error:"invalid_period"},400);
      if (!env.ACADEMY_GA_SERVICE_ACCOUNT) return json({error:"academy_credentials_missing"},503);
      try { return json(await getAcademyStats(env,days)); }
      catch (_) { return json({error:"academy_analytics_unavailable"},502); }
    }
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
