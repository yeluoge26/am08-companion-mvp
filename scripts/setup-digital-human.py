"""Provision a separate renderer; never expose operator APIs to members."""
import os,json,secrets,paramiko
from pathlib import Path
root=Path(__file__).resolve().parents[1];accessfile=root/'data/digital-human-access.json'
access=json.loads(accessfile.read_text()) if accessfile.exists() else {'url':'https://fifa26.buzz/candy-bridge','username':'candy-bridge','password':secrets.token_urlsafe(36)}
accessfile.write_text(json.dumps(access),encoding='utf8')
source=r"""
import pathlib,shutil,json,subprocess,os,pwd,grp
src=pathlib.Path('/home/semon/apps/cyber-xiaoya-live');dst=pathlib.Path('/home/semon/apps/candy-digital-human');dst.mkdir(exist_ok=True,mode=0o700)
shutil.copytree(src/'src',dst/'src',dirs_exist_ok=True,ignore=shutil.ignore_patterns('__pycache__','*.pyc'))
for name in ['LICENSE','NOTICE','requirements.txt']:shutil.copyfile(src/name,dst/name)
for name in ['audio','refs','stage','data','personas','logs']:(dst/name).mkdir(exist_ok=True)
(dst/'data/choreo.json').write_text('{"enabled":false,"groups":[]}')
cfg=json.loads((dst/'config.json' if (dst/'config.json').exists() else src/'config.json').read_text());cfg['avatar']={'avatar_id':'','image_uri':None};cfg['action']={'enabled':False};cfg['patrons']={'enabled':False};cfg['gift_batch']={'enabled':False};cfg['gift_vip']={'enabled':False};cfg['danmaku_cmd']={'enabled':False};cfg['session']={'max_duration_seconds':120,'idle_timeout_seconds':60,'idle_chat_seconds':0,'greeting':''};cfg['rtc']['managed_recording']=False;cfg['rtc']['managed_provider']='trtc';cfg['llm']['system_prompt']='This service only renders approved Candy AI replies.'
key=cfg['llm'].get('key_file')
if key and not pathlib.Path(key).is_absolute():cfg['llm']['key_file']=str(src/key)
(dst/'config.json').write_text(json.dumps(cfg));(dst/'config.json').chmod(0o600)
uid=pwd.getpwnam('semon').pw_uid;gid=pwd.getpwnam('semon').pw_gid
for path in [dst,*dst.rglob('*')]:os.chown(path,uid,gid)
unit='[Unit]\nDescription=Candy isolated digital human renderer\nAfter=network-online.target\n[Service]\nUser=semon\nGroup=semon\nWorkingDirectory='+str(dst)+'\nExecStart='+str(src/'.venv/bin/python')+' -m src.main --host 127.0.0.1 --port 8796 --no-browser\nRestart=on-failure\nUMask=0077\nNoNewPrivileges=true\n[Install]\nWantedBy=multi-user.target\n'
pathlib.Path('/etc/systemd/system/candy-digital-human.service').write_text(unit)
a=json.loads(pathlib.Path('/tmp/candy-bridge-access.json').read_text())
passwordHash=subprocess.check_output(['openssl','passwd','-apr1','-stdin'],input=a['password'].encode()).decode().strip();auth=pathlib.Path('/etc/nginx/candy-bridge.htpasswd');auth.write_text(a['username']+':'+passwordHash+'\n');os.chown(auth,0,grp.getgrnam('www-data').gr_gid);auth.chmod(0o640)
site=pathlib.Path('/etc/nginx/sites-available/fifa26.buzz');s=site.read_text();before=s
location='''
 location ~ ^/candy-bridge/(api/(live/(start|status|stop)|interrupt|say|call/transcribe|tts/preview|health))$ {
  auth_basic "Candy renderer";
  auth_basic_user_file /etc/nginx/candy-bridge.htpasswd;
  rewrite ^/candy-bridge/(.*)$ /$1 break;
  proxy_pass http://127.0.0.1:8796;
  proxy_read_timeout 65s;
  proxy_buffering off;
 }
 location /candy-bridge/ { return 404; }
'''
if 'location /candy-bridge/' not in s:s=s.replace(' location / {\n  proxy_pass',location+' location / {\n  proxy_pass')
assert '127.0.0.1:8796' in s
backup=site.with_suffix('.before-candy')
if not backup.exists():backup.write_text(before)
site.write_text(s)
try:subprocess.run(['nginx','-t'],check=True)
except:site.write_text(before);raise
for args in [['systemctl','daemon-reload'],['systemctl','enable','--now','candy-digital-human'],['systemctl','reload','nginx']]:subprocess.run(args,check=True)
print('Isolated renderer provisioned on loopback port 8796')
"""
c=paramiko.SSHClient();c.set_missing_host_key_policy(paramiko.AutoAddPolicy());c.connect('192.168.101.51',username='semon',password=os.environ['XIAOYA_SSH_PASSWORD'],look_for_keys=False,allow_agent=False,timeout=15)
try:
 with c.open_sftp() as s:
  for name,value in [('candy-bridge-access.json',json.dumps(access)),('candy-bridge-setup.py',source)]:
   with s.open('/tmp/'+name,'w') as f:f.write(value)
   s.chmod('/tmp/'+name,0o600)
 i,o,e=c.exec_command('sudo -S -p "" python3 /tmp/candy-bridge-setup.py',timeout=120);i.write(os.environ['XIAOYA_SSH_PASSWORD']+'\n');i.flush();output=o.read().decode();error=e.read().decode();print(output);print(error)
 if o.channel.recv_exit_status():raise RuntimeError('Renderer setup failed')
finally:
 with c.open_sftp() as s:
  for name in ['candy-bridge-access.json','candy-bridge-setup.py']:
   try:s.remove('/tmp/'+name)
   except OSError:pass
 c.close()
