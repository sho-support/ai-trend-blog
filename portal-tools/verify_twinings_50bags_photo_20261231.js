'use strict';
const {chromium}=require('playwright'),{spawn}=require('child_process'),fs=require('fs');
(async()=>{
  const pub=true,origin='https://sho-monoyori-review.zodiac-suu.workers.dev',
    base=pub?origin:'http://127.0.0.1:8783',ext=pub?'':'.html',slug='twinings-earl-grey-best-five-50-bags',article='/products/stories/'+slug;
  const ids=['rakuten-rakutensokuhaimart-10028242','rakuten-rakutensokuhaimart-10019956'];
  const stores=['https://item.rakuten.co.jp/rakutensokuhaimart/4901305126135/','https://item.rakuten.co.jp/rakutensokuhaimart/4901305126142/'];
  const server=pub?null:spawn('python3',['-m','http.server','8783','--bind','127.0.0.1'],{cwd:'dist',stdio:'ignore'});
  let browser;
  const assert=(x,msg)=>{if(!x)throw Error(msg);};
  try{
    if(server){for(let i=0;i<40;i++){try{if((await fetch(base+'/products/')).ok)break;}catch{}await new Promise(r=>setTimeout(r,150));}}
    const m=JSON.parse(fs.readFileSync('growth/twinings-50bags-photo-launch-20261231.json','utf8'));
    const rights=JSON.parse(fs.readFileSync(m.rights_evidence,'utf8'));
    assert(rights.image_source==='rakuten_affiliate_item_link_builder'&&rights.image_url===m.image_url&&rights.affiliate_url===m.affiliate_url&&rights.merchant_url===m.merchant_url&&rights.changes==='none; no crop, overlay, alteration; unchanged image','Exact photo authorization mismatch');
    const feed=pub?await (await fetch(origin+'/portal-assets/rakuten-feed.json?qa=1')).json():JSON.parse(fs.readFileSync('dist/portal-assets/rakuten-feed.json','utf8'));
    const valid=ids.map(id=>feed.items.find(x=>x.id===id&&x.approved===true&&x.affiliate===true&&Date.parse(x.expires_at)>Date.now())).filter(Boolean);
    assert(valid.length===2&&valid[0].price_yen===1546&&valid[1].price_yen===1621&&Date.now()-Date.parse(feed.updated_at)>=0&&Date.now()-Date.parse(feed.updated_at)<23*3600*1000,'Fresh exact price/offer mismatch');
    for(const item of valid){assert(new URL(item.url).searchParams.get('pc')===stores[ids.indexOf(item.id)],'Offer destination mismatch '+item.id);assert(item.image?.startsWith('https://'),'Missing approved photo');}
    browser=await chromium.launch();
    async function checkHome(page,expected,width){
      const response=await page.goto(base+'/products/?qa=1');await page.waitForLoadState('networkidle');
      const h=await page.evaluate(()=>({canonical:document.querySelector('link[rel=canonical]')?.href,overflow:document.documentElement.scrollWidth>innerWidth,qa:window.MONOYORI_QA===true,picks:[...document.querySelectorAll('.shopper-picks [data-buy]')].map(a=>({id:a.dataset.buy,url:a.href,unit:a.closest('.product-card').querySelector('.unit-price')?.innerText||''})),articleEntry:!!document.querySelector('a[href$="twinings-earl-grey-best-five-50-bags.html"]')}));
      assert(response.status()===200&&h.canonical===origin+'/products/'&&h.qa&&!h.overflow&&h.articleEntry,'Home status/layout/entry '+width);
      const tea=h.picks.filter(x=>ids.includes(x.id));
      assert(tea.length===expected.length&&expected.every((x,i)=>tea[i]?.id===x.id&&tea[i]?.url===x.url&&tea[i]?.unit.includes((x.price_yen/50).toFixed(2))&&tea[i]?.unit.includes('送料等別')),'Home exact tea cards/unit '+width);
      assert(h.picks.every((x,i)=>i===h.picks.findIndex(y=>y.id===x.id)),'Duplicate home purchase pick');
      for(const x of tea){const img=page.locator('.shopper-picks .product-card').filter({has:page.locator('[data-buy="'+x.id+'"]')}).locator('img');await img.scrollIntoViewIfNeeded();await img.evaluate(el=>el.decode());assert(await img.evaluate(el=>el.complete&&el.naturalWidth>0),'Home photo load '+x.id);}
      return {http_status:200,canonical:h.canonical,overflow:false,tea_ids:tea.map(x=>x.id),tea_photos:tea.length,unit_yen:tea.map(x=>x.unit),all_pick_ids:h.picks.map(x=>x.id),article_entry:true};
    }
    const results=[];
    for(const width of (pub?[320,390,1440]:[320,360,375,390,414,600,768,1024,1280,1440])){
      const context=await browser.newContext({viewport:{width,height:1000}});
      await context.route('https://www.googletagmanager.com/**',r=>r.abort());
      await context.route('https://www.google-analytics.com/**',r=>r.abort());
      await context.route('https://hb.afl.rakuten.co.jp/**',r=>r.abort());
      const page=await context.newPage();const response=await page.goto(base+article+ext+'?qa=1');
      await page.waitForLoadState('networkidle');
      const v=await page.evaluate(()=>({text:document.querySelector('.product-story')?.innerText||'',canonical:document.querySelector('link[rel=canonical]')?.href,overflow:document.documentElement.scrollWidth>innerWidth,qa:window.MONOYORI_QA===true,ids:[...document.querySelectorAll('#catalog-grid [data-buy]')].map(a=>({id:a.dataset.buy,url:a.href,name:a.closest('.product-card').querySelector('h2').innerText})),rows:[...document.querySelectorAll('.tea-comparison tbody tr')].map(x=>x.innerText),sourceCount:document.querySelectorAll('.product-story a[href*="kataoka.com"],.product-story a[href*="fast-delivery-mart.rakuten.co.jp"],.product-story a[href*="review.rakuten.co.jp/item/1/421663_10028242"]').length,tool:!!document.querySelector('a[href*="preset=twinings-50"]'),related:!!document.querySelector('a[href="sparkling-water-case-cost.html"]')&&!!document.querySelector('a[href="ucc-shokunin-drip-216-cup-cost.html"]')}));
      assert(response.status()===200&&v.canonical===origin+article&&v.qa&&!v.overflow,'Article HTTP/canonical/layout/QA '+width);
      assert(v.ids.length===valid.length&&valid.every(x=>v.ids.some(y=>y.id===x.id&&y.url===x.url)),'Exact live cards '+width);
      for(const x of v.ids){const img=page.locator('#catalog-grid .product-card').filter({has:page.locator('[data-buy="'+x.id+'"]')}).locator('img');await img.scrollIntoViewIfNeeded();await img.evaluate(el=>el.decode());assert(await img.evaluate(el=>el.complete&&el.naturalWidth>0),'Photo load '+x.id);}
      assert(v.rows.length===2&&v.rows[0].includes('1,546円')&&v.rows[0].includes('30.92円')&&v.rows[1].includes('1,621円')&&v.rows[1].includes('32.42円')&&v.text.includes('75円')&&v.text.includes('76円')&&v.text.includes('2026年6月22日')&&v.text.includes('2025年10月3日')&&v.text.includes('オレンジ')&&v.text.includes('10袋ずつ')&&v.sourceCount===4&&v.tool&&v.related,'Comparison article content '+width);
      if([320,390,1440].includes(width))await page.screenshot({path:'/tmp/twinings-'+(pub?'public':'pre')+'-'+width+'.png',fullPage:true});
      const toolLink=await page.locator('a[href*="preset=twinings-50"]').evaluate(a=>a.href);
      const tr=await page.goto(toolLink);
      assert(tr.status()===200&&await page.evaluate(()=>window.MONOYORI_QA===true),'Tool link and QA '+width);
      assert(await page.locator('#a-count').inputValue()==='50'&&await page.locator('#b-count').inputValue()==='50','Tea quantity preset');
      assert((await page.locator('#result-a').innerText()).includes('30.92')&&(await page.locator('#result-b').innerText()).includes('32.42'),'Tool comparison '+width);
      await page.locator('#a-ship').fill('75');assert((await page.locator('#unit-verdict').innerText()).includes('同じ'),'75 boundary');
      await page.locator('#a-ship').fill('76');assert((await page.locator('#unit-verdict').innerText()).includes('候補B'),'76 boundary');await page.locator('#a-count').fill('0');assert((await page.locator('#result-a').innerText()).includes('入力を確認'),'Invalid count');
      await page.getByRole('button',{name:'計算例に戻す'}).click();await page.waitForFunction(()=>document.getElementById('result-b').innerText.includes('32.42')&&document.getElementById('a-ship').value==='0'&&document.getElementById('a-count').value==='50');
      assert(await page.locator('a[href="../stories/'+slug+'"]').count()===1,'Tool back link');
      const home=await checkHome(page,valid,width);
      if([320,390,1440].includes(width))await page.screenshot({path:'/tmp/twinings-home-'+(pub?'public':'pre')+'-'+width+'.png',fullPage:false});
      results.push({width,status:200,canonical:v.canonical,exact_live_cards:v.ids.length,photos_loaded:v.ids.length,rows:v.rows.length,sources:v.sourceCount,related:true,tool:true,unit_yen:[30.92,32.42],boundary:[75,76],reset:true,overflow:false,qa:true,home});
      await context.close();
    }
    // Public index/category/top must link to the new article; verify sitemap, not indexation.
    const ctx=await browser.newContext({viewport:{width:390,height:1000}});await ctx.route('https://www.googletagmanager.com/**',r=>r.abort());await ctx.route('https://www.google-analytics.com/**',r=>r.abort());
    const p=await ctx.newPage(),links=[];
    for(const path of ['/products/','/products/stories/','/products/tea'+ext]){
      const response=await p.goto(base+path+'?qa=1');
      assert(response.status()===200&&await p.locator('a[href$="'+slug+'.html"]').count()>0,'Entry link '+path);
      links.push(path);
    }
    if(pub){const sitemap=await fetch(origin+'/sitemap.xml?qa=1');assert(sitemap.status===200&&(await sitemap.text()).includes(origin+article+'</loc>'),'Sitemap route missing');}
    const merchant=await p.goto(m.affiliate_url,{waitUntil:'domcontentloaded',timeout:45000});
    const target=new URL(m.merchant_url);
    const matches=u=>(u.origin===target.origin&&u.pathname===target.pathname)||(u.origin==='https://fast-delivery-mart.rakuten.co.jp'&&u.pathname==='/item/4901305126142/');
    await p.waitForURL(matches,{waitUntil:'domcontentloaded',timeout:45000});
    const final=new URL(p.url());
    assert(merchant.status()===200&&matches(final),'Merchant destination/HTTP mismatch');
    const merchantText=(await p.locator('body').innerText()).normalize('NFKC');
    assert(/ベストファイブ/.test(merchantText)&&/50\s*(?:袋|バッグ|P)/i.test(merchantText)&&/トワイニング/.test(merchantText),'Exact merchant product/quantity mismatch');
    const photo=await p.goto(m.image_url);
    assert(photo.status()===200&&photo.headers()['content-type']?.startsWith('image/'),'Authorized photo not available');
    const img=p.locator('img').first();await img.evaluate(i=>i.decode());
    const dims=await img.evaluate(i=>({width:i.naturalWidth,height:i.naturalHeight}));
    assert(dims.width>0&&dims.height>0,'Photo decode failed');
    await ctx.close();
    const proof={url:m.article_url,status:200,passed:true,comparison_verified:true,current_offer_verified:true,variant_verified:true,photo_verified:true,checked_at:Date.now()/1000,current_feed_price_yen:valid[1].price_yen,live_feed_updated_at:feed.updated_at,live_feed_items:feed.items.length,merchant_destination:m.merchant_url,merchant_final_path:final.origin+final.pathname,merchant_status:merchant.status(),photo_status:photo.status(),photo_type:photo.headers()['content-type'],photo_dimensions:dims,affiliate_redirect_checked:true,mode:'public',article:origin+article,expected_current_ids:valid.map(x=>x.id),results,links,qa_affiliate_navigation_performed:true,qa_not_traffic:true,analytics_received_claimed:false};
    fs.writeFileSync('/tmp/story-proof.json',JSON.stringify(proof,null,2));console.log('MONOYORI_TWININGS_SEND_QA '+JSON.stringify(proof));
  }finally{if(browser)await browser.close();if(server)server.kill();}
})().catch(e=>{console.error(e.message);process.exit(1)});
