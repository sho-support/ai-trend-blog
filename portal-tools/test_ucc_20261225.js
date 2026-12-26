'use strict';
const {chromium}=require('playwright'),{spawn}=require('child_process'),fs=require('fs');
(async()=>{
  const publicRun=process.argv.includes('--public'),origin='https://sho-monoyori-review.zodiac-suu.workers.dev',base=publicRun?origin:'http://127.0.0.1:8778';
  const server=publicRun?null:spawn('python3',['-m','http.server','8778','--bind','127.0.0.1'],{cwd:'dist',stdio:'ignore'});
  const slug='ucc-shokunin-drip-216-cup-cost',id='rakuten-coffeestyleucc-10001451',article='/products/stories/'+slug,ext=publicRun?'':'.html';
  let browser;try{
    if(server){for(let i=0;i<40;i++){try{if((await fetch(base+'/products/')).ok)break;}catch{}await new Promise(r=>setTimeout(r,150));}}
    const feed=JSON.parse(fs.readFileSync('portal-assets/rakuten-feed.json','utf8'));
    const fresh=feed.items.find(x=>x.id===id&&x.approved===true&&x.affiliate===true&&Date.parse(x.expires_at)>Date.now());
    const expectedPrice=[['UCC公式通販 36杯','1,547円','42.97円'],['UCC公式通販 216杯','7,980円','36.94円'],['楽天UCC公式店 216杯（掲載フィード）','6,860円','31.76円']];
    const expectedConsumption=[['1袋','36日分','216日分'],['2袋','18日分','108日分'],['3袋','12日分','72日分'],['4袋','9日分','54日分']];
    browser=await chromium.launch();fs.mkdirSync('review-proof',{recursive:true});const widths=publicRun?[320,390,1440]:[320,360,375,390,414,600,768,1024,1280,1440],results=[];
    for(const width of widths){
      const page=await browser.newPage({viewport:{width,height:1000}});
      const response=await page.goto(base+article+ext+'?qa=1');await page.waitForLoadState('networkidle');
      if(fresh)await page.locator('.story-cover img').evaluate(i=>i.decode());
      const v=await page.evaluate(()=>{
        const rows=sel=>[...document.querySelectorAll(sel+' tbody tr')].map(r=>[...r.children].map(c=>c.innerText));
        const buy=document.querySelector('.story-purchase [data-buy]'),photo=document.querySelector('.story-cover img');
        return {canonical:document.querySelector('link[rel=canonical]')?.href,noindex:!!document.querySelector('meta[name=robots][content*=noindex]'),text:document.querySelector('.product-story')?.innerText||'',price:rows('.ucc-price-comparison'),consumption:rows('.ucc-consumption-plan'),photo:!!(photo&&photo.complete&&photo.naturalWidth>0),photoSrc:photo?.getAttribute('src'),buy:document.querySelectorAll('.story-purchase [data-buy]').length,buyId:buy?.getAttribute('data-buy'),href:buy?.getAttribute('href'),sponsored:buy?.rel.includes('sponsored'),cards:document.querySelectorAll('#catalog-grid .product-card').length,unavailable:!!document.querySelector('.story-unavailable'),alternative:!!document.querySelector('.story-unavailable a[href="../coffee.html"]'),tool:!!document.querySelector('a[href="../tools/unit-price.html"]'),related:['../coffee.html','tiger-wakuko-pcm-n080-morning-cups.html','sparkling-water-case-cost.html'].every(h=>!!document.querySelector('a[href="'+h+'"]')),sources:[...document.querySelectorAll('.product-story section ul li a')].map(a=>a.href),overflow:document.documentElement.scrollWidth>innerWidth};
      });
      const tokens=['2026年12月25日','1,302円','7,560円','発送時に期限の4分の1以上','約140mL','12月23日付','12月11日付','実食・実機使用レビューではありません','到着時点の残り日数'];
      const offerOK=fresh?v.photo&&v.photoSrc===fresh.image&&v.buy===1&&v.buyId===id&&v.href===fresh.url&&new URL(v.href).hostname==='hb.afl.rakuten.co.jp'&&v.sponsored&&v.cards===1&&!v.unavailable:!v.photo&&v.buy===0&&v.cards===0&&v.unavailable&&v.alternative;
      if(response.status()!==200||!offerOK||v.overflow||v.noindex||!v.tool||!v.related||v.sources.length!==5||!tokens.every(t=>v.text.includes(t))||JSON.stringify(v.price)!==JSON.stringify(expectedPrice)||JSON.stringify(v.consumption)!==JSON.stringify(expectedConsumption)||(publicRun&&(v.canonical!==origin+article||/noindex/i.test(response.headers()['x-robots-tag']||''))))throw Error('UCC guide verification failed at '+width+': '+JSON.stringify({status:response.status(),offerOK,photo:v.photo,buy:v.buy,cards:v.cards,overflow:v.overflow,tool:v.tool,related:v.related,sources:v.sources.length,canonical:v.canonical,price:v.price,consumption:v.consumption,missing:tokens.filter(t=>!v.text.includes(t))}));
      results.push({width,status:response.status(),canonical:v.canonical,photo:v.photo,exact_offer:!!fresh&&offerOK,unavailable:v.unavailable,cards:v.cards,price_rows:v.price.length,consumption_rows:v.consumption.length,sources:v.sources.length,tool:v.tool,related:v.related,overflow:v.overflow});
      if([320,390,1440].includes(width))await page.screenshot({path:'review-proof/ucc-'+(publicRun?'public':'pre')+'-'+width+'.png',fullPage:true});
      await page.close();
    }
    const page=await browser.newPage({viewport:{width:390,height:900}});
    let res=await page.goto(base+'/products/stories/?qa=1');
    if(res.status()!==200||await page.locator('a[href="'+slug+'.html"]').count()!==1)throw Error('Missing story index link');
    res=await page.goto(base+'/products/tools/unit-price'+ext+'?qa=1');
    if(res.status()!==200||await page.locator('a[href="../stories/'+slug+'"]').count()!==1)throw Error('Missing calculator link');
    for(const [key,value] of Object.entries({'a-price':'1547','a-ship':'0','a-discount':'0','a-count':'36','b-price':'7980','b-ship':'0','b-discount':'0','b-count':'216'}))await page.locator('#'+key).fill(value);
    if(!(await page.locator('#result-a').innerText()).includes('42.97')||!(await page.locator('#result-b').innerText()).includes('36.94')||!(await page.locator('#unit-verdict').innerText()).includes('候補B'))throw Error('Coffee calculator mismatch');
    await page.getByRole('button',{name:'計算例に戻す'}).click();
    await page.waitForFunction(()=>document.getElementById('result-b').innerText.includes('55.00'));
    if(!(await page.locator('#result-b').innerText()).includes('55.00'))throw Error('Calculator reset mismatch');
    res=await page.goto(base+'/products/coffee'+ext+'?qa=1');if(res.status()!==200)throw Error('Coffee shelf link inaccessible');
    await page.close();
    const proof={mode:publicRun?'public':'pre',article:origin+article,feed_item_live:!!fresh,widths:results,hub_link:true,calculator_link:true,calculator_coffee_values:true,calculator_reset:true,coffee_shelf_http:res.status()};
    fs.writeFileSync('review-proof/ucc-'+(publicRun?'public':'pre')+'.json',JSON.stringify(proof,null,2));console.log('MONOYORI_UCC_QA '+JSON.stringify(proof));
  }finally{if(browser)await browser.close();if(server)server.kill();}
})().catch(e=>{console.error(e.message);process.exit(1)});
