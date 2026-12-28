// Builds /projects/baekgu/ (and /en/) from the head and header of the project list plus a hand-written body.
//   Body text and photos: scripts/templates/baekgu.{ko,en}.html.tmpl. Edit those, never projects/baekgu/index.html:
//   sync-gallery.mjs rebuilds that file every day.
// A published BAEKGU record that the body does not link yet is added to the top of the log, so new devlogs appear without an edit.
//   node scripts/baekgu-page.mjs   rebuild both pages from the committed project lists (no network)
import {readFile,writeFile} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
const SITE='https://www.sssrobotics.com';
const esc=s=>String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
const TEXT={
  ko:{prefix:'',brand:'S급로봇연구소',locale:'ko-KR',project:'백구 프로젝트',home:'홈',projects:'프로젝트',devlog:'개발일지 읽기',album:'앨범 보기',day:d=>`${+d.slice(5,7)}월 ${+d.slice(8,10)}일`,
    title:'백구 프로젝트 | 사족보행 로봇 백구(BAEKGU) 개발 기록',
    desc:'백구 프로젝트는 S급로봇연구소가 사족보행 로봇 백구(BAEKGU)를 만드는 과정입니다. 강화학습 보행, Isaac Lab·MuJoCo 시뮬레이션, 휴대폰 조종과 실물 로봇 제작 기록을 공개합니다.'},
  en:{prefix:'/en',brand:'SSS Robotics',locale:'en-US',project:'BAEKGU project',home:'Home',projects:'Projects',devlog:'Read the devlog',album:'View album',day:d=>new Date(d+'T00:00:00Z').toLocaleDateString('en-GB',{day:'numeric',month:'long',timeZone:'UTC'}),
    title:'BAEKGU Project | Quadruped Robot Development Log',
    desc:'The BAEKGU project is how SSS Robotics builds a quadruped robot: reinforcement learning gait, Isaac Lab and MuJoCo simulation, phone control and the first physical unit.'}
};
// Other ways people type the name. They belong in structured data only, not in the visible text.
const ALIASES=['백구','백구 프로젝트','백구프로젝트','백구 로봇','백구로봇','백구 로봇개','백구 사족보행 로봇','BAEKGU 프로젝트','BAEKGU project','BAEKGU robot'];
// Same arrow as the buttons on /about/. sync-gallery.mjs uses it for the album pages too.
export const arrow=cls=>`<svg class="${cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M7 17 17 7M7 7h10v10"/></svg>`;
// Applied to the finished body, so records added later get the arrow as well.
const arrows=s=>s.replace(/<(p|div) class="bk-(?:links|buttons)">[\s\S]*?<\/\1>/g,row=>row.replace(/<\/a>/g,' '+arrow('bk-arrow')+'</a>'));
const swap=(s,re,to,what)=>{if(!re.test(s))throw Error('BAEKGU page: '+what+' not found');return s.replace(re,()=>to);};

