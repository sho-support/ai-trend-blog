'use strict';
const {chromium}=require('playwright');
const {spawn}=require('child_process');
const fs=require('fs');
(async()=>{
  const server=spawn('python3',['-m','http.server','8770','--bind','127.0.0.1'],{cwd:'dist',stdio:'ignore'});
  let browser;
  try{
    for(let i=0;i<30;i++){try{if((await fetch('http://127.0.0.1:8770/products/')).ok)break;}catch{}await new Promise(r=>setTimeout(r,100));}
    browser=await chromium.launch();
    const results=[], widths=[320,360,375,390,414,600,768,1024,1280,1440];
    const guides=['tiger-wakuko-pcm-n080-morning-cups','hitotoe-cute-selection-for-12-people','sparkling-water-case-cost'];
    const feed=JSON.parse(fs.readFileSync('dist/portal-assets/rakuten-feed.json'));
    const copies=JSON.parse(fs.readFileSync('dist/portal-assets/product-copy.json'));
    for(const slug of guides)for(const width of widths){
      const page=await browser.newPage({viewport:{width,height:1000}});
      const now=Date.now();await page.clock.install({time:new Date(now)});
      await page.goto('http://127.0.0.1:8770/products/stories/'+slug+'.html?qa=1');
      await page.waitForLoadState('networkidle');
      const lead=page.locator('.story-purchase'),cover=page.locator('.story-cover');
      if(!await lead.isVisible()||!await cover.isVisible())throw Error('Fresh offer hidden '+slug);
      const id=await lead.locator('[data-buy]').getAttribute('data-buy');
      const item=feed.items.find(x=>x.id===id);
      if(!item)throw Error('Missing exact feed item '+id);
      const price=lead.locator('[data-story-offer-price]');
      const priceMode=await price.getAttribute('data-story-offer-price');
      const expected=priceMode==='selection'?'箱サイズを選んで価格を確認':
        copies[id]?.price_from===true?item.price_yen.toLocaleString('ja-JP')+'円〜':'¥'+item.price_yen.toLocaleString('ja-JP');
      if(await price.innerText()!==expected||await lead.locator('[data-buy]').getAttribute('href')!==item.url)throw Error('Lead offer mismatch '+slug);
      const checkOverflow=async()=>{if(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth))throw Error('Overflow '+slug+' '+width);};
      await checkOverflow();
      await page.clock.setFixedTime(new Date(now+7*86400000));
      await page.evaluate(()=>window.dispatchEvent(new Event('focus')));
      if(await lead.isVisible()||await cover.isVisible()||!await page.locator('#story-offer-unavailable').isVisible()||await page.locator('#catalog-grid .product-card').count())throw Error('Expired offer retained '+slug+' '+width);
      if(!await page.locator('#story-offer-unavailable a').getAttribute('href'))throw Error('Missing recovery link');
      await checkOverflow();
      await page.clock.setFixedTime(new Date(now));
      await page.evaluate(()=>window.dispatchEvent(new Event('focus')));
      if(!await lead.isVisible()||!await cover.isVisible()||await page.locator('#story-offer-unavailable').isVisible())throw Error('Fresh offer did not recover '+slug);
      await checkOverflow();
      results.push({slug,width,fresh_price_and_link:true,expired_hidden:true,notice_and_recovery_link:true,restored:true,overflow:false});
      await page.close();
    }
    for(const width of widths){
      const page=await browser.newPage({viewport:{width,height:1000}});
      await page.goto('http://127.0.0.1:8770/products/stories/tfal-aprecia-lock-08l-how-to-choose.html?qa=1');
      await page.waitForLoadState('networkidle');
      if(await page.locator('.story-unavailable').count()){
        if(!await page.locator('[data-current-kettle-alternative]').isVisible()||await page.locator('.story-purchase').count())throw Error('Unsafe missing Tfal offer');
      }else if(!await page.locator('.story-purchase').isVisible())throw Error('Missing Tfal current offer');
      if(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth))throw Error('Tfal overflow '+width);
      results.push({slug:'tfal-aprecia-lock-08l-how-to-choose',width,purchase_recovery:true,overflow:false});
      await page.close();
    }
    fs.mkdirSync('review-proof',{recursive:true});
    fs.writeFileSync('review-proof/story-offer-expiry-prepublication.json',JSON.stringify(results,null,2));
    console.log('PASS 30 fresh/expired/restored story-offer cases and 10 Tfal recovery widths');
  }finally{if(browser)await browser.close();server.kill();}
})().catch(e=>{console.error(e);process.exit(1)});
