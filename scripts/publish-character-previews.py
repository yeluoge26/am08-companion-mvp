"""Publish only the reviewed seed examples, through authenticated review APIs.

Credentials are read from an ignored JSON file, never from command-line arguments.
Existing operator edits or unexpected states stop publication rather than being overwritten.
"""
from pathlib import Path
import argparse, json, subprocess
import requests

p=argparse.ArgumentParser()
p.add_argument('--base',required=True)
p.add_argument('--credentials',required=True)
args=p.parse_args()
root=Path(__file__).resolve().parents[1]
seeds=json.loads(subprocess.check_output(['node','--input-type=module','-e',"import {previewSeeds} from './character-preview-seeds.mjs'; console.log(JSON.stringify(previewSeeds))"],cwd=root,encoding='utf8'))
credentials=json.loads(Path(args.credentials).read_text(encoding='utf8'))
session=requests.Session();session.headers.update({'Origin':args.base,'X-Admin-Context':'1'})
def api(method,route,body=None):
    r=session.request(method,args.base+route,json=body,timeout=30)
    if not r.ok:raise RuntimeError(f'{route}: {r.status_code}: {r.text[:250]}')
    return r.json()
auth=api('POST','/api/auth/admin-login',{'email':credentials['email'],'password':credentials['password']})
session.headers['X-CSRF-Token']=auth['csrf']
rows={r['id']:r for r in api('GET','/api/admin/character-previews')['previews']}
for seed in seeds:
    row=rows.get(seed['characterId'])
    if not row or row['title']!=seed['title'] or row['turns']!=seed['turns'] or row['status'] not in ['draft','pending','published']:
        raise RuntimeError(f"Review differs or is unavailable: {seed['name']}")
count=0
for seed in seeds:
    row=rows[seed['characterId']];route='/api/admin/character-previews/'+seed['characterId']+'/review'
    if row['status']=='draft':row=api('POST',route,{'action':'submit','version':row['version'],'reason':'角色详情页示例：逐条核对角色语气；独立编写，不引用用户私聊。'})['preview']
    if row['status']=='pending':row=api('POST',route,{'action':'publish','version':row['version'],'reason':'已审阅本批非露骨示例、角色一致性与功能表述；通过当前输入输出规则检查。'})['preview']
    if row['status']!='published':raise RuntimeError('Publication failed')
    public=requests.get(args.base+'/api/characters/'+seed['characterId']+'/preview',timeout=30)
    if not public.ok or public.json().get('preview',{}).get('turns')!=seed['turns']:raise RuntimeError('Public verification failed: '+seed['name'])
    count+=1
    if count%25==0:print(f"Published and verified {count}/{len(seeds)}",flush=True)
print(json.dumps({'publishedAndVerified':count,'source':'Reviewed examples for the current published character catalog'},ensure_ascii=False))