export async function baekguPage(lang,list,records){
  const t=TEXT[lang],url=SITE+t.prefix+'/projects/baekgu/',full=t.title+' | '+t.brand,image=SITE+'/videos/baekgu-promotion.jpg';
  let body=(await readFile(new URL(`./templates/baekgu.${lang}.html.tmpl`,import.meta.url),'utf8')).trim();
  const fresh=records.filter(r=>!body.includes(`href="${r.url}"`)).map(r=>`<article class="bk-log is-plain"><div><time datetime="${esc(r.date||'')}">${r.date?t.day(r.date):''}</time><h3>${esc(r.title.replace(/\s*·\s*(S급로봇연구소|SSS Robotics)$/,''))}</h3>${r.description?`<p>${esc(r.description)}</p>`:''}<p class="bk-links"><a href="${esc(r.url)}">${r.url.includes('/archive/')?t.devlog:t.album}</a></p></div></article>`).join('\n');
  body=swap(body,/<!-- new-records:[^>]*-->\n/,fresh&&fresh+'\n','record marker');
  body=arrows(body);
  const crumbs=[[t.home,t.prefix+'/'],[t.projects,t.prefix+'/projects/'],[t.project,t.prefix+'/projects/baekgu/']];
  const data={'@context':'https://schema.org','@graph':[
    {'@type':'WebPage','@id':url+'#webpage',url,name:t.title,description:t.desc,inLanguage:t.locale,primaryImageOfPage:image,about:{'@id':SITE+'/projects/baekgu/#project'},breadcrumb:{'@id':url+'#breadcrumb'},
      mainEntity:{'@type':'ItemList',itemListElement:records.map((r,i)=>({'@type':'ListItem',position:i+1,url:SITE+r.url,name:r.title}))}},
    {'@type':'ResearchProject','@id':SITE+'/projects/baekgu/#project',name:'BAEKGU',alternateName:ALIASES,description:t.desc,url,logo:SITE+'/images/projects/baekgu-logo-dark.svg',image:SITE+'/images/projects/baekgu-model-isaac-sim.webp',sameAs:'https://github.com/acestarkzip/baekgu',parentOrganization:{'@type':'Organization',name:'S급로봇연구소',url:SITE+'/'}},
    {'@type':'BreadcrumbList','@id':url+'#breadcrumb',itemListElement:crumbs.map(([name,p],i)=>({'@type':'ListItem',position:i+1,name,item:SITE+p}))}]};
  let h=swap(list,/<title>[^<]*<\/title>/,`<title>${esc(full)}</title>`,'title')
    .replace(/<meta (name|property)="(description|og:title|og:description|twitter:title|twitter:description)" content="[^"]*">/g,(_,type,key)=>`<meta ${type}="${key}" content="${esc(key.endsWith('title')?full:t.desc)}">`)
    .replace(/(href|content)="https:\/\/www\.sssrobotics\.com(\/en)?\/projects\/"/g,(_,attr,en)=>`${attr}="${SITE}${en||''}/projects/baekgu/"`)
    .replace(/<meta (property|name)="(og:image|og:image:secure_url|twitter:image)" content="[^"]*">/g,(_,type,key)=>`<meta ${type}="${key}" content="${image}">`)
    .replace(/<meta property="og:image:(?:width|height)"[^>]*>\n?/g,'')
    .replace(/<meta property="og:image:alt" content="[^"]*">/,()=>`<meta property="og:image:alt" content="${esc(t.title)}">`)
    .replace(/<script src="\/js\/(?:project-collection|project-covers|stat-countup)\.js[^>]*><\/script>\n?/g,'')
    .replace(/<link rel="stylesheet" href="\/css\/(?:project-showcase|page-header|stat-countup)\.css[^>]*>\n?/g,'');
  h=swap(h,/<script type="application\/ld\+json">[\s\S]*?<\/script>/,`<script type="application/ld+json">${JSON.stringify(data).replace(/</g,'\\u003c')}</script>`,'structured data');
  h=swap(h,/<\/head>/,'<link rel="stylesheet" href="/css/baekgu.css?v=20261228-v3">\n<script src="/js/baekgu.js?v=20261227-v1" defer></script>\n</head>','head');
  return swap(h,/<main\b[\s\S]*<\/main>/,body,'main');
}

if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  const plain=s=>s.replace(/&quot;/g,'"').replace(/&lt;/g,'<').replace(/&gt;/g,'>').replace(/&amp;/g,'&');
  for(const lang of ['ko','en']){
    const dir=(TEXT[lang].prefix+'/projects/').slice(1),list=await readFile(dir+'index.html','utf8');
    const records=[...list.matchAll(/<article class="pc-card"><a [^>]*href="([^"]+)">[\s\S]*?<time datetime="([^"]*)">[\s\S]*?<strong class="pc-card-title">([^<]*)<\/strong>(?:<span class="pc-card-description">([^<]*)<\/span>)?/g)]
      .map(m=>({url:m[1],date:m[2],title:plain(m[3]),description:plain(m[4]||'')})).filter(r=>/baekgu|백구/i.test(r.url+' '+r.title));
    await writeFile(dir+'baekgu/index.html',await baekguPage(lang,list,records));
    console.log(dir+'baekgu/index.html',records.length+' records');
  }
}
