"""Compare public HTTPS endpoints only. Globalping results are public. No credentials or session headers."""
import json,re,subprocess,sys,time,concurrent.futures,threading
output_lock=threading.Lock()
if len(sys.argv)!=2 or not re.fullmatch(r'[A-Za-z0-9_-]+',sys.argv[1]):
    sys.exit('Usage: python tests/regional-http.py GLOBALPING_MEASUREMENT_ID > results.jsonl')

api='https://api.globalping.io/v1/measurements'
host='am08.one'
def request(url,body=None):
    cmd=['curl','-fsS','--max-time','25',url]
    if body: cmd+=['-H','Content-Type: application/json','-d',json.dumps(body)]
    return subprocess.check_output(cmd)
def get(job):
    n,(label,path)=job
    payload=dict(type='http',target=host,locations=sys.argv[1],limit=3,measurementOptions=dict(protocol='HTTPS',request=dict(method='GET',path=path)))
    mid=json.loads(request(api,payload))['id']
    for _ in range(12):
        time.sleep(1.2)
        result=json.loads(request(api+'/'+mid))
        if result['status']=='finished': break
    if result['status']!='finished': raise TimeoutError(mid)
    for r in result['results']:
        p,a=r['probe'],r['result']
        headers=a.get('headers',{})
        with output_lock:
            print(json.dumps(dict(run=n,endpoint=label,id=mid,region=p['country'],city=p['city'],network=p['network'],status=a.get('statusCode'),times=a.get('timings'),edge=headers.get('cf-ray','').split('-')[-1],cache=headers.get('cf-cache-status'))),flush=True)
html=request('https://'+host+'/').decode()
scripts=re.findall(r'<script defer src="(/bundles/\w+\.js)"',html)
card=json.loads(request('https://'+host+'/api/square'))['characters'][0]
urls={'home':'/','image':card['small'],'profile':'/api/characters/'+card['id'],'session':'/api/guest/session','preview':'/api/characters/'+card['id']+'/preview'}
if scripts: urls['main']=scripts[-1]
with concurrent.futures.ThreadPoolExecutor(max_workers=3) as pool:
    list(pool.map(get,[(i,item) for i in range(5) for item in urls.items()]))
