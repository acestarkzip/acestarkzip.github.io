// Shared gallery/project reading controls at desktop and mobile widths.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {chromium} from 'playwright';
const css=await readFile('css/list-navigation.css','utf8');
const js=await readFile('js/list-navigation.js','utf8');
const browser=await chromium.launch({headless:true});
try {
  for(const route of ['gallery/index.html','en/gallery/index.html','projects/index.html','en/projects/index.html']){
    const html=await readFile(route,'utf8');
    assert.ok(html.includes('list-navigation.css?v=20261225-desktop-v3'),route+' CSS cache version');
    assert.ok(html.includes('list-navigation.js?v=20261225-desktop-v3'),route+' JS cache version');
    const en=route.startsWith('en/'),gallery=route.includes('gallery/');
    const grid=gallery?'gallery-grid':'project-items-grid',title=gallery?'gx-card-title':'pc-card-title';
    assert.ok(html.includes('id="'+grid+'"'),route+' grid');
    for(const [width,height] of [[1600,900],[1280,800],[390,844]]){
      const page=await browser.newPage({viewport:{width,height},reducedMotion:'reduce'});
      try{
        const cards=Array.from({length:12},(_,i)=>'<article><button><strong class="'+title+'">Record '+(i+1)+'</strong></button></article>').join('');
        await page.setContent('<html lang="'+(en?'en':'ko')+'"><body class="'+(gallery?'gallery-page':'project-collection-page')+'"><header class="site-header">Header</header><main><div id="'+grid+'">'+cards+'</div></main></body></html>');
        await page.addStyleTag({content:'body{margin:0}header{height:80px;position:sticky;top:0}main{padding:0 24px}main>div{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:12px}article{height:310px}@media(max-width:680px){main>div{grid-template-columns:1fr}}'+css});
        await page.addScriptTag({content:js});
        const toc=page.locator('#ln-trigger'),top=page.locator('#ln-top'),dialog=page.locator('#ln-dialog');
        await toc.waitFor({state:'visible'});
        assert.equal(await toc.getAttribute('aria-label'),en?'Contents':'목차');
        assert.equal(await top.isVisible(),false,'top hidden at beginning');
        await toc.click();await dialog.waitFor({state:'visible'});
        assert.equal(await dialog.locator('.ln-item').count(),12);
        assert.equal(await toc.getAttribute('aria-expanded'),'true');
        if(width>=901){await page.setViewportSize({width:width+20,height});assert.equal(await dialog.isVisible(),true,'desktop resize keeps dialog');}
        await dialog.locator('.ln-item').nth(9).click();await dialog.waitFor({state:'hidden'});
        await top.waitFor({state:'visible'});
        assert.ok(await page.evaluate(()=>scrollY>400),'selected record scrolled');
        const bounds=await page.evaluate(()=>({top:document.querySelector('#ln-top').getBoundingClientRect().left,toc:document.querySelector('#ln-trigger').getBoundingClientRect().right}));
        assert.ok(bounds.toc<bounds.top,'floating buttons must not overlap');
        await top.click();await page.waitForFunction(()=>scrollY===0);
        await page.evaluate(id=>document.getElementById(id).replaceChildren(...Array.from(document.getElementById(id).children).slice(0,2)),grid);
        await toc.waitFor({state:'hidden'});
        console.log('PASS',route,width+'x'+height);
      }finally{await page.close();}
    }
  }
}finally{await browser.close();}
