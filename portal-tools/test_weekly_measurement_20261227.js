'use strict';
const {chromium}=require('playwright'),{spawn}=require('child_process'),fs=require('fs');
(async()=>{
  const publicRun=process.argv.includes('--public'),origin='https://sho-monoyori-review.zodiac-suu.workers.dev',
    base=publicRun?origin:'http://127.0.0.1:8781',ext=publicRun?'':'.html';
  const server=publicRun?null:spawn('python3',['-m','http.server','8781','--bind','127.0.0.1'],{cwd:'dist',stdio:'ignore'});
  let browser;const results=[];
  const assert=(x,msg)=>{if(!x)throw Error(msg);};
  try{
    if(server){for(let i=0;i<40;i++){try{if((await fetch(base+'/products/')).ok)break;}catch{}await new Promise(r=>setTimeout(r,150));}}
    browser=await chromium.launch();fs.mkdirSync('review-proof',{recursive:true});
    for(const width of [320,390,1440]){
      const context=await browser.newContext({viewport:{width,height:1000}});
      // Neither test navigation nor the simulated click may send real telemetry or affiliate traffic.
      await context.route('https://www.googletagmanager.com/**',r=>r.abort());
      await context.route('https://www.google-analytics.com/**',r=>r.abort());
      await context.route('https://hb.afl.rakuten.co.jp/**',r=>r.abort());
      const page=await context.newPage();
      let response=await page.goto(base+'/products/stories/ucc-shokunin-drip-216-cup-cost'+ext+'?qa=1');
      assert(response.status()===200,'Article HTTP at '+width);
      assert(await page.evaluate(()=>window.MONOYORI_QA===true),'QA flag not set');
      const contextual=page.locator('a[href*="preset=ucc-36-216"]');
      assert(await contextual.count()===1,'Missing contextual link');
      response=await page.goto(await contextual.evaluate(a=>a.href));
      assert(response.status()===200,'Preset HTTP at '+width);
      const state=await page.evaluate(()=>({qa:window.MONOYORI_QA===true,query:location.search,canonical:document.querySelector('link[rel=canonical]')?.href,queued:(window.dataLayer||[]).length,overflow:document.documentElement.scrollWidth>innerWidth,note:document.getElementById('unit-preset-note').innerText,visible:!document.getElementById('unit-preset-note').hidden,back:document.querySelector('#unit-preset-note a')?.href}));
      assert(state.qa&&state.queued===0&&!new URLSearchParams(state.query).has('qa')&&new URLSearchParams(state.query).get('preset')==='ucc-36-216','QA not retained through untagged internal navigation');
      assert(!state.overflow&&state.visible&&state.note.includes('2026年12月25日')&&state.note.includes('現在価格ではありません')&&state.back.includes('ucc-shokunin-drip-216-cup-cost'),'Preset note, return path or layout');
      if(publicRun)assert(state.canonical===origin+'/products/tools/unit-price','Wrong canonical '+state.canonical);
      const values=await page.evaluate(()=>[...document.querySelectorAll('#unit-form input')].map(x=>Number(x.value)));
      assert(JSON.stringify(values)===JSON.stringify([1547,0,0,36,7980,0,0,216]),'Wrong preset values '+values);
      assert((await page.locator('#result-a').innerText()).includes('42.97')&&(await page.locator('#result-b').innerText()).includes('36.94'),'Wrong coffee unit costs');
      await page.locator('#b-ship').fill('1302');assert((await page.locator('#unit-verdict').innerText()).includes('同じです'),'Break-even error');
      await page.locator('#b-ship').fill('1303');assert((await page.locator('#unit-verdict').innerText()).includes('候補A'),'Price difference reversal error');
      await page.getByRole('button',{name:'計算例に戻す'}).click();
      await page.waitForFunction(()=>document.getElementById('b-ship').value==='0'&&document.getElementById('result-b').innerText.includes('36.94'));
      await page.screenshot({path:'review-proof/weekly-unit-'+(publicRun?'public':'pre')+'-'+width+'.png',fullPage:true});
      const returnUrl=new URL(await page.locator('#unit-preset-note a').evaluate(a=>a.href));
      assert(returnUrl.pathname==='/products/stories/ucc-shokunin-drip-216-cup-cost'&&returnUrl.hash==='#main','Incorrect return route');
      // The local Python server has no clean-URL Worker routing. Resolve the identical HTML file only for local checks.
      if(!publicRun)returnUrl.pathname+='.html';
      response=await page.goto(returnUrl.href);
      assert(response&&response.status()===200,'Return route HTTP '+(response?.status()));
      assert(await page.evaluate(()=>window.MONOYORI_QA===true&&(window.dataLayer||[]).length===0),'Return route QA not retained');
      results.push({width,http_status:200,qa_tab_persists:true,canonical:state.canonical,overflow:false,preset_values:values,unit_cost_yen:[42.97,36.94],shipping_break_even_yen:1302,reversal:true,reset:true,article_return:true});
      await context.close();
    }
    // Test the explicit total-length comparison mode on ten prepublication widths and three public widths.
    const lengthResults=[];
    for(const width of (publicRun?[320,390,1440]:[320,360,375,390,414,600,768,1024,1280,1440])){
      const context=await browser.newContext({viewport:{width,height:1000}});
      await context.route('https://www.googletagmanager.com/**',r=>r.abort());
      await context.route('https://www.google-analytics.com/**',r=>r.abort());
      const page=await context.newPage();
      const unitUrl=base+'/products/tools/unit-price'+ext;
      let response=await page.goto(unitUrl+'?qa=1');
      assert(response.status()===200,'Length starting calculator HTTP');
      const modeLink=page.locator('#unit-mode-link');
      assert((await modeLink.getAttribute('href'))==='?basis=100m','Length entry point missing');
      response=await page.goto(await modeLink.evaluate(a=>a.href));
      assert(response.status()===200,'Length mode HTTP');
      const state=await page.evaluate(()=>({qa:window.MONOYORI_QA===true,queued:(window.dataLayer||[]).length,canonical:document.querySelector('link[rel=canonical]')?.href,overflow:document.documentElement.scrollWidth>innerWidth,heading:document.getElementById('unit-heading').innerText,note:document.getElementById('unit-length-note').innerText,visible:!document.getElementById('unit-length-note').hidden,labels:['a','b'].map(p=>document.getElementById(p+'-count-label').innerText)}));
      assert(state.qa&&state.queued===0&&!state.overflow&&state.visible&&state.heading.includes('100m')&&state.note.includes('2,400m')&&state.note.includes('特定商品の販売価格ではありません')&&state.labels.every(x=>x==='総延長（m）'),'Length labels, QA or overflow '+width);
      if(publicRun)assert(state.canonical===origin+'/products/tools/unit-price','Length canonical');
      const a=page.locator('#result-a'),b=page.locator('#result-b'),verdict=page.locator('#unit-verdict');
      assert((await a.innerText()).includes('100mあたり 125.00円')&&(await b.innerText()).includes('100mあたり 121.53円')&&(await b.innerText()).includes('2,880m'),'General length example');
      await page.locator('#b-ship').fill('100');assert((await verdict.innerText()).includes('同じです'),'Length tie');
      await page.locator('#b-ship').fill('101');assert((await verdict.innerText()).includes('候補A'),'Length reversal');
      await page.locator('#a-price').fill('3288');await page.locator('#b-price').fill('3738');await page.locator('#b-ship').fill('0');
      assert((await a.innerText()).includes('100mあたり 137.00円')&&(await b.innerText()).includes('100mあたり 129.79円')&&(await verdict.innerText()).includes('7.21円'),'Observed-date inputs');
      await page.locator('#b-ship').fill('207');assert((await verdict.innerText()).includes('候補B'),'Length near boundary cheaper');
      await page.locator('#b-ship').fill('208');assert((await verdict.innerText()).includes('候補A'),'Length near boundary reversal');
      await page.locator('#b-count').fill('0');assert((await b.innerText()).includes('入力を確認')&&(await verdict.innerText()).includes('両方の入力'),'Length zero invalid');
      await page.locator('#b-count').fill('2880');await page.locator('#b-discount').fill('10000000');assert((await b.innerText()).includes('入力を確認'),'Length invalid discount');
      await page.getByRole('button',{name:'計算例に戻す'}).click();await page.waitForFunction(()=>document.getElementById('b-ship').value==='0'&&document.getElementById('result-b').innerText.includes('121.53'));
      assert((await page.locator('#b-discount').evaluate(i=>i.value))==='0','Length reset discount');
      if([320,390,1440].includes(width))await page.screenshot({path:'review-proof/weekly-length-'+(publicRun?'public':'pre')+'-'+width+'.png',fullPage:true});
      response=await page.goto(await modeLink.evaluate(a=>a.href));
      assert(response.status()===200&&await page.evaluate(()=>window.MONOYORI_QA===true&&document.getElementById('unit-length-note').hidden&&document.getElementById('a-count-label').innerText==='本数・個数'&&document.getElementById('result-b').innerText.includes('55.00')),'Return to generic calculator failed');
      lengthResults.push({width,http_status:200,canonical:state.canonical,overflow:false,qa_tab_persists:true,generic_sample_yen_per_100m:[125,121.53],sample_tie_shipping:100,sample_reversal:101,dated_inputs_yen_per_100m:[137,129.79],dated_shipping_boundary:[207,208],invalid_zero:true,invalid_discount:true,reset:true,generic_return:true});
      await context.close();
    }
    let simulated=null;
    if(!publicRun){
      const local=await browser.newContext();await local.route('https://www.googletagmanager.com/**',r=>r.abort());await local.route('https://hb.afl.rakuten.co.jp/**',r=>r.abort());
      const p=await local.newPage();await p.goto(base+'/products/tools/unit-price.html?preset=unknown');
      assert(await p.evaluate(()=>window.MONOYORI_QA===false&&document.getElementById('unit-preset-note').hidden&&document.getElementById('b-count').value==='48'),'Unknown preset or clean-tab default');
      await p.goto(base+'/products/stories/sparkling-water-case-cost.html?qa=1');await p.waitForLoadState('networkidle');
      simulated=await p.evaluate(()=>{
        const lead=document.querySelector('.story-purchase a[data-buy]'),card=document.querySelector('#catalog-grid a[data-buy]');
        if(!lead||!card)return {tested:false,reason:'Current OZA offer unavailable'};
        const events=[];const gtag=window.gtag;window.gtag=(...a)=>events.push(a);
        document.addEventListener('click',e=>e.preventDefault(),true);
        for(const link of [lead,card])link.dispatchEvent(new MouseEvent('click',{bubbles:true,cancelable:true}));
        window.gtag=gtag;
        return {tested:true,events:events.filter(x=>x[0]==='event'&&x[1]==='portal_outbound_click').map(x=>({placement:x[2].placement,guide_slug:x[2].guide_slug,destination_host:x[2].destination_host,item_id:x[2].item_id,has_full_url:Object.keys(x[2]).some(k=>/url/i.test(k))}))};
      });
      assert(simulated.tested,'No current offer to test click event classification');
      assert(simulated.events.length===2&&simulated.events[0].placement==='story_lead'&&simulated.events[1].placement==='story_card'&&simulated.events.every(x=>x.guide_slug==='sparkling-water-case-cost'&&x.destination_host==='hb.afl.rakuten.co.jp'&&x.item_id==='rakuten-lifedrinkcompany-10000022'&&!x.has_full_url),'Incorrect simulated click attribution '+JSON.stringify(simulated));
      await local.close();
    }
    const proof={mode:publicRun?'public':'pre',widths:results,length_mode:lengthResults,simulated_local_event:simulated,analytics_received_claimed:false,real_merchant_click_performed:false};
    fs.writeFileSync('review-proof/weekly-measurement-'+(publicRun?'public':'pre')+'.json',JSON.stringify(proof,null,2));console.log('MONOYORI_WEEKLY_QA '+JSON.stringify(proof));
  }finally{if(browser)await browser.close();if(server)server.kill();}
})().catch(e=>{console.error(e.message);process.exit(1)});
