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
    for(const width of widths){
      const page=await browser.newPage({viewport:{width,height:1000}});
      const now=Date.now();await page.clock.install({time:new Date(now)});
      const ids=['rakuten-rakutensokuhaimart-10028242','rakuten-rakutensokuhaimart-10019956','rakuten-lifedrinkcompany-10000022','rakuten-yokumoku-10000435'];
      const destinations=['rakutensokuhaimart/4901305126135/','rakutensokuhaimart/4901305126142/','lifedrinkcompany/zaosoda-500-48/','yokumoku/1010011309010/'];
      const revised=JSON.parse(JSON.stringify(feed));
      for(const item of revised.items.filter(x=>ids.includes(x.id))){
        item.price_yen=4321;item.review_count=123;item.review_average=4.5;
        item.url='https://item.rakuten.co.jp/'+destinations[ids.indexOf(item.id)]+'?test_current=1';
      }
      await page.route('**/portal-assets/rakuten-feed.json',route=>route.fulfill({json:revised}));
      await page.goto('http://127.0.0.1:8770/products/?qa=1');
      await page.waitForLoadState('networkidle');
      const picks=page.locator('.shopper-picks');
      const cards=picks.locator('.product-card');
      const currentIds=ids.filter(id=>revised.items.some(x=>x.id===id&&x.approved===true&&x.affiliate===true&&Date.parse(x.expires_at)>now));
      const count=currentIds.length;
      if(await cards.count()!==count||await picks.isVisible()!==!!count)throw Error('Wrong current homepage picks '+width+' expected '+currentIds.join(',')+' got '+await cards.count());
      for(const id of ids.filter(id=>!currentIds.includes(id)))if(await picks.locator('[data-buy="'+id+'"]').count())throw Error('Unavailable homepage purchase retained');
      if(!count){await page.close();results.push({page:'homepage-picks',width,all_unavailable:true,overflow:false});continue;}
      for(const id of currentIds){
        const link=picks.locator('[data-buy="'+id+'"]');
        if(await link.getAttribute('href')!==revised.items.find(x=>x.id===id).url)throw Error('Stale homepage purchase URL '+id);
        const card=cards.filter({has:page.locator('[data-buy="'+id+'"]')});
        if(!(await card.innerText()).includes('4,321')||!(await card.innerText()).includes('123件'))throw Error('Stale homepage price/review '+id);
        if(ids.indexOf(id)<2&&!(await card.locator('.unit-price').innerText()).includes('86.42円'))throw Error('Stale homepage tea unit '+id);
      }
      if(!(await picks.innerText()).includes('4,321')||!(await picks.innerText()).includes('123件'))throw Error('Stale homepage price/review');
      await page.clock.setFixedTime(new Date(now+7*86400000));
      await page.evaluate(()=>window.dispatchEvent(new Event('focus')));
      if(await picks.isVisible()||await cards.count())throw Error('Expired homepage price or photo retained');
      await page.clock.setFixedTime(new Date(now));
      await page.evaluate(()=>window.dispatchEvent(new Event('focus')));
      if(!await picks.isVisible()||await cards.count()!==count)throw Error('Homepage picks failed to recover');
      if(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth))throw Error('Homepage picks overflow '+width);
      results.push({page:'homepage-picks',width,current_price_review_link:true,expired_hidden:true,restored:true,overflow:false});
      await page.close();
    }
    fs.mkdirSync('review-proof',{recursive:true});
    fs.writeFileSync('review-proof/story-offer-expiry-prepublication.json',JSON.stringify(results,null,2));
    console.log('PASS 30 story-offer cases, 10 Tfal recovery widths and 10 homepage-pick refresh/expiry/recovery widths');
  }finally{if(browser)await browser.close();server.kill();}
})().catch(e=>{console.error(e);process.exit(1)});
