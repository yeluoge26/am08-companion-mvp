"""Add a second isolated renderer and serialize the shared TTS provider."""
import os, paramiko
from pathlib import Path

remote = r"""
import pathlib, shutil, json, subprocess, os, pwd
base=pathlib.Path('/home/semon/apps')
first=base/'candy-digital-human'; second=base/'candy-digital-human-2'
original=base/'cyber-xiaoya-live'
second.mkdir(exist_ok=True,mode=0o700)
shutil.copytree(first/'src',second/'src',dirs_exist_ok=True,ignore=shutil.ignore_patterns('__pycache__','*.pyc'))
for name in ['LICENSE','NOTICE','requirements.txt']:shutil.copyfile(first/name,second/name)
for name in ['audio','refs','stage','data','personas','logs']:(second/name).mkdir(exist_ok=True)
(second/'data/choreo.json').write_text('{"enabled":false,"groups":[]}')
cfg=json.loads((second/'config.json' if (second/'config.json').exists() else first/'config.json').read_text())
(second/'config.json').write_text(json.dumps(cfg));(second/'config.json').chmod(0o600)
proxy=base/'candy-tts-queue';proxy.mkdir(exist_ok=True,mode=0o700)
provider=json.loads((first/'config.json').read_text())['tts']['base_url']
if '127.0.0.1:8798' not in provider:(proxy/'provider.json').write_text(json.dumps({'url':provider}));(proxy/'provider.json').chmod(0o600)
(proxy/'app.py').write_text('''import asyncio,json
from pathlib import Path
import httpx
from fastapi import FastAPI,Request,Response
app=FastAPI();slot=asyncio.Semaphore(1)
base=json.loads(Path("provider.json").read_text())["url"].rstrip("/")
@app.post("/v1/audio/speech")
async def speech(request:Request):
    body=await request.body()
    if len(body)>128000:return Response(status_code=413)
    headers={k:v for k,v in request.headers.items() if k.lower() in ("authorization","content-type")}
    async with slot:
        try:
            async with httpx.AsyncClient(timeout=45) as client:
                result=await client.post(base+"/audio/speech",content=body,headers=headers)
            return Response(result.content,status_code=result.status_code,media_type=result.headers.get("content-type","application/octet-stream"))
        except httpx.HTTPError:return Response(status_code=502)
''')
for folder in [first,second]:
    p=folder/'config.json';c=json.loads(p.read_text());c['tts']['base_url']='http://127.0.0.1:8798/v1';p.write_text(json.dumps(c));p.chmod(0o600)
def unit(name,folder,command):
    pathlib.Path('/etc/systemd/system/'+name+'.service').write_text('[Unit]\nDescription='+name+'\nAfter=network-online.target\n[Service]\nUser=semon\nGroup=semon\nWorkingDirectory='+str(folder)+'\nExecStart='+str(original/'.venv/bin/python')+' '+command+'\nRestart=on-failure\nUMask=0077\nNoNewPrivileges=true\n[Install]\nWantedBy=multi-user.target\n')
unit('candy-tts-queue',proxy,'-m uvicorn app:app --host 127.0.0.1 --port 8798')
unit('candy-digital-human-2',second,'-m src.main --host 127.0.0.1 --port 8797 --no-browser')
user=pwd.getpwnam('semon')
for folder in [second,proxy]:
    for p in [folder,*folder.rglob('*')]:os.chown(p,user.pw_uid,user.pw_gid)
site=pathlib.Path('/etc/nginx/sites-available/fifa26.buzz');before=site.read_text()
location='''
 location ~ ^/candy-bridge-2/(api/(live/(start|status|stop)|interrupt|say|call/transcribe|tts/preview|health))$ {
  auth_basic "Candy renderer";
  auth_basic_user_file /etc/nginx/candy-bridge.htpasswd;
  client_max_body_size 3m;
  rewrite ^/candy-bridge-2/(.*)$ /$1 break;
  proxy_pass http://127.0.0.1:8797;
  proxy_read_timeout 65s;
  proxy_buffering off;
 }
 location /candy-bridge-2/ { return 404; }
'''
after=before if 'location /candy-bridge-2/' in before else before.replace(' location /candy-bridge/ { return 404; }', ' location /candy-bridge/ { return 404; }\n'+location)
assert '127.0.0.1:8797' in after
if not site.with_suffix('.before-pool').exists():site.with_suffix('.before-pool').write_text(before)
site.write_text(after)
try:subprocess.run(['nginx','-t'],check=True)
except:site.write_text(before);raise
for args in [['systemctl','daemon-reload'],['systemctl','enable','--now','candy-tts-queue','candy-digital-human-2'],['systemctl','restart','candy-digital-human'],['systemctl','reload','nginx']]:subprocess.run(args,check=True)
print('Second renderer and shared TTS queue installed; original Xiaoya unchanged')
"""
s=paramiko.SSHClient();s.set_missing_host_key_policy(paramiko.AutoAddPolicy())
s.connect(os.environ.get('XIAOYA_SSH_HOST','192.168.101.51'),username='semon',password=os.environ['XIAOYA_SSH_PASSWORD'],look_for_keys=False,allow_agent=False,timeout=15)
try:
 with s.open_sftp() as ftp:
  with ftp.open('/tmp/candy-pool-setup.py','w') as f:f.write(remote)
  ftp.chmod('/tmp/candy-pool-setup.py',0o600)
 i,o,e=s.exec_command("sudo -S -p '' python3 /tmp/candy-pool-setup.py",timeout=120);i.write(os.environ['XIAOYA_SSH_PASSWORD']+'\n');i.flush();print(o.read().decode());print(e.read().decode())
 if o.channel.recv_exit_status():raise RuntimeError('Pool setup failed')
finally:
 with s.open_sftp() as ftp:ftp.remove('/tmp/candy-pool-setup.py')
 s.close()
