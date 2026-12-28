"""Install private node endpoints and the call upload reverse-proxy limit."""
import os,json,base64,paramiko,shlex
from pathlib import Path
root=Path(__file__).resolve().parents[1]
a=json.loads((root/'data/digital-human-access.json').read_text())
auth='Basic '+base64.b64encode((a['username']+':'+a['password']).encode()).decode()
nodes=[{'url':a['url'],'auth':auth},{'url':a['url'].replace('/candy-bridge','/candy-bridge-2'),'auth':auth}]
script=r'''
from pathlib import Path
import json,subprocess
p=Path('/etc/candy-mvp.env');before=p.read_text()
backup=p.with_name('candy-mvp.env.before-call-pool')
if not backup.exists():backup.write_text(before);backup.chmod(0o600)
lines=[line for line in before.splitlines() if not line.startswith('DIGITAL_HUMAN_NODES=')]
lines.append('DIGITAL_HUMAN_NODES='+repr(json.dumps(NODE_DEFINITIONS)))
p.write_text('\n'.join(lines)+'\n');p.chmod(0o600)
site=Path('/etc/nginx/sites-available/am08.one');s=site.read_text();site_before=s
if not site.with_suffix('.before-call-pool').exists():site.with_suffix('.before-call-pool').write_text(s)
location='''+repr('''
 location ^~ /api/calls/ {
  client_max_body_size 3m;
  proxy_pass http://127.0.0.1:4180;
  proxy_set_header Host $host;
  proxy_set_header X-Real-IP $remote_addr;
  proxy_set_header X-Forwarded-Proto $scheme;
  proxy_read_timeout 180s;
  proxy_buffering off;
 }
''')+r'''
if 'location ^~ /api/calls/' not in s:
 pos=s.find('location /');assert pos>=0
 s=s[:pos]+location+s[pos:]
if 'location ^~ /api/voice-calls/' not in s:
 pos=s.find('location /');assert pos>=0
 s=s[:pos]+location.replace('/api/calls/','/api/voice-calls/')+s[pos:]
if 'location = /api/calls {' not in s:
 pos=s.find('location /');assert pos>=0
 s=s[:pos]+location.replace('^~ /api/calls/','= /api/calls').replace('client_max_body_size 3m;', '')+s[pos:]
site.write_text(s)
try:subprocess.run(['nginx','-t'],check=True)
except:site.write_text(site_before);p.write_text(before);raise
subprocess.run(['systemctl','reload','nginx'],check=True)
print('Private nodes configured; call upload limit 3 MB; restart with committed release')
'''
script=script.replace('NODE_DEFINITIONS',repr(nodes))
s=paramiko.SSHClient();s.set_missing_host_key_policy(paramiko.AutoAddPolicy());s.connect(os.environ.get('DEPLOY_SSH_HOST','192.168.101.52'),username=os.environ.get('DEPLOY_SSH_USER','semon'),password=os.environ['DEPLOY_SSH_PASSWORD'],look_for_keys=False,allow_agent=False,timeout=15)
try:
 with s.open_sftp() as ftp:
  with ftp.open('/tmp/candy-pool-config.py','w') as f:f.write(script)
  ftp.chmod('/tmp/candy-pool-config.py',0o600)
 i,o,e=s.exec_command("sudo -S -p '' python3 /tmp/candy-pool-config.py",timeout=60);i.write(os.environ['DEPLOY_SSH_PASSWORD']+'\n');i.flush();print(o.read().decode());print(e.read().decode())
 if o.channel.recv_exit_status():raise RuntimeError('Production configuration failed')
finally:
 with s.open_sftp() as ftp:ftp.remove('/tmp/candy-pool-config.py')
 s.close()
