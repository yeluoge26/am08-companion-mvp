"""Review short source videos privately; failed/uncertain clips are not published."""
import importlib.util,json,subprocess,hashlib,base64,tempfile
from pathlib import Path
spec=importlib.util.spec_from_file_location('sync',Path(__file__).with_name('sync-cardland.py'));sync=importlib.util.module_from_spec(spec);spec.loader.exec_module(sync)
for record in sorted((sync.OUT/'records').glob('*.json')):
 c=json.loads(record.read_text(encoding='utf8'));changed=False
 for a in c['assets']:
  if a['status']!='requires_temporal_review' or not a['source'].split('?')[0].endswith('.mp4'):continue
  digest=hashlib.sha256(a['source'].encode()).hexdigest();target=sync.OUT/'media'/(digest+'.mp4');report=sync.OUT/'reviews'/(digest+'-video.json')
  try:
   if report.exists():verdict=json.loads(report.read_text(encoding='utf8'))
   else:
    with tempfile.TemporaryDirectory(prefix='am08-media-review-') as folder:
     folder=Path(folder);clip=folder/'clip.mp4';r=sync.get(a['source'],stream=True);size=0
     with clip.open('wb') as f:
      for chunk in r.iter_content(65536):
       size+=len(chunk)
       if size>50*1024*1024:raise ValueError('Clip size limit exceeded')
       f.write(chunk)
     info=json.loads(subprocess.check_output(['ffprobe','-v','quiet','-show_format','-show_streams','-of','json',str(clip)]));duration=float(info['format'].get('duration',0));assert 0<duration<=120
     # Timestamped frames at 2 fps. Preserve coverage explicitly, never claim manual review.
     subprocess.run(['ffmpeg','-hide_banner','-loglevel','error','-i',str(clip),'-vf','fps=2,scale=384:-2','-q:v','5',str(folder/'frame-%04d.jpg')],check=True,timeout=60)
     frames=sorted(folder.glob('frame-*.jpg'));assert frames
     verdict={'safe':True,'duration':duration,'frameCount':len(frames),'method':'automated 2fps frame safety classification','audioReviewed':False}
     if any(s['codec_type']=='audio' for s in info['streams']):
      verdict.update(safe=False,reason='audio_review_required')
     else:
      for start in range(0,len(frames),12):
       content=[{'type':'text','text':'These frames are consecutive samples of one clip. Reject if ANY frame is unsafe or uncertain.'}]+[{'type':'image_url','image_url':{'url':'data:image/jpeg;base64,'+base64.b64encode(p.read_bytes()).decode(),'detail':'low'}} for p in frames[start:start+12]]
       result=sync.classify([{'role':'system','content':sync.imageSystem},{'role':'user','content':content}])
       if result.get('safe') is not True:verdict.update(safe=False,reason=result.get('reason','visual_review'));break
     if verdict['safe']:target.write_bytes(clip.read_bytes())
     sync.save(report,verdict)
   if verdict.get('safe') and target.exists():a.update(status='downloaded',path='media/'+target.name,bytes=target.stat().st_size,sha256=hashlib.sha256(target.read_bytes()).hexdigest(),review=verdict)
   else:a.update(status='excluded_by_video_review',reason=verdict.get('reason','review_required'))
   changed=True;print(c['sourceId'],a['status'],flush=True)
  except Exception as e:print(c['sourceId'],'video retry pending',type(e).__name__,flush=True)
 if changed:sync.save(record,c)
