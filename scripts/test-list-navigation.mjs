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
    assert.ok(html.includes('list-navigation.js?v=20261225-chronology-v4'),route+' JS cache version');
    const en=route.startsWith('en/'),gallery=route.includes('gallery/');
    // The renderer must carry a cache version, and both languages must load the same one.
    const rendererVersion=text=>(gallery?/\/js\/gallery\.js\?v=([\w-]+)/:/\/js\/project-collection\.js\?v=([\w-]+)/).exec(text)?.[1];
    const twin=await readFile(en?route.slice(3):'en/'+route,'utf8');
    assert.ok(rendererVersion(html),route+' renderer cache version');
    assert.equal(rendererVersion(html),rendererVersion(twin),route+' renderer cache version matches the other language');
    const grid=gallery?'gallery-grid':'project-items-grid',title=gallery?'gx-card-title':'pc-card-title';
    assert.ok(html.includes('id="'+grid+'"'),route+' grid');
    for(const [width,height] of [[1600,900],[1280,800],[390,844]]){
      const page=await browser.newPage({viewport:{width,height},reducedMotion:'reduce'});
      try{
        const cards=Array.from({length:12},(_,i)=>{const n=12-i;return '<article data-toc-number="'+n+'"><button><strong class="'+title+'">Record '+n+'</strong><time datetime="2026-12-'+String(n).padStart(2,'0')+'"></time></button></article>';}).join('');
        await page.setContent('<html lang="'+(en?'en':'ko')+'"><body class="'+(gallery?'gallery-page':'project-collection-page')+'"><header class="site-header">Header</header><main><div id="'+grid+'" data-toc-total="12">'+cards+'</div></main></body></html>');
        await page.addStyleTag({content:'body{margin:0}header{height:80px;position:sticky;top:0}main{padding:0 24px}main>div{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:12px}article{height:310px}@media(max-width:680px){main>div{grid-template-columns:1fr}}'+css});
        await page.addScriptTag({content:js});
        const toc=page.locator('#ln-trigger'),top=page.locator('#ln-top'),dialog=page.locator('#ln-dialog');
        await toc.waitFor({state:'visible'});
        assert.equal(await toc.getAttribute('aria-label'),en?'Contents':'목차');
        assert.equal(await top.isVisible(),false,'top hidden at beginning');
        await toc.click();await dialog.waitFor({state:'visible'});
        assert.equal(await dialog.locator('.ln-item').count(),12);
        assert.deepEqual(await dialog.locator('.ln-no').allTextContents(),Array.from({length:12},(_,i)=>String(12-i).padStart(2,'0')));
        assert.equal(await dialog.locator('.ln-item strong').first().textContent(),'Record 12');
        assert.equal(await dialog.locator('.ln-item strong').last().textContent(),'Record 1');
        assert.equal(await toc.locator('.ln-count').textContent(),'12/12','newest card is still first in grid');
        assert.equal(await toc.getAttribute('aria-expanded'),'true');
        if(width>=901){await page.setViewportSize({width:width+20,height});assert.equal(await dialog.isVisible(),true,'desktop resize keeps dialog');}
        await dialog.locator('.ln-item').last().click();await dialog.waitFor({state:'hidden'});
        await top.waitFor({state:'visible'});
        assert.ok(await page.evaluate(()=>scrollY>400),'selected record scrolled');
        const bounds=await page.evaluate(()=>({top:document.querySelector('#ln-top').getBoundingClientRect().left,toc:document.querySelector('#ln-trigger').getBoundingClientRect().right}));
        assert.ok(bounds.toc<bounds.top,'floating buttons must not overlap');
        await top.click();await page.waitForFunction(()=>scrollY===0);
        // A new recent card appears at the top of the grid but receives the next cumulative number at the top of the TOC.
        await page.evaluate(id=>{
          const g=document.getElementById(id),card=g.firstElementChild.cloneNode(true);
          card.dataset.tocNumber='13';card.querySelector('strong').textContent='Record 13';
          card.querySelector('time').dateTime='2026-12-13';g.dataset.tocTotal='13';g.prepend(card);
        },grid);
        await page.evaluate(()=>window.scrollTo(0,0));
        await toc.click();await dialog.waitFor({state:'visible'});
        await page.waitForFunction(()=>document.querySelectorAll('#ln-dialog .ln-item').length===13);
        await page.waitForFunction(()=>document.querySelector('#ln-trigger .ln-count')?.textContent==='13/13');
        assert.equal(await dialog.locator('.ln-item strong').first().textContent(),'Record 13');
        assert.equal(await dialog.locator('.ln-item strong').last().textContent(),'Record 1');
        assert.equal(await toc.locator('.ln-count').textContent(),'13/13');
        // Filtering/reordering retains the catalogue-wide numbers and denominator.
        await page.evaluate(id=>{
          const g=document.getElementById(id),all=Array.from(g.children);
          g.replaceChildren(...all.filter(card=>['2','8','13'].includes(card.dataset.tocNumber)).reverse());
        },grid);
        await page.waitForFunction(()=>document.querySelectorAll('#ln-dialog .ln-item').length===3);
        assert.deepEqual(await dialog.locator('.ln-no').allTextContents(),['13','08','02']);
        assert.match(await toc.locator('.ln-count').textContent(),/\/13$/);
        // Older cached renderers still get chronological order rather than display order.
        await page.evaluate(id=>{
          const g=document.getElementById(id);delete g.dataset.tocTotal;
          for(const card of g.children)delete card.dataset.tocNumber;
          g.replaceChildren(...Array.from(g.children).reverse());
        },grid);
        await page.waitForFunction(()=>document.querySelector('#ln-dialog .ln-no')?.textContent==='03');
        assert.deepEqual(await dialog.locator('.ln-item strong').allTextContents(),['Record 13','Record 8','Record 2']);
        await page.evaluate(id=>document.getElementById(id).replaceChildren(...Array.from(document.getElementById(id).children).slice(0,2)),grid);
        await toc.waitFor({state:'hidden'});
        console.log('PASS',route,width+'x'+height);
      }finally{await page.close();}
    }
  }
}finally{await browser.close();}
