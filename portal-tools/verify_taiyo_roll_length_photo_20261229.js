'use strict';
const {chromium}=require('playwright'),{spawn}=require('child_process'),fs=require('fs');
(async()=>{
  const pub=true,origin='https://sho-monoyori-review.zodiac-suu.workers.dev',
    base=pub?origin:'http://127.0.0.1:8782',ext=pub?'':'.html',slug='taiyo-toilet-paper-100m-120m',article='/products/stories/'+slug;
  const ids=['rakuten-keyroom-hida-10000779','rakuten-keyroom-hida-10000329'];
  const stores=['https://item.rakuten.co.jp/keyroom-hida/keyroom-10000867/','https://item.rakuten.co.jp/keyroom-hida/keyroom-10000392/'];
  const server=pub?null:spawn('python3',['-m','http.server','8782','--bind','127.0.0.1'],{cwd:'dist',stdio:'ignore'});
  let browser;
  const assert=(x,msg)=>{if(!x)throw Error(msg);};
  try{
    if(server){for(let i=0;i<40;i++){try{if((await fetch(base+'/products/')).ok)break;}catch{}await new Promise(r=>setTimeout(r,150));}}
    const m=JSON.parse(fs.readFileSync('growth/taiyo-roll-length-photo-launch-20261229.json','utf8'));
    const rights=JSON.parse(fs.readFileSync(m.rights_evidence,'utf8'));
    assert(rights.image_source==='rakuten_affiliate_item_link_builder'&&rights.image_url===m.image_url&&rights.affiliate_url===m.affiliate_url&&rights.merchant_url===m.merchant_url&&rights.changes==='none; no crop, overlay, alteration; unchanged image','Exact photo authorization mismatch');
    const feed=pub?await (await fetch(origin+'/portal-assets/rakuten-feed.json?qa=1')).json():JSON.parse(fs.readFileSync('dist/portal-assets/rakuten-feed.json','utf8'));
    const valid=ids.map(id=>feed.items.find(x=>x.id===id&&x.approved===true&&x.affiliate===true&&Date.parse(x.expires_at)>Date.now())).filter(Boolean);
    assert(valid.length===2&&valid[0].price_yen===3288&&valid[1].price_yen===3738&&Date.now()-Date.parse(feed.updated_at)>=0&&Date.now()-Date.parse(feed.updated_at)<23*3600*1000,'Fresh exact price/offer mismatch');
    for(const item of valid){assert(new URL(item.url).searchParams.get('pc')===stores[ids.indexOf(item.id)],'Offer destination mismatch '+item.id);assert(item.image?.startsWith('https://'),'Missing approved photo');}
    browser=await chromium.launch();
    const results=[];
    for(const width of (pub?[320,390,1440]:[320,360,375,390,414,600,768,1024,1280,1440])){
      const context=await browser.newContext({viewport:{width,height:1000}});
      await context.route('https://www.googletagmanager.com/**',r=>r.abort());
      await context.route('https://www.google-analytics.com/**',r=>r.abort());
      await context.route('https://hb.afl.rakuten.co.jp/**',r=>r.abort());
      const page=await context.newPage();const response=await page.goto(base+article+ext+'?qa=1');
      await page.waitForLoadState('networkidle');
      const v=await page.evaluate(()=>({text:document.querySelector('.product-story')?.innerText||'',canonical:document.querySelector('link[rel=canonical]')?.href,overflow:document.documentElement.scrollWidth>innerWidth,qa:window.MONOYORI_QA===true,ids:[...document.querySelectorAll('#catalog-grid [data-buy]')].map(a=>({id:a.dataset.buy,url:a.href,name:a.closest('.product-card').querySelector('h2').innerText})),rows:[...document.querySelectorAll('.taiyo-length-table tbody tr')].map(x=>x.innerText),sourceCount:document.querySelectorAll('.product-story a[href*="taiyo-paper.co.jp"],.product-story a[href*="item.rakuten.co.jp/keyroom-hida"],.product-story a[href*="review.rakuten.co.jp/item/1/394793_10000329"]').length,tool:!!document.querySelector('a[href*="basis=100m"]'),related:!!document.querySelector('a[href="sparkling-water-case-cost.html"]')&&!!document.querySelector('a[href="ucc-shokunin-drip-216-cup-cost.html"]')}));
      assert(response.status()===200&&v.canonical===origin+article&&v.qa&&!v.overflow,'Article HTTP/canonical/layout/QA '+width);
      assert(v.ids.length===valid.length&&valid.every(x=>v.ids.some(y=>y.id===x.id&&y.url===x.url&&y.name.includes(ids.indexOf(x.id)===0?'100m×24巻':'120m×24巻'))),'Exact live cards '+width);
      for(const x of v.ids){const img=page.locator('#catalog-grid .product-card').filter({has:page.locator('[data-buy="'+x.id+'"]')}).locator('img');await img.scrollIntoViewIfNeeded();await img.evaluate(el=>el.decode());assert(await img.evaluate(el=>el.complete&&el.naturalWidth>0),'Photo load '+x.id);}
      assert(v.rows.length===2&&v.rows[0].includes('2,400m')&&v.rows[0].includes('3,288円')&&v.rows[0].includes('137.00円')&&v.rows[1].includes('2,880m')&&v.rows[1].includes('3,738円')&&v.rows[1].includes('155.75円')&&v.rows[1].includes('129.79円')&&v.text.includes('207円以下')&&v.text.includes('208円')&&v.text.includes('2026年5月30日')&&v.text.includes('2024年4月11日')&&v.text.includes('沖縄への配送不可')&&v.text.includes('ミシン目')&&v.sourceCount===5&&v.tool&&v.related,'Comparison article content '+width);
      if([320,390,1440].includes(width))await page.screenshot({path:'/tmp/taiyo-'+(pub?'public':'pre')+'-'+width+'.png',fullPage:true});
      const toolLink=await page.locator('a[href*="basis=100m"]').evaluate(a=>a.href);
      const tr=await page.goto(toolLink);
      assert(tr.status()===200&&await page.evaluate(()=>window.MONOYORI_QA===true),'Tool link and QA '+width);
      await page.locator('#a-price').fill('3288');await page.locator('#b-price').fill('3738');
      assert((await page.locator('#result-a').innerText()).includes('137.00')&&(await page.locator('#result-b').innerText()).includes('129.79'),'Tool comparison '+width);
      await page.locator('#b-ship').fill('207');assert((await page.locator('#unit-verdict').innerText()).includes('候補B'),'207 boundary');
      await page.locator('#b-ship').fill('208');assert((await page.locator('#unit-verdict').innerText()).includes('候補A'),'208 boundary');
      await page.getByRole('button',{name:'計算例に戻す'}).click();await page.waitForFunction(()=>document.getElementById('result-b').innerText.includes('121.53'));
      assert(await page.locator('a[href="../stories/'+slug+'"]').count()===1,'Tool back link');
      results.push({width,status:200,canonical:v.canonical,exact_live_cards:v.ids.length,photos_loaded:v.ids.length,rows:v.rows.length,sources:v.sourceCount,related:true,tool:true,unit_yen:[137,129.79],boundary:[207,208],reset:true,overflow:false,qa:true});
      await context.close();
    }
    // Public index/category/top must link to the new article; verify sitemap, not indexation.
    const ctx=await browser.newContext({viewport:{width:390,height:1000}});await ctx.route('https://www.googletagmanager.com/**',r=>r.abort());await ctx.route('https://www.google-analytics.com/**',r=>r.abort());
    const p=await ctx.newPage(),links=[];
    for(const path of ['/products/','/products/stories/','/products/tissues'+ext]){
      const response=await p.goto(base+path+'?qa=1');
      assert(response.status()===200&&await p.locator('a[href$="'+slug+'.html"]').count()===1,'Entry link '+path);
      links.push(path);
    }
    if(pub){const sitemap=await fetch(origin+'/sitemap.xml?qa=1');assert(sitemap.status===200&&(await sitemap.text()).includes(origin+article+'</loc>'),'Sitemap route missing');}
    const merchant=await p.goto(m.affiliate_url,{waitUntil:'domcontentloaded',timeout:45000});
    await p.waitForURL(m.merchant_url+'**',{waitUntil:'domcontentloaded',timeout:45000});
    const final=new URL(p.url()),target=new URL(m.merchant_url);
    assert(merchant.status()===200&&final.origin===target.origin&&final.pathname===target.pathname,'Merchant destination/HTTP mismatch');
    const merchantText=(await p.locator('body').innerText()).normalize('NFKC');
    assert(/120\s*m/i.test(merchantText)&&/24\s*(?:ロール|巻|個)/.test(merchantText)&&/太洋紙業/.test(merchantText),'Exact merchant product/quantity mismatch');
    const photo=await p.goto(m.image_url);
    assert(photo.status()===200&&photo.headers()['content-type']?.startsWith('image/')&&await p.locator('img').first().evaluate(i=>i.complete&&i.naturalWidth>0),'Authorized photo not available');
    await ctx.close();
    // Local simulated expiry of one set then both, using the real feed shape; no merchant navigation.
    let expiry=null;
    if(!pub&&valid.length===2){
      const ctx=await browser.newContext({viewport:{width:390,height:1000}});let mode=1;
      await ctx.route('https://www.googletagmanager.com/**',r=>r.abort());await ctx.route('https://www.google-analytics.com/**',r=>r.abort());
      await ctx.route('**/portal-assets/rakuten-feed.json',r=>r.fulfill({status:200,contentType:'application/json',body:JSON.stringify({...feed,items:feed.items.map(x=>ids.slice(0,mode).includes(x.id)?{...x,expires_at:'2000-01-01T00:00:00Z'}:x)})}));
      const p=await ctx.newPage();
      for(mode of [1,2,0]){
        await p.goto(base+article+ext+'?qa=1');await p.waitForLoadState('networkidle');
        assert(await p.locator('#catalog-grid [data-buy]').count()===2-mode,'Expiry card count '+mode);
        assert(await p.locator('.taiyo-length-table tbody tr').count()===2,'Expired article comparison remains');
      }
      expiry={one_expired_hidden:true,both_expired_hidden:true,recovery:true};await ctx.close();
    }
    const proof={url:m.article_url,status:200,passed:true,length_comparison_verified:true,current_offer_verified:true,variant_verified:true,photo_verified:true,checked_at:Date.now()/1000,current_feed_price_yen:valid[1].price_yen,live_feed_updated_at:feed.updated_at,live_feed_items:feed.items.length,merchant_destination:m.merchant_url,merchant_status:merchant.status(),photo_status:photo.status(),photo_type:photo.headers()['content-type'],affiliate_redirect_checked:true,mode:pub?'public':'pre',article:origin+article,expected_current_ids:valid.map(x=>x.id),results,links,expiry,qa_affiliate_navigation_performed:true,qa_not_traffic:true,analytics_received_claimed:false};
    fs.writeFileSync('/tmp/story-proof.json',JSON.stringify(proof,null,2));console.log('MONOYORI_TAIYO_SEND_QA '+JSON.stringify(proof));
  }finally{if(browser)await browser.close();if(server)server.kill();}
})().catch(e=>{console.error(e.message);process.exit(1)});
