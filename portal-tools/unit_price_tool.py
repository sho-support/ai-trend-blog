"""Reusable shopping calculator, no purchase prices fetched or invented."""
from storefront_seo import inventory_entry
BODY = r'''
<style>
.unit-tool{max-width:960px;margin:auto}.unit-tool>p{margin:14px 0;line-height:1.9}.unit-panels{display:grid;grid-template-columns:1fr 1fr;gap:18px;margin:24px 0}.unit-option{background:white;border:1px solid #dce2d5;border-radius:18px;padding:24px;min-width:0}.unit-option h2{margin:0 0 16px}.unit-option label{display:block;font-size:14px;margin:14px 0}.unit-option input{display:block;width:100%;box-sizing:border-box;min-height:46px;padding:10px;border:1px solid #aebcab;border-radius:8px;font:inherit}.unit-result{padding:20px;background:#eaf0e3;border-radius:12px;margin-top:20px;min-height:80px}.unit-result strong{font-size:28px;display:block}.unit-actions{display:flex;flex-wrap:wrap;gap:12px;margin:20px 0}.unit-actions button,.unit-actions a{padding:12px 18px;border-radius:10px;border:1px solid #204739;background:white;color:#204739;cursor:pointer;font:inherit}.unit-verdict{background:#204739;color:white;padding:22px;border-radius:14px;font-size:18px}.unit-tool details{margin:20px 0;padding:18px;background:white;border-radius:12px}.unit-tool summary{cursor:pointer;font-weight:bold}.unit-tool details p{margin-top:12px}.unit-tool ul{padding-left:24px}.unit-tool li{margin:8px 0}@media(max-width:600px){.unit-panels{grid-template-columns:1fr}.unit-option{padding:18px}.unit-result strong{font-size:24px}}
</style>
<article class="unit-tool">
<p class="eyebrow">MONOYORI / SHOPPING TOOL</p>
<h1 id="unit-heading">送料込み単価比較｜1本・1個あたり、どちらがお得？</h1>
<p id="unit-intro">飲料の箱買い、個包装のお菓子、日用品のまとめ買いに。商品代・送料・値引き・数量を入れると、支払総額と1個あたりを比較できます。</p>
<p><a id="unit-mode-link" href="?basis=100m">トイレットペーパーなどを100mあたりで比較する →</a></p>
<p id="unit-length-note" hidden>総延長は1巻の長さ×巻数で入力します（例：100m×24巻＝2,400m、120m×24巻＝2,880m）。初期値は一般的な計算例で、特定商品の販売価格ではありません。1枚と2枚重ね、紙幅、品質の違いは単価だけで判断しないでください。</p>
<p class="small-text">初期値は計算例です。特定商品の現在価格・販売条件を示すものではありません。入力内容はサーバーに送信しません。</p><section id="unit-preset-note" class="unit-option" hidden aria-label="記事の計算例"><h2>36杯と216杯を比較</h2><p>2026年12月25日に確認したUCC公式通販の商品代（36杯1,547円／216杯7,980円）を初期入力しています。現在価格ではありません。1個を1杯として、送料と実際の注文金額を入力し直してください。</p><p><a href="../stories/ucc-shokunin-drip-216-cup-cost#main">元の記事の価格・消費日数・購入先に戻る →</a></p></section>
<section id="unit-tea-note" class="unit-option" hidden aria-label="紅茶の記事の計算例"><h2>紅茶50袋を2種類で比較</h2><p>2026年12月30日取得の楽天参考商品代を初期入力。A：アールグレイ1,546円／B：ベストファイブ1,621円、各50袋。現在価格ではありません。送料と実際の注文金額を変更してください。</p><p><a href="../stories/twinings-earl-grey-best-five-50-bags#main">元の記事の写真・購入条件に戻る →</a></p></section>
<section id="unit-sarasa-note" class="unit-option" hidden aria-label="洗濯洗剤の記事の計算例"><h2>さらさ1490g・2袋と6袋を比較</h2><p>2027年1月1日の楽天参考商品代、2袋3,980円／6袋10,340円。現在価格ではありません。各袋1490gで容量を揃え、最新の注文金額と送料を入力してください。</p><p><a href="../stories/sarasa-detergent-1490g-2-6-pack-cost#main">元の記事の1kg単価・購入条件に戻る →</a></p></section>
<form id="unit-form">
<div class="unit-panels">
<section class="unit-option"><h2 id="unit-option-a">候補A</h2>
<label for="a-price">商品代（税込・円）<input id="a-price" name="ap" type="number" min="0" max="10000000" step="1" value="1440" required inputmode="numeric"></label>
<label for="a-ship">送料（税込・円）<input id="a-ship" name="as" type="number" min="0" max="10000000" step="1" value="0" required inputmode="numeric"></label>
<label for="a-discount">使える値引き・クーポン（円）<input id="a-discount" name="ad" type="number" min="0" max="10000000" step="1" value="0" required inputmode="numeric"></label>
<label for="a-count"><span id="a-count-label">本数・個数</span><input id="a-count" name="an" type="number" min="1" max="1000000" step="1" value="24" required inputmode="numeric"></label>
<div class="unit-result" id="result-a"></div></section>
<section class="unit-option"><h2 id="unit-option-b">候補B</h2>
<label for="b-price">商品代（税込・円）<input id="b-price" name="bp" type="number" min="0" max="10000000" step="1" value="2640" required inputmode="numeric"></label>
<label for="b-ship">送料（税込・円）<input id="b-ship" name="bs" type="number" min="0" max="10000000" step="1" value="0" required inputmode="numeric"></label>
<label for="b-discount">使える値引き・クーポン（円）<input id="b-discount" name="bd" type="number" min="0" max="10000000" step="1" value="0" required inputmode="numeric"></label>
<label for="b-count"><span id="b-count-label">本数・個数</span><input id="b-count" name="bn" type="number" min="1" max="1000000" step="1" value="48" required inputmode="numeric"></label>
<div class="unit-result" id="result-b"></div></section>
</div><p class="unit-verdict" id="unit-verdict" role="status" aria-live="polite"></p>
<div class="unit-actions"><button type="reset">計算例に戻す</button>
<a href="https://www.pinterest.com/pin/create/button/?url=https%3A%2F%2Fsho-monoyori-review.zodiac-suu.workers.dev%2Fproducts%2Ftools%2Funit-price&amp;media=https%3A%2F%2Fraw.githubusercontent.com%2Fsho-support%2Fai-trend-blog%2Fmain%2Fgrowth%2Fsocial-assets%2Funit-price-pinterest.png&amp;description=%E9%80%81%E6%96%99%E8%BE%BC%E3%81%BF%E5%8D%98%E4%BE%A1%E3%82%92%E6%AF%94%E8%BC%83%EF%BD%9C%E3%83%A2%E3%83%8E%E3%82%88%E3%82%8A" target="_blank" rel="noopener noreferrer">Pinterestに計算ツールを保存 ↗</a></div>
</form>
<noscript><p>入力して比較するにはJavaScriptを有効にしてください。計算式：商品代＋送料−適用できる値引き。その総額を本数・個数で割ります。100m単価は総額÷総延長（m）×100です。</p></noscript>
<details open><summary>同じ条件で比べるための確認点</summary><ul><li>500mlと1Lなど容量の違う商品は、1本単価だけでは比較できません。同じ容量に揃えてください。</li><li>セット数ではなく、実際の合計本数・個数を入力してください。長さの比較では、同じ紙質・幅・枚重ねなどの条件を確認し、合計長さ（m）を入力します。</li><li>クーポンは対象商品・最低購入額・利用上限を確認し、使えるものだけ入力します。</li><li>ポイントは付与条件や期限があるため、支払総額から自動で差し引きません。</li><li>小数点以下2桁の表示は四捨五入。比較は丸める前の値を使います。</li></ul></details>
<h2>計算のあとに、買う前の条件も確認</h2>
<p><a href="../stories/sarasa-detergent-1490g-2-6-pack-cost">さらさ1490g：2袋・6袋の重量単価と使い切る量 →</a></p>
<p><a href="../stories/twinings-earl-grey-best-five-50-bags">トワイニング紅茶50袋：1袋単価と5種類の違い →</a></p>
<p><a href="../stories/taiyo-toilet-paper-100m-120m">トイレットペーパー100mと120m：紙の長さ・ミシン目・保管場所を比較 →</a></p>
<p><a href="../stories/ucc-shokunin-drip-216-cup-cost">ドリップコーヒー36杯・216杯：送料込み単価と使い切る日数 →</a></p>
<p><a href="../stories/sparkling-water-case-cost">炭酸水48本：単価・保管場所・味の確認点 →</a></p>
<p><a href="../stories/yokumoku-delices-gift">配るお菓子：人数・個包装・配送条件の選び方 →</a></p>
<p><a href="../">写真と口コミ点数から商品を探す →</a></p>
</article>
<script>
(()=>{'use strict';const form=document.getElementById('unit-form'),verdict=document.getElementById('unit-verdict');
const yen=n=>n.toLocaleString('ja-JP',{minimumFractionDigits:2,maximumFractionDigits:2});
const params=new URLSearchParams(location.search),coffee=params.get('preset')==='ucc-36-216',tea=params.get('preset')==='twinings-50',sarasa=params.get('preset')==='sarasa-2-6',lengthMode=!coffee&&!tea&&!sarasa&&params.get('basis')==='100m';
const scale=lengthMode?100:1,unitLabel=lengthMode?'100mあたり':(tea||sarasa)?'1袋あたり':'1個あたり',quantityLabel=lengthMode?'m':(tea||sarasa)?'袋':'個';
function setExample(preset){for(const [id,value] of Object.entries(preset)){const input=document.getElementById(id);input.defaultValue=String(value);input.value=String(value);}}
if(lengthMode){document.getElementById('unit-heading').textContent='送料込み単価比較｜100mあたり、どちらがお得？';document.getElementById('unit-intro').textContent='長さの違う日用品のまとめ買いに。商品代・送料・値引き・総延長を入れると100mあたりを比較できます。';document.getElementById('unit-length-note').hidden=false;for(const p of ['a','b'])document.getElementById(p+'-count-label').textContent='総延長（m）';const link=document.getElementById('unit-mode-link');link.textContent='1本・1個あたりで比較する →';link.href=location.pathname;setExample({'a-price':3000,'a-count':2400,'b-price':3500,'b-count':2880});}
function option(prefix){const fields=['price','ship','discount','count'].map(x=>document.getElementById(prefix+'-'+x));if(fields.some(x=>!x.value.trim()||!x.validity.valid))return null;const [p,s,d,n]=fields.map(x=>Number(x.value));if(d>p+s)return null;return {total:p+s-d,n,unit:(p+s-d)/n};}
function draw(){const a=option('a'),b=option('b');for(const [prefix,v] of [['a',a],['b',b]]){const out=document.getElementById('result-'+prefix);out.replaceChildren();if(!v){out.textContent='入力を確認してください。数量は1以上、値引きは商品代＋送料以下にします。';continue;}const strong=document.createElement('strong');strong.textContent=unitLabel+' '+yen(v.unit*scale)+'円';out.append(strong,document.createTextNode('支払総額 '+v.total.toLocaleString('ja-JP')+'円 / '+v.n.toLocaleString('ja-JP')+quantityLabel));}if(!a||!b){verdict.textContent='両方の入力が揃うと単価を比較できます。';return;}const cross=a.total*b.n-b.total*a.n;if(cross===0){verdict.textContent=unitLabel+'の単価は同じです。必要な'+(lengthMode?'長さ':'個数')+'と支払総額で選びましょう。';}else{const difference=Math.abs(cross)/(a.n*b.n)*scale,label=difference<0.01?'0.01円未満':yen(difference)+'円';verdict.textContent='候補'+(cross>0?'B':'A')+'が、'+unitLabel+' '+label+'安い計算です。';}}
if(coffee){
  setExample({'a-price':1547,'a-ship':0,'a-discount':0,'a-count':36,'b-price':7980,'b-ship':0,'b-discount':0,'b-count':216});
  document.getElementById('unit-preset-note').hidden=false;
}
if(tea){
  setExample({'a-price':1546,'a-ship':0,'a-discount':0,'a-count':50,'b-price':1621,'b-ship':0,'b-discount':0,'b-count':50});
  document.getElementById('unit-tea-note').hidden=false;
  document.getElementById('unit-heading').textContent='紅茶50袋｜送料込み1袋単価比較';
  document.getElementById('unit-option-a').textContent='候補A：アールグレイ';
  document.getElementById('unit-option-b').textContent='候補B：ベストファイブ';
  for(const p of ['a','b'])document.getElementById(p+'-count-label').textContent='袋数';
}
if(sarasa){
  setExample({'a-price':3980,'a-ship':0,'a-discount':0,'a-count':2,'b-price':10340,'b-ship':0,'b-discount':0,'b-count':6});
  document.getElementById('unit-sarasa-note').hidden=false;
  document.getElementById('unit-heading').textContent='さらさ1490g｜送料込み1袋単価比較';
  document.getElementById('unit-option-a').textContent='候補A：2袋セット';
  document.getElementById('unit-option-b').textContent='候補B：6袋セット';
  for(const p of ['a','b'])document.getElementById(p+'-count-label').textContent='袋数（同じ1490g）';
}
form.addEventListener('submit',e=>e.preventDefault());form.addEventListener('input',draw);form.addEventListener('reset',()=>setTimeout(draw,0));draw();})();
</script>
'''
def build_original_unit_tool(document,write):
    path='products/tools/unit-price.html'
    write(path,document('送料込み単価比較｜1本・1個あたりの価格計算｜モノより',path,BODY,depth=2,description='商品代・送料・クーポン・数量を入力して支払総額と1本・1個・100m単価を無料で比較。炭酸水や日用品のまとめ買いに。',image_url='https://raw.githubusercontent.com/sho-support/ai-trend-blog/main/growth/social-assets/unit-price-pinterest.png'))
    return [inventory_entry(path,BODY)]

