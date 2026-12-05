"""Classify visual style only; never infer gender or orientation from portraits."""
from pathlib import Path
import json,concurrent.futures,importlib.util,base64
spec=importlib.util.spec_from_file_location('sync',Path(__file__).with_name('sync-cardland.py'));sync=importlib.util.module_from_spec(spec);spec.loader.exec_module(sync)
out=sync.OUT/'styles';out.mkdir(exist_ok=True)
def run(file):
 c=json.loads(file.read_text(encoding='utf8'));target=out/(c['sourceId']+'.json')
 if target.exists():return 'cached'
 a=next((a for a in c['assets'] if a['field']=='avatar_url' and a['status']=='downloaded'),None)
 if not a:return 'no_portrait'
 try:
  raw=(sync.OUT/a['path']).read_bytes();mime='image/png' if raw.startswith(b'\x89PNG') else 'image/webp' if raw.startswith(b'RIFF') else 'image/jpeg'
  result=sync.classify([{'role':'system','content':'Classify artwork style only. Return JSON {style:"Anime"|"Realistic"|"Illustration"|"Other"}. Anime includes anime/donghua/manga-styled drawing; Realistic means photos or photorealistic rendering; Illustration is other drawn art; Other is text/symbols/scenery or uncertain style. Never infer gender, identity, age or sexual orientation.'},{'role':'user','content':[{'type':'image_url','image_url':{'url':'data:'+mime+';base64,'+base64.b64encode(raw).decode(),'detail':'low'}}]}]);assert result['style'] in ['Anime','Realistic','Illustration','Other'];sync.save(target,result);return 'ready'
 except Exception as e:return type(e).__name__
files=sorted((sync.OUT/'records').glob('*.json'))
with concurrent.futures.ThreadPoolExecutor(max_workers=4) as pool:
 for i,result in enumerate(pool.map(run,files),1):
  if i%40==0:print('Visual styles',i,'/',len(files),result,flush=True)
