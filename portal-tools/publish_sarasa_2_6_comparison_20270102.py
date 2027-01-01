"""One-shot Sarasa 2/6 original comparison campaign; fail closed and persist claim before send."""
import json,os,time,subprocess,re,hashlib
from pathlib import Path
from datetime import datetime,timezone,timedelta
from zoneinfo import ZoneInfo
from publish_product_launch import graphql_client,target_organization,FIELDS,CHANNEL_ID
ROOT=Path(__file__).resolve().parents[1]
OUT=ROOT/'growth/sarasa-2-6-comparison-launch-20270102-receipt.json'
def save(v):OUT.write_text(json.dumps(v,ensure_ascii=False,indent=2)+'\n')
def history(call,org):
    after=None;posts=[]
    for _ in range(6):
        suffix=',after:'+json.dumps(after) if after else ''
        q='query($input:PostsInput!) { posts(first:50'+suffix+',input:$input) { edges { node { '+FIELDS+' } } pageInfo { hasNextPage endCursor } } }'
        r=call(q,{'input':{'organizationId':org,'filter':{'status':['sent'],'channelIds':[CHANNEL_ID],'dueAt':{'start':(datetime.now(timezone.utc)-timedelta(days=30)).isoformat()}},'sort':[{'field':'dueAt','direction':'desc'}]}})['posts']
        posts.extend(e['node'] for e in r['edges'])
        if not r['pageInfo']['hasNextPage']:return posts
        after=r['pageInfo'].get('endCursor')
        if not after:break
    raise SystemExit('Incomplete history; no send')
def x_status_id(url):
    match=re.fullmatch(r'https://(?:twitter\.com|x\.com)/(?:monoyori_sale|2118159508677799936)/status/([0-9]+)/?',url or '')
    return match.group(1) if match else None

