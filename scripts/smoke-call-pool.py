"""Opt-in real renderer acceptance on an isolated local QA database only."""
import requests,sqlite3,json,time,uuid,concurrent.futures
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1]
origin='http://127.0.0.1:4204'
def session(email,password,admin=False):
 s=requests.Session();s.headers.update({'Origin':origin,'Content-Type':'application/json'})
 if admin:s.headers['X-Admin-Context']='1'
 r=s.post(origin+'/api/auth/'+('admin-login' if admin else 'login'),json={'email':email,'password':password});r.raise_for_status();s.headers['X-CSRF-Token']=r.json()['csrf'];return s
def api(s,path,body=None,method=None):
 r=s.request(method or ('POST' if body is not None else 'GET'),origin+path,json=body,timeout=60)
 if not r.ok:raise RuntimeError(str(r.status_code)+' '+r.text[:300])
 return r.json()
admin=session('pool-admin@example.test','pool-admin-password-2026',True)
r=next(x for x in api(admin,'/api/admin/pricing-rules')['rules'] if x['action']=='call_second')
api(admin,'/api/admin/pricing-rules',{**r,'active':True,'cost':2,'reason':'Local real-renderer acceptance'},'PUT')
c=api(admin,'/api/admin/call-pool')['config'];api(admin,'/api/admin/call-pool',{**c,'enabled':True,'estimatedUsdPerMinute':0.2,'dailyBudgetUsd':1000,'reason':'Local acceptance using operator supplied cost'},'PUT')
actors=[]
for n in range(3):
 email=f'pool-{uuid.uuid4().hex[:8]}@example.test';s=requests.Session();s.headers.update({'Origin':origin,'Content-Type':'application/json'})
 r=api(s,'/api/auth/register',{'email':email,'password':'pool-member-password-2026','name':'Pool QA','adult':True});s.headers['X-CSRF-Token']=r['csrf'];uid=r['user']['id'];cid=str(uuid.uuid4());created=time.strftime('%Y-%m-%dT%H:%M:%SZ',time.gmtime())
 with sqlite3.connect(ROOT/'data/pool-qa-20261205/app.sqlite') as db:
  db.execute('INSERT INTO characters VALUES(?,?,?,?,?,?,?,?,?,?,?,?)',(cid,uid,'Cardland call QA',28,'Realistic','female','Synthetic QA fixture; no public publication','assets/cardland-call-qa.jpg',None,None,json.dumps({'source':'card.land','sourceId':'01M7XNX1S0JPZ3VJXZA92CEPF4'}),created))
 admin.headers['Idempotency-Key']=str(uuid.uuid4());api(admin,'/api/admin/credits',{'userId':uid,'delta':500,'reason':'Local QA test credits'})
 conv=api(s,'/api/conversations',{'characterId':cid})['conversation']['id'];actors.append({'s':s,'conversation':conv,'email':email,'user':uid})
(ROOT/'data/pool-qa-20261205/actors.json').write_text(json.dumps([{k:v for k,v in a.items() if k!='s'} for a in actors]))
calls=[]
try:
 for a in actors:
  c=api(a['s'],'/api/conversations/'+a['conversation']+'/call',{'consent':True,'acceptPrice':2,'maxSeconds':60,'requestKey':str(uuid.uuid4())});calls.append(c)
 deadline=time.time()+75;ready=set()
 while time.time()<deadline and len(ready)<2:
  for i in range(3):
   c=api(actors[i]['s'],'/api/calls/'+calls[i]['id']+'/status');calls[i]=c
   if c['status']=='active' and i not in ready:
    # API readiness/settlement acceptance, not a claim of physical video playback.
    api(actors[i]['s'],'/api/calls/'+c['id']+'/ready',{});ready.add(i)
   if c['status'] in ['failed','ended']:raise RuntimeError('Renderer ended before concurrent acceptance: '+c['status'])
  time.sleep(.5)
 assert ready=={0,1},'Two renderers did not become active'
 assert calls[0]['rtc']['channel_id']!=calls[1]['rtc']['channel_id'];assert calls[2]['status']=='queued'
 cross=actors[1]['s'].post(origin+'/api/calls/'+calls[0]['id']+'/stop',json={});assert cross.status_code==404
 cancel=api(actors[2]['s'],'/api/calls/'+calls[2]['id']+'/stop',{});assert cancel['charged']==0
 time.sleep(2)
 end=api(actors[0]['s'],'/api/calls/'+calls[0]['id']+'/stop',{});again=api(actors[0]['s'],'/api/calls/'+calls[0]['id']+'/stop',{});assert end['charged']==again['charged'] and end['charged']>0 and end['charged']%2==0
 other=api(actors[1]['s'],'/api/calls/'+calls[1]['id']+'/status');assert other['active']
 end2=api(actors[1]['s'],'/api/calls/'+calls[1]['id']+'/stop',{})
 result={'twoDistinctRealRooms':True,'thirdQueued':True,'crossUserStop':cross.status_code,'queuedCharge':cancel['charged'],'roomCharges':[end['charged'],end2['charged']],'repeatStopSameCharge':True,'otherRoomUnaffected':True}
 print(json.dumps(result));(ROOT/'data/pool-qa-20261205/real-results.json').write_text(json.dumps(result))
finally:
 for a,c in zip(actors,calls):
  try:api(a['s'],'/api/calls/'+c['id']+'/stop',{})
  except Exception as e:print('Cleanup needs attention:',type(e).__name__)
