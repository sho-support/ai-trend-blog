"""One-shot JBL SB580 product-photo campaign; fail closed and persist claim before send."""
import json,os,time,subprocess,re
from pathlib import Path
from datetime import datetime,timezone,timedelta
from zoneinfo import ZoneInfo
from publish_product_launch import graphql_client,target_organization,FIELDS,CHANNEL_ID
ROOT=Path(__file__).resolve().parents[1]
OUT=ROOT/'growth/jbl-sb580-photo-recovery-20261201-receipt.json'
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
    r=json.loads((ROOT/'growth/jbl-sb580-photo-recovery-20261201.json').read_text())
    expected='https://sho-monoyori-review.zodiac-suu.workers.dev/products/items/rakuten-jblstore-10000189'
    if r['article_url']!=expected or r['channel_id']!=CHANNEL_ID or not r['text'].startswith('[PR]'):raise SystemExit('Unexpected campaign')
    if r['image_source']!='rakuten_affiliate_item_link_builder' or r['image_authorized'] is not True or r['image_url']!='https://thumbnail.image.rakuten.co.jp/@0_mall/jblstore/cabinet/08084253/sb-580/sb-580_wb.jpg?_ex=400x400':raise SystemExit('Unexpected image')
    if r['affiliate_url']!='https://a.r10.to/hXmYE8' or r['affiliate_url'] not in r['text'] or expected not in r['text']:raise SystemExit('Missing verified sales or article path')
    normalized=re.sub(r'https?://\S+','x'*23,r['text'])
    weighted=sum(1 if ord(c)<=0x10ff or 0x2000<=ord(c)<=0x200d or 0x2010<=ord(c)<=0x201f or 0x2032<=ord(c)<=0x2037 else 2 for c in normalized)
    if weighted>280:raise SystemExit('Text exceeds conservative X weighted limit before API call')
    now=datetime.now(timezone.utc)
    if now<datetime.fromisoformat(r['not_before']):
        print('Prepared only; campaign not_before has not arrived');return
    if now>=datetime.fromisoformat(r['expires_at']):raise SystemExit('Expired campaign')
    proof=json.loads(Path(os.environ['STORY_PUBLIC_PROOF']).read_text())
    if proof['url']!=expected or proof['status']!=200 or not 0<=time.time()-proof['checked_at']<300 or not proof.get('passed'):raise SystemExit('Missing fresh public proof')
    # Conditional recovery only: retain the original receipt and reconcile all statuses first.
    original=json.loads((ROOT/'growth/jbl-sb580-photo-launch-20261201-receipt.json').read_text())
    if original.get('outcome')!='attempt_started' or original.get('post'):raise SystemExit('Original attempt changed; no recovery')
    age=(now-datetime.fromisoformat(original['started_at'])).total_seconds()
    if age<36000:raise SystemExit('Original attempt too recent; no recovery')
    morning=json.loads((ROOT/'growth/jbl-sb580-photo-20261201-reconciliation.json').read_text())
    if not morning.get('all_status_history_complete') or morning.get('matches'):raise SystemExit('Earlier reconciliation not clean')
    subprocess.run(['python','portal-tools/reconcile_jbl_sb580_20261201.py'],cwd=ROOT,check=True)
    current=json.loads((ROOT/'growth/jbl-sb580-photo-20261201-reconciliation.json').read_text())
    checked=datetime.fromisoformat(current['checked_at'])
    if not current.get('all_status_history_complete') or not current.get('sent_history_complete') or current.get('matches') or abs((now-checked).total_seconds())>120:raise SystemExit('Fresh reconciliation incomplete or matching post exists; no recovery')
    if current['checked_at']==morning['checked_at']:raise SystemExit('No new history evidence')
    call=graphql_client(os.environ['BUFFER_API_KEY']);org=target_organization(call)
    posts=history(call,org)
    known=[]
    for path in (ROOT/'growth').glob('*receipt*.json'):
        try:
            p=json.loads(path.read_text()).get('post') or {}
            if p.get('channelId')==CHANNEL_ID and p.get('status')=='sent' and p.get('sentAt'):known.append(p)
        except (ValueError,OSError):pass
    if known:
        latest=max(known,key=lambda p:p['sentAt'])
        if not any(p['id']==latest['id'] for p in posts):raise SystemExit('Latest receipt missing from API history; no send')
    for p in posts+known:
        if p.get('channelId')!=CHANNEL_ID or not p.get('sentAt'):raise SystemExit('Unexpected sent-history record')
        sent=datetime.fromisoformat(p['sentAt'].replace('Z','+00:00'))
        if (now-sent).total_seconds()<86400 or sent.astimezone(ZoneInfo('Asia/Tokyo')).date()==now.astimezone(ZoneInfo('Asia/Tokyo')).date():raise SystemExit('24h/daily limit; no send')
        if expected in p.get('text','') and (now-sent).days<14:raise SystemExit('URL already introduced inside 14 days')
    if OUT.exists():raise SystemExit('Earlier attempt exists; reconcile without resend')
    save_history={'checked_at':now.isoformat(),'channel_id':CHANNEL_ID,'complete':True,'receipt_reconciled':True,'sent_count':len(posts),'latest_sent_at':max((p.get('sentAt') or '' for p in posts),default=None),'mutation_performed':False}
    (ROOT/'growth/jbl-sb580-photo-20261201-recovery-history.json').write_text(json.dumps(save_history,indent=2)+'\n')
    save({'campaign_id':r['campaign_id'],'outcome':'attempt_started','started_at':now.isoformat()})
    subprocess.run(['bash','.github/scripts/safe-commit-push.sh','Claim JBL SB580 real product-photo campaign before sending'],cwd=ROOT,check=True)
    result=call('mutation($input:CreatePostInput!) { createPost(input:$input) { ... on PostActionSuccess { post { '+FIELDS+' } } ... on MutationError { message } } }',{'input':{'text':r['text'],'channelId':CHANNEL_ID,'schedulingType':'automatic','mode':'shareNow','aiAssisted':True,'assets':[{'image':{'url':r['image_url'],'metadata':{'altText':r['image_alt_text']}}}],'needsApproval':False}}).get('createPost',{})
    post=result.get('post')
    if not post or post.get('channelId')!=CHANNEL_ID:
        save({'campaign_id':r['campaign_id'],'outcome':'creation_unconfirmed','started_at':now.isoformat(),'error_message':str(result.get('message','No post in API response'))[:500],'no_resend':True})
        raise SystemExit('Creation uncertain; never resend')
    save({'campaign_id':r['campaign_id'],'outcome':'accepted','post':post})
    for _ in range(6):
        if post.get('status')=='sent' and post.get('externalLink') and any(str(a.get('mimeType','')).startswith('image/') for a in post.get('assets',[])):break
        time.sleep(8)
        post=next((p for p in history(call,org) if p['id']==post['id']),post)
    ok=post.get('status')=='sent' and post.get('externalLink') and any(str(a.get('mimeType','')).startswith('image/') for a in post.get('assets',[]))
    save({'campaign_id':r['campaign_id'],'outcome':'published' if ok else 'accepted_only','post':post})
    if not ok:raise SystemExit('Publication unconfirmed; reconcile without resend')
    print(json.dumps({'status':post['status'],'externalLink':post['externalLink'],'image':True}))
if __name__=='__main__':main()