def main():
    r=json.loads((ROOT/'growth/sarasa-2-6-comparison-launch-20270102.json').read_text())
    expected='https://sho-monoyori-review.zodiac-suu.workers.dev/products/stories/sarasa-detergent-1490g-2-6-pack-cost'
    if r.get('send_enabled') is not True or r.get('receipt_path') != str(OUT.relative_to(ROOT)) or r['campaign_id']!='monoyori_sarasa_2_6_comparison_20270102' or r['article_url']!=expected or r['channel_id']!=CHANNEL_ID or not r['text'].startswith('[PR]'):raise SystemExit('Unexpected campaign')
    if r['image_source']!='monoyori_original_editorial' or r['image_authorized'] is not True or r['image_url']!="https://raw.githubusercontent.com/sho-support/ai-trend-blog/a28d7924559de5c3c75487fa4295cfa53695594c/growth/social-assets/sarasa-2-6-comparison-20270101.png" or r['image_sha256']!="a4dc198122fda63d8570d8fa0f0a46fce9313585d28cf3fbbd2f81b293d018c0" or hashlib.sha256((ROOT/r['image_path']).read_bytes()).hexdigest()!=r['image_sha256'] or r['image_dimensions']!=[1200,675]:raise SystemExit('Unexpected original image')
    rights=json.loads((ROOT/r['rights_evidence']).read_text())
    candidate=json.loads((ROOT/r['previous_candidate']).read_text())
    if rights.get('state')!='photo_not_approved_for_sns' or candidate.get('send_enabled') is not False or candidate.get('image_sha256')!=r['image_sha256'] or candidate.get('image_path')!=r['image_path']:raise SystemExit('Original comparison rights record mismatch')
    if r['utm_url']!=expected+'?utm_source=x&utm_medium=social&utm_campaign=sarasa_2_6_comparison_20270102' or re.findall(r'https?://\S+',r['text'])!=[r['utm_url']]:raise SystemExit('Missing exact article UTM')
    normalized=re.sub(r'https?://\S+','x'*23,r['text'])
    weighted=sum(1 if ord(c)<=0x10ff or 0x2000<=ord(c)<=0x200d or 0x2010<=ord(c)<=0x201f or 0x2032<=ord(c)<=0x2037 else 2 for c in normalized)
    if weighted>280:raise SystemExit('Text exceeds conservative X weighted limit before API call')
    now=datetime.now(timezone.utc)
    if now<datetime.fromisoformat(r['not_before']):
        print('Prepared only; campaign not_before has not arrived');return
    if now>=datetime.fromisoformat(r['expires_at']) or now.astimezone(ZoneInfo('Asia/Tokyo')).date().isoformat()!='2027-01-02':raise SystemExit('Expired campaign')
    if OUT.exists():raise SystemExit('Earlier attempt exists; reconcile without resend')
    proof=json.loads(Path(os.environ['STORY_PUBLIC_PROOF']).read_text())
    if proof['url']!=expected or proof['status']!=200 or not 0<=time.time()-proof['checked_at']<300 or not proof.get('passed') or not proof.get('original_image_decoded') or not proof.get('merchant_verified') or proof.get('image_sha256')!=r['image_sha256'] or proof.get('image_dimensions')!=[1200,675] or proof.get('price_yen')!=[3980,10340] or proof.get('expected_current_ids')!=['rakuten-rakuten24-11342491','rakuten-rakuten24-11342601'] or [x.get('width') for x in proof.get('results',[])]!=[320,390,1440] or not all(x.get('status')==200 and x.get('canonical')==expected and x.get('photos_loaded')==2 and x.get('exact_live_cards')==2 and x.get('tool') and x.get('reset') and not x.get('overflow') for x in proof['results']):raise SystemExit('Missing fresh public proof')
    call=graphql_client(os.environ['BUFFER_API_KEY']);org=target_organization(call)
    posts=history(call,org)
    channels=call('query($id:OrganizationId!) { channels(input:{organizationId:$id}) { id service } }',{'id':org})['channels']
    (ROOT/'growth/sarasa-2-6-comparison-20270102-connections.json').write_text(json.dumps({'checked_at':now.isoformat(),'organization_contains_verified_monoyori_x':True,'channel_count':len(channels),'pinterest_count':sum(c.get('service')=='pinterest' for c in channels),'mutation_performed':False},indent=2)+'\n')
    known=[]
    for path in (ROOT/'growth').glob('*receipt*.json'):
        try:
            p=json.loads(path.read_text()).get('post') or {}
            if p.get('channelId')==CHANNEL_ID and p.get('status')=='sent' and p.get('sentAt'):known.append(p)
        except (ValueError,OSError):pass
    # Any ambiguous attempt for this Monoyori channel on the current day must be reconciled first.
    for path in list((ROOT/'growth').glob('*receipt*.json'))+list((ROOT/'growth/x-launch-receipts').glob('*.json')):
        try: receipt=json.loads(path.read_text())
        except (ValueError,OSError):continue
        post=receipt.get('post') or {}
        if (expected in (post.get('text') or '') or expected in (receipt.get('landing_url') or '') or receipt.get('campaign_id')==r['campaign_id']):raise SystemExit('Candidate previously recorded; no new send')
        if not str(receipt.get('campaign_id','')).startswith('monoyori_') and post.get('channelId')!=CHANNEL_ID:continue
        stamp=receipt.get('started_at') or receipt.get('checked_at') or post.get('dueAt') or post.get('sentAt') or receipt.get('sent_at')
        if stamp and ((now-datetime.fromisoformat(stamp.replace('Z','+00:00'))).total_seconds()<86400 or datetime.fromisoformat(stamp.replace('Z','+00:00')).astimezone(ZoneInfo('Asia/Tokyo')).date()==now.astimezone(ZoneInfo('Asia/Tokyo')).date()):
            if receipt.get('outcome') in ('attempt_started','accepted','accepted_only','creation_unconfirmed','submission_unknown') or post.get('status')=='sent' or receipt.get('status')=='sent':
                raise SystemExit('Recent receipt already records a send or uncertain attempt; no new send')
    if not known:raise SystemExit('No known sent receipts; reconciliation incomplete')
    if known:
        latest=max(known,key=lambda p:p['sentAt'])
        if not any(p['id']==latest['id'] for p in posts):raise SystemExit('Latest receipt missing from API history; no send')
        by_id={p['id']:p for p in posts}
        for k in known:
            if datetime.fromisoformat(k['sentAt'].replace('Z','+00:00'))>=now-timedelta(days=29) and (k['id'] not in by_id or not x_status_id(k.get('externalLink')) or x_status_id(by_id[k['id']].get('externalLink'))!=x_status_id(k.get('externalLink'))):raise SystemExit('Recent receipt missing or mismatched in API history; no send')
    for p in posts+known:
        if p.get('channelId')!=CHANNEL_ID or not p.get('sentAt'):raise SystemExit('Unexpected sent-history record')
        sent=datetime.fromisoformat(p['sentAt'].replace('Z','+00:00'))
        if (now-sent).total_seconds()<86400 or sent.astimezone(ZoneInfo('Asia/Tokyo')).date()==now.astimezone(ZoneInfo('Asia/Tokyo')).date():raise SystemExit('24h/daily limit; no send')
        if expected in (p.get('text') or ''):raise SystemExit('Candidate already introduced; do not send as first introduction')
    if OUT.exists():raise SystemExit('Earlier attempt exists; reconcile without resend')
    save_history={'checked_at':now.isoformat(),'channel_id':CHANNEL_ID,'complete':True,'receipt_reconciled':True,'sent_count':len(posts),'latest_sent_at':max((p.get('sentAt') or '' for p in posts),default=None),'mutation_performed':False}
    (ROOT/'growth/sarasa-2-6-comparison-20270102-history.json').write_text(json.dumps(save_history,indent=2)+'\n')
    save({'campaign_id':r['campaign_id'],'outcome':'attempt_started','started_at':now.isoformat()})
    subprocess.run(['bash','.github/scripts/safe-commit-push.sh','Claim Sarasa 2/6 comparison 20270102 before single send'],cwd=ROOT,check=True)
    if datetime.now(timezone.utc).astimezone(ZoneInfo('Asia/Tokyo')).date().isoformat()!='2027-01-02':raise SystemExit('Date changed after durable claim; reconcile without resend')
    if not 0<=time.time()-proof['checked_at']<300:raise SystemExit('Proof stale after durable claim; reconcile without resend')
    result=call('mutation($input:CreatePostInput!) { createPost(input:$input) { ... on PostActionSuccess { post { '+FIELDS+' } } ... on MutationError { message } } }',{'input':{'text':r['text'],'channelId':CHANNEL_ID,'schedulingType':'automatic','mode':'shareNow','aiAssisted':True,'assets':[{'image':{'url':r['image_url'],'metadata':{'altText':r['image_alt_text']}}}],'needsApproval':False}}).get('createPost',{})
    post=result.get('post')
    if not post or not post.get('id') or post.get('channelId')!=CHANNEL_ID:
        save({'campaign_id':r['campaign_id'],'outcome':'creation_unconfirmed','started_at':now.isoformat(),'error_message':str(result.get('message','No post in API response'))[:500],'no_resend':True})
        raise SystemExit('Creation uncertain; never resend')
    save({'campaign_id':r['campaign_id'],'outcome':'accepted','post':post})
    for _ in range(6):
        if post.get('status')=='sent' and post.get('externalLink') and any(str(a.get('mimeType','')).startswith('image/') for a in post.get('assets',[])):break
        time.sleep(8)
        post=next((p for p in history(call,org) if p['id']==post['id']),post)
    ok=post.get('channelId')==CHANNEL_ID and post.get('status')=='sent' and bool(post.get('sentAt')) and bool(re.match(r'https://(?:x\.com|twitter\.com)/(?:monoyori_sale|2118159508677799936)/status/[0-9]+',post.get('externalLink') or '')) and any(str(a.get('mimeType','')).startswith('image/') for a in post.get('assets',[]))
    save({'campaign_id':r['campaign_id'],'outcome':'published' if ok else 'accepted_only','post':post})
    if not ok:raise SystemExit('Publication unconfirmed; reconcile without resend')
    print(json.dumps({'status':post['status'],'externalLink':post['externalLink'],'image':True}))
if __name__=='__main__':main()
