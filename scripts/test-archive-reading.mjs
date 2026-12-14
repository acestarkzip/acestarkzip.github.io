// Browser regression checks for the static archive. Run with playwright installed.
// All site resources come from this checkout; no production data or network mutations.
import assert from 'node:assert/strict';
import { readFile, stat } from 'node:fs/promises';
import { resolve, sep } from 'node:path';
import { chromium, firefox, webkit } from 'playwright';

const root = process.cwd();
const origin = 'https://www.sssrobotics.com';
const widths = [2560,1920,1440,1439,1280,1080,1024,768,390,320];
const articles = [
  '/archive/robot-learning-gait-policies/',
  '/archive/python-01-data-types-computing-core-structure-guide/',
  '/en/archive/openusd-01-physical-ai-omniverse/'
];
const mockPosts = Array.from({length: 12}, (_,i) => ({
  path: 'TIL/test-' + i + '.md',
  date: '2026-12-' + String(i+1).padStart(2,'0'),
  title: i===0?'Unique search needle':'Archive fixture '+i,
  memo:'Fixture', tags:[{name:'OpenUSD',color:'green'}],
  seo_slug:'test-'+i
}));
const indexFixture = {source_of_truth:'notion_database',posts:mockPosts,total_count:mockPosts.length};
const check = (condition, message) => assert.ok(condition,message);
const excludedCssClasses=JSON.parse(await readFile('scripts/archive-css-excluded-classes.json','utf8')).excludedClasses;
async function checkCssScopes(page){const collisions=await page.evaluate(names=>names.filter(n=>document.getElementsByClassName(n).length>0),excludedCssClasses);check(collisions.length===0,'archive CSS scope collision '+collisions.join(', '));}
async function intercept(page) {
  await page.route('**/*', async route => {
    const url = new URL(route.request().url());
    if (url.hostname==='raw.githubusercontent.com' && url.pathname.endsWith('/blog-index.json')) {
      await route.fulfill({json:indexFixture,headers:{'access-control-allow-origin':'*'}});
      return;
    }
    if (url.origin!==origin) { await route.abort(); return; }
    if(url.pathname==='/api/members/me'){await route.fulfill({json:{authenticated:false}});return;}
    if(url.pathname==='/api/members/config'){await route.fulfill({json:{googleEnabled:true,magicLinkEnabled:true,emailPasswordEnabled:true}});return;}
    let path = resolve(root,'.'+decodeURIComponent(url.pathname));
    if (path!==root && !path.startsWith(root+sep)) { await route.abort(); return; }
    try {
      if ((await stat(path)).isDirectory()) path=resolve(path,'index.html');
      await route.fulfill({path});
    } catch (_) { await route.fulfill({status:404,body:'Not found'}); }
  });
}
async function ready(page,path,width) {
  await page.setViewportSize({width,height:900});
  await page.goto(origin+path,{waitUntil:'domcontentloaded'});
  await page.locator('body.sss-responsive-toc').waitFor();
  await page.locator('#sss-archive-back-to-top').waitFor({state:'attached'});
}
async function verifyLayout(page,width) {
  const trigger=page.locator('#sss-toc-trigger');
  const aside=page.locator('.article-layout > .article-aside');
  // Fixed-position inline-flex is blockified to flex in computed styles.
  await trigger.waitFor({state:width<1440?'visible':'hidden'});
  await aside.waitFor({state:width>=1440?'visible':'hidden'});
  check(await trigger.isVisible() === (width<1440),'trigger at '+width);
  check(await aside.isVisible() === (width>=1440),'sidebar at '+width);
  if(width>=1440) check((await aside.boundingBox()).width>=259,'sidebar minimum width');
}
async function verifyNarrow(page) {
  const trigger=page.locator('#sss-toc-trigger');
  const dialog=page.locator('#sss-toc-dialog');
  await trigger.click();
  await dialog.waitFor({state:'visible'});
  const link=dialog.locator('nav a').nth(2);
  const href=await link.getAttribute('href');
  await link.click();
  await dialog.waitFor({state:'hidden'});
  await page.waitForFunction(h => location.hash===h,href);
  check(await page.evaluate(h=>!!document.getElementById(decodeURIComponent(h.slice(1))),href),'heading target exists');
  await trigger.click();
  await dialog.waitFor({state:'visible'});
  await page.keyboard.press('Escape');
  await dialog.waitFor({state:'hidden'});
  await page.waitForFunction(()=>document.activeElement?.id==='sss-toc-trigger');
  await page.evaluate(()=>scrollTo(0,Math.min(900,document.documentElement.scrollHeight-innerHeight)));
  const top=page.locator('#sss-archive-back-to-top');
  await top.waitFor({state:'visible'});
  await top.click();
  await page.waitForFunction(()=>scrollY<5);
}
for (const [name,engine] of Object.entries({chromium,firefox,webkit})) {
  const browser=await engine.launch({headless:true});
  try {
    const context=await browser.newContext({reducedMotion:'reduce',serviceWorkers:'block'});
    const page=await context.newPage();
    await intercept(page);
    const errors=[]; page.on('pageerror',error=>errors.push(error.message));
    for (const path of articles) {
      console.log(name+' checking '+path);
      await ready(page,path,1920);
      await verifyLayout(page,1920);
      const account=page.locator('.primary-nav [data-member-auth-link]');
      const community=page.locator('.primary-nav [data-community-link]');
      await account.waitFor({state:'visible'});
      check(await community.isVisible(),'community link preserved');
      const pair=page.locator('.site-header .primary-nav > .sss-language-pair > a');
      console.log('HEADER_DIAGNOSTIC '+JSON.stringify({path,count:await pair.count(),errors}));
      await page.waitForFunction(()=>document.querySelectorAll('.site-header .primary-nav > .sss-language-pair > a').length===2,undefined,{timeout:5000});
      check(await pair.count()===2,'language switch preserved');
      check(await pair.first().isVisible() && await pair.last().isVisible(),'both language choices visible');
      check(await page.locator('.site-header .sss-header-separator').count()===2,'header initialized exactly once');
      check(await page.locator('script[src*="/js/visitor-counter.js?v=20261214-archive-member-v1"]').count()===1,'updated compatibility guard loaded');
      await account.click();
      const auth=page.locator('dialog.sss-auth-dialog');
      await auth.waitFor({state:'visible'});
      await page.waitForFunction(()=>!document.querySelector('.sss-auth-dialog .sss-google')?.disabled);
      await auth.locator('[data-mode="signup"]').click();
      check(await auth.getAttribute('data-mode')==='signup','signup tab works');
      await auth.locator('.sss-close').click();
      await auth.waitFor({state:'hidden'});
      check(await page.locator('script[src*="/js/archive-member-ui.js"]').count()===1,'archive member bundle loaded');
      check(await page.locator('script[src*="/js/member-auth-ui.js"]').count()===0,'full homepage member bundle not loaded');
      check(await page.locator('.article-aside nav a[href^="#"]').count()>=2,'desktop TOC exists');
      await page.setViewportSize({width:390,height:844});
      await verifyLayout(page,390);
      await verifyNarrow(page);
      await checkCssScopes(page);
      check((await page.locator('link[rel="stylesheet"][href*="/css/archive-reading.css"]').count())===1,'archive stylesheet loaded');
      check((await page.locator('link[rel="stylesheet"][href*="/css/style.css"]').count())===0,'unrelated full stylesheet not loaded');
      check((await page.locator('script[src*="/js/sss-assistant.js"]').count())===0,'heavy assistant not loaded');
      check((await page.locator('script[src*="/js/archive-reading.js"]').count())===1,'article reading bundle loaded');
      check((await page.locator('script[src*="/js/main.js"]').count())===0,'list bundle not loaded in article');
    }
    await ready(page,articles[0],1920);
    for(const width of widths) {
      console.log(name+' breakpoint '+width);
      await page.setViewportSize({width,height:900});
      await verifyLayout(page,width);
    }
    await page.goto(origin+'/archive/',{waitUntil:'domcontentloaded'});
    await page.locator('#archive-pagination').waitFor({state:'attached'});
    await page.waitForFunction(()=>document.querySelectorAll('#post-list .post-item').length===10);
    await page.locator('#post-search').fill('Unique search needle');
    await page.waitForFunction(()=>document.querySelectorAll('#post-list .post-item').length===1);
    check((await page.locator('#post-list').textContent()).includes('Unique search needle'),'search result preserved');
    await page.locator('#post-search').fill('');
    await page.waitForFunction(()=>document.querySelectorAll('#post-list .post-item').length===10);
    check(errors.length===0,'uncaught JS errors: '+errors.join('; '));
    await context.close();
    console.log(name+': article navigation, 10 breakpoints, search/pagination passed');
  } finally { await browser.close(); }
}
