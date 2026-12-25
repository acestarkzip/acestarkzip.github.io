// Responsive reading navigation and inquiry toolbar regression, without production traffic.
import assert from 'node:assert/strict';
import {stat} from 'node:fs/promises';
import {resolve,sep} from 'node:path';
import {chromium} from 'playwright';
const root=process.cwd(),origin='https://www.sssrobotics.com';
const browser=await chromium.launch({headless:true});
try {
  for(const [width,height] of [[1600,900],[1280,800],[390,844]]) for(const locale of ['ko','en']) {
    const context=await browser.newContext({viewport:{width,height},reducedMotion:'reduce',serviceWorkers:'block'});
    try {
      const page=await context.newPage();
      await page.route('**/*',async route=>{
        const u=new URL(route.request().url());
        if(u.origin!==origin)return route.abort();
        if(u.pathname.endsWith('/blog-index.json'))return route.fulfill({json:{posts:[],total_count:0},headers:{'access-control-allow-origin':'*'}});
        if(u.pathname==='/api/members/me')return route.fulfill({json:{authenticated:false}});
        if(u.pathname==='/api/members/config')return route.fulfill({json:{googleEnabled:true,emailPasswordEnabled:true}});
        if(u.pathname.startsWith('/api/'))return route.fulfill({json:{available:false}});
        if(route.request().resourceType()==='media')return route.abort();
        let file=resolve(root,'.'+decodeURIComponent(u.pathname));
        if(file!==root&&!file.startsWith(root+sep))return route.abort();
        try{if((await stat(file)).isDirectory())file=resolve(file,'index.html');return await route.fulfill({path:file});}
        catch{return route.fulfill({status:404,body:'Not found'});}
      });
      const home=locale==='en'?'/en/':'/';
      await page.goto(origin+home+'about/',{waitUntil:'domcontentloaded'});
      const toc=page.locator('#ab-toc-trigger'),top=page.locator('#ab-back-to-top'),dialog=page.locator('#ab-toc-dialog');
      await toc.waitFor({state:'visible'});await toc.click();await dialog.waitFor({state:'visible'});
      assert.equal(await dialog.locator('nav a').count(),6);
      if(width>=1440){await page.setViewportSize({width:width+20,height});assert.equal(await dialog.isVisible(),true,'desktop resize keeps contents open');}
      await dialog.locator('a[href="#ab-contact-title"]').click();await dialog.waitFor({state:'hidden'});await top.waitFor({state:'visible'});
      const pos=await page.evaluate(()=>({scroll:scrollY,hash:location.hash,top:document.querySelector('#ab-back-to-top').getBoundingClientRect().left,toc:document.querySelector('#ab-toc-trigger').getBoundingClientRect().right}));
      assert.equal(pos.hash,'#ab-contact-title');assert.ok(pos.scroll>0);assert.ok(pos.toc<pos.top,'floating controls overlap');
      await top.click();await page.waitForFunction(()=>scrollY<2);assert.equal(new URL(page.url()).hash,'');
      await page.goto(origin+home,{waitUntil:'domcontentloaded'});
      const contact=await page.evaluate(()=>{const toolbar=document.querySelector('#contact > .sss-contact-toolbar'),grid=document.querySelector('#contact > .sss-contact-grid');return {above:toolbar?.getBoundingClientRect().bottom<=grid?.getBoundingClientRect().top+1,unique:(document.querySelector('#contact').textContent.match(/OPEN FOR INQUIRIES/g)||[]).length};});
      assert.equal(contact.unique,1);assert.equal(contact.above,true);
      console.log('PASS',locale,width+'x'+height,'TOC dialog, anchor, back to top, inquiry toolbar');
    }finally{await context.close();}
  }
}finally{await browser.close();}
