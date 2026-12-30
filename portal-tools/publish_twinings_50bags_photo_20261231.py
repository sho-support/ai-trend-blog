"""One-shot Twinings 50 bags product-photo campaign; fail closed and persist claim before send."""
import json,os,time,subprocess,re
from pathlib import Path
from datetime import datetime,timezone,timedelta
from zoneinfo import ZoneInfo
from publish_product_launch import graphql_client,target_organization,FIELDS,CHANNEL_ID
ROOT=Path(__file__).resolve().parents[1]
OUT=ROOT/'growth/twinings-50bags-photo-launch-20261231-receipt.json'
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
def main():
    r=json.loads((ROOT/'growth/twinings-50bags-photo-launch-20261231.json').read_text())
    expected='https://sho-monoyori-review.zodiac-suu.workers.dev/products/stories/twinings-earl-grey-best-five-50-bags'
    if r.get('send_enabled') is not True or r.get('receipt_path') != str(OUT.relative_to(ROOT)) or r['campaign_id']!='monoyori_twinings_50bags_photo_20261231' or r['article_url']!=expected or r['channel_id']!=CHANNEL_ID or not r['text'].startswith('[PR]'):raise SystemExit('Unexpected campaign')
    if r['image_source']!='rakuten_affiliate_item_link_builder' or r['image_authorized'] is not True or r['image_url']!='https://thumbnail.image.rakuten.co.jp/@0_mall/rakutensokuhaimart/cabinet/rakuten24/wb142/4901305126142.jpg?_ex=400x400':raise SystemExit('Unexpected image')
    rights=json.loads((ROOT/r['rights_evidence']).read_text())
    if rights.get('image_url')!=r['image_url'] or rights.get('affiliate_url')!=r['affiliate_url'] or rights.get('image_source')!='rakuten_affiliate_item_link_builder' or rights.get('changes')!='none; no crop, overlay, alteration; unchanged image':raise SystemExit('Exact rights record mismatch')
    if r['affiliate_url']!='https://a.r10.to/hYFHin' or r['affiliate_url'] not in r['text'] or expected+'?utm_source=x&utm_medium=social&utm_campaign=twinings_50bags_photo_20261231' not in r['text']:raise SystemExit('Missing verified sales or article path')
    normalized=re.sub(r'https?://\S+','x'*23,r['text'])
    weighted=sum(1 if ord(c)<=0x10ff or 0x2000<=ord(c)<=0x200d or 0x2010<=ord(c)<=0x201f or 0x2032<=ord(c)<=0x2037 else 2 for c in normalized)
    if weighted>280:raise SystemExit('Text exceeds conservative X weighted limit before API call')
    now=datetime.now(timezone.utc)
    if now<datetime.fromisoformat(r['not_before']):
        print('Prepared only; campaign not_before has not arrived');return
    if now>=datetime.fromisoformat(r['expires_at']) or now.astimezone(ZoneInfo('Asia/Tokyo')).date().isoformat()!='2026-12-31':raise SystemExit('Expired campaign')
    if OUT.exists():raise SystemExit('Earlier attempt exists; reconcile without resend')
    proof=json.loads(Path(os.environ['STORY_PUBLIC_PROOF']).read_text())
    if proof['url']!=expected or proof['status']!=200 or not 0<=time.time()-proof['checked_at']<300 or not proof.get('passed') or not proof.get('comparison_verified') or not proof.get('current_offer_verified') or not proof.get('variant_verified') or not proof.get('photo_verified') or proof.get('current_feed_price_yen')!=1621 or proof.get('merchant_destination')!=r['merchant_url'] or not proof.get('affiliate_redirect_checked') or proof.get('photo_status')!=200 or not str(proof.get('photo_type','')).startswith('image/'):raise SystemExit('Missing fresh public proof')
    call=graphql_client(os.environ['BUFFER_API_KEY']);org=target_organization(call)
    posts=history(call,org)
    channels=call('query($id:OrganizationId!) { channels(input:{organizationId:$id}) { id service } }',{'id':org})['channels']
    (ROOT/'growth/twinings-50bags-photo-20261231-connections.json').write_text(json.dumps({'checked_at':now.isoformat(),'organization_contains_verified_monoyori_x':True,'channel_count':len(channels),'pinterest_count':sum(c.get('service')=='pinterest' for c in channels),'mutation_performed':False},indent=2)+'\n')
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
    for p in posts+known:
        if p.get('channelId')!=CHANNEL_ID or not p.get('sentAt'):raise SystemExit('Unexpected sent-history record')
        sent=datetime.fromisoformat(p['sentAt'].replace('Z','+00:00'))
        if (now-sent).total_seconds()<86400 or sent.astimezone(ZoneInfo('Asia/Tokyo')).date()==now.astimezone(ZoneInfo('Asia/Tokyo')).date():raise SystemExit('24h/daily limit; no send')
        if expected in (p.get('text') or '') or r['affiliate_url'] in (p.get('text') or ''):raise SystemExit('Candidate already introduced; do not send as first introduction')
    if OUT.exists():raise SystemExit('Earlier attempt exists; reconcile without resend')
    save_history={'checked_at':now.isoformat(),'channel_id':CHANNEL_ID,'complete':True,'receipt_reconciled':True,'sent_count':len(posts),'latest_sent_at':max((p.get('sentAt') or '' for p in posts),default=None),'mutation_performed':False}
    (ROOT/'growth/twinings-50bags-photo-20261231-history.json').write_text(json.dumps(save_history,indent=2)+'\n')
    save({'campaign_id':r['campaign_id'],'outcome':'attempt_started','started_at':now.isoformat()})
    subprocess.run(['bash','.github/scripts/safe-commit-push.sh','Claim Twinings 50 bags campaign 20261231 before single send'],cwd=ROOT,check=True)
    if datetime.now(timezone.utc).astimezone(ZoneInfo('Asia/Tokyo')).date().isoformat()!='2026-12-31':raise SystemExit('Date changed after durable claim; reconcile without resend')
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
