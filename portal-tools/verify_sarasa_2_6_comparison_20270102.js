'use strict';
const {chromium}=require('playwright'),{spawn}=require('child_process'),fs=require('fs'),crypto=require('crypto');
(async()=>{
  const pub=true,launch=true,origin='https://sho-monoyori-review.zodiac-suu.workers.dev',
    base=pub?origin:'http://127.0.0.1:8784',ext=pub?'':'.html',slug='sarasa-detergent-1490g-2-6-pack-cost',article='/products/stories/'+slug;
  const ids=['rakuten-rakuten24-11342491','rakuten-rakuten24-11342601'],counts=[2,6];
  const stores=['https://item.rakuten.co.jp/rakuten24/612861/','https://item.rakuten.co.jp/rakuten24/612862/'];
  const server=pub?null:spawn('python3',['-m','http.server','8784','--bind','127.0.0.1'],{cwd:'dist',stdio:'ignore'});
  let browser;
  const assert=(x,msg)=>{if(!x)throw Error(msg);};
  const safeContext=async(width)=>{const ctx=await browser.newContext({viewport:{width,height:1000}});for(const u of ['https://www.googletagmanager.com/**','https://www.google-analytics.com/**','https://hb.afl.rakuten.co.jp/**'])await ctx.route(u,r=>r.abort());return ctx;};
  try{
    const m=JSON.parse(fs.readFileSync('growth/sarasa-2-6-comparison-launch-20270102.json','utf8'));
    const candidate=JSON.parse(fs.readFileSync(m.previous_candidate,'utf8'));
    const denied=JSON.parse(fs.readFileSync(m.rights_evidence,'utf8'));
    assert(m.image_source==='monoyori_original_editorial'&&m.image_authorized===true&&candidate.image_sha256===m.image_sha256&&candidate.image_path===m.image_path&&candidate.send_enabled===false&&denied.state==='photo_not_approved_for_sns','Original comparison rights evidence mismatch');
    const localImage=fs.readFileSync(m.image_path),digest=b=>crypto.createHash('sha256').update(b).digest('hex');
    const imageResponse=await fetch(m.image_url,{signal:AbortSignal.timeout(20000)}),imageBytes=Buffer.from(await imageResponse.arrayBuffer());
    assert(imageResponse.status===200&&imageBytes.equals(localImage)&&digest(imageBytes)===m.image_sha256&&imageBytes.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10]))&&imageBytes.readUInt32BE(16)===1200&&imageBytes.readUInt32BE(20)===675,'Published original PNG exact bytes/dimensions mismatch');
    if(server){for(let i=0;i<40;i++){try{if((await fetch(base+'/products/')).ok)break;}catch{}await new Promise(r=>setTimeout(r,150));}}
    const feed=pub?await (await fetch(origin+'/portal-assets/rakuten-feed.json?qa=1')).json():JSON.parse(fs.readFileSync('dist/portal-assets/rakuten-feed.json','utf8'));
    const valid=ids.map(id=>feed.items.find(x=>x.id===id&&x.approved===true&&x.affiliate===true&&Date.parse(x.expires_at)>Date.now())).filter(Boolean);
    assert(valid.length===2&&valid.every((x,i)=>x.price_yen===m.current_feed_prices_yen[i])&&Date.now()-Date.parse(feed.updated_at)>=0&&Date.now()-Date.parse(feed.updated_at)<23*3600*1000,'Launch requires both exact valid fresh offers at reviewed price');
    for(const item of valid){
      const n=ids.indexOf(item.id);
      assert(new URL(item.url).searchParams.get('pc')===stores[n],'Offer destination mismatch '+item.id);
      assert(item.image?.startsWith('https://')&&new RegExp('1490g\\s*[×x]\\s*'+counts[n]+'\\s*セット').test(item.title),'Missing exact titled offer or approved photo '+item.id);
    }
    let merchant=[];
    if(launch){
      // Direct item URLs only: do not generate affiliate click metrics.
      for(const url of stores){
        let result;
        for(let retry=0;retry<2;retry++){
          try{const resp=await fetch(url,{redirect:'follow',headers:{'User-Agent':'MonoyoriLaunch/1.0'},signal:AbortSignal.timeout(16000)});
            const bytes=await resp.arrayBuffer(),final=new URL(resp.url),expected=new URL(url);
            const bodies=['utf-8','shift_jis','euc-jp'].map(enc=>new TextDecoder(enc).decode(bytes));
            const rawTitle=bodies.some(body=>body.includes('さらさ')&&body.includes('1490'));
            result={url,status:resp.status,final_path:final.pathname,exact:final.hostname===expected.hostname&&final.pathname===expected.pathname,raw_product_title_visible:rawTitle,check_date:'2027-01-02'};
            if(result.status===200&&result.exact&&result.raw_product_title_visible)break;
          }catch{result={url,status:null,exact:false,product_title_visible:false};}
          if(retry===0)await new Promise(r=>setTimeout(r,700));
        }
        assert(result.status===200&&result.exact&&result.raw_product_title_visible,'Direct merchant verification failed: '+JSON.stringify(result));merchant.push(result);
      }
    }
    browser=await chromium.launch();fs.mkdirSync('/tmp/sarasa-send-proof',{recursive:true});
    const imgCtx=await browser.newContext();const imgPage=await imgCtx.newPage();await imgPage.setContent('<img id="comparison" src="data:image/png;base64,'+imageBytes.toString('base64')+'">');await imgPage.locator('#comparison').evaluate(x=>x.decode());assert(await imgPage.locator('#comparison').evaluate(x=>x.complete&&x.naturalWidth===1200&&x.naturalHeight===675),'Original image decode failed');await imgCtx.close();
    const results=[];
    for(const width of (pub?[320,390,1440]:[320,360,375,390,414,600,768,1024,1280,1440])){
      const ctx=await safeContext(width),page=await ctx.newPage();
      const response=await page.goto(base+article+ext+'?qa=1');await page.waitForLoadState('networkidle');
      const v=await page.evaluate(()=>({text:document.querySelector('.product-story')?.innerText||'',canonical:document.querySelector('link[rel=canonical]')?.href,overflow:document.documentElement.scrollWidth>innerWidth,qa:window.MONOYORI_QA===true,ids:[...document.querySelectorAll('#catalog-grid [data-buy]')].map(a=>({id:a.dataset.buy,url:a.href,name:a.closest('.product-card').querySelector('h2').innerText,unit:a.closest('.product-card').querySelector('.unit-price')?.innerText||'',review:a.closest('.product-card').querySelector('.review-summary')?.innerText||''})),rows:[...document.querySelectorAll('.sarasa-comparison tbody tr')].map(x=>x.innerText),sources:document.querySelectorAll('.product-story a[href*="sarasajp.com"],.product-story a[href*="item.rakuten.co.jp/rakuten24/"],.product-story a[href*="review.rakuten.co.jp/item/1/261122_1134"]').length,tool:!!document.querySelector('a[href*="preset=sarasa-2-6"]'),related:!!document.querySelector('a[href="taiyo-toilet-paper-100m-120m.html"]')&&!!document.querySelector('a[href="sparkling-water-case-cost.html"]')}));
      assert(response.status()===200&&v.canonical===origin+article&&v.qa&&!v.overflow,'Article HTTP/canonical/layout/QA '+width);
      assert(v.ids.length===valid.length&&valid.every(x=>v.ids.some(y=>y.id===x.id&&y.url===x.url&&y.name.includes(counts[ids.indexOf(x.id)]+'袋')&&y.unit.includes((x.price_yen/counts[ids.indexOf(x.id)]).toFixed(2))&&(!(Number.isInteger(x.review_count)&&x.review_count>0&&x.review_average>0)||y.review.includes(x.review_count.toLocaleString('ja-JP'))))),'Exact live cards/rating/unit '+width);
      for(const x of v.ids){
        const img=page.locator('#catalog-grid .product-card').filter({has:page.locator('[data-buy="'+x.id+'"]')}).locator('img');
        await img.scrollIntoViewIfNeeded();await img.evaluate(el=>el.decode());assert(await img.evaluate(el=>el.complete&&el.naturalWidth>0),'Photo load '+x.id);
      }
      assert(v.rows.length===2&&v.rows[0].includes('2.98kg')&&v.rows[0].includes('3,980円')&&v.rows[0].includes('1,335.57円')&&v.rows[1].includes('8.94kg')&&v.rows[1].includes('10,340円')&&v.rows[1].includes('1,156.60円')&&v.text.includes('1,600円')&&v.text.includes('1,601円')&&v.text.includes('買いだめ')&&v.text.includes('2026年11月5日')&&v.text.includes('10月8日')&&v.text.includes('実使用レビューではありません')&&v.sources===6&&v.tool&&v.related,'Article comparison/source content '+width);
      if([320,390,1440].includes(width))await page.screenshot({path:'/tmp/sarasa-send-proof/sarasa-'+(pub?'public':'pre')+'-'+width+'.png',fullPage:true});
      const link=await page.locator('a[href*="preset=sarasa-2-6"]').evaluate(a=>a.href),tr=await page.goto(link);
      assert(tr.status()===200&&await page.evaluate(()=>window.MONOYORI_QA===true&&document.documentElement.scrollWidth<=innerWidth),'Tool HTTP/layout '+width);
      assert(await page.locator('#a-count').inputValue()==='2'&&await page.locator('#b-count').inputValue()==='6','Sarasa quantity preset');
      assert((await page.locator('#result-a').innerText()).includes('1,990.00')&&(await page.locator('#result-b').innerText()).includes('1,723.33'),'Tool unit '+width);
      await page.locator('#b-ship').fill('1600');assert((await page.locator('#unit-verdict').innerText()).includes('同じ'),'1600 boundary');
      await page.locator('#b-ship').fill('1601');assert((await page.locator('#unit-verdict').innerText()).includes('候補A'),'1601 boundary');
      await page.locator('#a-count').fill('0');assert((await page.locator('#result-a').innerText()).includes('入力を確認'),'Invalid count');
      await page.getByRole('button',{name:'計算例に戻す'}).click();await page.waitForFunction(()=>document.getElementById('result-b').innerText.includes('1,723.33')&&document.getElementById('b-ship').value==='0'&&document.getElementById('a-count').value==='2');
      assert(await page.locator('a[href="../stories/'+slug+'"]').count()===1,'Tool back link');
      if([320,390,1440].includes(width))await page.screenshot({path:'/tmp/sarasa-send-proof/sarasa-tool-'+(pub?'public':'pre')+'-'+width+'.png',fullPage:true});
      results.push({width,status:200,canonical:v.canonical,exact_live_cards:v.ids.length,photos_loaded:v.ids.length,rows:v.rows.length,sources:v.sources,related:true,tool:true,unit_yen:[1990,1723.33],boundary:[1600,1601],reset:true,overflow:false,qa:true});await ctx.close();
    }
    const ctx=await safeContext(390),page=await ctx.newPage(),links=[];
    for(const path of ['/products/','/products/stories/','/products/nichiyohin-matome'+ext,...valid.map(x=>'/products/items/'+x.id+ext)]){
      const response=await page.goto(base+path+'?qa=1');assert(response.status()===200&&await page.locator('a[href$="'+slug+'.html"]').count()>0,'Entry link '+path);links.push(path);
    }
    if(pub){const sitemap=await fetch(origin+'/sitemap.xml?qa=1');assert(sitemap.status===200&&(await sitemap.text()).includes(origin+article+'</loc>'),'Sitemap route missing');}
    await ctx.close();
    let expiry=null;
    if(!pub&&valid.length===2){
      const ctx=await safeContext(390);let mode=1;
      await ctx.route('**/portal-assets/rakuten-feed.json',r=>r.fulfill({status:200,contentType:'application/json',body:JSON.stringify({...feed,items:feed.items.map(x=>ids.slice(0,mode).includes(x.id)?{...x,expires_at:'2000-01-01T00:00:00Z'}:x)})}));
      const p=await ctx.newPage();
      for(mode of [1,2,0]){await p.goto(base+article+ext+'?qa=1');await p.waitForLoadState('networkidle');assert(await p.locator('#catalog-grid [data-buy]').count()===2-mode,'Expiry card count '+mode);assert(await p.locator('.sarasa-comparison tbody tr').count()===2,'Historical comparison missing');}
      expiry={one_expired_hidden:true,both_expired_hidden:true,recovery:true};await ctx.close();
    }
    const proof={mode:pub?'public':'pre',article:origin+article,expected_current_ids:valid.map(x=>x.id),merchant,results,links,expiry,real_affiliate_click_performed:false,analytics_received_claimed:false};
    Object.assign(proof,{url:origin+article,status:200,passed:true,checked_at:Date.now()/1000,price_yen:valid.map(x=>x.price_yen),feed_updated_at:feed.updated_at,image_sha256:digest(imageBytes),image_dimensions:[1200,675],original_image_decoded:true,merchant_verified:true});fs.writeFileSync('/tmp/story-proof.json',JSON.stringify(proof,null,2));console.log('MONOYORI_SARASA_SEND_QA '+JSON.stringify(proof));
  }finally{if(browser)await browser.close();if(server)server.kill();}
})().catch(e=>{console.error(e.message);process.exit(1)});
