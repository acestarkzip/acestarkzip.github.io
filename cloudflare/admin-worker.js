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
const ADMIN_SHELL_CSS=String.raw`:root{--bg:#080b09;--s1:#0e1611;--s2:#131d16;--s3:#1a261d;--line:#26352a;--line2:#3a4d3d;--text:#edf3ed;--text2:#c5d0c2;--muted:#8d9b8c;--accent:#76b900;--accent2:#a3e635;--accentbg:#1f3016;--ink:#d8f6b3;--warn:#f5c26b;--warnbg:#2e2512;--danger:#ff8a80;--dangerbg:#2d1513;--ok:#9be38a;--r:14px;--rs:9px;--ctl:42px;--mono:"DM Mono",ui-monospace,SFMono-Regular,Menlo,monospace;--sans:"Pretendard Variable",Pretendard,-apple-system,BlinkMacSystemFont,"Segoe UI",system-ui,sans-serif}
*{box-sizing:border-box}html{-webkit-text-size-adjust:100%}body{margin:0;background:var(--bg);color:var(--text);font:15px/1.5 var(--sans)}
a{color:var(--accent2)}button,input,select,textarea{font:inherit;color:inherit}
:focus-visible{outline:2px solid var(--accent2);outline-offset:2px}
.sr{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap}
.wrap{width:min(1240px,100% - 32px);margin-inline:auto}
header.top{position:sticky;top:0;z-index:20;background:rgba(8,11,9,.92);backdrop-filter:blur(12px);border-bottom:1px solid var(--line)}
.top-in{display:flex;align-items:center;justify-content:space-between;gap:12px;min-height:56px}
.brand{font:12px var(--mono);letter-spacing:.12em;color:var(--accent2);white-space:nowrap}
.top small{color:var(--muted);font-size:12px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
nav.tabs{display:flex;gap:4px;overflow-x:auto;scrollbar-width:none;border-bottom:1px solid var(--line)}
nav.tabs a{flex:0 0 auto;padding:12px 14px;color:var(--muted);text-decoration:none;font-size:14px;border-bottom:2px solid transparent}
nav.tabs a[aria-current]{color:var(--text);border-color:var(--accent2)}
nav.tabs a.ext{margin-left:auto}
.admin-identity{display:flex;align-items:center;gap:12px;min-width:0}.admin-logo{width:64px;height:64px;object-fit:contain;flex:none}.admin-brand-copy{display:flex;flex-direction:column;gap:3px;min-width:0}.admin-brand-name{font:750 23px/1.2 var(--sans);color:var(--text);letter-spacing:-.025em}.admin-brand-caption{font:600 12px/1.4 var(--sans);color:var(--muted)}.admin-brand-caption strong{color:var(--accent2);font-weight:600}.admin-actions{display:flex;align-items:center;gap:12px;min-width:0}.admin-account-return{display:inline-flex;align-items:center;justify-content:center;gap:7px;min-height:42px;padding:0 14px;border:1px solid var(--line2);border-radius:var(--rs);background:var(--s2);color:var(--text);font:600 13px/1.4 var(--sans);text-decoration:none;white-space:nowrap}.admin-account-return:hover{background:var(--s3);border-color:var(--accent2)}header.top .top-in{min-height:88px;padding:8px 0}.wrap{width:min(1240px,calc(100% - 32px))}
@media(max-width:800px){.admin-actions small{display:none!important}}
@media(max-width:640px){header.top .top-in{min-height:68px;gap:8px;padding:8px 0}.admin-identity{gap:7px}.admin-logo{width:44px;height:44px}.admin-brand-name{font-size:17px}.admin-brand-caption{font-size:10px}.admin-account-return{padding:0 10px;font-size:12px;min-height:40px}.wrap{width:calc(100% - 24px)}}
@media(max-width:360px){.admin-brand-name{font-size:15px}.admin-logo{width:36px;height:36px}.admin-account-return{padding:0 7px;font-size:11px}}
`;
function adminShell(email,active){
 const tabs=[["analytics","공식 홈페이지 · 아카이브"],["academy","아카데미"],["gallery","갤러리 관리"],["projects","프로젝트 구성"]];
 return '<header class="top"><div class="wrap top-in"><div class="admin-identity"><img class="admin-logo" src="https://www.sssrobotics.com/images/optimized/sss-robotics-logo-96.webp" alt="" width="64" height="64" referrerpolicy="no-referrer"><div class="admin-brand-copy"><span class="admin-brand-name">S급로봇연구소</span><span class="admin-brand-caption"><strong>운영 관리 센터</strong> · SSS Robotics</span></div></div><div class="admin-actions"><small>'+esc(email)+'</small><a class="admin-account-return" href="https://www.sssrobotics.com/account/#adminOverview" aria-label="회원·서비스 관리자 센터로 돌아가기"><span aria-hidden="true">←</span> 관리자 센터</a></div></div></header><div class="wrap"><nav class="tabs" aria-label="서비스">'+tabs.map(([key,label])=>'<a '+(key===active?'aria-current="page" ':'')+'href="/admin/'+key+'">'+label+'</a>').join("")+(active==="gallery"?'<a class="ext" href="https://www.sssrobotics.com/gallery/" target="_blank" rel="noopener">공개 갤러리 ↗</a>':active==="projects"?'<a class="ext" href="https://www.sssrobotics.com/projects/" target="_blank" rel="noopener">공개 프로젝트 ↗</a>':"")+'</nav></div>';
}
const ADMIN_ANALYTICS_CSS=ADMIN_SHELL_CSS+String.raw`
header.top{padding:0;display:block;margin:0}.top-in{flex-wrap:nowrap!important}.top .brand{font:12px var(--mono);letter-spacing:.12em;color:var(--accent2)}.top small{margin:0}
nav.tabs{justify-content:flex-start;flex-wrap:nowrap;margin:0;gap:4px}nav.tabs a{background:transparent;border:0;border-radius:0;border-bottom:2px solid transparent;padding:12px 14px}nav.tabs a[aria-current]{border-bottom-color:var(--accent2);color:var(--text)}
main.wrap{padding:20px 0 56px}main .top{display:flex;align-items:flex-end;justify-content:space-between;gap:12px;flex-wrap:wrap;margin:0 0 18px}
h1{font-size:clamp(22px,3vw,28px);margin:0;letter-spacing:-.02em}h2{font-size:16px;letter-spacing:-.01em}main .top p{margin:4px 0 0;font-size:14px;color:var(--muted)}
.controls{display:flex;align-items:center;flex-wrap:wrap;gap:8px;margin:0}select,button{font:600 14px var(--sans);min-height:42px;padding:0 14px;background:var(--s2);color:var(--text);border:1px solid var(--line2);border-radius:var(--rs)}button:hover:not(:disabled){background:var(--s3);border-color:#5e7a58}button:disabled{opacity:.55}
.grid{grid-template-columns:repeat(6,minmax(0,1fr));gap:10px}.card,.panel{background:var(--s1);border:1px solid var(--line);border-radius:var(--r);padding:14px 16px;min-width:0}.card{min-height:106px}.label,.card small{font:13px/1.5 var(--sans);letter-spacing:0;color:var(--muted)}.num{font:700 clamp(23px,3vw,30px)/1.25 var(--sans);font-variant-numeric:tabular-nums;color:var(--text);margin:8px 0 3px}.sub,.metric-note{font:12px/1.5 var(--sans);color:var(--muted);overflow-wrap:anywhere}
.panels{gap:12px;margin-top:18px}.panel{overflow:hidden}.panel h2{margin:0 0 12px;font-size:15px}.wide{grid-column:1/-1}.table-wrap{max-width:100%;overflow:auto}table{width:100%;border-collapse:collapse;font:13px/1.5 var(--sans)}td,th{padding:10px 8px;overflow-wrap:anywhere;border-color:var(--line);vertical-align:top}th{font:600 12px/1.5 var(--sans);color:var(--muted);text-align:left}td:not(:first-child),th:not(:first-child){text-align:right;font-variant-numeric:tabular-nums;font-family:var(--sans)}tbody tr:hover{background:var(--s2)}
.chart,#trend{display:flex;align-items:stretch;height:190px;min-height:0;gap:4px;overflow-x:auto;padding:8px 0 4px;border-bottom:1px solid var(--line)}.col{min-width:12px;flex:1;height:100%;display:flex;flex-direction:column;align-items:center;justify-content:flex-end;gap:5px}.bar{width:min(100%,22px);flex:none;min-height:0;background:var(--accent);border-radius:4px 4px 0 0}.col small{font:10px/1.5 var(--sans);color:var(--muted);transform:none;white-space:nowrap;min-height:15px}.track{background:var(--s3)}.fill{background:var(--accent2)}
.note,#status,#msg{font:13px/1.6 var(--sans);color:var(--muted);overflow-wrap:anywhere}.note{border:1px solid var(--line);background:var(--s1);border-radius:var(--rs);padding:12px;margin:14px 0 0}#status,#msg{margin:0 0 14px;min-height:22px}.status-error{color:var(--danger)!important}.status-limited{color:var(--warn)!important}
.metric-group{margin:18px 0}.metric-group h2{font-size:16px;margin:0 0 10px}.metric-group .grid{grid-template-columns:repeat(4,minmax(0,1fr))}.metric-note{margin-top:6px;min-height:18px}.diagnostics summary{cursor:pointer;font-weight:600;color:var(--text2)}.diagnostics ul{margin:12px 0 0;padding-left:20px}.diagnostics li{margin:6px 0}.diagnostics[hidden]{display:none}
@media(max-width:1100px){.grid{grid-template-columns:repeat(3,minmax(0,1fr))}}
@media(max-width:640px){.wrap{width:calc(100% - 24px)}.top small{display:none}.grid,.metric-group .grid{grid-template-columns:repeat(2,minmax(0,1fr))}.card,.panel{padding:12px;min-height:0}.panels{grid-template-columns:minmax(0,1fr)}.wide{grid-column:auto}.controls{width:100%;margin:0}.controls select{flex:1;min-width:0}.panel table{display:table;min-width:0}.panel td,.panel th{white-space:normal;overflow-wrap:anywhere}.chart,#trend{height:155px}}
@media(prefers-reduced-motion:reduce){*{scroll-behavior:auto!important;transition:none!important}}
`;
function dashboard(email) {
  const html=[
'<!doctype html><html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,nofollow"><title>방문자 분석 | S급로봇연구소 운영 관리 센터</title>',
'<style>:root{color-scheme:dark;--bg:#080b09;--line:#27372a;--muted:#89958b;--green:#76b900;--lime:#a3e635}*{box-sizing:border-box}body{margin:0;background:radial-gradient(ellipse at 15% 0%,#18260d,var(--bg) 45%);color:#edf3ed;font:14px/1.5 system-ui,sans-serif}.wrap{width:min(1240px,calc(100% - 32px));margin:auto}header{border-bottom:1px solid var(--line);padding:20px 0}.head{display:flex;justify-content:space-between;align-items:center;gap:16px}.brand{font-weight:800;letter-spacing:.1em}.brand small{display:block;color:var(--muted);font:9px monospace}.who{color:var(--muted);font-size:11px;text-align:right}main{padding:32px 0 56px}.top{display:flex;justify-content:space-between;align-items:end;gap:16px;margin-bottom:18px}.eyebrow{font:10px monospace;color:var(--lime);letter-spacing:.15em}h1{font-size:clamp(26px,4vw,38px);margin:8px 0}p{color:var(--muted);margin:0}.controls{display:flex;gap:8px}select,button{background:#111a13;color:#edf3ed;border:1px solid var(--line);border-radius:8px;padding:9px 12px}button{cursor:pointer;color:var(--lime)}#msg{min-height:24px;color:var(--muted);font-size:11px}.grid{display:grid;grid-template-columns:repeat(6,1fr);gap:10px}.card,.panel{background:linear-gradient(145deg,#121b14,#0a100c);border:1px solid var(--line);border-radius:11px}.card{padding:15px;min-height:112px}.label{font:9px monospace;color:var(--muted);letter-spacing:.08em}.num{font:600 clamp(23px,3vw,32px) monospace;color:var(--lime);margin-top:12px}.sub{font-size:10px;color:var(--muted)}.panels{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px;margin-top:12px}.panel{padding:16px;min-width:0}.panel h2{font-size:13px;margin:0 0 14px}.chart{height:190px;display:flex;align-items:end;gap:4px;border-bottom:1px solid var(--line);padding:6px 0}.col{flex:1;min-width:0;height:100%;display:flex;flex-direction:column;justify-content:end;align-items:center;gap:5px}.bar{width:min(100%,14px);min-height:2px;background:linear-gradient(var(--lime),var(--green));border-radius:4px 4px 0 0}.col small{font:8px monospace;color:var(--muted);transform:rotate(-35deg)}.lang{display:flex;justify-content:space-between;margin:16px 0 6px;font-size:12px}.track{height:8px;background:#1b281e;border-radius:8px;overflow:hidden}.fill{height:100%;background:var(--lime)}table{width:100%;border-collapse:collapse;font-size:12px}td,th{padding:10px 6px;border-bottom:1px solid var(--line);text-align:left}th{font:9px monospace;color:var(--muted)}td:last-child,th:last-child{text-align:right;font-family:monospace}code{overflow-wrap:anywhere;color:#c9dfc9}.note{margin-top:14px;padding:12px;border:1px solid #33442b;border-radius:8px;color:var(--muted);font-size:11px}.wide{grid-column:1/-1}.empty{color:var(--muted);text-align:center;padding:15px}@media(max-width:900px){.grid{grid-template-columns:repeat(3,1fr)}}@media(max-width:620px){.top{display:block}.controls{margin-top:14px}.grid{grid-template-columns:repeat(2,1fr);gap:7px}.card{padding:12px}.panels{grid-template-columns:1fr}.who{max-width:120px;overflow-wrap:anywhere}.wide{grid-column:auto}}.panel{overflow:hidden}.panel table{max-width:100%}@media(max-width:620px){.panel{padding:12px}.panel table{display:block;width:100%;overflow-x:auto;-webkit-overflow-scrolling:touch;overscroll-behavior-x:contain}.panel th,.panel td{white-space:nowrap}.panel td code{white-space:normal;overflow-wrap:anywhere}.chart{height:155px}}</style><style>'+ADMIN_ANALYTICS_CSS+'</style></head><body>',
adminShell(email,"analytics"),
'<main class="wrap"><div class="top"><div><h1>방문자 분석</h1><p>SSS Robotics 웹사이트 방문 및 페이지 이용 현황</p></div><div class="controls"><select id="days" aria-label="조회 기간"><option value="7">최근 7일</option><option value="30" selected>최근 30일</option><option value="90">최근 90일</option></select><button id="refresh">새로고침 ↻</button></div></div>',
'<div id="msg" role="status">통계 데이터를 불러오는 중입니다.</div><section class="grid">',
'<article class="card"><div class="label">최근 12개월 방문자</div><div class="num" id="total">—</div><div class="sub">최근 12개월 순방문 브라우저</div></article>',
'<article class="card"><div class="label">오늘 방문자</div><div class="num" id="today">—</div><div class="sub">오늘 순방문 브라우저</div></article>',
'<article class="card"><div class="label">어제 방문자</div><div class="num" id="yesterday">—</div><div class="sub">어제 순방문 브라우저</div></article>',
'<article class="card"><div class="label">최근 12개월 조회</div><div class="num" id="views">—</div><div class="sub">최근 12개월 페이지 조회</div></article>',
'<article class="card"><div class="label">오늘 페이지 조회</div><div class="num" id="todayViews">—</div><div class="sub">오늘 페이지 조회</div></article><article class="card"><div class="label">모바일 조회 비율</div><div class="num" id="mobileShare">—</div><div class="sub" id="mobileShareSub">기기 분류 표본을 확인 중입니다.</div></article></section>',
'<section class="panels"><article class="panel"><h2>일별 방문자 · <span id="rangeLabel">30일</span></h2><div class="chart" id="chart"></div></article>',
'<article class="panel"><h2>언어별 조회</h2><div id="langs"></div><div class="note">페이지 경로의 /en/ 여부로 한국어·영어를 구분합니다.</div></article>',
'<article class="panel"><h2>국가별 방문</h2><table><thead><tr><th>COUNTRY</th><th>VISITORS</th><th>VIEWS</th></tr></thead><tbody id="countries"></tbody></table><div class="note" id="geoCoverage">국가 정보가 확인된 조회 표본을 계산 중입니다.</div></article>',
'<article class="panel"><h2>도시·지역</h2><table><thead><tr><th>LOCATION</th><th>VISITORS</th><th>VIEWS</th></tr></thead><tbody id="cities"></tbody></table></article>',
'<article class="panel"><h2>기기 유형</h2><table><thead><tr><th>DEVICE</th><th>VISITORS</th><th>VIEWS</th></tr></thead><tbody id="devices"></tbody></table></article>',
'<article class="panel"><h2>브라우저</h2><table><thead><tr><th>BROWSER</th><th>VISITORS</th><th>VIEWS</th></tr></thead><tbody id="browsers"></tbody></table></article>',
'<article class="panel"><h2>운영체제</h2><table><thead><tr><th>OS</th><th>VISITORS</th><th>VIEWS</th></tr></thead><tbody id="os"></tbody></table></article>',
'<article class="panel"><h2>유입 경로</h2><table><thead><tr><th>SOURCE</th><th>VISITORS</th><th>VIEWS</th></tr></thead><tbody id="sources"></tbody></table></article>',
'<article class="panel"><h2>기술 주제</h2><table><thead><tr><th>TOPIC</th><th>VISITORS</th><th>VIEWS</th></tr></thead><tbody id="categories"></tbody></table><div class="note">기술 아카이브 URL의 제목·경로를 기준으로 주제를 분류합니다.</div></article><article class="panel"><h2>모바일 이용 현황</h2><div class="num" id="mobileShareLarge">—</div><div class="sub" id="mobileShareDetail">기기 분류 표본을 확인 중입니다.</div><div class="note">모바일 비율은 기기 유형이 확인된 페이지 조회 내에서 계산합니다. 전체 조회 중 기기 정보가 확인된 비율도 함께 표시하며, 과거에 기기 정보 없이 저장된 기록은 모바일·데스크톱 어느 쪽으로도 추정하지 않습니다.</div></article><article class="panel wide"><h2>인기 페이지</h2><table><thead><tr><th>PAGE PATH</th><th>PAGE VIEWS</th></tr></thead><tbody id="top"><tr><td colspan="2">데이터를 불러오는 중입니다.</td></tr></tbody></table></article>',
'<article class="panel wide"><h2>인기 기술 문서</h2><div class="table-wrap"><table><thead><tr><th>ARTICLE PATH</th><th>TOPIC</th><th>VISITORS</th><th>VIEWS</th></tr></thead><tbody id="topArticles"></tbody></table></div></article><article class="panel wide"><h2>UTM 캠페인</h2><table><thead><tr><th>SOURCE / MEDIUM / CAMPAIGN</th><th>VISITORS</th><th>VIEWS</th></tr></thead><tbody id="campaigns"></tbody></table></article></section>',
'<div class="note">상세 방문 기록은 최근 12개월 기준으로 보관합니다. 국가·도시는 Cloudflare가 IP를 기반으로 추정한 대략적 위치입니다. 원본 IP, 정확한 GPS 좌표, 우편번호, 원본 User-Agent 및 전체 리퍼러 URL은 저장하지 않습니다. 방문자 수는 사람 수가 아닌 브라우저 ID 기준입니다. 통계 주제 분류는 URL 경로 기반이며, 목록에 표시되지 않은 문서는 Other로 분류될 수 있습니다.</div></main>',
'<footer style="border-top:1px solid var(--line);padding:16px 0;color:var(--muted);font:9px monospace"><div class="wrap">SSS ROBOTICS · PRIVATE ADMIN AREA · ASIA/SEOUL</div></footer>',
'<script>(()=>{const $=id=>document.getElementById(id),fmt=n=>new Intl.NumberFormat("ko-KR").format(Number(n||0));',
'function countryName(code){try{return new Intl.DisplayNames(["ko"],{type:"region"}).of(code)||code;}catch(_){return code;}}',
'function chart(rows){const root=$("chart");root.replaceChildren();const max=Math.max(1,...rows.map(x=>Number(x.visitors||0)));rows.forEach((x,i)=>{const col=document.createElement("div");col.className="col";const bar=document.createElement("div");bar.className="bar";bar.style.height=(Number(x.visitors||0)/max*82)+"%";bar.title=x.date+" : "+x.visitors;const label=document.createElement("small");label.textContent=i===0||i===rows.length-1||i%Math.ceil(rows.length/8)===0?x.date.slice(5):"";col.setAttribute("aria-label",bar.title);col.append(bar,label);root.append(col);});}',
'function langs(rows){const root=$("langs");root.replaceChildren();const total=rows.reduce((a,x)=>a+Number(x.pageViews||0),0);["Korean","English"].forEach(k=>{const x=rows.find(y=>y.language===k),n=Number(x&&x.pageViews||0),pct=total?Math.round(n/total*100):0;const row=document.createElement("div");row.className="lang";const a=document.createElement("span");a.textContent=k==="Korean"?"한국어":"English";const b=document.createElement("b");b.textContent=fmt(n)+" · "+pct+"%";row.append(a,b);const track=document.createElement("div");track.className="track";const fill=document.createElement("div");fill.className="fill";fill.style.width=pct+"%";track.append(fill);root.append(row,track);});}',
'function fillTable(id,rows,firstKey,firstLabel){const root=$(id);root.replaceChildren();if(!rows||!rows.length){const tr=document.createElement("tr"),td=document.createElement("td");td.colSpan=3;td.className="empty";td.textContent="새 추적 데이터가 쌓이면 표시됩니다.";tr.append(td);root.append(tr);return;}rows.forEach(x=>{const tr=document.createElement("tr"),a=document.createElement("td"),label=firstLabel?firstLabel(x):String(x[firstKey]||"Unknown"),b=document.createElement("td"),c=document.createElement("td");a.textContent=label;b.textContent=fmt(x.visitors);c.textContent=fmt(x.pageViews);tr.append(a,b,c);root.append(tr);});}',
'function topPages(rows){const root=$("top");root.replaceChildren();if(!rows.length){const tr=document.createElement("tr"),td=document.createElement("td");td.colSpan=2;td.textContent="조회 데이터가 없습니다.";tr.append(td);root.append(tr);return;}rows.forEach(x=>{const tr=document.createElement("tr"),a=document.createElement("td"),code=document.createElement("code"),b=document.createElement("td");code.textContent=x.path;a.append(code);b.textContent=fmt(x.pageViews);tr.append(a,b);root.append(tr);});}',
'function fillArticles(rows){const root=$("topArticles");root.replaceChildren();if(!rows||!rows.length){const tr=document.createElement("tr"),td=document.createElement("td");td.colSpan=4;td.className="empty";td.textContent="기술 문서 조회 데이터가 쌓이면 표시됩니다.";tr.append(td);root.append(tr);return;}rows.forEach(x=>{const tr=document.createElement("tr"),a=document.createElement("td"),code=document.createElement("code"),b=document.createElement("td"),c=document.createElement("td"),d=document.createElement("td");code.textContent=x.path;a.append(code);b.textContent=x.category;c.textContent=fmt(x.visitors);d.textContent=fmt(x.pageViews);tr.append(a,b,c,d);root.append(tr);});}\nfunction campaigns(rows){const root=$("campaigns");root.replaceChildren();if(!rows.length){const tr=document.createElement("tr"),td=document.createElement("td");td.colSpan=3;td.className="empty";td.textContent="UTM 캠페인으로 유입된 방문이 아직 없습니다.";tr.append(td);root.append(tr);return;}rows.forEach(x=>{const tr=document.createElement("tr"),a=document.createElement("td"),b=document.createElement("td"),c=document.createElement("td");a.textContent=[x.source,x.medium,x.campaign].filter(Boolean).join(" / ");b.textContent=fmt(x.visitors);c.textContent=fmt(x.pageViews);tr.append(a,b,c);root.append(tr);});}',
'async function load(){const days=Number($("days").value);$("msg").textContent="통계 갱신 중…";try{const res=await fetch("/api/analytics?days="+days,{cache:"no-store",credentials:"same-origin"});if(!res.ok)throw new Error("HTTP "+res.status);const d=await res.json(),s=d.summary;$("total").textContent=fmt(s.totalVisitors);$("today").textContent=fmt(s.todayVisitors);$("yesterday").textContent=fmt(s.yesterdayVisitors);$("views").textContent=fmt(s.totalPageViews);$("todayViews").textContent=fmt(s.todayPageViews);$("rangeLabel").textContent=days+"일";const ds=d.deviceSummary||{};const mobilePct=Number(ds.mobileSharePercent||0);const deviceCoverage=Number(ds.deviceCoveragePercent||0);const classified=Number(ds.classifiedDevicePageViews||0);const periodViews=Number(ds.periodPageViews||0);$("mobileShare").textContent=deviceCoverage<50?"표본 부족":fmt(mobilePct)+"%";$("mobileShareSub").textContent="기기 분류 "+fmt(classified)+"/"+fmt(periodViews)+"회 ("+fmt(deviceCoverage)+"%)";$("mobileShareLarge").textContent=classified?fmt(mobilePct)+"%":"—";$("mobileShareDetail").textContent="분류된 조회 중 모바일 "+fmt(ds.mobilePageViews||0)+"/"+fmt(classified)+"회 · 전체 조회의 "+fmt(deviceCoverage)+"%에 기기 정보 존재";$("geoCoverage").textContent="국가 정보 확인 "+fmt(ds.geoPageViews||0)+"/"+fmt(periodViews)+"회 ("+fmt(ds.geoCoveragePercent||0)+"%) · 이전 수집 기록에는 위치 정보가 없습니다.";chart(d.daily||[]);langs(d.languageBreakdown||[]);topPages(d.topPages||[]);fillTable("categories",d.categoryBreakdown||[],"category");fillArticles(d.topArticles||[]);fillTable("countries",d.countries||[],"country",x=>countryName(x.country)+" ("+x.country+")");fillTable("cities",d.cities||[],"city",x=>[x.city,x.region,x.country].filter(Boolean).join(", "));fillTable("devices",d.devices||[],"device",x=>({desktop:"데스크톱",mobile:"모바일",tablet:"태블릿",unknown:"알 수 없음"}[x.device]||x.device));fillTable("browsers",d.browsers||[],"browser");fillTable("os",d.operatingSystems||[],"os");fillTable("sources",d.trafficSources||[],"source");campaigns(d.campaigns||[]);$("msg").textContent="마지막 업데이트 "+new Date(d.generatedAt).toLocaleString("ko-KR",{timeZone:"Asia/Seoul"})+" · KST";}catch(e){$("msg").textContent="조회 실패: "+e.message+" · D1 마이그레이션과 Worker 배포를 확인하세요.";}}',
'$("refresh").addEventListener("click",load);$("days").addEventListener("change",load);load();})();</script></body></html>'
  ].join("");
  return new Response(html, { headers:{
    "Content-Type":"text/html; charset=utf-8","Cache-Control":"no-store",
    "X-Content-Type-Options":"nosniff","X-Frame-Options":"DENY","Referrer-Policy":"no-referrer",
    "Content-Security-Policy":"default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src https://www.sssrobotics.com/images/optimized/sss-robotics-logo-96.webp; connect-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'"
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
  // Older Workers compatibility dates do not support redirect:"error".
  // Manual mode never follows redirects; the non-2xx check below fails closed.
  const res = await fetch(ACADEMY_TOKEN_URL,{method:"POST",redirect:"manual",headers:{"Content-Type":"application/x-www-form-urlencoded"},body:new URLSearchParams({grant_type:"urn:ietf:params:oauth:grant-type:jwt-bearer",assertion:unsigned+"."+base64url(new Uint8Array(signature))}),signal:AbortSignal.timeout(12000)});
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
    const res=await fetch("https://analyticsdata.googleapis.com/v1beta/properties/"+ACADEMY_PROPERTY+":"+method,{method:"POST",redirect:"manual",headers:{"Authorization":"Bearer "+token,"Content-Type":"application/json"},body:JSON.stringify(query),signal:AbortSignal.timeout(12000)});
    if(!res.ok){let status=res.status===429?"quota":res.status===403?"permission":res.status===401?"unauthenticated":res.status===400?"invalid_request":"unavailable";if(res.status===400){let message="";try{message=String((await res.json()).error?.message||"")}catch{}if(/incompatib|not compatible|cannot be used together/i.test(message))status="incompatible";else if(/customEvent:|customUser:|custom dimension|custom metric/i.test(message))status="custom_field";}return {status,httpStatus:res.status,rows:[]};}
    return aRead(await res.json());
  } catch (_) {return {status:"network",rows:[]};}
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
function aRetention(report,day){
 if(report.status!=="ok")return report;
 const result={...report,rate:null,sampleUsers:0};
 const base=report.rows.filter(r=>Number(r.d[1])===0);
 if(!base.length)return {...result,status:report.rows.length?"incomplete_data":"no_data"};
 let total=0,active=0;const seen=new Set();
 for(const r of base){const n=r.m[1];if(!Number.isFinite(n)||n<0||seen.has(r.d[0]))return {...result,status:"incomplete_data"};seen.add(r.d[0]);if(n===0)continue;
 const matches=report.rows.filter(x=>x.d[0]===r.d[0]&&Number(x.d[1])===day);
 if(matches.length!==1||matches[0].m[1]!==n||!Number.isFinite(matches[0].m[0])||matches[0].m[0]<0||matches[0].m[0]>n)return {...result,status:"incomplete_data"};
 total+=n;active+=matches[0].m[0];}
 return total?{...result,rate:active/total,sampleUsers:total}:{...result,status:"no_data"};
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
    return aReport(token,"runReport",{dimensions:dimensions(["cohort","cohortNthDay"]),metrics:metrics(["cohortActiveUsers","cohortTotalUsers"]),keepEmptyRows:true,cohortSpec:{cohorts,cohortsRange:{granularity:"DAILY",startOffset:0,endOffset:day}}}).then(r=>aRetention(r,day));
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
  const cohort=name=>reports[name].rate??null;
  return {state:Object.values(reports).some(r=>!["ok","immature","no_data","incomplete_data","limited"].includes(r.status))?"partial":Object.values(reports).some(r=>["limited","incomplete_data"].includes(r.status))?"limited":"ok",start,end,days,chartStart,generatedAt:new Date().toISOString(),
    summary:{users,active,newUsers:aValue(s,2),sessions:aValue(s,3),engagement:rate(engagement,active),today:aValue(reports.today),week:aValue(reports.week),month:aValue(reports.month),realtime:aValue(reports.realtime),learners:aValue(reports.learners),returnRate:rate(aValue(reports.returning),users),installs:event("pwa_install_detected",0),standalone:event("pwa_standalone_launch",0),mockUsers:event("mock_complete",0),lessonCompletions:event("lesson_complete",1),d1:cohort("d1",1),d7:cohort("d7",7),d30:cohort("d30",30)},reports};
}
function academyDashboard(email) {
  const html='<!doctype html><html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,nofollow"><title>학습 서비스 분석 | S급로봇연구소 운영 관리 센터</title><style>'+
  ':root{color-scheme:dark;--bg:#080b09;--line:#27372a;--muted:#a0ada2;--lime:#a3e635}*{box-sizing:border-box}body{margin:0;background:var(--bg);color:#edf3ed;font:14px/1.6 system-ui,sans-serif}.wrap{width:min(1240px,calc(100% - 32px));margin:auto}header{border-bottom:1px solid var(--line);padding:18px 0}header .wrap,.top,nav{display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap}.brand{font-weight:800;letter-spacing:.08em}small,p{color:var(--muted)}nav{justify-content:flex-start;margin:18px 0}a,button,select{color:#edf3ed;background:#111a13;border:1px solid var(--line);border-radius:8px;padding:9px 12px;text-decoration:none;font:inherit}a[aria-current]{color:var(--lime);border-color:var(--lime)}button{cursor:pointer}main{padding-bottom:40px}h1{font-size:clamp(25px,4vw,36px);margin:0}h2{font-size:15px}p{margin:6px 0}.grid{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:10px}.card,.panel{border:1px solid var(--line);border-radius:12px;background:#101812;padding:15px;min-width:0}.num{font:600 26px monospace;color:var(--lime);margin:8px 0}.panels{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px;margin-top:12px}.wide{grid-column:1/-1}.table-wrap{overflow-x:auto}table{width:100%;border-collapse:collapse}td,th{padding:8px;border-bottom:1px solid var(--line);text-align:left;overflow-wrap:anywhere}th{color:var(--muted)}#status{min-height:28px;margin:12px 0}#trend{display:flex;gap:3px;align-items:flex-end;min-height:140px;overflow-x:auto}.bar{flex:1;min-width:4px;background:var(--lime);border-radius:3px 3px 0 0}.note{color:var(--muted);margin-top:16px}a:focus-visible,button:focus-visible,select:focus-visible{outline:2px solid var(--lime);outline-offset:2px}@media(max-width:700px){.grid{grid-template-columns:repeat(2,minmax(0,1fr))}.panels{grid-template-columns:1fr}.card{padding:10px}.num{font-size:21px}}'+
  '</style><style>'+ADMIN_ANALYTICS_CSS+'</style></head><body>'+adminShell(email,"academy")+'<main class="wrap"><div class="top"><div><h1>학습 서비스 분석</h1><p>아카데미 전용 GA4 · 관리자 읽기 전용</p></div><div class="controls"><label for="period">기간 </label><select id="period"><option value="7">최근 7일</option><option value="30" selected>최근 30일</option><option value="90">최근 90일</option><option value="all">전체 기간</option></select> <button id="refresh">새로고침</button></div></div><p id="status" role="status">통계 확인 중…</p><div id="metrics" aria-label="주요 통계"></div><details id="diagnostics" class="note diagnostics" hidden><summary>보고서별 조회 상태</summary><ul id="diagnosticList"></ul></details><section class="panels" id="panels"><article class="panel wide"><h2>일별 활성 사용자 (최대 90일)</h2><div id="trend"></div><p id="trendStatus"></p></article></section><p class="note">동의 기반 GA4 데이터입니다. 방문자 수는 GA4 보고 ID 기준이며 회원 수나 실제 설치 대수와 다릅니다. PWA 설치 감지는 설치 이벤트를 보낸 사용자만 집계합니다. D1/D7/D30은 관찰이 끝난 코호트 기준이며, 데이터 제한·미성숙·API 실패는 —로 표시합니다. 기존 공식 홈페이지 D1 방문 통계와 합산하지 않습니다.</p></main>'+
  '<script>(()=>{const $=id=>document.getElementById(id);const metrics=[["users","기간 방문 사용자"],["newUsers","신규 사용자"],["active","기간 활성 사용자"],["today","DAU"],["week","WAU"],["month","MAU"],["realtime","실시간 활성 (30분)"],["learners","학습 기능 이용 사용자"],["sessions","세션"],["engagement","활성 사용자당 참여 시간","sec"],["returnRate","재방문 사용자 비율","pct"],["installs","PWA 설치 감지 사용자"],["standalone","PWA 단독 실행 사용자"],["mockUsers","모의고사 완료 사용자"],["lessonCompletions","레슨 완료 이벤트"],["d1","D1 유지율","pct"],["d7","D7 유지율","pct"],["d30","D30 유지율","pct"]];const tables=[["events","학습·PWA 이벤트"],["lessons","레슨 조회"],["devices","기기 · 운영체제"],["countries","국가"],["channels","유입 경로"],["languages","언어 변경"],["accuracy","문항별 제출 수 · 정답 합계"]];const make=(tag,txt)=>{const el=document.createElement(tag);if(txt!==undefined)el.textContent=txt;return el;};const fmt=(v,t)=>v==null?"—":t==="pct"?(v*100).toFixed(1)+"%":t==="sec"?Math.floor(Math.round(v)/60)+"분 "+Math.round(v)%60+"초":new Intl.NumberFormat("ko-KR").format(v);const values={},notes={},groups=[["사용자 및 방문",["users","newUsers","active","today","week","month","realtime","sessions","engagement","returnRate"]],["학습 활동",["learners","mockUsers","lessonCompletions"]],["PWA 이용",["installs","standalone"]],["사용자 유지율",["d1","d7","d30"]]];const groupRoots={};for(const [label,keys] of groups){const section=make("section");section.className="metric-group";section.append(make("h2",label));const grid=make("div");grid.className="grid";section.append(grid);$("metrics").append(section);for(const k of keys)groupRoots[k]=grid;}for(const [k,label,t] of metrics){const el=make("article");el.className="card";el.append(make("small",label));const n=make("div","—");n.className="num";values[k]=n;const note=make("div","");note.className="metric-note";notes[k]=note;el.append(n,note);groupRoots[k].append(el);}const roots={};for(const [key,label] of tables){const el=make("article");el.className="panel";el.append(make("h2",label));const body=make("div");body.className="table-wrap";roots[key]=body;el.append(body);$("panels").append(el);}const states={limited:"GA4 데이터 제한",immature:"관찰 기간 부족",permission:"권한 확인 필요",quota:"GA4 할당량 제한",timezone_mismatch:"GA4 시간대 확인 필요",unavailable:"조회 실패",invalid_request:"GA4 요청 구성 오류",custom_field:"맞춤 측정기준·측정항목 등록 확인",incompatible:"GA4 항목 조합 호환성 확인",no_data:"관측 데이터 없음",incomplete_data:"코호트 표본 불완전",unauthenticated:"Google 인증 확인",network:"Google 연결 실패"};function renderTable(key,r){const root=roots[key];root.replaceChildren();if(!r||r.status!=="ok"){root.append(make("p",states[r&&r.status]||"조회 대기"));return;}if(!r.rows.length){root.append(make("p","수집된 데이터 없음"));return;}const table=make("table"),head=make("thead"),hr=make("tr");const labels={events:["이벤트","사용자","횟수"],lessons:["레슨 경로","사용자","조회"],devices:["기기 / OS","사용자"],countries:["국가","사용자"],channels:["채널","세션"],languages:["언어","횟수"],accuracy:["문항","제출 수","정답 합계"]};for(const l of labels[key]){const th=make("th",l);th.scope="col";hr.append(th);}head.append(hr);table.append(head);const body=make("tbody");for(const row of r.rows){const tr=make("tr");tr.append(make("td",row.d.join(" / ")));for(const n of row.m)tr.append(make("td",fmt(n)));body.append(tr);}table.append(body);root.append(table);}const reportFor={users:"summary",newUsers:"summary",active:"summary",sessions:"summary",engagement:"summary",returnRate:"returning",installs:"events",standalone:"events",mockUsers:"events",lessonCompletions:"events"};const reportNames={summary:"방문·활성 사용자",today:"DAU",week:"WAU",month:"MAU",realtime:"실시간",learners:"학습 사용자",returning:"재방문",events:"학습·PWA 이벤트",daily:"일별 추이",devices:"기기·OS",countries:"국가",channels:"유입 경로",lessons:"레슨 조회",accuracy:"문항 정답 분석",languages:"언어 전환",d1:"D1 유지율",d7:"D7 유지율",d30:"D30 유지율"};function clear(){for(const n of Object.values(values))n.textContent="—";for(const n of Object.values(notes))n.textContent="";$("diagnostics").hidden=true;$("diagnosticList").replaceChildren();for(const r of Object.values(roots))r.replaceChildren(make("p","조회 대기"));$("trend").replaceChildren();$("trendStatus").textContent="";}let seq=0;async function load(){const id=++seq;clear();$("status").textContent="통계 갱신 중…";$("refresh").disabled=true;try{const res=await fetch("/api/academy/analytics?days="+encodeURIComponent($("period").value),{cache:"no-store",credentials:"same-origin"});const d=await res.json();if(id!==seq)return;if(!res.ok){$("status").textContent=d.error==="academy_credentials_missing"?"GA4 연결 설정 대기 · 관리자 Worker Secret 및 GA4 조회 권한 필요":"통계 조회 실패 · 관리자 권한 또는 GA4 연결 확인";return;}for(const [key,label,t] of metrics){const v=d.summary[key],r=d.reports[reportFor[key]||key];values[key].textContent=fmt(v,t);notes[key].textContent=v==null?(states[r?.status]||"계산할 표본 없음"):(r?.sampleUsers!=null?"관측 사용자 "+fmt(r.sampleUsers)+"명":"");}const issues=Object.entries(d.reports).filter(([k,r])=>r.status!=="ok");$("diagnostics").hidden=!issues.length;for(const [k,r] of issues){$("diagnosticList").append(make("li",(reportNames[k]||k)+" · "+(states[r.status]||"조회 불가")+(r.httpStatus?" (HTTP "+r.httpStatus+")":"")));}for(const [key] of tables)renderTable(key,d.reports[key]);const r=d.reports.daily;if(r.status==="ok"&&r.rows.length){const max=Math.max(1,...r.rows.map(x=>x.m[0]||0));for(const [i,row] of r.rows.entries()){if(row.m[0]==null)continue;const col=make("div");col.className="col";const b=make("div");b.className="bar";b.style.height=(row.m[0]/max*82)+"%";b.title=row.d[0]+" : "+row.m[0];col.setAttribute("aria-label",b.title);const day=row.d[0];col.append(b,make("small",i===0||i===r.rows.length-1||i%Math.ceil(r.rows.length/8)===0?day.slice(4,6)+"-"+day.slice(6,8):""));$("trend").append(col);}$("trendStatus").textContent=d.chartStart+" ~ "+d.end+" · 날짜별 막대에 마우스를 올려 확인";}else $("trendStatus").textContent=r.status==="ok"?"수집된 데이터 없음":states[r.status]||"조회 불가";$("status").textContent=d.start+" ~ "+d.end+" · "+(d.state==="ok"?"조회 완료":d.state==="limited"?"일부 데이터 제한":"일부 조회 실패")+" · "+new Date(d.generatedAt).toLocaleString("ko-KR",{timeZone:"Asia/Seoul"})+" KST";}catch(_){if(id===seq)$("status").textContent="통계 조회 실패 · 연결 상태 확인";}finally{if(id===seq)$("refresh").disabled=false;}}$("period").addEventListener("change",load);$("refresh").addEventListener("click",load);load();})();</script></body></html>';
  return new Response(html,{headers:{"Content-Type":"text/html; charset=utf-8","Cache-Control":"no-store","X-Content-Type-Options":"nosniff","X-Frame-Options":"DENY","Referrer-Policy":"no-referrer","Content-Security-Policy":"default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src https://www.sssrobotics.com/images/optimized/sss-robotics-logo-96.webp; connect-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'"}});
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
function galleryShorts(v){try{return /^\/shorts\//.test(new URL(v).pathname)}catch{return false}}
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
 const media=[];for(const m of raw.media){const caption=galleryLocale(m?.caption,1000);if(!caption.ko||!caption.en)throw Error("media_caption_required");if(m?.type==="youtube"){const id=galleryYouTube(m.url);if(!id)throw Error("invalid_youtube");media.push({type:"youtube",id,caption,...(galleryShorts(m.url)?{orientation:"portrait"}:{})});continue}
 if(!galleryUUID(m?.assetId))throw Error("invalid_asset");const row=await db.prepare("SELECT mime FROM gallery_assets WHERE id=?").bind(m.assetId).first();if(!row)throw Error("unknown_asset");const type=row.mime.startsWith("image/")?"photo":"video";if(m.type!==type)throw Error("invalid_asset_type");
 const alt=galleryLocale(m.alt,200);media.push({type,assetId:m.assetId,src:"/api/gallery/media/"+m.assetId,caption,alt});}
 if(raw.status==="published"&&!media.length)throw Error("media_required");
 const coverIndex=Number.isInteger(raw.coverIndex)&&raw.coverIndex>=0&&raw.coverIndex<media.length?raw.coverIndex:0;
 const coverMedia=media[coverIndex];const cover=coverMedia?.type==="photo"?coverMedia.src:coverMedia?.type==="youtube"?"https://i.ytimg.com/vi/"+coverMedia.id+"/hqdefault.jpg":undefined;
 return {title,description,date,category:raw.category,archive,media,coverIndex,...(cover?{cover}:{})};
}
/* ---------- Gallery watermark & image protection (admin API) ----------
   Originals stay in private R2 under their asset id and are never modified. Visitors only receive
   watermarked copies ("public variants", R2 keys under public/) that the admin centre renders once
   per image+setting and uploads here. Setting precedence: photo > album > whole gallery. */
const WM_VERSION="wm2"; // bump when the brand asset or drawing algorithm changes (forces regeneration). wm2: dark outline for legibility on white UI screenshots
const VIDEO_POSTER_VERSION="poster60-v1"; // video thumbnails now prefer a representative mid-clip frame
const WM_DEFAULT=Object.freeze({enabled:true,opacity:60,scale:130,position:"br",thumb:true,viewer:true,fullscreen:true});
const PROTECT_DEFAULT=Object.freeze({enabled:true,contextmenu:true,longpress:true,drag:true,hotlink:true});
const WM_POSITIONS=["br","bl","tr","tl"],WM_VARIANTS=["display","thumb"],WM_VARIANT_MAX=6*1024*1024;
const BRAND_LOGO_URL="https://www.sssrobotics.com/images/optimized/sss-robotics-logo.webp";
function wmField(raw,key,kind,def){
 const v=raw?.[key];if(v===undefined)return def;
 if(kind==="bool"){if(typeof v!=="boolean")throw Error("invalid_settings");return v}
 if(kind==="opacity"){if(!Number.isInteger(v)||v<10||v>100)throw Error("invalid_settings");return v}
 if(kind==="scale"){if(!Number.isInteger(v)||v<50||v>200)throw Error("invalid_settings");return v}
 if(kind==="position"){if(!WM_POSITIONS.includes(v))throw Error("invalid_settings");return v}
 throw Error("invalid_settings");
}
function wmGlobal(raw){
 if(!raw||typeof raw!=="object"||Array.isArray(raw))throw Error("invalid_settings");
 const w=raw.watermark??{},p=raw.protect??{};if(typeof w!=="object"||typeof p!=="object"||Array.isArray(w)||Array.isArray(p))throw Error("invalid_settings");
 return {watermark:{enabled:wmField(w,"enabled","bool",WM_DEFAULT.enabled),opacity:wmField(w,"opacity","opacity",WM_DEFAULT.opacity),scale:wmField(w,"scale","scale",WM_DEFAULT.scale),position:wmField(w,"position","position",WM_DEFAULT.position),thumb:wmField(w,"thumb","bool",WM_DEFAULT.thumb),viewer:wmField(w,"viewer","bool",WM_DEFAULT.viewer),fullscreen:wmField(w,"fullscreen","bool",WM_DEFAULT.fullscreen)},
  protect:{enabled:wmField(p,"enabled","bool",PROTECT_DEFAULT.enabled),contextmenu:wmField(p,"contextmenu","bool",PROTECT_DEFAULT.contextmenu),longpress:wmField(p,"longpress","bool",PROTECT_DEFAULT.longpress),drag:wmField(p,"drag","bool",PROTECT_DEFAULT.drag),hotlink:wmField(p,"hotlink","bool",PROTECT_DEFAULT.hotlink)}};
}
/* Album: inherit | custom. Photo: inherit | custom | exclude (third-party / educational material). */
function wmOverride(raw,allowExclude){
 if(!raw||typeof raw!=="object"||Array.isArray(raw))throw Error("invalid_settings");
 const mode=raw.mode;if(!(mode==="inherit"||mode==="custom"||(allowExclude&&mode==="exclude")))throw Error("invalid_settings");
 if(mode!=="custom")return {mode};
 const out={mode};for(const [k,kind] of [["enabled","bool"],["opacity","opacity"],["scale","scale"],["position","position"]]){const v=wmField(raw,k,kind,undefined);if(v!==undefined)out[k]=v}
 return out;
}
function wmEffective(global,album,asset){
 const g=global.watermark,e={enabled:g.enabled,opacity:g.opacity,scale:g.scale,position:g.position,source:"global"};
 for(const [o,source] of [[album,"album"],[asset,"photo"]])if(o&&o.mode==="custom"){for(const k of ["enabled","opacity","scale","position"])if(o[k]!==undefined)e[k]=o[k];e.source=source}
 if(asset&&asset.mode==="exclude"){e.enabled=false;e.source="excluded"}
 e.display=e.enabled&&(g.viewer||g.fullscreen);e.thumb=e.enabled&&g.thumb;return e;
}
const wmFingerprint=(eff,variant)=>WM_VERSION+"."+(eff[variant]?eff.position+"."+eff.opacity+"."+eff.scale:"off");
async function wmLoadGlobal(db){const row=await db.prepare("SELECT settings,revision FROM gallery_settings WHERE scope='global' AND scope_id=''").first();let s;try{s=wmGlobal(row?JSON.parse(row.settings):{})}catch{s=wmGlobal({})}return {settings:s,revision:row?row.revision:0}}
async function wmState(db){
 const [{settings,revision},rows,albumRows,assetRows,variantRows]=await Promise.all([wmLoadGlobal(db),
  db.prepare("SELECT scope,scope_id,settings FROM gallery_settings WHERE scope IN ('album','asset')").all(),
  db.prepare("SELECT id,status,payload,updated_at FROM gallery_albums ORDER BY (status='published') DESC, updated_at DESC").all(),
  db.prepare("SELECT id,mime,bytes FROM gallery_assets WHERE mime LIKE 'image/%' OR mime LIKE 'video/%'").all(),
  db.prepare("SELECT asset_id,variant,mime,bytes,width,height,fingerprint,created_at FROM gallery_public_variants").all()]);
 const albums={},assets={};for(const r of rows.results){try{const v=wmOverride(JSON.parse(r.settings),r.scope==="asset");(r.scope==="album"?albums:assets)[r.scope_id]=v}catch{}}
 const images=new Map(assetRows.results.filter(r=>r.mime.startsWith("image/")).map(r=>[r.id,r])),clips=new Map(assetRows.results.filter(r=>r.mime.startsWith("video/")).map(r=>[r.id,r])),variants={};for(const v of variantRows.results)(variants[v.asset_id]??={})[v.variant]=v;
 const photos=[],videos=[],seen=new Set();
 for(const a of albumRows.results){let p;try{p=JSON.parse(a.payload)}catch{continue}
  (p.media||[]).forEach((m,i)=>{
   /* Video poster: one watermarked "thumb" frame made once in this admin centre, so visitors never decode a video just to draw a card. */
   if(m.type==="video"&&clips.has(m.assetId)&&!seen.has(m.assetId)){seen.add(m.assetId);const eff=wmEffective(settings,albums[a.id],null),have=variants[m.assetId]||{};
    videos.push({assetId:m.assetId,albumId:a.id,albumTitle:p.title||{},albumStatus:a.status,index:i,mime:clips.get(m.assetId).mime,bytes:clips.get(m.assetId).bytes,effective:eff,want:{thumb:wmFingerprint(eff,"thumb")+"."+VIDEO_POSTER_VERSION},have:{thumb:have.thumb||null}});return}
   if(m.type!=="photo"||!images.has(m.assetId)||seen.has(m.assetId))return;seen.add(m.assetId);const eff=wmEffective(settings,albums[a.id],assets[m.assetId]),have=variants[m.assetId]||{};
   photos.push({assetId:m.assetId,albumId:a.id,albumTitle:p.title||{},albumStatus:a.status,index:i,alt:m.alt||{},mime:images.get(m.assetId).mime,bytes:images.get(m.assetId).bytes,setting:assets[m.assetId]||{mode:"inherit"},effective:eff,
    want:{display:wmFingerprint(eff,"display"),thumb:wmFingerprint(eff,"thumb")},have:{display:have.display||null,thumb:have.thumb||null}})})}
 return {version:WM_VERSION,global:settings,revision,albums,assets,photos,videos};
}
function wmVariantSignature(b,mime){return mime==="image/webp"?gallerySignature(b,"image/webp"):mime==="image/jpeg"?gallerySignature(b,"image/jpeg"):false}
const brandLogoCache={body:null,expires:0};
async function galleryProtectionAdmin(request,env,url,db,bucket){
 const path=url.pathname,method=request.method,P="/api/admin/gallery/protection";
 if(path===P&&method==="GET")return json(await wmState(db));
 if(path===P+"/global"&&method==="PUT"){
  const raw=JSON.parse(new TextDecoder().decode(await galleryBody(request,8000)));const s=wmGlobal(raw);const rev=raw.revision;
  if(!Number.isInteger(rev)||rev<0)return json({error:"invalid_revision"},400);
  const r=rev===0?await db.prepare("INSERT INTO gallery_settings(scope,scope_id,settings) VALUES('global','',?) ON CONFLICT(scope,scope_id) DO NOTHING").bind(JSON.stringify(s)).run()
   :await db.prepare("UPDATE gallery_settings SET settings=?,revision=revision+1,updated_at=CURRENT_TIMESTAMP WHERE scope='global' AND scope_id='' AND revision=?").bind(JSON.stringify(s),rev).run();
  return r.meta.changes?json({settings:s,revision:rev+1}):json({error:"revision_conflict"},409);
 }
 const scoped=path.match(/^\/api\/admin\/gallery\/protection\/(album|asset)\/([^/]+)$/);
 if(scoped&&method==="PUT"){
  const [,scope,id]=scoped;if(!galleryUUID(id))return json({error:"not_found"},404);
  const exists=scope==="album"?await db.prepare("SELECT id FROM gallery_albums WHERE id=?").bind(id).first():await db.prepare("SELECT id FROM gallery_assets WHERE id=? AND mime LIKE 'image/%'").bind(id).first();
  if(!exists)return json({error:"not_found"},404);
  const s=wmOverride(JSON.parse(new TextDecoder().decode(await galleryBody(request,4000))),scope==="asset");
  if(s.mode==="inherit")await db.prepare("DELETE FROM gallery_settings WHERE scope=? AND scope_id=?").bind(scope,id).run();
  else await db.prepare("INSERT INTO gallery_settings(scope,scope_id,settings) VALUES(?,?,?) ON CONFLICT(scope,scope_id) DO UPDATE SET settings=excluded.settings,revision=gallery_settings.revision+1,updated_at=CURRENT_TIMESTAMP").bind(scope,id,JSON.stringify(s)).run();
  return json({scope,id,settings:s});
 }
 const vm=path.match(/^\/api\/admin\/gallery\/variants\/([^/]+)\/([a-z]+)$/);
 if(vm){
  const [,id,variant]=vm;if(!galleryUUID(id)||!WM_VARIANTS.includes(variant))return json({error:"not_found"},404);
  if(method==="GET"){const row=await db.prepare("SELECT r2_key,mime FROM gallery_public_variants WHERE asset_id=? AND variant=?").bind(id,variant).first();if(!row)return json({error:"not_found"},404);const o=await bucket.get(row.r2_key);if(!o)return json({error:"not_found"},404);
   return new Response(o.body,{headers:{"Content-Type":row.mime,"Cache-Control":"private, no-store","X-Content-Type-Options":"nosniff","Content-Disposition":"inline","Cross-Origin-Resource-Policy":"same-origin"}})}
  if(method==="PUT"){
   const asset=await db.prepare("SELECT mime FROM gallery_assets WHERE id=?").bind(id).first();if(!asset||!(asset.mime.startsWith("image/")||(asset.mime.startsWith("video/")&&variant==="thumb")))return json({error:"not_found"},404);
   const mime=(request.headers.get("content-type")||"").toLowerCase();if(!["image/webp","image/jpeg"].includes(mime))return json({error:"unsupported_media"},415);
   const state=await wmState(db),photo=asset.mime.startsWith("video/")?state.videos.find(p=>p.assetId===id):state.photos.find(p=>p.assetId===id);const fp=url.searchParams.get("fp")||"";
   if(!photo)return json({error:"not_found"},404);if(fp!==photo.want[variant])return json({error:"stale_variant",want:photo.want[variant]},409);
   const dim=k=>{const n=Number(url.searchParams.get(k));return Number.isInteger(n)&&n>0&&n<=8192?n:null};
   const bytes=await galleryBody(request,WM_VARIANT_MAX);if(!bytes.byteLength||!wmVariantSignature(bytes,mime))return json({error:"invalid_media_signature"},415);
   const key="public/"+id+"/"+variant+"."+fp+"."+(mime==="image/webp"?"webp":"jpg");
   const prev=await db.prepare("SELECT r2_key FROM gallery_public_variants WHERE asset_id=? AND variant=?").bind(id,variant).first();
   await bucket.put(key,bytes,{httpMetadata:{contentType:mime}});
   try{await db.prepare("INSERT INTO gallery_public_variants(asset_id,variant,r2_key,mime,bytes,width,height,fingerprint) VALUES(?,?,?,?,?,?,?,?) ON CONFLICT(asset_id,variant) DO UPDATE SET r2_key=excluded.r2_key,mime=excluded.mime,bytes=excluded.bytes,width=excluded.width,height=excluded.height,fingerprint=excluded.fingerprint,created_at=CURRENT_TIMESTAMP").bind(id,variant,key,mime,bytes.byteLength,dim("w"),dim("h"),fp).run()}
   catch(e){if(prev?.r2_key!==key)await bucket.delete(key);throw e}
   /* Old copies are public/ keys only; an original (key = bare asset id) can never match this guard. */
   if(prev&&prev.r2_key!==key&&prev.r2_key.startsWith("public/"))await bucket.delete(prev.r2_key);
   return json({assetId:id,variant,fingerprint:fp,bytes:bytes.byteLength},201);
  }
  return json({error:"method_not_allowed"},405);
 }
 const om=path.match(/^\/api\/admin\/gallery\/original\/([^/]+)$/);
 if(om&&method==="GET"){
  const id=om[1];if(!galleryUUID(id))return json({error:"not_found"},404);
  const row=await db.prepare("SELECT mime,bytes FROM gallery_assets WHERE id=?").bind(id).first();if(!row)return json({error:"not_found"},404);
  const o=await bucket.get(id);if(!o)return json({error:"not_found"},404);
  const ext={"image/jpeg":"jpg","image/png":"png","image/webp":"webp","video/mp4":"mp4","video/webm":"webm"}[row.mime]||"bin";
  return new Response(o.body,{headers:{"Content-Type":row.mime,"Content-Length":String(row.bytes),"Cache-Control":"private, no-store","X-Content-Type-Options":"nosniff","Cross-Origin-Resource-Policy":"same-origin","Content-Disposition":(url.searchParams.get("download")==="1"?"attachment":"inline")+'; filename="sssrobotics-original-'+id+"."+ext+'"'}});
 }
 if(path==="/api/admin/gallery/brand/logo"&&method==="GET"){
  /* The official header logo, proxied so the admin canvas stays same-origin (untainted). */
  if(!brandLogoCache.body||brandLogoCache.expires<Date.now()){const r=await fetch(BRAND_LOGO_URL,{cf:{cacheTtl:3600}});if(!r.ok||!(r.headers.get("content-type")||"").startsWith("image/webp"))return json({error:"brand_unavailable"},502);brandLogoCache.body=new Uint8Array(await r.arrayBuffer());brandLogoCache.expires=Date.now()+3600000}
  return new Response(brandLogoCache.body,{headers:{"Content-Type":"image/webp","Cache-Control":"private, max-age=3600","X-Content-Type-Options":"nosniff"}});
 }
 return null;
}


function projectItemText(value, limit) {
 const clean=s=>String(s||"").replace(/[\u0000-\u001f\u007f]/g," ").trim().slice(0,limit);
 if(typeof value==="string")return clean(value);
 if(value&&typeof value==="object")return {ko:clean(value.ko),en:clean(value.en)};
 return "";
}
function projectItemURL(value) {
 try {
  const u=new URL(String(value||""),"https://www.sssrobotics.com");
  if(!["https://www.sssrobotics.com","https://sssrobotics.com"].includes(u.origin)||u.hash)return null;
  return u;
 } catch { return null; }
}
function projectItemImage(value) {
 if(!value)return "";
 try {
  const u=new URL(String(value),"https://www.sssrobotics.com");
  if(u.protocol!=="https:"||!["www.sssrobotics.com","sssrobotics.com","i.ytimg.com"].includes(u.hostname)||u.username||u.password)return "";
  return u.href;
 } catch { return ""; }
}
function normalizeProjectItem(raw) {
 if(!raw||typeof raw!=="object")throw new Error("invalid_project_item");
 const type=raw.type==="archive"||raw.type==="gallery"?raw.type:"";
 const id=String(raw.id||"").trim().slice(0,500);
 const title=projectItemText(raw.title,300);
 const description=projectItemText(raw.description,800);
 const url=projectItemURL(raw.url);
 const titlePresent=typeof title==="string"?!!title:!!(title.ko||title.en);
 if(!type||!id||!titlePresent||!url)throw new Error("invalid_project_item");
 if(type==="archive") {
  const articlePath=url.pathname.replace(/^\/en(?=\/archive\/)/,"");
  if(url.search||!new RegExp("^/(?:en/)?archive/[a-z0-9][a-z0-9/_-]*/?$","i").test(url.pathname)||id!=="archive:"+articlePath)throw new Error("invalid_archive");
 } else {
  const albumId=id.slice("gallery:".length);
  if(!galleryUUID(albumId)||id!=="gallery:"+albumId||!new RegExp("^/(?:en/)?gallery/?$").test(url.pathname)||url.searchParams.get("album")!==albumId||url.searchParams.getAll("album").length!==1)throw new Error("invalid_album");
 }
 const date=/^\d{4}-\d{2}-\d{2}$/.test(String(raw.date||""))?String(raw.date):"";
 const n=Number(raw.count);
 return {id,type,title,url:url.pathname+url.search,description,date,image:projectItemImage(raw.image),count:Number.isFinite(n)?Math.max(0,Math.min(99999,Math.floor(n))):0};
}
function projectItemFromRow(row) {
 return {...JSON.parse(row.payload),addedAt:row.added_at};
}
async function projectItemsAdmin(request,env,url) {
 const db=env.GALLERY_DB;
 if(!db)return json({error:"gallery_bindings_missing"},503);
 const path="/api/admin/projects/items",method=request.method;
  // This API belongs to the Access-protected admin Worker, never the public www origin.
  if(url.hostname!=="sssrobotics-admin.acestark-zip.workers.dev")return json({error:"admin_host_required"},403);
 if(url.pathname!==path)return json({error:"not_found"},404);
 if(method==="GET") {
  try {
   const {results}=await db.prepare("SELECT payload,added_at FROM project_items ORDER BY added_at DESC").all();
   return json(results.map(projectItemFromRow));
  } catch { return json({error:"project_collection_unavailable"},503); }
 }
 if(!["PUT","DELETE"].includes(method))return json({error:"method_not_allowed"},405);
 if(request.headers.get("Origin")!==url.origin||request.headers.get("X-Gallery-Request")!=="1")return json({error:"origin_not_allowed"},403);
 try {
  if(method==="DELETE") {
   const id=String(url.searchParams.get("id")||"");
   if(!id||id.length>500)return json({error:"invalid_project_item"},400);
   const result=await db.prepare("DELETE FROM project_items WHERE id=?").bind(id).run();
   return json({removed:result.meta.changes>0});
  }
  const raw=JSON.parse(new TextDecoder().decode(await galleryBody(request,16000)));
  const item=normalizeProjectItem(raw);
  if(item.type==="gallery") {
   const album=await db.prepare("SELECT status FROM gallery_albums WHERE id=?").bind(item.id.slice("gallery:".length)).first();
   if(!album||album.status!=="published")return json({error:"invalid_album"},400);
  }
  await db.prepare("INSERT INTO project_items(id,type,payload,added_at) VALUES(?,?,?,strftime('%Y-%m-%dT%H:%M:%fZ','now')) ON CONFLICT(id) DO UPDATE SET type=excluded.type,payload=excluded.payload,added_at=excluded.added_at").bind(item.id,item.type,JSON.stringify(item)).run();
  const row=await db.prepare("SELECT payload,added_at FROM project_items WHERE id=?").bind(item.id).first();
  return json(projectItemFromRow(row),201);
 } catch(e) {
  if(e.message==="too_large")return json({error:"too_large"},413);
  if(e instanceof SyntaxError)return json({error:"invalid_json"},400);
  if(["invalid_project_item","invalid_archive","invalid_album"].includes(e.message))return json({error:e.message},400);
  return json({error:"project_collection_unavailable"},503);
 }
}

function projectSourceText(value) {
 if(typeof value==="string")return value;
 if(value&&typeof value==="object")return String(value.ko||value.en||Object.values(value).find(x=>typeof x==="string")||"");
 return "";
}
function decodeArchiveText(value) {
 return String(value||"").replace(/<br\s*\/?\s*>/gi," ").replace(/<[^>]*>/g," ").replace(/&(#x[0-9a-f]+|#\d+|amp|lt|gt|quot|apos|nbsp);/gi,(_,entity)=>{
  const named={amp:"&",lt:"<",gt:">",quot:'"',apos:"'",nbsp:" "};
  if(entity[0]!=="#")return named[entity.toLowerCase()]||" ";
  const code=entity[1].toLowerCase()==="x"?parseInt(entity.slice(2),16):parseInt(entity.slice(1),10);
  return Number.isFinite(code)&&code>0&&code<=0x10ffff?String.fromCodePoint(code):" ";
 }).replace(/\s+/g," ").trim();
}
async function archiveProjectSources() {
 const response=await fetch("https://www.sssrobotics.com/archive/",{headers:{"Accept":"text/html"},signal:AbortSignal.timeout(15000)});
 if(!response.ok)throw new Error("archive_source_unavailable");
 const html=await response.text(),items=[],anchorRe=/<a\b([^>]*)>([\s\S]*?)<\/a>/gi;
 let match;
 while((match=anchorRe.exec(html))) {
  const attrs=match[1],body=match[2];
  if(!/(?:^|\s)post-item(?:\s|$)/i.test((attrs.match(/\bclass=["']([^"']*)["']/i)||[])[1]||""))continue;
  const href=(attrs.match(/\bhref=["']([^"']+)["']/i)||[])[1]||"";
  if(!/^\/(?:en\/)?archive\/[a-z0-9][a-z0-9/_-]*\/?$/i.test(href))continue;
  const titleHtml=(body.match(/<span\b[^>]*class=["'][^"']*\bpost-title\b[^"']*["'][^>]*>([\s\S]*?)<\/span>/i)||[])[1]||"";
  const memoHtml=(body.match(/<span\b[^>]*class=["'][^"']*\bpost-memo\b[^"']*["'][^>]*>([\s\S]*?)<\/span>/i)||[])[1]||"";
  const date=(body.match(/<time\b[^>]*datetime=["'](\d{4}-\d{2}-\d{2})["']/i)||[])[1]||"";
  const title=decodeArchiveText(titleHtml),description=decodeArchiveText(memoHtml);
  if(!title)continue;
  const path=new URL(href,"https://www.sssrobotics.com").pathname.replace(/^\/en(?=\/archive\/)/,"");
  try{items.push(normalizeProjectItem({id:"archive:"+path,type:"archive",title,url:path,description,date,image:"",count:0}))}catch{}
 }
 if(!items.length)throw new Error("archive_source_empty");
 return items;
}
async function galleryProjectSources() {
 const response=await fetch("https://www.sssrobotics.com/api/gallery/albums",{headers:{"Accept":"application/json"},signal:AbortSignal.timeout(15000)});
 if(!response.ok)throw new Error("gallery_source_unavailable");
 const albums=await response.json();
 if(!Array.isArray(albums))throw new Error("gallery_source_invalid");
 return albums.map(album=>{
  const id=String(album&&album.id||"");
  const media=Array.isArray(album&&album.media)?album.media:[];
  const date=String(album&& (album.date||album.createdAt||album.updatedAt)||"").slice(0,10);
  const image=String(album&&album.cover||media.find(x=>x&&x.type==="photo"&&x.thumb)?.thumb||media.find(x=>x&&x.type==="video"&&x.poster)?.poster||"");
  return normalizeProjectItem({id:"gallery:"+id,type:"gallery",title:album.title,description:album.description,url:"/gallery/?album="+encodeURIComponent(id),date,image,count:media.length});
 });
}
async function projectSourcesAdmin(request,env,url) {
 if(request.method!=="GET")return json({error:"method_not_allowed"},405);
 if(url.pathname!=="/api/admin/projects/sources")return json({error:"not_found"},404);
 const results=await Promise.allSettled([archiveProjectSources(),galleryProjectSources()]);
 const items=results.flatMap(result=>result.status==="fulfilled"?result.value:[]);
 const warnings=[];
 if(results[0].status==="rejected")warnings.push("아카이브 게시글 목록을 불러오지 못했습니다.");
 if(results[1].status==="rejected")warnings.push("공개 갤러리 앨범 목록을 불러오지 못했습니다.");
 if(!items.length)return json({error:"project_sources_unavailable",warnings},503);
 return json({items,warnings});
}

async function galleryAdmin(request,env,url){
 const path=url.pathname,method=request.method,db=env.GALLERY_DB,bucket=env.GALLERY_MEDIA;
 if(!db||!bucket)return json({error:"gallery_bindings_missing"},503);
 if(!["GET","POST","PUT","DELETE"].includes(method))return json({error:"method_not_allowed"},405);
 if(method!=="GET"&&(request.headers.get("Origin")!==url.origin||request.headers.get("X-Gallery-Request")!=="1"))return json({error:"origin_not_allowed"},403);
 try{
 {const handled=await galleryProtectionAdmin(request,env,url,db,bucket);if(handled)return handled}
 if(path==="/api/admin/gallery/albums"&&method==="GET"){const {results}=await db.prepare("SELECT id,status,payload,revision,updated_at FROM gallery_albums ORDER BY updated_at DESC").all();return json(results.map(x=>({...JSON.parse(x.payload),id:x.id,status:x.status,revision:x.revision,updatedAt:x.updated_at||null})))}
 /* Admin-only image preview for draft thumbnails. Reached only after Access authorization; images only; R2 stays private. */
 const previewId=path.match(/^\/api\/admin\/gallery\/media\/([^/]+)$/)?.[1];
 if(previewId!==undefined&&method==="GET"){if(!galleryUUID(previewId))return json({error:"not_found"},404);const row=await db.prepare("SELECT mime FROM gallery_assets WHERE id=?").bind(previewId).first();if(!row||!["image/jpeg","image/png","image/webp"].includes(row.mime))return json({error:"not_found"},404);const object=await bucket.get(previewId);if(!object)return json({error:"not_found"},404);return new Response(object.body,{headers:{"Content-Type":row.mime,"Cache-Control":"private, no-store","X-Content-Type-Options":"nosniff","Content-Disposition":"inline","Cross-Origin-Resource-Policy":"same-origin"}})}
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
 }catch(e){const known=["invalid_settings","too_large","invalid_body","invalid_album","invalid_archive","invalid_youtube","invalid_asset","unknown_asset","invalid_asset_type","media_caption_required","media_required"];if(e.message==="too_large")return json({error:"too_large"},413);if(known.includes(e.message)||e instanceof SyntaxError)return json({error:known.includes(e.message)?e.message:"invalid_json"},400);return json({error:"gallery_unavailable"},503)}
}

/* Gallery Media CMS (admin-only page; served after Access authorization). Static markup, no secrets. */
const GALLERY_ADMIN_HTML=String.raw`<!doctype html><html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><meta name="robots" content="noindex,nofollow"><meta name="theme-color" content="#080b09"><title>갤러리 관리 | S급로봇연구소 운영 관리 센터</title>
<style>
${ADMIN_SHELL_CSS}main{padding:20px 0 120px}
h1{font-size:clamp(22px,3vw,28px);margin:0;letter-spacing:-.02em}h2{font-size:17px;margin:0}h3{font-size:15px;margin:0}
.page-head{display:flex;align-items:flex-end;justify-content:space-between;gap:12px;flex-wrap:wrap;margin-bottom:18px}
.page-head p{margin:4px 0 0;color:var(--muted);font-size:14px}
.btn{display:inline-flex;align-items:center;justify-content:center;gap:6px;min-height:var(--ctl);padding:0 16px;border:1px solid var(--line2);border-radius:var(--rs);background:var(--s2);font-weight:600;font-size:14px;cursor:pointer;text-decoration:none;color:var(--text);white-space:nowrap;transition:background-color .15s,border-color .15s}
.btn:hover:not(:disabled){border-color:#5e7a58;background:var(--s3)}
.btn:disabled{opacity:.45;cursor:not-allowed}
.btn.primary{background:var(--accent);border-color:var(--accent);color:#0a1206}.btn.primary:hover:not(:disabled){background:#86cc0a;border-color:#86cc0a}
.btn.danger{color:var(--danger);border-color:#5a2f2b;background:transparent}.btn.danger:hover:not(:disabled){background:var(--dangerbg)}
.btn.ghost{background:transparent;border-color:transparent;color:var(--text2)}.btn.ghost:hover:not(:disabled){background:var(--s2);border-color:var(--line)}
.btn.sm{min-height:34px;padding:0 10px;font-size:13px}.btn.icon{width:34px;padding:0}
.btn.is-busy::before{content:"";width:13px;height:13px;border:2px solid currentColor;border-right-color:transparent;border-radius:50%;animation:spin .8s linear infinite}
@keyframes spin{to{transform:rotate(360deg)}}
.badge{display:inline-flex;align-items:center;gap:5px;height:22px;padding:0 8px;border-radius:999px;font-size:11.5px;font-weight:600;border:1px solid var(--line2);color:var(--text2);background:var(--s2);white-space:nowrap}
.badge.pub{color:var(--ink);border-color:#557d2c;background:var(--accentbg)}.badge.pub::before,.badge.draft::before{content:"";width:6px;height:6px;border-radius:50%;background:var(--accent2)}
.badge.draft{color:#d7d2c0;border-color:#4d4a3a;background:#1f1d14}.badge.draft::before{background:#b7ad84}
.badge.warn{color:var(--warn);border-color:#5d4a22;background:var(--warnbg)}
.badge.dirty{color:var(--warn);border-color:#5d4a22;background:var(--warnbg)}
/* stats */
.stats{display:grid;grid-template-columns:repeat(6,minmax(0,1fr));gap:10px;margin-bottom:22px}
.stat{padding:14px 16px;border:1px solid var(--line);border-radius:var(--r);background:var(--s1);min-width:0}
.stat small{display:block;color:var(--muted);font-size:12px}.stat b{display:block;font-size:26px;letter-spacing:-.03em;margin-top:2px;font-variant-numeric:tabular-nums}
.stat.recent b{font-size:14px;line-height:1.35;margin-top:6px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.stat.recent em{font-style:normal;color:var(--muted);font-size:12px}
/* toolbar */
.toolbar{display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin-bottom:14px}
.input,.select,textarea{width:100%;min-height:var(--ctl);padding:9px 12px;border:1px solid var(--line2);border-radius:var(--rs);background:var(--s1);font-size:16px;min-width:0}
.input:focus,.select:focus,textarea:focus{outline:0;border-color:var(--accent);box-shadow:0 0 0 3px rgba(118,185,0,.18)}
textarea{min-height:96px;resize:vertical;line-height:1.55}
.search{flex:1 1 240px;position:relative}.search .input{padding-left:38px}
.search svg{position:absolute;left:12px;top:50%;width:17px;height:17px;transform:translateY(-50%);fill:none;stroke:var(--muted);stroke-width:1.8}
.seg{display:inline-flex;padding:3px;border:1px solid var(--line2);border-radius:999px;background:var(--s1)}
.seg button{border:0;background:transparent;color:var(--text2);min-height:34px;padding:0 12px;border-radius:999px;cursor:pointer;font-size:13px;font-weight:600}
.seg button[aria-pressed=true]{background:var(--s3);color:var(--ink)}
.toolbar .select{width:auto;flex:0 0 auto;font-size:14px}
/* calendar date filter */
.cal-panel{margin:0 0 14px}
.cal-panel>summary h2{font-size:14px}
.cal-body{padding:0 14px 14px}
.cal-tools{display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;margin-bottom:12px}
.cal-month-nav,.cal-mode-row{display:flex;align-items:center;gap:6px}
.cal-month-nav strong{min-width:106px;text-align:center;font-variant-numeric:tabular-nums}
.cal-month-nav .btn{min-width:36px;padding:0 10px}
.cal-tools .btn.clear-date{min-height:34px;padding:0 11px;font-size:12px}
.cal-weekdays,.cal-days{display:grid;grid-template-columns:repeat(7,minmax(0,1fr));gap:5px}
.cal-weekdays{margin-bottom:5px;text-align:center;color:var(--muted);font-size:11px}
.cal-day,.cal-empty{min-width:0;min-height:49px}
.cal-day{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:1px;padding:4px 2px;border:1px solid var(--line);border-radius:8px;background:var(--s1);color:var(--text);cursor:pointer;font:inherit;font-variant-numeric:tabular-nums}
.cal-day:hover{border-color:#5e7a58;background:var(--s2)}
.cal-day[aria-pressed=true]{border-color:var(--accent2);background:var(--accentbg);color:var(--ink);box-shadow:inset 0 0 0 1px var(--accent2)}
.cal-day.in-week{background:#152117;border-color:#4a6537}
.cal-day.in-week[aria-pressed=true]{background:var(--accentbg)}
.cal-day .cal-count{min-height:12px;color:var(--accent2);font:10px/1 var(--mono)}
.cal-help{margin:9px 0 0;color:var(--muted);font-size:12px}
@media(max-width:640px){.cal-body{padding:0 10px 12px}.cal-tools{align-items:flex-start}.cal-tools .seg{max-width:100%}.cal-tools .seg button{padding:0 9px;font-size:12px}.cal-month-nav strong{min-width:94px}.cal-weekdays,.cal-days{gap:3px}.cal-day,.cal-empty{min-height:42px}.cal-day{font-size:13px}.cal-day .cal-count{font-size:9px}}
/* album list */
.albums{display:grid;grid-template-columns:repeat(auto-fill,minmax(280px,1fr));gap:12px}
.albums.table{grid-template-columns:1fr;gap:0;border:1px solid var(--line);border-radius:var(--r);overflow:hidden}
.acard{display:grid;grid-template-rows:auto 1fr;border:1px solid var(--line);border-radius:var(--r);background:var(--s1);overflow:hidden;min-width:0}
.acard .thumb{position:relative;aspect-ratio:16/9;background:var(--s2);overflow:hidden}
.thumb{position:relative;overflow:hidden;background:var(--s2)}.thumb img{width:100%;height:100%;object-fit:cover;display:block}
.thumb .ph{position:absolute;inset:0;display:grid;place-items:center;color:#5f7b55;font:11px var(--mono);letter-spacing:.1em}
.acard .thumb .badge{position:absolute;left:10px;top:10px}
.acard .body{display:grid;gap:6px;padding:12px 14px 14px;min-width:0}
.acard .t{font-weight:700;line-height:1.35;overflow:hidden;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow-wrap:anywhere}
.acard .sub{color:var(--muted);font-size:12.5px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.acard .flags{display:flex;flex-wrap:wrap;gap:5px}
.acard .acts{display:flex;gap:6px;flex-wrap:wrap;margin-top:6px}
.albums.table .acard{grid-template-rows:none;grid-template-columns:96px minmax(0,1fr);border:0;border-radius:0;border-top:1px solid var(--line)}
.albums.table .acard:first-child{border-top:0}
.albums.table .acard .thumb{aspect-ratio:auto;height:100%;min-height:72px}.albums.table .acard .thumb .badge{display:none}
.albums.table .acard .body{grid-template-columns:minmax(0,1fr) auto;align-items:center;column-gap:14px;padding:10px 14px}
.albums.table .acard .t{-webkit-line-clamp:1}.albums.table .acard .acts{grid-column:2;grid-row:1/span 3;margin:0}
.albums.table .acard .flags .badge.st{display:inline-flex}
.empty{display:grid;justify-items:center;gap:8px;padding:48px 20px;text-align:center;border:1px dashed var(--line2);border-radius:var(--r);color:var(--muted)}
.empty strong{color:var(--text);font-size:16px}
.skel{height:230px;border-radius:var(--r);background:linear-gradient(100deg,var(--s1) 30%,var(--s2) 50%,var(--s1) 70%);background-size:300% 100%;animation:sh 1.3s linear infinite}
@keyframes sh{to{background-position:-300% 0}}
/* editor */
.editor-head{display:flex;align-items:center;gap:10px;flex-wrap:wrap;margin-bottom:16px}
.editor-head h1{flex:1 1 200px;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.layout{display:grid;grid-template-columns:minmax(0,1fr) 300px;gap:18px;align-items:start}
.side{position:sticky;top:72px;display:grid;gap:12px}
.panel{border:1px solid var(--line);border-radius:var(--r);background:var(--s1)}
details.panel>summary{display:flex;align-items:center;justify-content:space-between;gap:10px;padding:14px 16px;cursor:pointer;list-style:none;min-height:52px}
details.panel>summary::-webkit-details-marker{display:none}
details.panel>summary::after{content:"";width:8px;height:8px;border-right:2px solid var(--muted);border-bottom:2px solid var(--muted);transform:rotate(45deg);transition:transform .2s;flex:0 0 auto;margin-left:auto}
details.panel[open]>summary::after{transform:rotate(-135deg)}
details.panel>summary .meta{color:var(--muted);font-size:12.5px;font-weight:400}
.pbody{padding:4px 16px 16px;display:grid;gap:14px}
.panel+.panel{margin-top:12px}
.langs{display:grid;grid-template-columns:1fr 1fr;gap:14px}
.lang{display:grid;gap:12px;padding:12px;border:1px solid var(--line);border-radius:var(--rs);background:rgba(19,29,22,.5);min-width:0}
.lang-h{display:flex;align-items:center;justify-content:space-between;gap:8px;font-size:12px;color:var(--muted)}
.lang-h b{font:12px var(--mono);letter-spacing:.1em;color:var(--accent2)}
.field{display:grid;gap:5px;min-width:0}
.field>span{display:flex;align-items:center;gap:6px;font-size:13px;color:var(--text2);font-weight:600}
.req{color:var(--accent2);font-size:11px;font-weight:600}.opt{color:var(--muted);font-size:11px;font-weight:400}
.field small{color:var(--muted);font-size:12px}
.field .count{margin-left:auto;color:var(--muted);font:11px var(--mono);font-weight:400}
.field.invalid .input,.field.invalid textarea,.field.invalid .select{border-color:var(--danger)}
.field .err{color:var(--danger);font-size:12px;display:none}.field.invalid .err{display:block}
.input.missing,textarea.missing{border-color:#6a5524}
.grid2{display:grid;grid-template-columns:1fr 1fr;gap:12px}
/* media */
.drop{display:grid;place-items:center;gap:6px;padding:22px 16px;border:1.5px dashed #4c6942;border-radius:var(--r);background:rgba(31,48,22,.18);text-align:center;cursor:pointer;transition:background-color .15s,border-color .15s}
.drop.over{background:rgba(118,185,0,.12);border-color:var(--accent2)}
.drop svg{width:30px;height:30px;fill:none;stroke:var(--accent2);stroke-width:1.6}
.drop strong{font-size:14px}.drop small{color:var(--muted);font-size:12px}
.yt{display:flex;gap:8px}.yt .input{flex:1}
.queue{display:grid;gap:6px}.queue:empty{display:none}
.q{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:4px 10px;align-items:center;padding:8px 10px;border:1px solid var(--line);border-radius:var(--rs);background:var(--s2);font-size:13px}
.q .n{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.q .s{color:var(--muted);font-size:12px}
.q.done .s{color:var(--ok)}.q.fail{border-color:#5a2f2b}.q.fail .s{color:var(--danger)}
.bar{grid-column:1/-1;height:4px;border-radius:2px;background:var(--s3);overflow:hidden}.bar i{display:block;height:100%;width:0;background:var(--accent);transition:width .15s}
.tiles{display:grid;grid-template-columns:repeat(auto-fill,minmax(132px,1fr));gap:10px}
.tile{position:relative;display:grid;grid-template-rows:auto auto;border:1px solid var(--line2);border-radius:var(--rs);background:var(--s2);overflow:hidden;cursor:pointer;min-width:0;touch-action:manipulation}
.tile[aria-selected=true]{border-color:var(--accent2);box-shadow:0 0 0 1px var(--accent2)}
.tile.dragging{opacity:.4}.tile.drop-before{box-shadow:-3px 0 0 var(--accent2)}.tile.drop-after{box-shadow:3px 0 0 var(--accent2)}
.tile .thumb{aspect-ratio:4/3}
.tile .no{position:absolute;left:6px;top:6px;min-width:22px;height:22px;padding:0 6px;border-radius:11px;background:rgba(5,9,6,.8);font:11px/22px var(--mono);text-align:center}
.tile .cov{position:absolute;right:6px;top:6px;height:22px;padding:0 7px;border-radius:11px;background:var(--accent);color:#0a1206;font-size:11px;font-weight:700;line-height:22px}
.tile .warn{position:absolute;right:6px;bottom:44px;width:20px;height:20px;border-radius:50%;background:var(--warn);color:#2a1d00;font:700 12px/20px var(--sans);text-align:center}
.tile .row{display:flex;align-items:center;justify-content:space-between;gap:4px;padding:5px 6px}
.tile .row span{font-size:11.5px;color:var(--text2);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.tile .row .btns{display:flex;gap:2px;flex:0 0 auto}
.tile .row button{width:28px;height:28px;border:0;border-radius:6px;background:transparent;color:var(--text2);cursor:pointer;font-size:13px}
.tile .row button:hover{background:var(--s3);color:var(--text)}
.detail{display:grid;gap:12px;padding:14px;border:1px solid var(--line2);border-radius:var(--r);background:var(--s2)}
.detail-h{display:flex;align-items:center;gap:10px;flex-wrap:wrap}
.detail-h img{width:72px;height:48px;object-fit:cover;border-radius:6px;background:var(--s3)}
.detail-h .grow{flex:1;min-width:0}.detail-h .grow b{display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.detail-h .grow small{color:var(--muted)}
.hint{color:var(--muted);font-size:12.5px;margin:0}
/* side */
.side .pbody{padding-top:14px}
.status-line{display:flex;align-items:center;justify-content:space-between;gap:8px}
.check{list-style:none;margin:0;padding:0;display:grid;gap:7px;font-size:13px}
.check li{display:flex;gap:8px;align-items:flex-start;color:var(--text2)}
.check li::before{content:"";flex:0 0 auto;width:16px;height:16px;margin-top:2px;border-radius:50%;border:1.5px solid var(--line2)}
.check li.ok::before{background:var(--accent);border-color:var(--accent);box-shadow:inset 0 0 0 3px var(--s1)}
.check li.bad{color:var(--warn)}.check li.bad::before{border-color:var(--warn)}
.savemeta{color:var(--muted);font-size:12px;margin:0}
.side .btn{width:100%}
.actionbar{position:fixed;left:0;right:0;bottom:0;z-index:30;display:none;gap:8px;padding:10px 12px max(10px,env(safe-area-inset-bottom));background:rgba(8,11,9,.96);border-top:1px solid var(--line);backdrop-filter:blur(10px)}
.actionbar .btn{flex:1;min-width:0;padding:0 8px}
.banner{display:flex;gap:10px;align-items:center;flex-wrap:wrap;padding:10px 14px;margin-bottom:14px;border:1px solid #5d4a22;border-radius:var(--rs);background:var(--warnbg);color:var(--warn);font-size:13.5px}
.banner span{flex:1 1 220px}
/* toast & modal */
.toasts{position:fixed;right:16px;bottom:16px;z-index:60;display:grid;gap:8px;width:min(380px,calc(100% - 32px))}
.toast{display:flex;gap:10px;align-items:flex-start;padding:12px 14px;border:1px solid var(--line2);border-radius:var(--rs);background:#121b14;box-shadow:0 10px 30px rgba(0,0,0,.5);font-size:14px;animation:tin .2s ease}
.toast.ok{border-color:#557d2c}.toast.err{border-color:#7a3a34}
.toast p{margin:0;flex:1}.toast .btn{min-height:30px;padding:0 10px;font-size:12.5px}
@keyframes tin{from{opacity:0;transform:translateY(6px)}}
dialog.modal{width:min(460px,calc(100% - 32px));padding:0;border:1px solid var(--line2);border-radius:var(--r);background:#0f1712;color:var(--text)}
dialog.modal::backdrop{background:rgba(0,0,0,.7)}
.modal-b{padding:20px;display:grid;gap:10px}.modal-b p{margin:0;color:var(--text2);font-size:14px;overflow-wrap:anywhere}
.modal-f{display:flex;justify-content:flex-end;gap:8px;padding:12px 20px 18px;flex-wrap:wrap}
dialog.preview{width:min(1000px,calc(100% - 24px));max-height:calc(100dvh - 24px);overflow:hidden}dialog.preview[open]{display:flex;flex-direction:column}dialog.preview .pv{flex:1 1 auto;min-height:0}
.pv{display:grid;grid-template-columns:340px minmax(0,1fr);gap:18px;padding:18px;overflow:auto}
.pv-card{border:1px solid #485b49;border-radius:19px;overflow:hidden;background:linear-gradient(145deg,#1b2822,#0f1a15 52%,#0b130f)}
.pv-card .thumb{aspect-ratio:16/10}.pv-card .b{display:grid;gap:6px;padding:14px 18px 16px}
.pv-card .d{font:11px var(--mono);color:#cefa9b}.pv-card .tt{font-size:17px;font-weight:700;line-height:1.3}.pv-card .ds{color:var(--muted);font-size:13.5px;line-height:1.6}
.pv-media{display:grid;grid-template-columns:repeat(auto-fill,minmax(120px,1fr));gap:8px;align-content:start}
.pv-media figure{margin:0;display:grid;gap:4px}.pv-media .thumb{aspect-ratio:4/3;border-radius:8px}.pv-media figcaption{font-size:12px;color:var(--muted);overflow-wrap:anywhere}
.pv-lang{display:inline-flex;margin-bottom:8px}
@media(max-width:1100px){.stats{grid-template-columns:repeat(3,minmax(0,1fr))}}
@media(max-width:900px){.layout{grid-template-columns:1fr}.side{position:static}.side .desk{display:none}.actionbar{display:flex}.pv{grid-template-columns:1fr}}
@media(max-width:640px){.wrap{width:calc(100% - 24px)}.stats{grid-template-columns:repeat(2,minmax(0,1fr))}.stat.recent{grid-column:1/-1}.langs,.grid2{grid-template-columns:1fr}.toolbar .search{flex-basis:100%}.albums.table .acard .body{grid-template-columns:1fr}.albums.table .acard .acts{grid-column:auto;grid-row:auto}.top small{display:none}.tiles{grid-template-columns:repeat(auto-fill,minmax(104px,1fr))}.toasts{bottom:84px}}
@media(prefers-reduced-motion:reduce){*,*::before,*::after{animation:none!important;transition:none!important}}
/* watermark & image protection */
@font-face{font-family:SSSBrand;src:url(data:font/woff2;base64,d09GMgABAAAAAAbQAA4AAAAADpAAAAZ6AAFPGgAAAAAAAAAAAAAAAAAAAAAAAAAAGhQbbBwqBmA/U1RBVDYAZAqHZIZQATYCJAMWCxIABCAFjk4HIBvxDFFUbmIEPxNsOrGFh9nx1mYR5uSE1FiE8MX/R0gyy0Mw7n13HxzExCREMUOxqbTFtrTStsn9fqqRxO2bOpL3fF+2N0NKoXQoiRApkcOHx0vfDyvnrpDnQhxYOgOA82ARkLvfbKPlZSfpAqUR3SlhMQhJIXb+696fvmz7gkKuMuQXFuEQGmNK/2xOmv4gKWuXsbfaxvwQT1BjvuC3QhKEWsNIhLLoNjelq44kRa0z8yTUPh3m+Tfxi4hzi6iK2jkCTUCMq1A3Lelgjhs/7t0cfQTeu1GErTFgH8Dw3hlikqIaop+eqErdjjDo4SkAmjuROWf54++1y8nF8k3rKVGqzFV8fWbJT4uT21NAOrAIONjB9rTa+8H6fOCX/jOxtwx5h/9oihO7HjDuSghDIu17TDu4Blliv93bCbf7xi8q6AyVCFtAtwbCuz+zp92dQ1wut6Vqq/b+kiP8iclnPnw29sPv/N+aNTfzV/z6qH/dOzoLILgIQsI9GgFwAYgFQO4AAAAGAMCBgAELBhwY8EyTATZBTyuB0S3QYbRE6DVxtDYyEkWqo53ZsXv/Vih0JspkkMlzc+UIDfe4X/pIkacf9ZDrTlIqyYibI5TX5SdXHucV3eiJJsS0vYOIbXq8/neZKqevst2T6KPRkOhzJll1MzGAtkojy+n9nRT9I6r0aP1GI0qPNSZGRDyleJ3MmLD69ar93fqO7EFOnvLx3EcXcvnD3BzFI4UUcFr7nkoXrSkzIIaM7V2qJ+q3mxDTtpfQ7yLwa/4gIdkWxvAsP/dcQM5eMdrjqqoBC5sVPF0NCLSXJLRHWcixFiR5/AhbHRSa2s81PqaXc0CUJ4msS66QDrVS+N27STaPG3/qX/muPdrV0zX0iggmJrZXi39aYoVHeLy/l/cgr0yTBc4nvK+cXDZ62vl/tStWf6sZfxGjeyB/gPPEuxPNgl6X1eERH8ib3m8ltSIt3Al72mGuuY3DNNuf7PHha6Srob3i5j6B+ceY37CffXN2OKs79cFUU6eSsuW4C5fHMo1eOC6wNBGqhWPsjOq50rmoPK5VkE/p/nBPi60WSPvpKWF/b//3MDMC1G4u+ziewC0c5qzaNUPYd2+f2c674i4xiepSVoc7eJgDQYKh4Hpm9c/YDa+t+8vPmbJt7UsL7L7Yued3LOXazpv2lr+1Tli/6tcCu492qDwulC3HA/z3J8Ml1yTeQTsKSz598mp9ddPO4cCUr6OGfR8WPGraV6f9t+xaXn31KXm7I//isC/DUHB6mvVD6yXWD6x3jpSADZdQ+7S/PPrSbXuL9LWUmp10RxylmTB2lPru4DET7w8erh47YbjmvjjRzsgf/UM6lSX0CgP6ZyLx2y8kfGBcP1/WL3Md/AuIxfLwzPvtZdj160BXwU91z0+A3+QlawX+Y1/GV2FPRYJgj4SrWgmiYxdW+A1/zwLa5ZV6Q0/fWLXmtA9Po07w6HBal390ItWwaU9iYVaZpVb3rGCdPbOoZSXbvlnZmj9WCYfEmlUNxt6sFhepDtawlFbPbDbWEsYZGWu1lr/MbMfP7GBMG+Au7p2CZjnq1PE079BC2D4wiMkiAF/sJcUlpQAjyBbQ90HCTBFrCDbH6AQdpoEYDfA8/lYEUmzplnQmaQtiEqJS4gpKWh49WSk5jj3o+bkMhxAYaG57tj7YLByQEpUE+JWSO88IgOaIME8kJhCqNQQITFI1ut3ubwCEkR2nBQbwKRnNk4GrAI1WTB4ncjE73P2jWCEkRqW7dG7QEIqNsBGsZp9giIg0uyJAUXNmE0NoFbEKCSoJMBjItNBoIrYJ4tDZ5hQjMzDELhVH8YGl1exIAxpEvuWI5igBAQf0eU4Q4kwRkJjCKFSRtAyN+DP1O4/Q6wCXGiIBjI1ExEcWM83p6pE6fujoiA67Ww2x5UaLEzs3B1GVWP0SruS6UBjQcwKYG3sSddE2t0CYNaQFmZbhrIkDMl32yVRbx1LXzFLHyiPwNHxloGeqxOoo0HqdFhlMhl5Xbaq8eY9bKz/hhIuD6HYaLNi4otgCEgJOyaoEuXJQ6RpjHlk1QFetxJysQXjDjygKtlkLMsWZtVyuEbUQGcixmhnbMgowe+xE4XE3lrhrQDgaP7q25hVMJLCbLPAG8RgA4k3DQuIZFf0Z+Yfh1GZsIhlwT67JBGPKmSz52Dr5PVryQv+bYLBa3rDGoUtuf78GAA==) format("woff2");font-display:block}
.wm-grid{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1.1fr);gap:18px;align-items:start}
.wm-col{display:grid;gap:14px;min-width:0}
.wm-box{display:grid;gap:12px;padding:14px;border:1px solid var(--line);border-radius:var(--rs);background:rgba(19,29,22,.5);min-width:0}
.wm-box h3{display:flex;align-items:center;justify-content:space-between;gap:8px}
.wm-check{display:flex;align-items:center;gap:10px;min-height:34px;font-size:14px;color:var(--text2);cursor:pointer}
.wm-check input{width:18px;height:18px;margin:0;accent-color:var(--accent);flex:0 0 auto}
.wm-check small{color:var(--muted);font-size:12px}
.wm-range{display:grid;grid-template-columns:minmax(0,1fr) 52px;gap:10px;align-items:center}
.wm-range input{width:100%;accent-color:var(--accent)}
.wm-range output{font:13px var(--mono);color:var(--ink);text-align:right}
.wm-stage{position:relative;display:grid;place-items:center;min-height:220px;border:1px solid var(--line);border-radius:var(--rs);background:#050806;overflow:hidden}
.wm-stage canvas{display:block;max-width:100%;max-height:420px;height:auto}
.wm-stage .ph{color:var(--muted);font-size:13px;padding:20px;text-align:center}
.wm-acts{display:flex;gap:8px;flex-wrap:wrap}
.wm-stat{display:flex;gap:6px;flex-wrap:wrap;align-items:center}
.wm-photos{display:grid;grid-template-columns:repeat(auto-fill,minmax(168px,1fr));gap:10px}
.wm-photo{display:grid;gap:6px;padding:8px;border:1px solid var(--line2);border-radius:var(--rs);background:var(--s2);min-width:0}
.wm-photo .thumb{aspect-ratio:4/3;border-radius:6px}
.wm-photo .select{font-size:13px;min-height:34px;padding:4px 8px}
.wm-photo .links{display:flex;gap:4px;flex-wrap:wrap}
.wm-photo .links a{font-size:12px;color:var(--accent2);text-decoration:none;border-bottom:1px solid rgba(163,230,53,.35)}
.wm-custom{display:grid;gap:8px}
.wm-note{margin:0;padding:10px 12px;border:1px solid var(--line);border-left:3px solid var(--accent);border-radius:var(--rs);color:var(--text2);font-size:12.5px;line-height:1.55}
@media(max-width:900px){.wm-grid{grid-template-columns:1fr}}
[hidden]{display:none!important}
</style></head><body>
__ADMIN_SHELL__
<main class="wrap">
<section id="listView" aria-labelledby="listTitle">
 <div class="page-head"><div><h1 id="listTitle">갤러리 관리</h1><p>사진·영상 앨범을 만들고 한·영 콘텐츠를 관리한 뒤 공개 갤러리에 게시합니다.</p></div><button class="btn primary" id="newAlbum" type="button">+ 새 앨범</button></div>
 <section class="stats" aria-label="운영 현황">
  <div class="stat"><small>전체 앨범</small><b data-k="total">—</b></div>
  <div class="stat"><small>공개 앨범</small><b data-k="published">—</b></div>
  <div class="stat"><small>임시 저장 · 비공개</small><b data-k="draft">—</b></div>
  <div class="stat"><small>등록된 사진</small><b data-k="photos">—</b></div>
  <div class="stat"><small>등록된 영상</small><b data-k="videos">—</b></div>
  <div class="stat recent"><small>최근 수정</small><b data-k="recent">—</b><em data-k="recentAt"></em></div>
 </section>
 <details class="panel" id="wmPanel" style="margin-bottom:18px"><summary><h2>워터마크 · 이미지 보호</h2><span class="meta" id="wmMeta">불러오는 중…</span></summary><div class="pbody">
  <p class="wm-note">방문자에게는 공식 로고와 브랜드 제목이 합성된 <b>공개 이미지</b>만 제공됩니다. <b>원본은 비공개 저장소에 그대로 보관</b>되며 관리자만 열람·다운로드할 수 있습니다. 보호 설정을 꺼도 원본은 공개되지 않습니다. 화면 캡처나 편집 도구를 통한 워터마크 제거까지 완전히 막을 수는 없습니다.</p>
  <div class="wm-grid">
   <div class="wm-col">
    <div class="wm-box"><h3>전체 갤러리 워터마크</h3>
     <label class="wm-check"><input type="checkbox" id="wmEnabled"> 워터마크 사용</label>
     <label class="field"><span>불투명도</span><div class="wm-range"><input type="range" id="wmOpacity" min="10" max="100" step="5"><output id="wmOpacityOut"></output></div></label>
     <label class="field"><span>크기 <small>기본 크기 대비</small></span><div class="wm-range"><input type="range" id="wmScale" min="50" max="200" step="5"><output id="wmScaleOut"></output></div></label>
     <label class="field"><span>위치</span><select class="select" id="wmPosition"><option value="br">우측 하단</option><option value="bl">좌측 하단</option><option value="tr">우측 상단</option><option value="tl">좌측 상단</option></select></label>
     <label class="wm-check"><input type="checkbox" id="wmThumb"> 썸네일에 적용</label>
     <label class="wm-check"><input type="checkbox" id="wmViewer"> 사진 확대 보기에 적용</label>
     <label class="wm-check"><input type="checkbox" id="wmFullscreen"> 전체화면 보기에 적용</label>
     <p class="hint" id="wmLinkedNote">확대 보기와 전체화면은 같은 2560px 공개 이미지를 사용합니다. 둘 중 하나라도 켜져 있으면 두 화면 모두에 워터마크가 표시되고, 둘 다 꺼야 워터마크 없는 공개본이 됩니다. 이 경우에도 원본은 공개되지 않습니다.</p>
    </div>
    <div class="wm-box"><h3>이미지 보호 <small class="badge" id="wmOrigBadge">원본: 관리자 전용</small></h3>
     <label class="wm-check"><input type="checkbox" id="pEnabled"> 갤러리 이미지 다운로드 제한 사용</label>
     <label class="wm-check"><input type="checkbox" id="pContext"> 우클릭 이미지 저장 메뉴 제한</label>
     <label class="wm-check"><input type="checkbox" id="pLongpress"> 모바일 길게 누르기 저장 제한</label>
     <label class="wm-check"><input type="checkbox" id="pDrag"> 이미지 드래그 제한</label>
     <label class="wm-check"><input type="checkbox" id="pHotlink"> 외부 사이트 이미지 삽입(Hotlink) 제한</label>
     <p class="hint">우클릭·길게 누르기·드래그 제한은 편의상 장치일 뿐 보안 기능이 아닙니다. 실제 보호는 원본 접근 차단과 공개 이미지 워터마크 합성입니다. YouTube·동영상에는 적용되지 않습니다.</p>
    </div>
    <div class="wm-acts"><button class="btn primary" type="button" id="wmSave">설정 저장</button><button class="btn" type="button" id="wmReset">기본값 복원</button></div>
   </div>
   <div class="wm-col">
    <div class="wm-box"><h3>실시간 미리보기 <span class="seg" role="group" aria-label="미리보기 종류"><button type="button" data-wmview="public" aria-pressed="true">공개 이미지</button><button type="button" data-wmview="original" aria-pressed="false">원본</button></span></h3>
     <label class="field"><span class="sr">미리보기 사진</span><select class="select" id="wmSample"></select></label>
     <div class="wm-stage" id="wmStage"><p class="ph">사진을 불러오는 중…</p></div>
     <p class="hint" id="wmSampleInfo"></p>
    </div>
    <div class="wm-box"><h3>공개 이미지 생성 상태</h3>
     <div class="wm-stat" id="wmStat"></div>
     <div class="bar" style="grid-column:auto"><i id="wmBar"></i></div>
     <p class="hint" id="wmJob" role="status" aria-live="polite"></p>
     <div class="wm-acts"><button class="btn sm" type="button" id="wmGenerate">누락·변경분 생성</button><button class="btn sm" type="button" id="wmHash">원본 SHA-256 보고서</button></div>
    </div>
   </div>
  </div>
  <div class="wm-box"><h3>앨범·개별 사진 설정 <small class="hint">우선순위: 개별 사진 &gt; 앨범 &gt; 전체 갤러리</small></h3>
   <div class="grid2"><label class="field"><span>앨범</span><select class="select" id="wmAlbum"></select></label>
    <label class="field"><span>앨범 워터마크</span><select class="select" id="wmAlbumMode"><option value="inherit">전체 설정 상속</option><option value="custom">앨범 사용자 지정</option></select></label></div>
   <div class="wm-custom" id="wmAlbumCustom" hidden></div>
   <div class="wm-photos" id="wmPhotos"></div>
  </div>
 </div></details>
 <div class="toolbar" role="search">
  <label class="search"><span class="sr">앨범 검색</span><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="6.5"/><path d="m16 16 4.5 4.5"/></svg><input class="input" id="q" type="search" placeholder="제목·설명 검색 (한/영)" autocomplete="off"></label>
  <div class="seg" role="group" aria-label="공개 상태"><button type="button" data-st="all" aria-pressed="true">전체</button><button type="button" data-st="published" aria-pressed="false">공개</button><button type="button" data-st="draft" aria-pressed="false">임시 저장</button></div>
  <label><span class="sr">카테고리</span><select class="select" id="fcat"><option value="all">모든 카테고리</option><option value="simulation">시뮬레이션</option><option value="robotics">실물 로봇</option><option value="research">연구 활동</option><option value="events">현장·행사</option></select></label>
  <label><span class="sr">앨범 날짜 정렬</span><select class="select" id="fsort"><option value="newest">날짜 최신순</option><option value="oldest">날짜 오래된순</option></select></label>
  <div class="seg" role="group" aria-label="보기 방식"><button type="button" data-view="grid" aria-pressed="true">카드</button><button type="button" data-view="table" aria-pressed="false">목록</button></div>
 </div>
 <details class="panel cal-panel" id="calendarPanel">
  <summary><h2>달력으로 게시 날짜 찾기</h2><span class="meta" id="calendarMeta">날짜 전체 보기</span></summary>
  <div class="cal-body">
   <div class="cal-tools">
    <div class="cal-month-nav"><button class="btn sm" id="calPrev" type="button" aria-label="이전 달">←</button><strong id="calendarMonth"></strong><button class="btn sm" id="calNext" type="button" aria-label="다음 달">→</button></div>
    <div class="cal-mode-row"><div class="seg" role="group" aria-label="날짜 필터 방식"><button type="button" data-cal-mode="day" aria-pressed="true">해당일</button><button type="button" data-cal-mode="week" aria-pressed="false">해당 주</button></div><button class="btn clear-date" id="calClear" type="button" hidden>날짜 필터 해제</button></div>
   </div>
   <div class="cal-weekdays" aria-hidden="true"><span>월</span><span>화</span><span>수</span><span>목</span><span>금</span><span>토</span><span>일</span></div>
   <div class="cal-days" id="calDays" role="group" aria-label="게시 날짜 선택"></div>
   <p class="cal-help">날짜 칸의 숫자는 해당 앨범 날짜에 등록된 앨범 수입니다. 날짜를 누르면 현재 상태·카테고리 필터와 함께 적용됩니다.</p>
  </div>
 </details>
 <p id="listStatus" class="hint" role="status" aria-live="polite"></p>
 <div id="albums" class="albums" aria-busy="true"><div class="skel"></div><div class="skel"></div><div class="skel"></div></div>
</section>

<section id="editView" hidden aria-labelledby="editTitle">
 <div class="editor-head"><button class="btn ghost sm" id="back" type="button">← 앨범 목록</button><h1 id="editTitle">새 앨범</h1><span id="editStatus" class="badge draft">임시 저장</span><span id="dirtyBadge" class="badge dirty" hidden>저장되지 않은 변경</span></div>
 <div id="restoreBanner" class="banner" hidden><span>이 브라우저에 저장되지 않은 편집 내용이 남아 있습니다. 복원할까요?</span><button class="btn sm" id="restoreYes" type="button">복원</button><button class="btn ghost sm" id="restoreNo" type="button">삭제</button></div>
 <form id="form" novalidate>
 <div class="layout"><div class="mainc">
  <details class="panel" open><summary><h2>기본 정보</h2><span class="meta" id="basicMeta"></span></summary><div class="pbody">
   <div class="langs">
    <div class="lang" lang="ko"><div class="lang-h"><b>KO · 한국어</b><span id="koState"></span></div>
     <label class="field" id="f-titleKo"><span>제목 <em class="req">필수</em><i class="count" data-for="titleKo"></i></span><input class="input" id="titleKo" maxlength="160" autocomplete="off"><em class="err">한국어 제목을 입력해 주세요.</em></label>
     <label class="field"><span>설명 <em class="opt">선택</em><i class="count" data-for="descriptionKo"></i></span><textarea id="descriptionKo" maxlength="1500"></textarea></label>
    </div>
    <div class="lang" lang="en"><div class="lang-h"><b>EN · English</b><span id="enState"></span></div>
     <label class="field" id="f-titleEn"><span>Title <em class="req">필수</em><i class="count" data-for="titleEn"></i></span><input class="input" id="titleEn" maxlength="160" autocomplete="off"><em class="err">영어 제목을 입력해 주세요.</em></label>
     <label class="field"><span>Description <em class="opt">선택</em><i class="count" data-for="descriptionEn"></i></span><textarea id="descriptionEn" maxlength="1500"></textarea></label>
    </div>
   </div>
   <div class="grid2">
    <label class="field" id="f-date"><span>날짜 <em class="req">필수</em></span><input class="input" id="date" type="date"><em class="err">날짜를 선택해 주세요.</em></label>
    <label class="field"><span>카테고리 <em class="req">필수</em></span><select class="select" id="category"><option value="simulation">시뮬레이션</option><option value="robotics">실물 로봇</option><option value="research">연구 활동</option><option value="events">현장·행사</option></select></label>
    <label class="field" id="f-archiveKo"><span>관련 연구노트 (KO) <em class="opt">선택</em></span><input class="input" id="archiveKo" placeholder="/archive/slug/" autocomplete="off" inputmode="url"><em class="err">형식: /archive/영문-슬러그/</em></label>
    <label class="field" id="f-archiveEn"><span>관련 연구노트 (EN) <em class="opt">선택</em></span><input class="input" id="archiveEn" placeholder="/en/archive/slug/" autocomplete="off" inputmode="url"><em class="err">형식: /en/archive/slug/</em></label>
   </div>
  </div></details>

  <details class="panel" open><summary><h2>미디어 관리</h2><span class="meta" id="mediaMeta"></span></summary><div class="pbody">
   <label class="drop" id="drop"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 15V4m0 0-4 4m4-4 4 4M5 15v4h14v-4"/></svg><strong>사진·영상을 끌어다 놓거나 클릭해 선택</strong><small>여러 파일 동시 선택 · 사진 20MB(웹용 WebP로 자동 변환) · 영상 MP4/WebM 25MB · 앨범당 최대 40개</small><input class="sr" id="files" type="file" multiple accept="image/jpeg,image/png,image/webp,video/mp4,video/webm"></label>
   <div class="field" id="f-yt"><span>YouTube 링크 추가 <em class="opt">watch · Shorts · live · youtu.be</em></span><div class="yt"><input class="input" id="youtube" type="url" inputmode="url" placeholder="https://www.youtube.com/watch?v=…" autocomplete="off"><button class="btn" id="addYoutube" type="button">추가</button></div><em class="err">유효한 YouTube 주소가 아닙니다.</em></div>
   <div class="queue" id="queue" aria-live="polite"></div>
   <p class="hint" id="mediaHint">타일을 선택하면 사진별 설명(필수)과 대체 텍스트(선택)를 편집할 수 있습니다. 드래그하거나 ←→ 버튼으로 순서를 바꿉니다.</p>
   <div class="tiles" id="tiles" role="listbox" aria-label="앨범 미디어 (순서대로)"></div>
   <div class="detail" id="detail" hidden></div>
  </div></details>
 </div>
 <aside class="side" aria-label="게시">
  <div class="panel"><div class="pbody">
   <div class="status-line"><h2>게시 상태</h2><span id="sideStatus" class="badge draft">임시 저장</span></div>
   <ul class="check" id="checklist"></ul>
   <p class="savemeta" id="saveMeta">아직 저장되지 않았습니다.</p>
   <div class="desk" style="display:grid;gap:8px">
    <button class="btn primary" type="button" data-act="publish">갤러리 게시</button>
    <button class="btn" type="button" data-act="draft">임시 저장</button>
    <button class="btn" type="button" data-act="preview">미리보기</button>
    <button class="btn" type="button" data-act="unpublish" hidden>공개 해제</button>
    <button class="btn danger" type="button" data-act="delete" hidden>앨범 삭제</button>
   </div>
  </div></div>
  <p class="hint">공개 권한을 확인한 미디어만 등록하세요. 업로드한 파일은 앨범을 게시하기 전까지 비공개 저장소에만 보관됩니다.</p>
 </aside></div>
 </form>
 <div class="actionbar" id="actionbar"><button class="btn" type="button" data-act="draft">임시 저장</button><button class="btn" type="button" data-act="preview">미리보기</button><button class="btn primary" type="button" data-act="publish">게시</button><button class="btn icon" type="button" data-act="more" aria-label="추가 작업">⋯</button></div>
</section>
</main>
<div class="toasts" id="toasts" aria-live="polite"></div>
<dialog class="modal" id="confirm" aria-labelledby="cTitle"><form method="dialog"><div class="modal-b"><h2 id="cTitle"></h2><p id="cText"></p></div><div class="modal-f"><button class="btn ghost" value="cancel">취소</button><button class="btn" id="cOk" value="ok">확인</button></div></form></dialog>
<dialog class="modal" id="more" aria-label="추가 작업"><form method="dialog"><div class="modal-b"><h2>추가 작업</h2></div><div class="modal-f" style="justify-content:stretch;display:grid"><button class="btn" value="unpublish" id="moreUnpub">공개 해제</button><button class="btn danger" value="delete" id="moreDel">앨범 삭제</button><button class="btn ghost" value="cancel">닫기</button></div></form></dialog>
<dialog class="modal preview" id="preview" aria-labelledby="pvTitle"><div class="modal-b" style="padding-bottom:0"><h2 id="pvTitle">공개 갤러리 미리보기</h2><p>저장 전 내용으로 공개 페이지의 카드와 미디어 구성을 확인합니다. 실제 공개는 게시 후 반영됩니다.</p><div class="seg pv-lang" role="group" aria-label="미리보기 언어"><button type="button" data-pv="ko" aria-pressed="true">한국어</button><button type="button" data-pv="en" aria-pressed="false">English</button></div></div><div class="pv" id="pvBody"></div><div class="modal-f"><button class="btn" type="button" id="pvClose">닫기</button></div></dialog>
<script>
(()=>{"use strict";
const $=id=>document.getElementById(id);
const CAT={simulation:"시뮬레이션",robotics:"실물 로봇",research:"연구 활동",events:"현장·행사"};
const CAT_EN={simulation:"Simulation",robotics:"Robotics",research:"Research",events:"Events"};
const ERR={too_large:"파일 또는 요청 용량이 제한을 초과했습니다.",invalid_body:"요청 본문이 비어 있습니다. 다시 시도해 주세요.",invalid_json:"요청 형식 오류입니다. 페이지를 새로고침해 주세요.",invalid_album:"필수 항목(한·영 제목, 날짜, 카테고리)을 확인해 주세요.",invalid_archive:"연구노트 경로 형식이 올바르지 않습니다. 예: /archive/slug/",invalid_youtube:"YouTube 주소 중 유효하지 않은 항목이 있습니다.",invalid_asset:"미디어 파일 정보가 올바르지 않습니다. 해당 항목을 삭제 후 다시 업로드해 주세요.",unknown_asset:"서버에 없는 미디어가 포함되어 있습니다. 해당 항목을 다시 업로드해 주세요.",invalid_asset_type:"미디어 유형이 일치하지 않습니다.",media_caption_required:"모든 미디어에 한국어·영어 설명을 입력해 주세요.",media_required:"게시하려면 미디어가 1개 이상 필요합니다.",revision_conflict:"다른 곳에서 이 앨범이 먼저 수정되었습니다. 최신 내용을 불러온 뒤 다시 편집해 주세요.",unsupported_media:"지원하지 않는 파일 형식입니다. (JPEG·PNG·WebP·MP4·WebM)",invalid_media_signature:"파일 내용이 확장자와 일치하지 않습니다.",origin_not_allowed:"보안 확인에 실패했습니다. 관리자 페이지를 새로고침해 주세요.",gallery_bindings_missing:"갤러리 저장소가 아직 연결되지 않았습니다. (D1/R2 바인딩 필요)",gallery_unavailable:"갤러리 서버가 일시적으로 응답하지 않습니다.",method_not_allowed:"허용되지 않은 요청입니다.",not_found:"대상을 찾을 수 없습니다. 이미 삭제되었을 수 있습니다.",network:"네트워크 연결을 확인해 주세요.",forbidden:"관리자 인증이 만료되었습니다. 새로고침 후 다시 로그인해 주세요."};
const msgOf=e=>ERR[e&&e.message]||("알 수 없는 오류 ("+(e&&e.message||"unknown")+")");
const el=(tag,cls,text)=>{const e=document.createElement(tag);if(cls)e.className=cls;if(text!==undefined&&text!==null)e.textContent=text;return e};
const today=()=>new Intl.DateTimeFormat("sv-SE",{timeZone:"Asia/Seoul",year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date());
const fmtTime=v=>{if(!v)return"";const d=new Date(String(v).replace(" ","T")+(/Z|[+-]\d\d:?\d\d$/.test(v)?"":"Z"));return isNaN(d)?"":d.toLocaleString("ko-KR",{timeZone:"Asia/Seoul",month:"short",day:"numeric",hour:"2-digit",minute:"2-digit"})};
const ytId=v=>{try{const u=new URL(v);if(u.protocol!=="https:"||u.username||u.password||u.port)return null;const h=u.hostname;let id=null;if(h==="youtu.be")id=u.pathname.split("/")[1];else if(["youtube.com","www.youtube.com","m.youtube.com"].includes(h))id=u.pathname==="/watch"?u.searchParams.get("v"):(/^\/(shorts|live|embed)\//.test(u.pathname)?u.pathname.split("/")[2]:null);return /^[A-Za-z0-9_-]{11}$/.test(id||"")?id:null}catch{return null}};
const ytURL=m=>m.orientation==="portrait"?"https://www.youtube.com/shorts/"+m.id:"https://www.youtube.com/watch?v="+m.id;
const thumbSrc=m=>m.preview||(m.type==="photo"&&m.assetId?"/api/admin/gallery/media/"+m.assetId:m.type==="youtube"?"https://i.ytimg.com/vi/"+(m.id||ytId(m.url))+"/mqdefault.jpg":null);
function thumb(m,cls){const box=el("div","thumb"+(cls?" "+cls:""));const src=thumbSrc(m);if(src){const i=el("img");i.alt="";i.loading="lazy";i.decoding="async";i.src=src;i.addEventListener("error",()=>{i.remove();box.append(el("span","ph","NO PREVIEW"))},{once:true});box.append(i)}else box.append(el("span","ph",m.type==="video"?"▶ VIDEO":"SSS / MEDIA"));return box}

/* ---------- API ---------- */
async function api(path,opt={}){let res;try{res=await fetch("/api/admin/gallery/"+path,{...opt,credentials:"same-origin",cache:"no-store",headers:{"X-Gallery-Request":"1",...(opt.headers||{})}})}catch{throw Error("network")}
 if(res.status===401||res.status===403&&!(res.headers.get("content-type")||"").includes("json"))throw Error("forbidden");
 let data=null;try{data=await res.json()}catch{}if(!res.ok)throw Error(data&&data.error||"HTTP "+res.status);return data}
function uploadXHR(blob,onProgress){return new Promise((resolve,reject)=>{const x=new XMLHttpRequest();x.open("POST","/api/admin/gallery/upload");x.setRequestHeader("Content-Type",blob.type);x.setRequestHeader("X-Gallery-Request","1");x.responseType="json";x.upload.onprogress=e=>{if(e.lengthComputable)onProgress(e.loaded/e.total)};x.onload=()=>x.status===201?resolve(x.response):reject(Error(x.response&&x.response.error||(x.status===403?"forbidden":"HTTP "+x.status)));x.onerror=()=>reject(Error("network"));x.onabort=()=>reject(Error("network"));x.send(blob)})}

/* ---------- toast / confirm ---------- */
function toast(text,kind,action,key){const box=$("toasts");if(kind==="ok")box.querySelectorAll(".toast.err").forEach(x=>x.remove());if(key)box.querySelectorAll('[data-key="'+key+'"]').forEach(x=>x.remove());while(box.children.length>=3)box.firstElementChild.remove();const t=el("div","toast "+(kind||""));if(key)t.dataset.key=key;t.setAttribute("role",kind==="err"?"alert":"status");t.append(el("p","",text));if(action){const b=el("button","btn",action.label);b.type="button";b.addEventListener("click",()=>{t.remove();action.run()});t.append(b)}const x=el("button","btn ghost","×");x.type="button";x.setAttribute("aria-label","알림 닫기");x.addEventListener("click",()=>t.remove());t.append(x);$("toasts").append(t);setTimeout(()=>t.remove(),kind==="err"?12000:4000)}
function ask(title,text,ok,danger){return new Promise(resolve=>{const d=$("confirm");$("cTitle").textContent=title;$("cText").textContent=text;$("cOk").textContent=ok;$("cOk").className="btn "+(danger?"danger":"primary");d.returnValue="";d.addEventListener("close",()=>resolve(d.returnValue==="ok"),{once:true});d.showModal();$("cOk").focus()})}

/* ---------- list ---------- */
let albums=[],listFilter={q:"",st:"all",cat:"all",view:"grid",sort:"newest",calMode:"day",calDate:"",calMonth:today().slice(0,7)},loading=false;
try{listFilter.view=localStorage.getItem("sss-gallery-admin-view")==="table"?"table":"grid"}catch{}
const missing=a=>{const out=[];if(!a.title?.ko)out.push("KO 제목");if(!a.title?.en)out.push("EN 제목");if(!!a.description?.ko!==!!a.description?.en)out.push("설명 한쪽 누락");const captions=(a.media||[]).filter(m=>!m.caption?.ko||!m.caption?.en).length;if(captions)out.push("미디어 설명 "+captions+"개");return out};
const counts=a=>{const p=(a.media||[]).filter(m=>m.type==="photo").length;return{p,v:(a.media||[]).length-p}};
function renderStats(){const s={total:albums.length,published:0,draft:0,photos:0,videos:0};for(const a of albums){a.status==="published"?s.published++:s.draft++;const c=counts(a);s.photos+=c.p;s.videos+=c.v}
 document.querySelectorAll("[data-k]").forEach(n=>{const k=n.dataset.k;if(k==="recent"){n.textContent=albums[0]?albums[0].title.ko||albums[0].title.en:"—";n.title=n.textContent}else if(k==="recentAt")n.textContent=albums[0]?fmtTime(albums[0].updatedAt)||albums[0].date:"";else n.textContent=String(s[k])})}
function dateBounds(date){const d=new Date(date+"T00:00:00Z"),offset=(d.getUTCDay()+6)%7;d.setUTCDate(d.getUTCDate()-offset);const end=new Date(d);end.setUTCDate(end.getUTCDate()+6);return[d.toISOString().slice(0,10),end.toISOString().slice(0,10)]}
function dateLabel(date){return String(date||"").replace(/-/g,".")}
function renderCalendar(){
 const [year,month]=listFilter.calMonth.split("-").map(Number),daysInMonth=new Date(Date.UTC(year,month,0)).getUTCDate(),offset=(new Date(Date.UTC(year,month-1,1)).getUTCDay()+6)%7;
 $("calendarMonth").textContent=year+"년 "+month+"월";
 $("calClear").hidden=!listFilter.calDate;
 document.querySelectorAll("[data-cal-mode]").forEach(b=>b.setAttribute("aria-pressed",String(b.dataset.calMode===listFilter.calMode)));
 const selectedRange=listFilter.calDate&&listFilter.calMode==="week"?dateBounds(listFilter.calDate):null;
 $("calendarMeta").textContent=!listFilter.calDate?"날짜 전체 보기":listFilter.calMode==="day"?"일별 · "+dateLabel(listFilter.calDate):"주간 · "+dateLabel(selectedRange[0])+"–"+dateLabel(selectedRange[1]);
 const countsByDate=new Map();for(const a of albums)if(/^\d{4}-\d{2}-\d{2}$/.test(a.date||""))countsByDate.set(a.date,(countsByDate.get(a.date)||0)+1);
 const cells=Array.from({length:offset},()=>el("span","cal-empty"));
 for(let day=1;day<=daysInMonth;day++){
  const date=year+"-"+String(month).padStart(2,"0")+"-"+String(day).padStart(2,"0"),count=countsByDate.get(date)||0,inWeek=!!selectedRange&&date>=selectedRange[0]&&date<=selectedRange[1],button=el("button","cal-day"+(count?" has-items":"")+(inWeek?" in-week":""));
  button.type="button";button.append(el("span","",String(day)),el("span","cal-count",count?String(count):""));button.setAttribute("aria-pressed",String(date===listFilter.calDate));button.setAttribute("aria-label",date+" · 앨범 "+count+"개");if(count)button.title="앨범 "+count+"개";
  button.addEventListener("click",()=>{listFilter.calDate=date;renderList()});cells.push(button);
 }
 while(cells.length%7)cells.push(el("span","cal-empty"));
 $("calDays").replaceChildren(...cells);
}
function renderList(){const root=$("albums");root.className="albums"+(listFilter.view==="table"?" table":"");root.removeAttribute("aria-busy");renderCalendar();
 const q=listFilter.q.trim().toLowerCase(),range=listFilter.calDate&&listFilter.calMode==="week"?dateBounds(listFilter.calDate):null;const list=albums.filter(a=>(listFilter.st==="all"||a.status===listFilter.st)&&(listFilter.cat==="all"||a.category===listFilter.cat)&&(!listFilter.calDate||(listFilter.calMode==="day"?a.date===listFilter.calDate:String(a.date||"")>=range[0]&&String(a.date||"")<=range[1]))&&(!q||[a.title?.ko,a.title?.en,a.description?.ko,a.description?.en].join(" ").toLowerCase().includes(q))).sort((a,b)=>listFilter.sort==="oldest"?String(a.date||"").localeCompare(String(b.date||"")):String(b.date||"").localeCompare(String(a.date||"")));
 const period=listFilter.calDate?(listFilter.calMode==="day"?dateLabel(listFilter.calDate):dateLabel(range[0])+"–"+dateLabel(range[1]))+" · ":"";$("listStatus").textContent=albums.length?(period+(list.length===albums.length?"앨범 "+albums.length+"개":"앨범 "+list.length+"개 / 전체 "+albums.length+"개")):"";
 if(!albums.length){const e=el("div","empty");e.append(el("strong","","아직 등록된 앨범이 없습니다"),el("span","","첫 연구 앨범을 만들어 공개 갤러리를 시작하세요."));const b=el("button","btn primary","+ 새 앨범 만들기");b.type="button";b.addEventListener("click",()=>openEditor(null));e.append(b);root.replaceChildren(e);return}
 if(!list.length){const e=el("div","empty");e.append(el("strong","","조건에 맞는 앨범이 없습니다"),el("span","","검색어 또는 필터를 바꿔 보세요."));root.replaceChildren(e);return}
 root.replaceChildren(...list.map(a=>{const c=el("article","acard");const cover=(a.media||[])[a.coverIndex||0]||(a.media||[])[0];const th=cover?thumb(cover):thumb({type:"none"});const st=el("span","badge "+(a.status==="published"?"pub":"draft"),a.status==="published"?"공개":"임시 저장");th.append(st);c.append(th);
  const b=el("div","body");b.append(el("div","t",a.title.ko||a.title.en||"(제목 없음)"));const cc=counts(a);b.append(el("div","sub",[CAT[a.category],a.date,"사진 "+cc.p+" · 영상 "+cc.v].join(" · ")));
  const f=el("div","flags");const st2=el("span","badge st "+(a.status==="published"?"pub":"draft"),a.status==="published"?"공개":"임시 저장");st2.style.display=listFilter.view==="table"?"":"none";f.append(st2);const miss=missing(a);if(miss.length){const w=el("span","badge warn","누락 "+miss.length);w.title=miss.join(", ");f.append(w)}if(a.updatedAt)f.append(el("span","badge","수정 "+fmtTime(a.updatedAt)));b.append(f);
  const acts=el("div","acts");const ed=el("button","btn sm","편집");ed.type="button";ed.addEventListener("click",()=>openEditor(a));const tg=el("button","btn sm",a.status==="published"?"공개 해제":"게시");tg.type="button";tg.addEventListener("click",()=>quickStatus(a,a.status==="published"?"draft":"published",tg));const del=el("button","btn sm danger","삭제");del.type="button";del.addEventListener("click",()=>removeAlbum(a,del));acts.append(ed,tg,del);b.append(acts);c.append(b);return c}))}
async function refresh(){loading=true;try{albums=await api("albums");renderStats();renderList();return true}catch(e){$("albums").removeAttribute("aria-busy");const box=el("div","empty");box.append(el("strong","","앨범 목록을 불러오지 못했습니다"),el("span","",msgOf(e)));const r=el("button","btn","다시 시도");r.type="button";r.addEventListener("click",refresh);box.append(r);$("albums").replaceChildren(box);return false}finally{loading=false}}
function payloadOf(a,status){return{title:{ko:a.title?.ko||"",en:a.title?.en||""},description:{ko:a.description?.ko||"",en:a.description?.en||""},archive:{ko:a.archive?.ko||"",en:a.archive?.en||""},category:a.category,date:a.date,status,revision:a.revision,coverIndex:a.coverIndex||0,media:(a.media||[]).map(m=>m.type==="youtube"?{type:"youtube",url:m.url||ytURL(m),caption:m.caption||{}}:{type:m.type,assetId:m.assetId,caption:m.caption||{},alt:m.alt||{}})}}
async function quickStatus(a,status,btn){if(status==="published"){const miss=missing(a);if(miss.some(x=>x.includes("제목")||x.includes("미디어 설명"))){toast("게시 전 필수 항목을 채워 주세요: "+miss.join(", "),"err",{label:"편집",run:()=>openEditor(a)});return}if(!await ask("앨범을 게시할까요?","「"+(a.title.ko||a.title.en)+"」 앨범이 공개 갤러리에 즉시 표시됩니다.","게시"))return}else if(!await ask("공개를 해제할까요?","「"+(a.title.ko||a.title.en)+"」 앨범이 공개 갤러리에서 즉시 사라지고 임시 저장 상태가 됩니다.","공개 해제"))return;
 btn.disabled=true;btn.classList.add("is-busy");try{await api("albums/"+a.id,{method:"PUT",headers:{"Content-Type":"application/json"},body:JSON.stringify(payloadOf(a,status))});toast(status==="published"?"게시했습니다.":"공개를 해제했습니다.","ok");await refresh()}catch(e){toast(msgOf(e),"err",e.message==="revision_conflict"?{label:"새로고침",run:refresh}:{label:"재시도",run:()=>quickStatus(a,status,btn)})}finally{btn.disabled=false;btn.classList.remove("is-busy")}}
async function removeAlbum(a,btn){if(!await ask("앨범을 삭제할까요?","「"+(a.title.ko||a.title.en)+"」 앨범이 목록과 공개 갤러리에서 즉시 제거되며 되돌릴 수 없습니다. 업로드된 원본 파일은 저장소에 보관됩니다.","삭제",true))return false;
 if(btn){btn.disabled=true;btn.classList.add("is-busy")}try{await api("albums/"+a.id+"?revision="+a.revision,{method:"DELETE"});toast("앨범을 삭제했습니다.","ok");await refresh();return true}catch(e){toast(msgOf(e),"err",e.message==="revision_conflict"?{label:"새로고침",run:refresh}:null);return false}finally{if(btn){btn.disabled=false;btn.classList.remove("is-busy")}}}

/* ---------- editor state ---------- */
let current=null,media=[],cover=null,selected=null,baseline="",busy=false,uploads=0;
const F=["titleKo","titleEn","descriptionKo","descriptionEn","archiveKo","archiveEn","date","category"];
const val=id=>$(id).value.trim();
function snapshot(){return JSON.stringify({f:F.map(val),m:media.map(m=>[m.type,m.assetId||m.url,m.caption?.ko||"",m.caption?.en||"",m.alt?.ko||"",m.alt?.en||""]),c:media.indexOf(cover)})}
const isDirty=()=>!$("editView").hidden&&snapshot()!==baseline;
const backupKey=()=>"sss-gallery-draft:"+(current?current.id:"new");
let backupTimer=0;
function cancelBackup(){clearTimeout(backupTimer);backupTimer=0}
function writeBackup(key,value){try{if(value===null)sessionStorage.removeItem(key);else sessionStorage.setItem(key,value)}catch{}}
function backupNow(){cancelBackup();if(isDirty())writeBackup(backupKey(),JSON.stringify({rev:current?current.revision:0,state:collect("draft")}))}
function changed(){const d=isDirty();$("dirtyBadge").hidden=!d;updateChecks();cancelBackup();const key=backupKey(),value=d?JSON.stringify({rev:current?current.revision:0,state:collect("draft")}):null;backupTimer=setTimeout(()=>{backupTimer=0;writeBackup(key,value)},400)}
function releasePreview(m){if(m?.preview&&String(m.preview).startsWith("blob:")){try{URL.revokeObjectURL(m.preview)}catch{}delete m.preview}}
function releaseAllPreviews(){media.forEach(releasePreview)}
function collect(status){return{title:{ko:val("titleKo"),en:val("titleEn")},description:{ko:val("descriptionKo"),en:val("descriptionEn")},archive:{ko:val("archiveKo"),en:val("archiveEn")},category:$("category").value,date:$("date").value,media:media.map(m=>m.type==="youtube"?{type:"youtube",url:m.url,caption:{...m.caption}}:{type:m.type,assetId:m.assetId,caption:{...m.caption},alt:m.type==="photo"?{...m.alt}:{}}),coverIndex:Math.max(0,media.indexOf(cover)),status,revision:current?current.revision:undefined}}
function fill(a){releaseAllPreviews();for(const [id,v] of [["titleKo",a?.title?.ko],["titleEn",a?.title?.en],["descriptionKo",a?.description?.ko],["descriptionEn",a?.description?.en],["archiveKo",a?.archive?.ko],["archiveEn",a?.archive?.en]])$(id).value=v||"";$("date").value=a?.date||today();$("category").value=a?.category||"simulation";
 media=(a?.media||[]).map(m=>({...m,caption:{ko:m.caption?.ko||"",en:m.caption?.en||""},alt:{ko:m.alt?.ko||"",en:m.alt?.en||""},...(m.type==="youtube"?{url:m.url||ytURL(m),id:m.id||ytId(m.url)}:{})}));cover=media[a?.coverIndex||0]||media[0]||null;selected=null}
function updateEditorMeta(a){$("editTitle").textContent=a?(a.title.ko||a.title.en):"새 앨범";const pub=a&&a.status==="published";for(const id of ["editStatus","sideStatus"]){$(id).className="badge "+(pub?"pub":"draft");$(id).textContent=pub?"공개 중":a?"임시 저장":"새 앨범"}
 document.querySelectorAll('[data-act="publish"]').forEach(b=>b.textContent=pub?(b.closest(".actionbar")?"변경 게시":"변경 사항 게시"):(b.closest(".actionbar")?"게시":"갤러리 게시"));
 document.querySelectorAll('.desk [data-act="unpublish"]').forEach(b=>b.hidden=!pub);document.querySelectorAll('.desk [data-act="delete"]').forEach(b=>b.hidden=!a);$("moreUnpub").hidden=!pub;$("moreDel").hidden=!a;
 document.querySelector('.actionbar [data-act="more"]').hidden=!a;
 $("saveMeta").textContent=a?("마지막 저장 "+(fmtTime(a.updatedAt)||a.date)+" · 리비전 "+a.revision):"아직 저장되지 않았습니다.";
}
function openEditor(a,skipDirty){if(busy||uploads)return;if(!skipDirty&&isDirty())return confirmLeave().then(ok=>{if(ok){cancelBackup();writeBackup(backupKey(),null);return openEditor(a,true)}});
 cancelBackup();current=a||null;fill(a);document.querySelectorAll(".field.invalid").forEach(f=>f.classList.remove("invalid"));$("queue").replaceChildren();updateEditorMeta(a);
 renderMedia();baseline=snapshot();$("dirtyBadge").hidden=true;updateChecks();updateCounts();
 $("listView").hidden=true;$("editView").hidden=false;window.scrollTo(0,0);
 let backup=null;try{backup=JSON.parse(sessionStorage.getItem(backupKey())||"null")}catch{}$("restoreBanner").hidden=!backup;$("restoreBanner").querySelector("span").textContent=backup&&backup.rev!==(current?current.revision:0)?"이전 리비전의 편집 백업입니다. 최신 서버 내용과 비교 후 복원하세요.":"이 브라우저에 저장되지 않은 편집 내용이 남아 있습니다. 복원할까요?";
 const url=new URL(location.href);url.searchParams.set("album",a?a.id:"new");history.replaceState(null,"",url);$("titleKo").focus({preventScroll:true})}
function confirmLeave(){return ask("저장하지 않고 나갈까요?","저장되지 않은 변경 사항이 있습니다. 나가면 변경 내용이 사라집니다.","나가기",true)}
async function closeEditor(skip){if(busy||uploads){toast("저장 또는 업로드가 끝난 뒤 이동해 주세요.","err");return}if(!skip&&isDirty()&&!await confirmLeave())return;cancelBackup();writeBackup(backupKey(),null);releaseAllPreviews();current=null;baseline="";media=[];cover=selected=null;$("tiles").replaceChildren();$("detail").replaceChildren();$("queue").replaceChildren();$("editView").hidden=true;$("listView").hidden=false;const url=new URL(location.href);url.searchParams.delete("album");history.replaceState(null,"",url);renderList()}
$("restoreYes").addEventListener("click",async()=>{if(busy||uploads)return;try{const b=JSON.parse(sessionStorage.getItem(backupKey()));if(!b)return;if(b.rev!==(current?current.revision:0)&&!await ask("이전 편집 내용을 복원할까요?","최신 서버의 내용을 덮어쓸 수 있습니다. 복원 후 내용을 확인하고 직접 저장하세요.","복원"))return;const keep=current;fill({...b.state,media:b.state.media.map(m=>m.type==="youtube"?{...m,id:ytId(m.url)}:m)});current=keep;renderMedia();changed();updateCounts();toast("편집 내용을 복원했습니다.","ok")}catch{toast("복원할 수 없습니다.","err")}$("restoreBanner").hidden=true});
$("restoreNo").addEventListener("click",()=>{try{sessionStorage.removeItem(backupKey())}catch{}$("restoreBanner").hidden=true});

/* ---------- validation & checklist ---------- */
function problems(status){const p=[];if(!val("titleKo"))p.push(["titleKo","한국어 제목"]);if(!val("titleEn"))p.push(["titleEn","영어 제목"]);if(!/^\d{4}-\d{2}-\d{2}$/.test($("date").value))p.push(["date","날짜"]);
 if(val("archiveKo")&&!/^\/archive\/[a-z0-9-]+\/$/.test(val("archiveKo")))p.push(["archiveKo","KO 연구노트 경로 형식"]);if(val("archiveEn")&&!/^\/en\/archive\/[a-z0-9-]+\/$/.test(val("archiveEn")))p.push(["archiveEn","EN 연구노트 경로 형식"]);
 const captions=media.filter(m=>!m.caption.ko.trim()||!m.caption.en.trim());if(captions.length)p.push(["media","미디어 설명 "+captions.length+"개 누락",captions[0]]);if(status==="published"&&!media.length)p.push(["media","미디어 1개 이상"]);return p}
function updateChecks(){const items=[["한국어·영어 제목",val("titleKo")&&val("titleEn")],["날짜·카테고리",/^\d{4}-\d{2}-\d{2}$/.test($("date").value)],["미디어 1개 이상 (게시 시 필수)",media.length>0],["미디어 한·영 설명 (필수)",!media.some(m=>!m.caption.ko.trim()||!m.caption.en.trim())],["앨범 한·영 설명 짝 맞춤 (선택)",!!val("descriptionKo")===!!val("descriptionEn")],["대표 미디어 지정",!!cover]];
 $("checklist").replaceChildren(...items.map(([t,ok])=>{const li=el("li",ok?"ok":"bad",t);return li}));
 const koMiss=[!val("titleKo")&&"제목",!val("descriptionKo")&&val("descriptionEn")&&"설명"].filter(Boolean),enMiss=[!val("titleEn")&&"title",!val("descriptionEn")&&val("descriptionKo")&&"description"].filter(Boolean);
 $("koState").replaceChildren(koMiss.length?el("span","badge warn","누락: "+koMiss.join(", ")):el("span","badge pub","완료"));$("enState").replaceChildren(enMiss.length?el("span","badge warn","Missing: "+enMiss.join(", ")):el("span","badge pub","Done"));
 for(const [a,b] of [["descriptionKo","descriptionEn"],["titleKo","titleEn"]]){$(a).classList.toggle("missing",!val(a)&&!!val(b));$(b).classList.toggle("missing",!val(b)&&!!val(a))}
 const cc=counts({media});$("mediaMeta").textContent=media.length+" / 40 · 사진 "+cc.p+" · 영상 "+cc.v;$("basicMeta").textContent=(koMiss.length||enMiss.length)?"한·영 입력 확인 필요":"입력 완료"}
function updateCounts(){document.querySelectorAll(".count[data-for]").forEach(c=>{const i=$(c.dataset.for);c.textContent=i.value.length+"/"+i.maxLength})}
function showProblems(p){document.querySelectorAll(".field.invalid").forEach(f=>f.classList.remove("invalid"));for(const [id] of p){const f=$("f-"+id);if(f)f.classList.add("invalid")}
 const first=p[0];if(first[0]==="media"){if(first[2]){select(first[2]);$("detail").scrollIntoView({block:"center"})}else $("drop").scrollIntoView({block:"center"})}else{$(first[0]).closest("details").open=true;$(first[0]).focus()}
 toast("확인이 필요한 항목: "+p.map(x=>x[1]).join(", "),"err",null,"validate")}

/* ---------- media ---------- */
function renderMedia(){const root=$("tiles");root.replaceChildren(...media.map((m,i)=>{const t=el("div","tile");t.setAttribute("role","option");t.setAttribute("aria-selected",String(m===selected));t.tabIndex=0;t.draggable=true;t.dataset.i=i;
  const th=thumb(m);t.append(th,el("span","no",String(i+1)));if(m===cover)t.append(el("span","cov","대표"));if(!m.caption.ko.trim()||!m.caption.en.trim()){const w=el("span","warn","!");w.title="미디어 설명 누락";t.append(w)}
  const row=el("div","row");row.append(el("span","",m.type==="photo"?"사진":m.type==="video"?"영상":(m.orientation==="portrait"?"Shorts":"YouTube")));const btns=el("div","btns");
  for(const [label,aria,fn] of [["←","앞으로 이동",()=>moveItem(i,i-1)],["→","뒤로 이동",()=>moveItem(i,i+1)],["✕","삭제",()=>removeItem(m)]]){const b=el("button","",label);b.type="button";b.setAttribute("aria-label",(i+1)+"번 "+aria);b.title=aria;if((label==="←"&&i===0)||(label==="→"&&i===media.length-1))b.disabled=true;b.addEventListener("click",e=>{e.stopPropagation();fn()});btns.append(b)}row.append(btns);t.append(row);
  t.addEventListener("click",()=>select(m));t.addEventListener("keydown",e=>{if(e.target!==t)return;if(e.key==="Enter"||e.key===" "){e.preventDefault();select(m)}else if(e.altKey&&(e.key==="ArrowLeft"||e.key==="ArrowRight")){e.preventDefault();moveItem(i,i+(e.key==="ArrowLeft"?-1:1),true)}});
  t.addEventListener("dragstart",e=>{if(busy){e.preventDefault();return}dragFrom=i;t.classList.add("dragging");e.dataTransfer.effectAllowed="move";e.dataTransfer.setData("text/plain",String(i))});
  t.addEventListener("dragend",()=>{dragFrom=-1;t.classList.remove("dragging");clearDrop()});
  t.addEventListener("dragover",e=>{if(dragFrom<0)return;e.preventDefault();const r=t.getBoundingClientRect(),after=e.clientX>r.left+r.width/2;clearDrop();t.classList.add(after?"drop-after":"drop-before")});
  t.addEventListener("drop",e=>{if(dragFrom<0)return;e.preventDefault();e.stopPropagation();const r=t.getBoundingClientRect(),after=e.clientX>r.left+r.width/2;let to=i+(after?1:0);if(dragFrom<to)to--;moveItem(dragFrom,to);clearDrop()});
  return t}));$("mediaHint").hidden=!media.length;renderDetail();updateChecks()}
let dragFrom=-1;const clearDrop=()=>document.querySelectorAll(".drop-before,.drop-after").forEach(x=>x.classList.remove("drop-before","drop-after"));
function moveItem(from,to,keepFocus){if(busy||to<0||to>=media.length||from===to)return;const [m]=media.splice(from,1);media.splice(to,0,m);renderMedia();changed();if(keepFocus)$("tiles").children[to]?.focus()}
async function removeItem(m){if(busy)return;if(!await ask("미디어를 앨범에서 뺄까요?","저장하면 이 항목이 앨범에서 제거됩니다. 업로드된 원본 파일은 비공개 저장소에 남습니다.","제거",true))return;const i=media.indexOf(m);if(busy||i<0)return;releasePreview(m);media.splice(i,1);if(cover===m)cover=media[0]||null;if(selected===m)selected=null;renderMedia();changed()}
function select(m){selected=m;renderMedia();if(selected)$("detail").querySelector("input")?.focus({preventScroll:true})}
function renderDetail(){const d=$("detail");if(!selected||!media.includes(selected)){d.hidden=true;d.replaceChildren();return}const m=selected,i=media.indexOf(m);d.hidden=false;
 const h=el("div","detail-h");const th=thumbSrc(m);if(th){const im=el("img");im.alt="";im.src=th;h.append(im)}const g=el("div","grow");g.append(el("b","",(i+1)+"번 · "+(m.type==="photo"?"사진":m.type==="video"?"영상":"YouTube")),el("small","",m.name||(m.type==="youtube"?m.url:m.assetId?"업로드 완료":"")));h.append(g);
 const cv=el("button","btn sm",m===cover?"★ 대표 미디어":"대표로 지정");cv.type="button";cv.disabled=m===cover;cv.addEventListener("click",()=>{if(busy)return;cover=m;renderMedia();changed();toast("대표 미디어를 변경했습니다.","ok")});const cl=el("button","btn ghost sm","닫기");cl.type="button";cl.addEventListener("click",()=>{selected=null;renderMedia()});h.append(cv,cl);
 const langs=el("div","langs");for(const [lang,label] of [["ko","KO · 한국어"],["en","EN · English"]]){const box=el("div","lang");box.lang=lang;const hd=el("div","lang-h");hd.append(el("b","",label));box.append(hd);
  box.append(field(lang==="ko"?"설명":"Caption",m.caption,lang,1000,true,"공개 뷰어 하단에 표시됩니다."));if(m.type==="photo")box.append(field(lang==="ko"?"대체 텍스트":"Alt text",m.alt,lang,200,false,lang==="ko"?"화면낭독기용 사진 설명":"Describes the photo for screen readers"));langs.append(box)}
 d.replaceChildren(h,langs);if(m.type==="video")d.append(el("p","hint","직접 업로드한 영상은 대표 미디어로 지정해도 공개 카드에서 기본 이미지가 표시됩니다. 사진이나 YouTube를 대표로 권장합니다."))}
function field(label,obj,lang,max,req,help){const l=el("label","field");const s=el("span","",label+" ");s.append(el("em",req?"req":"opt",req?"필수":"선택"));const c=el("i","count",(obj[lang]||"").length+"/"+max);s.append(c);const inp=el(max>300?"textarea":"input",max>300?"":"input");if(max>300)inp.style.minHeight="72px";inp.maxLength=max;inp.value=obj[lang]||"";if(req&&!inp.value.trim())inp.classList.add("missing");
 inp.addEventListener("input",()=>{obj[lang]=inp.value;c.textContent=inp.value.length+"/"+max;if(req){inp.classList.toggle("missing",!inp.value.trim());const t=$("tiles").children[media.indexOf(selected)];const w=t&&t.querySelector(".warn"),need=!selected.caption.ko.trim()||!selected.caption.en.trim();if(w&&!need)w.remove();else if(!w&&need&&t){const x=el("span","warn","!");x.title="미디어 설명 누락";t.append(x)}}changed()});l.append(s,inp);if(help)l.append(el("small","",help));return l}

/* uploads */
async function optimize(file){if(!file.type.startsWith("image/"))return file;const bmp=await createImageBitmap(file);try{const sc=Math.min(1,1800/Math.max(bmp.width,bmp.height));const cv=document.createElement("canvas");cv.width=Math.max(1,Math.round(bmp.width*sc));cv.height=Math.max(1,Math.round(bmp.height*sc));cv.getContext("2d").drawImage(bmp,0,0,cv.width,cv.height);
 const enc=(t,q)=>new Promise(r=>cv.toBlob(r,t,q));let blob=await enc("image/webp",.86);if(!blob||blob.type!=="image/webp")blob=await enc("image/jpeg",.88);if(!blob)throw Error("image_encoding_failed");return blob}finally{bmp.close&&bmp.close()}}
const ALLOWED=["image/jpeg","image/png","image/webp","video/mp4","video/webm"];
function queueRow(name){const r=el("div","q");const n=el("span","n",name),s=el("span","s","대기 중"),bar=el("div","bar"),fill=el("i");bar.append(fill);r.append(n,s,bar);$("queue").append(r);return{r,s,fill}}
async function handleFiles(list){const files=[...list];if(!files.length)return;if(busy||$("editView").hidden){toast("편집 화면에서 저장이 끝난 뒤 업로드해 주세요.","err");return}
 const room=40-media.length-uploads;if(room<=0){toast("앨범당 최대 40개까지 등록할 수 있습니다.","err");return}if(files.length>room)toast("최대 40개 제한으로 "+room+"개만 업로드합니다.","err");
 const jobs=files.slice(0,room).map(file=>({file,ui:queueRow(file.name)}));uploads+=jobs.length;setBusyUI();
 for(const job of jobs)await runUpload(job);setBusyUI()}
async function runUpload(job){const {file,ui}=job;ui.r.className="q";try{if(!ALLOWED.includes(file.type))throw Error("unsupported_media");if(file.size>(file.type.startsWith("image/")?20:25)*1048576)throw Error("too_large");
  ui.s.textContent=file.type.startsWith("image/")?"변환 중…":"업로드 준비";const blob=await optimize(file);ui.s.textContent="업로드 중 0%";
  const data=await uploadXHR(blob,p=>{ui.fill.style.width=Math.round(p*100)+"%";ui.s.textContent="업로드 중 "+Math.round(p*100)+"%"});
  const item={type:data.type,assetId:data.assetId,name:file.name,caption:{ko:"",en:""},alt:{ko:"",en:""}};if(data.type==="photo")try{item.preview=URL.createObjectURL(blob)}catch{}
  media.push(item);if(!cover)cover=item;ui.fill.style.width="100%";ui.r.className="q done";ui.s.textContent="완료";renderMedia();changed();setTimeout(()=>ui.r.remove(),2500)}
 catch(e){ui.r.className="q fail";ui.s.textContent="실패 · "+msgOf(e);if(!(["network","gallery_unavailable","forbidden"].includes(e.message)||/^HTTP 5/.test(e.message)))return;const retry=el("button","btn sm","재시도");retry.style.gridColumn="1/-1";retry.style.justifySelf="start";retry.type="button";retry.addEventListener("click",async()=>{if(busy||$("editView").hidden||media.length+uploads>=40)return;retry.remove();uploads++;setBusyUI();await runUpload(job);setBusyUI()},{once:true});ui.r.append(retry)}
 finally{uploads--}}
$("files").addEventListener("change",e=>{handleFiles(e.target.files);e.target.value=""});
const drop=$("drop");for(const ev of ["dragenter","dragover"])drop.addEventListener(ev,e=>{if(![...e.dataTransfer.types].includes("Files"))return;e.preventDefault();drop.classList.add("over")});
for(const ev of ["dragleave","drop"])drop.addEventListener(ev,()=>drop.classList.remove("over"));drop.addEventListener("drop",e=>{e.preventDefault();handleFiles(e.dataTransfer.files)});
window.addEventListener("dragover",e=>{if(!$("editView").hidden&&[...e.dataTransfer.types].includes("Files"))e.preventDefault()});window.addEventListener("drop",e=>{if([...e.dataTransfer.types].includes("Files"))e.preventDefault()});
function addYoutube(){if(busy)return;const inp=$("youtube"),url=inp.value.trim(),id=ytId(url);$("f-yt").classList.toggle("invalid",!!url&&!id);if(!id)return;if(media.length+uploads>=40){toast("앨범당 최대 40개입니다.","err");return}if(media.some(m=>m.type==="youtube"&&m.id===id)){toast("이미 추가된 영상입니다.","err");return}
 const portrait=/\/shorts\//.test(url);const item={type:"youtube",url,id,caption:{ko:"",en:""},alt:{ko:"",en:""},...(portrait?{orientation:"portrait"}:{})};media.push(item);if(!cover)cover=item;inp.value="";renderMedia();changed()}
$("addYoutube").addEventListener("click",addYoutube);$("youtube").addEventListener("keydown",e=>{if(e.key==="Enter"){e.preventDefault();addYoutube()}});$("youtube").addEventListener("input",()=>$("f-yt").classList.remove("invalid"));

/* ---------- save / publish ---------- */
function setBusyUI(){const block=busy||uploads>0;$("form").inert=busy;$("back").disabled=busy||uploads>0;$("restoreYes").disabled=$("restoreNo").disabled=busy||uploads>0;document.querySelectorAll("[data-act]").forEach(b=>b.disabled=block)}
let lastSave=null;
async function save(status,opts={}){if(busy)return;if(uploads){toast("업로드가 끝난 뒤 저장해 주세요.","err");return}const p=problems(status);if(p.length){showProblems(p);return}
 const wasPub=current&&current.status==="published";
 if(status==="published"&&!opts.confirmed&&!await ask(wasPub?"변경 사항을 게시할까요?":"앨범을 게시할까요?",wasPub?"공개 갤러리의 내용이 지금 편집한 내용으로 즉시 바뀝니다.":"이 앨범이 일반 방문자에게 즉시 공개됩니다.","게시"))return;
 if(status==="draft"&&wasPub&&!opts.confirmed&&!await ask("공개를 해제하고 임시 저장할까요?","이 앨범은 현재 공개 중입니다. 임시 저장하면 공개 갤러리에서 즉시 내려갑니다.","공개 해제 후 저장"))return;
 busy=true;setBusyUI();const btns=[...document.querySelectorAll('[data-act="'+(status==="published"?"publish":opts.unpublish?"unpublish":"draft")+'"]')];btns.forEach(b=>b.classList.add("is-busy"));$("saveMeta").textContent="저장 중…";
 const body=collect(status),submitted=snapshot(),oldKey=backupKey();backupNow();lastSave={status,opts};
 try{const data=await api("albums"+(current?"/"+current.id:""),{method:current?"PUT":"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(body)});
  // A successful write is authoritative even if the subsequent list request fails.
  // Preserve the active editor and any input events received while the request was pending.
  cancelBackup();writeBackup(oldKey,null);
  const saved={...body,id:data.id,revision:data.revision,status,updatedAt:new Date().toISOString(),media:body.media.map(m=>m.type==="youtube"?{...m,id:ytId(m.url),...(/\/shorts\//.test(m.url)?{orientation:"portrait"}:{})}:{...m,src:"/api/gallery/media/"+m.assetId})};
  current=saved;baseline=submitted;
  albums=[saved,...albums.filter(a=>a.id!==saved.id)];updateEditorMeta(saved);
  const url=new URL(location.href);url.searchParams.set("album",saved.id);history.replaceState(null,"",url);
  if(isDirty())backupNow();else writeBackup(backupKey(),null);
  $("restoreBanner").hidden=true;$("dirtyBadge").hidden=!isDirty();updateChecks();updateCounts();
  const refreshed=await refresh();
  if(refreshed){const fresh=albums.find(a=>a.id===saved.id&&a.revision===saved.revision);if(fresh){current=fresh;updateEditorMeta(fresh)}}
  document.dispatchEvent(new CustomEvent("gallery:saved",{detail:{id:saved.id}}));
  toast(status==="published"?(wasPub?"변경 사항을 게시했습니다.":"공개 갤러리에 게시했습니다."):(wasPub?"공개를 해제하고 임시 저장했습니다.":"임시 저장했습니다."),"ok");
  if(!refreshed)toast("저장은 완료되었습니다. 목록을 다시 불러오지 못했지만 편집 내용과 저장된 앨범은 유지됩니다.","err",{label:"목록 새로고침",run:refresh});
  if(isDirty())backupNow();}
 catch(e){$("saveMeta").textContent="저장 실패 · "+msgOf(e);toast("저장 실패: "+msgOf(e),"err",e.message==="revision_conflict"?{label:"최신 내용 불러오기",run:reloadCurrent}:["network","gallery_unavailable"].includes(e.message)||/^HTTP 5/.test(e.message)?{label:"재시도",run:()=>save(status,{...opts,confirmed:true})}:null)}
 finally{busy=false;btns.forEach(b=>b.classList.remove("is-busy"));setBusyUI()}}
async function reloadCurrent(){if(!current||busy||uploads)return;const id=current.id;if(isDirty()&&!await ask("최신 내용을 불러올까요?","현재 편집 중인 변경 사항은 이 브라우저에 백업된 뒤 최신 서버 내용으로 바뀝니다.","불러오기"))return;backupNow();if(!await refresh()){toast("최신 내용을 불러오지 못했습니다. 현재 편집 내용은 유지됩니다.","err",{label:"재시도",run:reloadCurrent});return}const fresh=albums.find(a=>a.id===id);if(fresh)openEditor(fresh,true);else{toast("서버에서 앨범을 찾을 수 없습니다. 현재 편집 백업을 유지합니다.","err")}}
async function act(kind){if(busy||uploads)return;if(kind==="draft")return save("draft");if(kind==="publish")return save("published");if(kind==="unpublish"){if(!current)return;if(!await ask("공개를 해제할까요?","공개 갤러리에서 즉시 내려가고 임시 저장 상태가 됩니다. 편집 중인 내용도 함께 저장됩니다.","공개 해제"))return;return save("draft",{confirmed:true,unpublish:true})}
 if(kind==="delete"){if(current&&await removeAlbum(current)){try{sessionStorage.removeItem(backupKey())}catch{}baseline="";closeEditor(true)}return}
 if(kind==="preview")return openPreview();if(kind==="more"){const d=$("more");d.returnValue="";d.addEventListener("close",()=>{if(["unpublish","delete"].includes(d.returnValue))act(d.returnValue)},{once:true});d.showModal()}}
document.querySelectorAll("[data-act]").forEach(b=>b.addEventListener("click",()=>act(b.dataset.act)));
$("form").addEventListener("submit",e=>{e.preventDefault()});
$("form").addEventListener("input",e=>{if(e.target.closest(".detail"))return;const f=e.target.closest(".field");if(f)f.classList.remove("invalid");updateCounts();changed()});
$("form").addEventListener("change",e=>{if(!e.target.closest(".detail"))changed()});
document.addEventListener("keydown",e=>{if((e.metaKey||e.ctrlKey)&&e.key.toLowerCase()==="s"&&!$("editView").hidden){e.preventDefault();save(current&&current.status==="published"?"published":"draft")}});
window.addEventListener("pagehide",backupNow);
window.addEventListener("beforeunload",e=>{if(isDirty()||uploads||busy){backupNow();e.preventDefault();e.returnValue=""}});

/* ---------- preview ---------- */
let pvLang="ko";
function openPreview(){renderPreview();$("preview").showModal()}
function renderPreview(){const s=collect("draft"),L=v=>v[pvLang]||v.ko||v.en||"";const body=$("pvBody");const card=el("div","pv-card");const cv=cover?thumb(cover):thumb({type:"none"});card.append(cv);const b=el("div","b");b.append(el("span","d",(pvLang==="en"?CAT_EN:CAT)[s.category]+" · "+(s.date||"").replaceAll("-",".")),el("span","tt",L(s.title)||"—"));if(L(s.description))b.append(el("span","ds",L(s.description)));const cc=counts({media});b.append(el("span","d",pvLang==="en"?cc.p+" photos · "+cc.v+" videos":"사진 "+cc.p+" · 영상 "+cc.v));card.append(b);
 const grid=el("div","pv-media");media.forEach((m,i)=>{const f=el("figure");f.append(thumb(m));f.append(el("figcaption","",(i+1)+". "+(L(m.caption)||(m.type==="photo"?L(m.alt):"")||"—")));grid.append(f)});if(!media.length)grid.append(el("p","hint","미디어가 없습니다."));body.replaceChildren(card,grid)}
document.querySelectorAll("[data-pv]").forEach(b=>b.addEventListener("click",()=>{pvLang=b.dataset.pv;document.querySelectorAll("[data-pv]").forEach(x=>x.setAttribute("aria-pressed",String(x===b)));renderPreview()}));
$("pvClose").addEventListener("click",()=>$("preview").close());

/* ---------- list controls ---------- */
$("newAlbum").addEventListener("click",()=>openEditor(null));$("back").addEventListener("click",()=>closeEditor());
$("calPrev").addEventListener("click",()=>{const [y,m]=listFilter.calMonth.split("-").map(Number),d=new Date(Date.UTC(y,m-2,1));listFilter.calMonth=d.toISOString().slice(0,7);renderCalendar()});
$("calNext").addEventListener("click",()=>{const [y,m]=listFilter.calMonth.split("-").map(Number),d=new Date(Date.UTC(y,m,1));listFilter.calMonth=d.toISOString().slice(0,7);renderCalendar()});
$("calClear").addEventListener("click",()=>{listFilter.calDate="";renderList()});
document.querySelectorAll("[data-cal-mode]").forEach(b=>b.addEventListener("click",()=>{listFilter.calMode=b.dataset.calMode;renderList()}));
let qT=0;$("q").addEventListener("input",()=>{clearTimeout(qT);qT=setTimeout(()=>{listFilter.q=$("q").value;renderList()},120)});
$("fcat").addEventListener("change",()=>{listFilter.cat=$("fcat").value;renderList()});$("fsort").addEventListener("change",()=>{listFilter.sort=$("fsort").value;renderList()});
document.querySelectorAll("[data-st]").forEach(b=>b.addEventListener("click",()=>{listFilter.st=b.dataset.st;document.querySelectorAll("[data-st]").forEach(x=>x.setAttribute("aria-pressed",String(x===b)));renderList()}));
document.querySelectorAll("[data-view]").forEach(b=>{b.setAttribute("aria-pressed",String(b.dataset.view===listFilter.view));b.addEventListener("click",()=>{listFilter.view=b.dataset.view;try{localStorage.setItem("sss-gallery-admin-view",listFilter.view)}catch{}document.querySelectorAll("[data-view]").forEach(x=>x.setAttribute("aria-pressed",String(x===b)));renderList()})});
refresh().then(ok=>{if(!ok)return;const id=new URL(location.href).searchParams.get("album");if(id==="new")openEditor(null);else if(id){const a=albums.find(x=>x.id===id);if(a)openEditor(a)}});
})();
</script>
<script>
/* Watermark & image protection panel. Public copies are rendered here once per image+setting
   (canvas, admin browser only) and uploaded; visitors never run canvas code and never get originals. */
(()=>{"use strict";
const $=id=>document.getElementById(id),panel=$("wmPanel");if(!panel)return;
const DEF={watermark:{enabled:true,opacity:60,scale:130,position:"br",thumb:true,viewer:true,fullscreen:true},protect:{enabled:true,contextmenu:true,longpress:true,drag:true,hotlink:true}};
const POS={br:"우측 하단",bl:"좌측 하단",tr:"우측 상단",tl:"좌측 상단"};
const BRAND={name:"S급로봇연구소",color:"#f1f5ef",fontRatio:24/90,gapRatio:12/90,tracking:-0.025};
const MAX={display:2560,thumb:960},QUALITY={display:.9,thumb:.82};
let state=null,revision=0,logo=null,sample=null,sampleBitmap=null,view="public",job=null,dirty=false;
const el=(t,c,x)=>{const e=document.createElement(t);if(c)e.className=c;if(x!=null)e.textContent=x;return e};
const loc=v=>typeof v==="string"?v:(v&&(v.ko||v.en))||"";
const fmtKB=n=>n>=1048576?(n/1048576).toFixed(1)+"MB":Math.round(n/1024)+"KB";
const ERR={invalid_settings:"설정값이 허용 범위를 벗어났습니다.",revision_conflict:"다른 곳에서 먼저 설정이 바뀌었습니다. 새로고침 후 다시 시도해 주세요.",stale_variant:"설정이 바뀌어 다시 생성합니다.",forbidden:"관리자 인증이 만료되었습니다. 새로고침 후 다시 로그인해 주세요.",network:"네트워크 연결을 확인해 주세요.",gallery_bindings_missing:"갤러리 저장소가 연결되지 않았습니다.",gallery_unavailable:"갤러리 서버가 일시적으로 응답하지 않습니다. (D1 마이그레이션 0002 적용 여부를 확인해 주세요)",brand_unavailable:"공식 로고를 불러오지 못했습니다.",unsupported_media:"지원하지 않는 이미지 형식입니다.",invalid_media_signature:"이미지 파일이 손상되었습니다.",not_found:"대상을 찾을 수 없습니다."};
const msg=e=>ERR[e&&e.message]||String(e&&e.message||e);
async function call(path,opt={}){let r;try{r=await fetch("/api/admin/gallery/"+path,{...opt,credentials:"same-origin",cache:"no-store",headers:{"X-Gallery-Request":"1",...(opt.headers||{})}})}catch{throw Error("network")}
 if(r.status===403)throw Error("forbidden");const d=await r.json().catch(()=>({}));if(!r.ok)throw Error(d.error||"HTTP "+r.status);return d}
const loadImg=src=>new Promise((ok,no)=>{const i=new Image();i.decoding="async";i.onload=()=>ok(i);i.onerror=()=>no(Error("brand_unavailable"));i.src=src});
async function brand(){if(!logo){logo=await loadImg("/api/admin/gallery/brand/logo");try{await document.fonts.load("40px SSSBrand",BRAND.name)}catch{}}return logo}
/* Poster frame for a video asset: the admin's own browser decodes the original once (a blob URL, R2 stays private). */
async function frameOf(id){const r=await fetch("/api/admin/gallery/original/"+id,{credentials:"same-origin",cache:"no-store"});if(r.status===403)throw Error("forbidden");if(!r.ok)throw Error("not_found");
 const url=URL.createObjectURL(await r.blob()),v=document.createElement("video");v.muted=true;v.playsInline=true;v.preload="auto";
 const wait=(t,ms)=>new Promise(ok=>{const h=()=>{clearTimeout(x);v.removeEventListener("error",h2);ok(true)},h2=()=>{clearTimeout(x);v.removeEventListener(t,h);ok(false)};const x=setTimeout(()=>{v.removeEventListener(t,h);v.removeEventListener("error",h2);ok(false)},ms);v.addEventListener(t,h,{once:true});v.addEventListener("error",h2,{once:true})});
 const blank=()=>{const c=document.createElement("canvas");c.width=48;c.height=27;const g=c.getContext("2d",{willReadFrequently:true});g.drawImage(v,0,0,48,27);const d=g.getImageData(0,0,48,27).data;let max=0,sum=0;for(let i=0;i<d.length;i+=4){const l=.2126*d[i]+.7152*d[i+1]+.0722*d[i+2];sum+=l;if(l>max)max=l}return max<40&&sum/1296<14};
 try{const meta=wait("loadeddata",12000);v.src=url;if(!(await meta)||!v.videoWidth)throw Error("video_unreadable");
  const dur=Number.isFinite(v.duration)&&v.duration>0?v.duration:4;
  /* Prefer a scene from the body of the clip so title cards in the opening do not become album covers. */
  for(const t of [dur*.6,dur*.4,dur*.8,Math.min(1.5,Math.max(.1,dur*.12))]){const s=wait("seeked",2500);v.currentTime=Math.max(.05,Math.min(t,dur-.1));await s;if(!blank())break}
  return await createImageBitmap(v)}
 finally{v.removeAttribute("src");v.load();URL.revokeObjectURL(url)}}
async function bitmapOf(id){const r=await fetch("/api/admin/gallery/media/"+id,{credentials:"same-origin",cache:"no-store"});if(r.status===403)throw Error("forbidden");if(!r.ok)throw Error("not_found");const b=await r.blob();
 try{return await createImageBitmap(b,{imageOrientation:"from-image"})}catch{return await createImageBitmap(b)}}

/* Official header lockup: logo + brand title, same ratios as the site header (90px logo · 12px gap · 24px/780 title · -0.025em). */
function drawWatermark(ctx,W,H,eff){
 const short=Math.min(W,H),tracking=BRAND.tracking;
 let L=Math.max(14,short*0.06)*eff.scale/100;
 const measure=size=>{ctx.font=size+"px SSSBrand, \"Pretendard Variable\", sans-serif";let w=0;for(const ch of BRAND.name)w+=ctx.measureText(ch).width;return w+tracking*size*(BRAND.name.length-1)};
 const width=l=>l+l*BRAND.gapRatio+measure(l*BRAND.fontRatio);
 const maxW=W*0.42,maxH=H*0.22;let k=Math.min(1,maxW/width(L),maxH/L);L*=k; // never cover the subject excessively
 const font=L*BRAND.fontRatio,gap=L*BRAND.gapRatio,tw=measure(font),total=L+gap+tw,m=Math.round(Math.max(8,short*0.035));
 const x=eff.position[1]==="l"?m:W-m-total,y=eff.position[0]==="t"?m:H-m-L;
 /* Lockup is drawn once at full strength on its own layer (so opacity applies uniformly), with a soft
    shadow plus a tight dark edge on the title: legible on bright and dark photos, no box or border. */
 const pad=Math.ceil(L*0.2),lw=Math.ceil(total+pad*2),lh=Math.ceil(L+pad*2),layer=document.createElement("canvas");layer.width=lw;layer.height=lh;const g=layer.getContext("2d");
 g.shadowColor="rgba(0,0,0,.5)";g.shadowBlur=Math.max(2,L*0.09);g.shadowOffsetY=Math.max(1,L*0.02);
 g.drawImage(logo,pad,pad,L,L);
 g.save();g.shadowColor="rgba(0,0,0,.6)";g.shadowBlur=Math.max(1,L*0.035);g.shadowOffsetY=0;g.globalAlpha=.55;g.drawImage(logo,pad,pad,L,L);g.restore();g.drawImage(logo,pad,pad,L,L);
 g.font=font+"px SSSBrand, \"Pretendard Variable\", sans-serif";g.textBaseline="middle";g.fillStyle=BRAND.color;
 const text=(stroke)=>{let cx=pad+L+gap;for(const ch of BRAND.name){stroke?g.strokeText(ch,cx,pad+L/2):g.fillText(ch,cx,pad+L/2);cx+=g.measureText(ch).width+tracking*font}};
 text();
 /* wm2: a fine dark outline keeps the light title legible on white RViz / Isaac Sim panels without a box. */
 g.save();g.shadowColor="transparent";g.lineJoin="round";g.miterLimit=2;g.lineWidth=Math.max(1.2,font*0.11);g.strokeStyle="rgba(8,14,10,.72)";text(true);g.restore();
 g.shadowColor="rgba(0,0,0,.55)";g.shadowBlur=Math.max(1,font*0.12);g.shadowOffsetY=0;text();
 ctx.save();ctx.globalAlpha=eff.opacity/100;ctx.drawImage(layer,x-pad,y-pad);
 ctx.restore();
}
function render(bmp,variant,eff){
 const k=Math.min(1,MAX[variant]/Math.max(bmp.width,bmp.height)),W=Math.max(1,Math.round(bmp.width*k)),H=Math.max(1,Math.round(bmp.height*k));
 const c=document.createElement("canvas");c.width=W;c.height=H;const ctx=c.getContext("2d");ctx.imageSmoothingQuality="high";ctx.drawImage(bmp,0,0,W,H);
 if(eff[variant])drawWatermark(ctx,W,H,eff);return c;
}
const toBlob=(c,type,q)=>new Promise(ok=>c.toBlob(ok,type,q));
async function encode(c,variant){let b=await toBlob(c,"image/webp",QUALITY[variant]);if(!b||b.type!=="image/webp")b=await toBlob(c,"image/jpeg",QUALITY[variant]);return b}

/* ---------- form ---------- */
const F={enabled:$("wmEnabled"),opacity:$("wmOpacity"),scale:$("wmScale"),position:$("wmPosition"),thumb:$("wmThumb"),viewer:$("wmViewer"),fullscreen:$("wmFullscreen")};
const PF={enabled:$("pEnabled"),contextmenu:$("pContext"),longpress:$("pLongpress"),drag:$("pDrag"),hotlink:$("pHotlink")};
function fill(s){for(const k in F)F[k].type==="checkbox"?F[k].checked=s.watermark[k]:F[k].value=String(s.watermark[k]);for(const k in PF)PF[k].checked=s.protect[k];syncOut()}
function read(){const w={};for(const k in F)w[k]=F[k].type==="checkbox"?F[k].checked:F[k].type==="range"?Number(F[k].value):F[k].value;const p={};for(const k in PF)p[k]=PF[k].checked;return {watermark:w,protect:p}}
function syncOut(){$("wmOpacityOut").textContent=F.opacity.value+"%";$("wmScaleOut").textContent=F.scale.value+"%";for(const k of ["contextmenu","longpress","drag","hotlink"])PF[k].disabled=!PF.enabled.checked;for(const k of ["opacity","scale","position","thumb","viewer","fullscreen"])F[k].disabled=!F.enabled.checked}
function effFor(photo,globalDraft){ // mirrors the server precedence for the live preview
 const g=globalDraft.watermark,albumS=state.albums[photo.albumId],assetS=state.assets[photo.assetId],e={enabled:g.enabled,opacity:g.opacity,scale:g.scale,position:g.position};
 for(const o of [albumS,assetS])if(o&&o.mode==="custom")for(const k of ["enabled","opacity","scale","position"])if(o[k]!==undefined)e[k]=o[k];
 if(assetS&&assetS.mode==="exclude")e.enabled=false;e.display=e.enabled&&(g.viewer||g.fullscreen);e.thumb=e.enabled&&g.thumb;return e}
Object.values(F).concat(Object.values(PF)).forEach(i=>i.addEventListener("input",()=>{dirty=true;syncOut();preview()}));
$("wmReset").addEventListener("click",()=>{fill(DEF);dirty=true;preview();$("wmJob").textContent="기본값으로 되돌렸습니다. '설정 저장'을 눌러 적용하세요."});
$("wmSave").addEventListener("click",async()=>{const b=$("wmSave");b.disabled=true;b.classList.add("is-busy");
 try{const r=await call("protection/global",{method:"PUT",headers:{"Content-Type":"application/json"},body:JSON.stringify({...read(),revision})});revision=r.revision;dirty=false;$("wmJob").textContent="설정을 저장했습니다. 변경된 공개 이미지를 다시 생성합니다.";await refresh(true)}
 catch(e){$("wmJob").textContent="저장 실패 · "+msg(e)}finally{b.disabled=false;b.classList.remove("is-busy")}});

/* ---------- preview ---------- */
document.querySelectorAll("[data-wmview]").forEach(b=>b.addEventListener("click",()=>{view=b.dataset.wmview;document.querySelectorAll("[data-wmview]").forEach(x=>x.setAttribute("aria-pressed",String(x===b)));preview()}));
$("wmSample").addEventListener("change",async()=>{sample=state.photos.find(p=>p.assetId===$("wmSample").value)||null;sampleBitmap=null;await preview()});
let previewToken=0;
async function preview(){
 const stage=$("wmStage"),token=++previewToken;if(!sample){stage.replaceChildren(el("p","ph","공개 갤러리에 사진이 없습니다."));return}
 try{await brand();if(!sampleBitmap)sampleBitmap=await bitmapOf(sample.assetId);if(token!==previewToken)return;
  const eff=effFor(sample,read()),c=render(sampleBitmap,"display",view==="original"?{...eff,display:false}:eff);stage.replaceChildren(c);
  $("wmSampleInfo").textContent=(view==="original"?"원본 (관리자 전용) · ":"공개 이미지 · ")+sampleBitmap.width+"×"+sampleBitmap.height+" · "+(eff.display&&view!=="original"?POS[eff.position]+" · 불투명도 "+eff.opacity+"% · 크기 "+eff.scale+"%":"워터마크 없음")}
 catch(e){stage.replaceChildren(el("p","ph","미리보기 실패 · "+msg(e)))}
}

/* ---------- album & photo overrides ---------- */
function customFields(target,s,onChange){
 target.replaceChildren();const c=el("label","wm-check"),en=el("input");en.type="checkbox";en.checked=s.enabled!==false;c.append(en," 워터마크 사용");
 const op=el("input");op.type="range";op.min=10;op.max=100;op.step=5;op.value=s.opacity??state.global.watermark.opacity;const opo=el("output");
 const sc=el("input");sc.type="range";sc.min=50;sc.max=200;sc.step=5;sc.value=s.scale??state.global.watermark.scale;const sco=el("output");
 const pos=el("select","select");for(const [k,v] of Object.entries(POS)){const o=el("option",null,v);o.value=k;pos.append(o)}pos.value=s.position??state.global.watermark.position;
 const row=(label,input,out)=>{const f=el("label","field");const w=el("div","wm-range");w.append(input,out);f.append(el("span",null,label),w);return f};
 const sync=()=>{opo.textContent=op.value+"%";sco.textContent=sc.value+"%"};sync();
 const save=document.createElement("button");save.type="button";save.className="btn sm";save.textContent="이 설정 저장";
 [en,op,sc,pos].forEach(i=>i.addEventListener("input",sync));
 save.addEventListener("click",()=>onChange({mode:"custom",enabled:en.checked,opacity:Number(op.value),scale:Number(sc.value),position:pos.value},save));
 const posField=el("label","field");posField.append(el("span",null,"위치"),pos);
 target.append(c,row("불투명도",op,opo),row("크기",sc,sco),posField,save);
}
async function saveOverride(scope,id,s,btn){if(btn){btn.disabled=true;btn.classList.add("is-busy")}
 try{await call("protection/"+scope+"/"+id,{method:"PUT",headers:{"Content-Type":"application/json"},body:JSON.stringify(s)});$("wmJob").textContent=(scope==="album"?"앨범":"사진")+" 설정을 저장했습니다.";await refresh(true)}
 catch(e){$("wmJob").textContent="저장 실패 · "+msg(e)}finally{if(btn){btn.disabled=false;btn.classList.remove("is-busy")}}}
$("wmAlbum").addEventListener("change",renderAlbum);
$("wmAlbumMode").addEventListener("change",()=>{const id=$("wmAlbum").value;if(!id)return;if($("wmAlbumMode").value==="inherit")saveOverride("album",id,{mode:"inherit"});else{$("wmAlbumCustom").hidden=false;customFields($("wmAlbumCustom"),state.albums[id]||{},(s,b)=>saveOverride("album",id,s,b))}});
function badge(p){const ok=v=>p.have[v]&&p.have[v].fingerprint===p.want[v];return ok("display")&&ok("thumb")?el("span","badge pub","공개 이미지 최신"):p.have.display?el("span","badge warn","재생성 대기"):el("span","badge warn","공개 이미지 없음")}
function renderAlbum(){
 const id=$("wmAlbum").value,s=state.albums[id];$("wmAlbumMode").value=s&&s.mode==="custom"?"custom":"inherit";
 $("wmAlbumCustom").hidden=!(s&&s.mode==="custom");if(s&&s.mode==="custom")customFields($("wmAlbumCustom"),s,(v,b)=>saveOverride("album",id,v,b));
 const box=$("wmPhotos");box.replaceChildren();
 for(const p of state.photos.filter(x=>x.albumId===id)){
  const card=el("div","wm-photo"),th=el("div","thumb"),img=el("img");img.alt="";img.loading="lazy";img.src=p.have.thumb?"/api/admin/gallery/variants/"+p.assetId+"/thumb":"/api/admin/gallery/media/"+p.assetId;th.append(img);
  const sel=el("select","select");for(const [k,v] of [["inherit","상속 ("+(p.effective.source==="album"?"앨범":"전체")+" 설정)"],["custom","사진 사용자 지정"],["exclude","적용 제외 · 외부 저작물 (권리 안내 표시)"]]){const o=el("option",null,v);o.value=k;sel.append(o)}
  sel.value=p.setting.mode;sel.setAttribute("aria-label",(p.index+1)+"번 사진 워터마크 설정");
  const custom=el("div","wm-custom");custom.hidden=p.setting.mode!=="custom";if(!custom.hidden)customFields(custom,p.setting,(v,b)=>saveOverride("asset",p.assetId,v,b));
  sel.addEventListener("change",()=>{if(sel.value==="custom"){custom.hidden=false;customFields(custom,p.setting.mode==="custom"?p.setting:{},(v,b)=>saveOverride("asset",p.assetId,v,b))}else{custom.hidden=true;saveOverride("asset",p.assetId,{mode:sel.value})}});
  const links=el("div","links");const a=(t,h,dl)=>{const x=el("a",null,t);x.href=h;x.target="_blank";x.rel="noopener";if(dl)x.setAttribute("download","");links.append(x)};
  a("원본 보기","/api/admin/gallery/original/"+p.assetId);a("원본 다운로드","/api/admin/gallery/original/"+p.assetId+"?download=1",true);if(p.have.display)a("공개 이미지","/api/admin/gallery/variants/"+p.assetId+"/display");
  card.append(th,el("small","hint",(p.index+1)+". "+(loc(p.alt)||p.assetId.slice(0,8))),badge(p),sel,custom,links);box.append(card)}
 if(!box.children.length)box.append(el("p","hint","이 앨범에는 사진이 없습니다."));
}

/* ---------- generation ---------- */
const pending=()=>state.photos.flatMap(p=>["display","thumb"].filter(v=>!p.have[v]||p.have[v].fingerprint!==p.want[v]).map(v=>({p,v})));
/* Video posters: generated after the photos, by the same watermark code. A video this browser cannot decode is
   skipped by automatic runs (shown in the status badge) and retried only when the button is pressed. */
const videoFailed=new Set();
const pendingVideos=all=>(state.videos||[]).filter(p=>(!p.have.thumb||p.have.thumb.fingerprint!==p.want.thumb)&&(all||!videoFailed.has(p.assetId)));
async function posters(all){
 const list=pendingVideos(all);let made=0;if(!list.length)return 0;
 for(const [i,p] of list.entries()){
  $("wmJob").textContent="영상 포스터 생성 중 · "+(i+1)+" / "+list.length;
  let bmp=null;
  try{bmp=await frameOf(p.assetId);const c=render(bmp,"thumb",p.effective),blob=await encode(c,"thumb");
   await call("variants/"+p.assetId+"/thumb?fp="+encodeURIComponent(p.want.thumb)+"&w="+c.width+"&h="+c.height,{method:"PUT",headers:{"Content-Type":blob.type},body:blob});videoFailed.delete(p.assetId);made++}
  catch(e){if(e.message==="forbidden")throw e;videoFailed.add(p.assetId)}
  finally{bmp&&bmp.close&&bmp.close()}}
 return made;
}
async function generate(ev){
 const manual=ev instanceof Event;
 if(job)return;const list=pending();if(!list.length&&!pendingVideos(manual).length){$("wmJob").textContent="모든 공개 이미지가 최신 상태입니다.";return}
 job={done:0,total:list.length,fail:0};$("wmGenerate").disabled=true;
 try{await brand();let cur=null,bmp=null,summary="";
  if(list.length){
  for(const {p,v} of list){
   $("wmJob").textContent="공개 이미지 생성 중 · "+(job.done+1)+" / "+job.total;
   try{if(cur!==p.assetId){bmp&&bmp.close&&bmp.close();bmp=await bitmapOf(p.assetId);cur=p.assetId}
    const c=render(bmp,v,p.effective),blob=await encode(c,v);
    await call("variants/"+p.assetId+"/"+v+"?fp="+encodeURIComponent(p.want[v])+"&w="+c.width+"&h="+c.height,{method:"PUT",headers:{"Content-Type":blob.type},body:blob})}
   catch(e){job.fail++;if(e.message==="forbidden")throw e}
   job.done++;$("wmBar").style.width=Math.round(job.done/job.total*100)+"%"}
  bmp&&bmp.close&&bmp.close();
  summary="생성 완료 · "+(job.total-job.fail)+"개 성공"+(job.fail?" · "+job.fail+"개 실패 (다시 시도해 주세요)":"")}
  const made=await posters(manual);
  $("wmJob").textContent=(summary||"공개 이미지는 최신 상태입니다.")+(made?" · 영상 포스터 "+made+"개 생성":"")}
 catch(e){$("wmJob").textContent="생성 중단 · "+msg(e)}
 finally{job=null;$("wmGenerate").disabled=false;await refresh(false)}
}
$("wmGenerate").addEventListener("click",generate);
$("wmHash").addEventListener("click",async()=>{const b=$("wmHash");b.disabled=true;const out=[];
 try{for(const [i,p] of state.photos.entries()){$("wmJob").textContent="원본 SHA-256 계산 중 · "+(i+1)+" / "+state.photos.length;
   const r=await fetch("/api/admin/gallery/original/"+p.assetId,{credentials:"same-origin",cache:"no-store"});if(!r.ok)throw Error(r.status===403?"forbidden":"not_found");const buf=await r.arrayBuffer();
   const h=[...new Uint8Array(await crypto.subtle.digest("SHA-256",buf))].map(x=>x.toString(16).padStart(2,"0")).join("");out.push({assetId:p.assetId,mime:p.mime,bytes:buf.byteLength,recordedBytes:p.bytes,sha256:h})}
  const blob=new Blob([JSON.stringify({generatedAt:new Date().toISOString(),count:out.length,originals:out},null,1)],{type:"application/json"}),a=el("a");a.href=URL.createObjectURL(blob);a.download="sssrobotics-gallery-originals-sha256.json";a.click();setTimeout(()=>URL.revokeObjectURL(a.href),5000);
  $("wmJob").textContent="원본 "+out.length+"개의 SHA-256 보고서를 내려받았습니다. 바이트 수 불일치 "+out.filter(x=>x.bytes!==x.recordedBytes).length+"개."}
 catch(e){$("wmJob").textContent="보고서 실패 · "+msg(e)}finally{b.disabled=false}});

/* ---------- load ---------- */
async function refresh(autoGenerate){
 try{state=await call("protection");revision=state.revision;if(!dirty)fill(state.global);
  const total=state.photos.length*2,todo=pending().length,bytes=state.photos.reduce((n,p)=>n+(p.have.display?p.have.display.bytes:0)+(p.have.thumb?p.have.thumb.bytes:0),0),orig=state.photos.reduce((n,p)=>n+p.bytes,0);
  $("wmMeta").textContent=state.global.watermark.enabled?"워터마크 사용 · "+POS[state.global.watermark.position]+" · "+state.global.watermark.opacity+"%":"워터마크 꺼짐";
  const st=$("wmStat");st.replaceChildren(el("span","badge "+(todo?"warn":"pub"),"공개 이미지 "+(total-todo)+" / "+total+" 최신"),el("span","badge","사진 "+state.photos.length+"장"),...((state.videos||[]).length?[(()=>{const vs=state.videos,ok=vs.filter(p=>p.have.thumb&&p.have.thumb.fingerprint===p.want.thumb).length,bad=vs.filter(p=>videoFailed.has(p.assetId)&&!(p.have.thumb&&p.have.thumb.fingerprint===p.want.thumb)).length;return el("span","badge "+(ok===vs.length?"pub":"warn"),"영상 포스터 "+ok+" / "+vs.length+(bad?" · "+bad+"개는 이 브라우저에서 읽지 못함":""))})()]:[]),el("span","badge","원본 "+fmtKB(orig)),el("span","badge","공개본 "+fmtKB(bytes)));
  if(!job)$("wmBar").style.width=total?Math.round((total-todo)/total*100)+"%":"0%";
  const albumSel=$("wmAlbum"),keep=albumSel.value,seen=new Map();for(const p of state.photos)if(!seen.has(p.albumId))seen.set(p.albumId,(p.albumStatus==="published"?"":"[비공개] ")+loc(p.albumTitle));
  albumSel.replaceChildren(...[...seen].map(([id,t])=>{const o=el("option",null,t);o.value=id;return o}));if(seen.has(keep))albumSel.value=keep;
  const sampleSel=$("wmSample"),sk=sampleSel.value;sampleSel.replaceChildren(...state.photos.map(p=>{const o=el("option",null,loc(p.albumTitle).slice(0,28)+" · "+(p.index+1)+"번");o.value=p.assetId;return o}));
  if(state.photos.some(p=>p.assetId===sk))sampleSel.value=sk;const ns=state.photos.find(p=>p.assetId===sampleSel.value)||null;if(!sample||!ns||ns.assetId!==sample.assetId){sample=ns;sampleBitmap=null}else sample=ns;
  renderAlbum();preview();if(autoGenerate&&(todo||pendingVideos(false).length))generate();
 }catch(e){$("wmMeta").textContent="불러오기 실패";$("wmJob").textContent=msg(e)}
}
document.addEventListener("gallery:saved",()=>refresh(true));
/* Leaving while public copies are being generated would leave new photos hidden until the next visit. */
window.addEventListener("beforeunload",e=>{if(job){e.preventDefault();e.returnValue=""}});
let started=false;const start=()=>{if(!started){started=true;refresh(true)}};
/* New and changed photos get their public copies automatically whenever the admin centre is open. */
if("requestIdleCallback" in window)requestIdleCallback(start,{timeout:1500});else setTimeout(start,600);
})();
</script></body></html>`;
/* Curate archive posts and public gallery albums for the project page. */
const PROJECTS_ADMIN_HTML=String.raw`<!doctype html><html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><meta name="robots" content="noindex,nofollow"><meta name="theme-color" content="#080b09"><title>프로젝트 구성 | S급로봇연구소 운영 관리 센터</title><style>
${ADMIN_SHELL_CSS}
main{padding:26px 0 64px}.head{display:flex;justify-content:space-between;align-items:flex-end;gap:16px;flex-wrap:wrap;margin-bottom:22px}h1{font-size:clamp(24px,4vw,34px);letter-spacing:-.03em;margin:0}.lede{color:var(--muted);margin:6px 0 0}.count{color:var(--accent2);font:13px var(--mono);letter-spacing:.08em}.tools{display:flex;gap:10px;align-items:center;flex-wrap:wrap;border:1px solid var(--line);border-radius:var(--r);background:var(--s1);padding:12px;margin-bottom:14px}input[type=search]{min-width:220px;flex:1;height:42px;padding:0 13px;color:var(--text);background:var(--bg);border:1px solid var(--line2);border-radius:var(--rs)}.filters{display:flex;gap:6px;flex-wrap:wrap}.filter,.action{min-height:38px;padding:0 12px;background:var(--s2);color:var(--text2);border:1px solid var(--line2);border-radius:var(--rs);cursor:pointer;font-weight:600}.filter[aria-pressed=true]{background:var(--accentbg);border-color:var(--accent);color:var(--accent2)}.items{display:grid;gap:10px}.item{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:16px;align-items:center;padding:16px;border:1px solid var(--line);border-radius:var(--r);background:var(--s1)}.item:hover{border-color:var(--line2)}.meta{display:flex;gap:10px;align-items:center;flex-wrap:wrap;color:var(--muted);font:12px var(--mono)}.kind{padding:4px 8px;border:1px solid var(--line2);border-radius:999px;color:var(--accent2);font:600 12px var(--sans)}.title{font-size:17px;line-height:1.5;margin:7px 0;color:var(--text)}.desc{font-size:14px;color:var(--muted);margin:0;max-width:900px}.links{margin-top:9px}.links a{font-size:13px;text-decoration:none}.action{white-space:nowrap;background:var(--accentbg);border-color:#536e36;color:var(--accent2)}.action.remove{background:transparent;color:var(--text2)}.action:disabled{opacity:.55;cursor:wait}.empty,.notice{border:1px solid var(--line);border-radius:var(--r);background:var(--s1);padding:20px;color:var(--muted)}.notice{margin:0 0 14px}.notice[hidden]{display:none}.loading{opacity:.65}
@media(max-width:620px){main{padding-top:18px}.item{grid-template-columns:1fr;gap:12px}.action{width:100%}.title{font-size:16px}.tools{padding:10px}input[type=search]{min-width:100%}.filters{width:100%}.filter{flex:1}}
</style></head><body>__ADMIN_SHELL__<main class="wrap"><div class="head"><div><h1>프로젝트 구성</h1><p class="lede">공개 프로젝트 상세페이지에 보여줄 아카이브 글과 갤러리 앨범을 선택합니다.</p></div><div class="count" id="count">목록을 불러오는 중</div></div><p class="notice" id="notice" role="status" hidden></p><section class="tools" aria-label="게시물 찾기"><label class="sr" for="search">제목과 설명 검색</label><input type="search" id="search" placeholder="제목 또는 설명 검색"><div class="filters" role="group" aria-label="콘텐츠 종류"><button class="filter" data-filter="all" aria-pressed="true">전체</button><button class="filter" data-filter="archive" aria-pressed="false">아카이브</button><button class="filter" data-filter="gallery" aria-pressed="false">갤러리</button></div></section><section class="items" id="items" aria-live="polite"></section></main>
<script>
(()=>{"use strict";
const $=s=>document.querySelector(s),box=$("#items"),notice=$("#notice"),search=$("#search"),count=$("#count");
const labels={archive:"아카이브 게시글",gallery:"갤러리 앨범"};
let sources=[],selected=new Map(),filter="all",busy=new Set();
const titleOf=x=>typeof x.title==="string"?x.title:(x.title?.ko||x.title?.en||Object.values(x.title||{}).find(v=>typeof v==="string")||"제목 없음");
const descOf=x=>typeof x.description==="string"?x.description:(x.description?.ko||x.description?.en||Object.values(x.description||{}).find(v=>typeof v==="string")||"");
const showNotice=(text,show=true)=>{notice.textContent=text;notice.hidden=!show};
async function api(path,options={}){const response=await fetch(path,{credentials:"same-origin",cache:"no-store",...options});let data;try{data=await response.json()}catch{data={}}if(!response.ok)throw new Error(data.error||"request_failed");return data}
function render(){
 const q=search.value.trim().toLocaleLowerCase("ko"),list=sources.filter(item=>(filter==="all"||item.type===filter)&&(!q||(titleOf(item)+" "+descOf(item)).toLocaleLowerCase("ko").includes(q)));
 count.textContent=selected.size+"개 프로젝트 항목 · "+list.length+"개 표시";
 box.replaceChildren();
 if(!list.length){const p=document.createElement("p");p.className="empty";p.textContent=sources.length?"검색 조건에 맞는 게시물이 없습니다.":"불러온 게시물이 없습니다.";box.append(p);return}
 for(const item of list){
  const row=document.createElement("article");row.className="item";
  const body=document.createElement("div"),meta=document.createElement("div"),kind=document.createElement("span"),date=document.createElement("span"),title=document.createElement("h2"),desc=document.createElement("p"),links=document.createElement("div"),link=document.createElement("a");
  meta.className="meta";kind.className="kind";kind.textContent=labels[item.type]||item.type;date.textContent=item.date||"날짜 없음";meta.append(kind,date);
  title.className="title";title.textContent=titleOf(item);desc.className="desc";desc.textContent=descOf(item)||"설명이 없습니다.";links.className="links";link.href="https://www.sssrobotics.com"+item.url;link.target="_blank";link.rel="noopener";link.textContent="원문 보기 ↗";links.append(link);body.append(meta,title,desc,links);
  const chosen=selected.has(item.id),button=document.createElement("button");button.type="button";button.className="action"+(chosen?" remove":"");button.textContent=busy.has(item.id)?"저장 중…":chosen?"프로젝트에서 빼기":"프로젝트에 담기";button.disabled=busy.has(item.id);button.addEventListener("click",()=>toggle(item));row.append(body,button);box.append(row)
 }
}
async function toggle(item){
 if(busy.has(item.id))return;busy.add(item.id);render();
 try{
  if(selected.has(item.id)){await api("/api/admin/projects/items?id="+encodeURIComponent(item.id),{method:"DELETE",headers:{"X-Gallery-Request":"1"}});selected.delete(item.id)}
  else{await api("/api/admin/projects/items",{method:"PUT",headers:{"Content-Type":"application/json","X-Gallery-Request":"1"},body:JSON.stringify(item)});selected.set(item.id,item)}
  showNotice(titleOf(item)+(selected.has(item.id)?" · 프로젝트에 담았습니다.":" · 프로젝트에서 뺐습니다."));
 }catch(error){showNotice("저장하지 못했습니다. 관리자 인증과 연결 상태를 확인한 뒤 다시 시도해 주세요.");}
 finally{busy.delete(item.id);render()}
}
document.querySelectorAll("[data-filter]").forEach(button=>button.addEventListener("click",()=>{filter=button.dataset.filter;document.querySelectorAll("[data-filter]").forEach(x=>x.setAttribute("aria-pressed",String(x===button)));render()}));
search.addEventListener("input",render);
async function load(){
 try{
  const [sourceResponse,current]=await Promise.all([api("/api/admin/projects/sources"),api("/api/admin/projects/items")]);
  sources=sourceResponse.items||[];selected=new Map((current||[]).map(item=>[item.id,item]));
  const warnings=sourceResponse.warnings||[];showNotice(warnings.join(" "),warnings.length>0);render();
 }catch(error){showNotice("목록을 불러오지 못했습니다. 잠시 후 새로고침해 주세요.");count.textContent="불러오기 실패";box.replaceChildren();const p=document.createElement("p");p.className="empty";p.textContent="아카이브와 공개 갤러리 목록 연결에 실패했습니다.";box.append(p)}
}
load();
})();
</script></body></html>`;
function projectsDashboard(email){return new Response(PROJECTS_ADMIN_HTML.replace("__ADMIN_SHELL__",()=>adminShell(email,"projects")),{headers:{"Content-Type":"text/html; charset=utf-8","Cache-Control":"no-store","X-Content-Type-Options":"nosniff","X-Frame-Options":"DENY","Referrer-Policy":"no-referrer","Content-Security-Policy":"default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src https://www.sssrobotics.com/images/optimized/sss-robotics-logo-96.webp; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'"}})}

function galleryDashboard(email){return new Response(GALLERY_ADMIN_HTML.replace("__ADMIN_SHELL__",()=>adminShell(email,"gallery")),{headers:{"Content-Type":"text/html; charset=utf-8","Cache-Control":"no-store","X-Content-Type-Options":"nosniff","X-Frame-Options":"DENY","Referrer-Policy":"no-referrer","Content-Security-Policy":"default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src 'self' blob: https://i.ytimg.com https://www.sssrobotics.com/images/optimized/sss-robotics-logo-96.webp; connect-src 'self'; media-src blob:; font-src data:; frame-ancestors 'none'; base-uri 'none'; form-action 'none'"}})}

export default {
  async fetch(request, env, ctx) {
    const email = await authorized(ctx, env);
    if (!email) return new Response("Access denied. Configure Cloudflare Access and ADMIN_EMAIL.", {
      status:403,headers:{"Content-Type":"text/plain; charset=utf-8","Cache-Control":"no-store"}
    });
    const url = new URL(request.url);
    if (url.pathname === "/api/admin/projects/items") return projectItemsAdmin(request,env,url);
    if (url.pathname === "/api/admin/projects/sources") return projectSourcesAdmin(request,env,url);
    if (url.pathname.startsWith("/api/admin/gallery/")) return galleryAdmin(request,env,url);
    if (request.method !== "GET") return json({error:"method_not_allowed"},405);
    if (["/admin/gallery","/admin/gallery/"].includes(url.pathname)) return galleryDashboard(email);
    if (["/admin/projects","/admin/projects/"].includes(url.pathname)) return projectsDashboard(email);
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
