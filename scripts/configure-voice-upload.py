"""Allow bounded voice WAV uploads, using the existing authenticated API proxy."""
import os,shlex,paramiko
remote=r'''
from pathlib import Path
import re,time,subprocess
p=Path('/etc/nginx/sites-enabled/am08.one').resolve()
before=p.read_text()
if 'location ^~ /api/voice-calls/' not in before:
    block=re.search(r'location \^~ /api/calls/ \{[^}]+\}',before)
    if not block:raise RuntimeError('Expected call proxy configuration is missing')
    after=before[:block.start()]+block.group().replace('/api/calls/','/api/voice-calls/')+'\n '+before[block.start():]
    p.with_name(p.name+'.voice-upload-backup-'+str(int(time.time()))).write_text(before)
    p.write_text(after)
    try:
        subprocess.run(['nginx','-t'],check=True)
        subprocess.run(['systemctl','reload','nginx'],check=True)
    except Exception:
        p.write_text(before)
        subprocess.run(['nginx','-t'],check=True)
        subprocess.run(['systemctl','reload','nginx'],check=True)
        raise
print('Voice route upload limit matches video route; general request limit unchanged')
'''
ssh=paramiko.SSHClient();ssh.set_missing_host_key_policy(paramiko.AutoAddPolicy())
ssh.connect(os.environ.get('DEPLOY_SSH_HOST','192.168.101.52'),username=os.environ.get('DEPLOY_SSH_USER','semon'),password=os.environ['DEPLOY_SSH_PASSWORD'],look_for_keys=False,allow_agent=False,timeout=20)
try:
    _,out,err=ssh.exec_command('sudo -n python3 -c '+shlex.quote(remote),timeout=30)
    output=out.read().decode();error=err.read().decode()
    if out.channel.recv_exit_status():raise RuntimeError(error)
    print(output)
finally:ssh.close()
