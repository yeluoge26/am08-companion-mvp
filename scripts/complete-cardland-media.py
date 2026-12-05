"""Handle extensionless portraits and spoken greetings without overwriting video work."""
from pathlib import Path
import json,hashlib,importlib.util,requests,concurrent.futures,base64,io
spec=importlib.util.spec_from_file_location('sync',Path(__file__).with_name('sync-cardland.py'));sync=importlib.util.module_from_spec(spec);spec.loader.exec_module(sync)
patches=sync.OUT/'media-patches';patches.mkdir(exist_ok=True)
def run(task):
 cid,a=task;digest=hashlib.sha256(a['source'].encode()).hexdigest();patch=patches/(cid+'-'+digest+'.json')
 if patch.exists():return 'cached'
 try:
  r=sync.get(a['source']);raw=r.content;assert len(raw)<=25*1024*1024
  if a['field']=='avatar_url':
   ext='.png' if raw.startswith(b'\x89PNG') else '.webp' if raw.startswith(b'RIFF') else '.jpg' if raw.startswith(b'\xff\xd8') else None
   if not ext:raise ValueError('Unknown image encoding')
   mime={'.png':'image/png','.webp':'image/webp','.jpg':'image/jpeg'}[ext]
   verdict=sync.classify([{'role':'system','content':sync.imageSystem},{'role':'user','content':[{'type':'image_url','image_url':{'url':'data:'+mime+';base64,'+base64.b64encode(raw).decode(),'detail':'low'}}]}])
  else:
   ext='.mp3';transcript=requests.post(sync.BASE+'/audio/transcriptions',headers={'Authorization':'Bearer '+sync.KEY},files={'file':('greeting.mp3',raw,'audio/mpeg')},data={'model':'gpt-4o-mini-transcribe'},timeout=90);transcript.raise_for_status()
   verdict=sync.classify([{'role':'system','content':sync.system},{'role':'user','content':json.dumps({'speechTranscript':transcript.json().get('text','')},ensure_ascii=False)}])
  if verdict.get('safe') is True:
   dest=sync.OUT/'media'/(digest+ext);dest.write_bytes(raw);update={**a,'status':'downloaded','path':'media/'+dest.name,'bytes':len(raw),'sha256':hashlib.sha256(raw).hexdigest(),'review':{'safe':True,'method':'image safety classification' if a['field']=='avatar_url' else 'ASR transcription safety classification'}}
  else:update={**a,'status':'excluded_by_media_review','reason':verdict.get('reason','content_review')}
  sync.save(patch,{'id':cid,'asset':update});return update['status']
 except Exception as e:return type(e).__name__
tasks=[]
for file in (sync.OUT/'records').glob('*.json'):
 c=json.loads(file.read_text(encoding='utf8'))
 tasks.extend((c['sourceId'],a) for a in c['assets'] if a['status']=='unsupported_media_type' and a['field']=='avatar_url' or a['status']=='requires_temporal_review' and a['field']=='greeting_speech_url')
with concurrent.futures.ThreadPoolExecutor(max_workers=4) as pool:
 for i,result in enumerate(pool.map(run,tasks),1):
  print('Additional media',i,'/',len(tasks),result,flush=True)