GIFT_BODY = r'''
<article class="unit-tool"><p class="eyebrow">MONOYORI / GIFT PLANNER</p><h1>配るお菓子は何箱必要？人数・個数・予算の計算</h1>
<p>職場への差し入れや退職の挨拶に。人数、1人に渡す個数、1箱の個数から必要な箱数と余りを計算します。初期値は計算例で、特定商品の価格ではありません。</p>
<form id="gift-form" class="unit-option">
<label>渡す人数<input id="people" type="number" min="1" max="10000" step="1" required value="20"></label>
<label>1人に渡す個数<input id="each" type="number" min="1" max="1000" step="1" required value="2"></label>
<label>予備の個数<input id="spare" type="number" min="0" max="10000" step="1" required value="0"></label>
<label>1箱に入っている個数<input id="pack" type="number" min="1" max="100000" step="1" required value="40"></label>
<label>1箱の価格（税込・円）<input id="price" type="number" min="0" max="10000000" step="1" required value="4000"></label>
<label>注文全体の送料（税込・円）<input id="shipping" type="number" min="0" max="10000000" step="1" required value="0"></label>
<p id="gift-result" role="status" aria-live="polite" class="unit-result"></p><button type="reset">計算例に戻す</button></form>
<h2>箱数が決まったら、次の条件を確認</h2><ul><li>個包装でも、種類ごとの数量は均等とは限りません。同じ種類を全員に渡したい場合は内訳で確認。</li><li>箱全体ではなく、分けたあとの個包装に必要な表示があるか確認。</li><li>到着日、賞味期限、保管方法、手提げ袋の有無も購入条件に含める。</li><li>送料は箱ごとではなく注文全体の確定額を入力。複数箱で送料が変わる場合は注文画面で確認。</li></ul>
<h2>計算式と例</h2><p>必要個数＝人数×1人分＋予備。必要箱数＝必要個数÷1箱の個数を切り上げ。例えば25人に2個ずつ、40個入りなら2箱で、予備指定なしの場合30個余ります。この計算は味や品質の順位付けではありません。</p>
<p><a href="../stories/yokumoku-delices-gift">個包装のお菓子を選ぶ：詰め合わせの確認ポイント →</a></p><p><a href="unit-price">送料・クーポン込みの単価を2候補で比較 →</a></p><p><a href="../">写真と口コミから商品を探す →</a></p></article>
<script>(()=>{const ids=['people','each','spare','pack','price','shipping'],form=document.getElementById('gift-form'),out=document.getElementById('gift-result');function draw(){const inputs=ids.map(id=>document.getElementById(id));if(inputs.some(x=>x.value.trim()===''||!x.validity.valid)){out.textContent='入力を確認してください。人数・1人分・箱の個数は1以上です。';return;}const [p,e,s,n,c,f]=inputs.map(x=>Number(x.value)),needed=p*e+s,boxes=Math.ceil(needed/n),total=boxes*c+f;out.textContent='必要 '+boxes.toLocaleString('ja-JP')+'箱 / 合計 '+(boxes*n).toLocaleString('ja-JP')+'個 / 配布と指定予備を除く余り '+(boxes*n-needed).toLocaleString('ja-JP')+'個 / 支払総額 '+total.toLocaleString('ja-JP')+'円 / 1人あたり '+(total/p).toFixed(2)+'円';}form.addEventListener('input',draw);form.addEventListener('submit',e=>e.preventDefault());form.addEventListener('reset',()=>setTimeout(draw,0));draw();})();</script>
'''
def build_unit_tool(document,write):
    rows=build_original_unit_tool(document,write)
    path='products/tools/gift-quantity.html'
    style=BODY[BODY.index('<style>'):BODY.index('</style>')+8]
    write(path,document('配るお菓子の必要箱数・人数・予算計算｜モノより',path,style+GIFT_BODY,depth=2,description='差し入れや手土産のお菓子は何箱必要？人数と個数から箱数、余り、送料込み総額、1人予算を無料計算。'))
    return rows+[inventory_entry(path,GIFT_BODY)]
