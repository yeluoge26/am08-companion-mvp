"""Expose the existing TTS-only route through the authenticated bridge."""
import os, shlex, paramiko

remote = r'''
from pathlib import Path
import subprocess,time
p=Path('/etc/nginx/sites-available/fifa26.buzz')
before=p.read_text()
after=before.replace('|call/transcribe|health)', '|call/transcribe|tts/preview|health)')
if after!=before:
    p.with_name(p.name+'.voice-backup-'+str(int(time.time()))).write_text(before)
    p.write_text(after)
    try:
        subprocess.run(['nginx','-t'],check=True)
        subprocess.run(['systemctl','reload','nginx'],check=True)
    except Exception:
        p.write_text(before)
        subprocess.run(['nginx','-t'],check=True)
        subprocess.run(['systemctl','reload','nginx'],check=True)
        raise
assert 'tts/preview' in p.read_text()
print('Authenticated TTS route enabled; renderer processes unchanged')
'''
ssh=paramiko.SSHClient();ssh.load_system_host_keys()
ssh.connect(os.environ.get('RENDERER_HOST','192.168.101.51'),username='semon',password=os.environ['DEPLOY_SSH_PASSWORD'],look_for_keys=False,allow_agent=False,timeout=20)
try:
    _,out,err=ssh.exec_command('sudo -n python3 -c '+shlex.quote(remote),timeout=30)
    result=out.read().decode();error=err.read().decode()
    if out.channel.recv_exit_status():raise RuntimeError(error)
    print(result)
finally:ssh.close()
