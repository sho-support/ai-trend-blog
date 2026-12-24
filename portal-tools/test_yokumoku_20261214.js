'use strict';
const {chromium}=require('playwright'),{spawn}=require('child_process'),fs=require('fs');
(async()=>{
  const server=spawn('python3',['-m','http.server','8771','--bind','127.0.0.1'],{cwd:'dist',stdio:'ignore'});let browser;
  try{
    for(let i=0;i<30;i++){try{if((await fetch('http://127.0.0.1:8771/products/')).ok)break;}catch{}await new Promise(r=>setTimeout(r,100));}
    browser=await chromium.launch();fs.mkdirSync('review-proof',{recursive:true});const results=[];
    const feed=JSON.parse(fs.readFileSync('dist/portal-assets/rakuten-feed.json'));
    const exact=feed.items.find(x=>x.id==='rakuten-yokumoku-10000435'&&x.approved===true&&x.affiliate===true&&Date.parse(x.expires_at)>Date.now());
    const expected=[
      ['12人／24個','1箱・2,700円','1個','1箱・3,672円','16個'],
      ['13人／26個','2箱・5,400円','24個','1箱・3,672円','14個'],
      ['20人／40個','2箱・5,400円','10個','1箱・3,672円','0個'],
      ['25人／50個','2箱・5,400円','0個','2箱・7,344円','30個']
    ];
    for(const width of [320,360,375,390,414,600,768,1024,1280,1440]){
      const page=await browser.newPage({viewport:{width,height:1000}});
      const response=await page.goto('http://127.0.0.1:8771/products/stories/yokumoku-delices-gift.html?qa=1');await page.waitForLoadState('networkidle');
      const v=await page.evaluate(()=>({
        text:document.querySelector('.product-story').innerText,
        rows:[...document.querySelectorAll('.yokumoku-quantity-examples tbody tr')].map(r=>[...r.children].map(c=>c.innerText)),
        photo:[...document.querySelectorAll('.story-cover img')].some(i=>i.complete&&i.naturalWidth>0),
        buy:document.querySelectorAll('.story-purchase [data-buy]').length,
        href:document.querySelector('.story-purchase [data-buy]')?.getAttribute('href'),
        cards:document.querySelectorAll('#catalog-grid .product-card').length,unavailable:!!document.querySelector('.story-unavailable'),alternative:!!document.querySelector('.story-unavailable a[href="../snacks.html"]'),
        source:!!document.querySelector('a[href="https://yokumoku.co.jp/blogs/news/ec_261102_yearend"]'),
        tool:!!document.querySelector('a[href*="tools/gift-quantity"]'),
        overflow:document.documentElement.scrollWidth>innerWidth
      }));
      const offerOK=exact?v.photo&&v.buy===1&&v.href===exact.url&&v.href.includes('hb.afl.rakuten.co.jp')&&v.cards===1&&!v.unavailable:!v.photo&&v.buy===0&&v.cards===0&&v.unavailable&&v.alternative;
      if(response.status()!==200||!offerOK||!v.source||!v.tool||v.overflow||JSON.stringify(v.rows)!==JSON.stringify(expected)
        ||!v.text.includes('2026年12月14日')||!v.text.includes('12月28日12:59')||!v.text.includes('2027年1月6日')||!v.text.includes('楽天市場店の締切やクリスマス到着を保証する情報ではありません')||!v.text.includes('合計65個・6,372円')||!v.text.includes('33人に必要な66個')||!v.text.includes('全サイズや全販売店の最安値ではありません')||!v.text.includes('291g')||!v.text.includes('11月29日付'))throw Error(JSON.stringify({width,...v}));
      results.push({width,rows:v.rows,photo:v.photo,buy:v.buy,unavailable:v.unavailable,news_source:true,tool:true,overflow:false,passed:true});
      if([320,390,1440].includes(width))await page.screenshot({path:'review-proof/yokumoku-20261214-'+width+'.png',fullPage:true});await page.close();
    }
    fs.writeFileSync('review-proof/yokumoku-20261214-prepublication.json',JSON.stringify(results,null,2));
    console.log('PASS ten Yokumoku year-end buying-guide rendering passes');
  }finally{if(browser)await browser.close();server.kill();}
})().catch(e=>{console.error(e);process.exit(1)});
