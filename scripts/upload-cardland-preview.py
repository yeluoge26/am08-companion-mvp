"""Upload reviewed-for-preview drafts privately; no member publication or Git assets."""
from pathlib import Path
import os,json,tarfile,paramiko,shlex,time,re
root=Path(__file__).resolve().parents[1];source=root/'data/cardland-preview'
cards=json.loads((source/'preview.json').read_text(encoding='utf8'))
assert len(cards)==30 and len({c['sourceId'] for c in cards})==30
archive=root/'data/cardland-preview.tar.gz'
with tarfile.open(archive,'w:gz') as tar:
 tar.add(source/'preview.json',arcname='preview.json')
 for c in cards:
  assert re.fullmatch(r'[A-Za-z0-9_-]{1,80}',c['sourceId'])
  tar.add(source/'media'/(c['sourceId']+'.img'),arcname='media/'+c['sourceId']+'.img')
c=paramiko.SSHClient();c.set_missing_host_key_policy(paramiko.AutoAddPolicy());c.connect(os.environ.get('DEPLOY_SSH_HOST','192.168.101.52'),username='semon',password=os.environ['DEPLOY_SSH_PASSWORD'],look_for_keys=False,allow_agent=False,timeout=15)
remote='/tmp/candy-preview-'+str(time.time_ns())+'.tar.gz'
script=r'''
from pathlib import Path
import tarfile,os,pwd,time,shutil
archive=Path(ARCHIVE);base=Path('/var/lib/candy-mvp');base=(base/'cardland-preview').resolve().parent if (base/'cardland-preview').is_symlink() else base;target=base/'cardland-preview';stage=base/('cardland-preview-'+str(time.time_ns()));stage.mkdir(mode=0o700)
with tarfile.open(archive) as tar:tar.extractall(stage,filter='data')
uid=pwd.getpwnam('candy-mvp').pw_uid;gid=pwd.getpwnam('candy-mvp').pw_gid
for p in [stage,*stage.rglob('*')]:os.chown(p,uid,gid);p.chmod(0o700 if p.is_dir() else 0o600)
if target.exists():target.rename(base/('cardland-preview-previous-'+str(time.time_ns())))
stage.rename(target);archive.unlink();print('Uploaded 30 private samples; not published to members')
'''.replace('ARCHIVE',repr(remote))
try:
 with c.open_sftp() as s:s.put(str(archive),remote);s.chmod(remote,0o600)
 i,o,e=c.exec_command("sudo -S -p '' python3 -c "+shlex.quote(script),timeout=60);i.write(os.environ['DEPLOY_SSH_PASSWORD']+'\n');i.flush();output=o.read().decode();error=e.read().decode()
 if o.channel.recv_exit_status():raise RuntimeError(output+error)
 print(output.strip())
finally:c.close()
