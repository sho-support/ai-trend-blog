"""Read-only reconciliation of an uncertain SB580 attempt. Never creates a post."""
import json,os
from pathlib import Path
from datetime import datetime,timezone,timedelta
from publish_product_launch import graphql_client,target_organization,FIELDS,CHANNEL_ID
from publish_jbl_sb580_photo_20261201 import history
ROOT=Path(__file__).resolve().parents[1]
call=graphql_client(os.environ['BUFFER_API_KEY']);org=target_organization(call)
sent=history(call,org)
all_posts=[];after=None;complete=False
for _ in range(6):
    suffix=',after:'+json.dumps(after) if after else ''
    q='query($input:PostsInput!) { posts(first:50'+suffix+',input:$input) { edges { node { '+FIELDS+' } } pageInfo { hasNextPage endCursor } } }'
    r=call(q,{'input':{'organizationId':org,'filter':{'channelIds':[CHANNEL_ID],'dueAt':{'start':(datetime.now(timezone.utc)-timedelta(days=30)).isoformat()}},'sort':[{'field':'dueAt','direction':'desc'}]}})['posts']
    all_posts.extend(e['node'] for e in r['edges'])
    if not r['pageInfo']['hasNextPage']:complete=True;break
    after=r['pageInfo'].get('endCursor')
    if not after:break
matches={p['id']:p for p in sent+all_posts if 'jbl_sb580_photo_20261201' in p.get('text','')}
out={'checked_at':datetime.now(timezone.utc).isoformat(),'read_only':True,'sent_history_complete':True,'all_status_history_complete':complete,'sent_count':len(sent),'all_count':len(all_posts),'matches':list(matches.values()),'no_resend':True}
(ROOT/'growth/jbl-sb580-photo-20261201-reconciliation.json').write_text(json.dumps(out,ensure_ascii=False,indent=2)+'\n')
if len(matches)==1:
    p=next(iter(matches.values()))
    ok=p.get('status')=='sent' and p.get('externalLink') and any(str(a.get('mimeType','')).startswith('image/') for a in p.get('assets',[]))
    if ok:
        receipt=ROOT/'growth/jbl-sb580-photo-launch-20261201-receipt.json'
        old=json.loads(receipt.read_text())
        old.update(outcome='published_reconciled',post=p,reconciled_at=out['checked_at'])
        receipt.write_text(json.dumps(old,ensure_ascii=False,indent=2)+'\n')
print(json.dumps({'read_only':True,'matches':len(matches),'complete':complete,'statuses':[p.get('status') for p in matches.values()]}))
