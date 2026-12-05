"""Upload the non-explicit archive and runtime catalogue with rollback copies."""
from pathlib import Path
import json,os,time,tarfile,paramiko,shlex
root=Path(__file__).resolve().parents[1];archive=root/'data/cardland-library-release.tar.gz'
assert (root/'data/cardland-public/site.json').exists()
latest=max(p.stat().st_mtime for folder in ['cardland-library','cardland-public'] for p in (root/'data'/folder).rglob('*') if p.is_file())
if not archive.exists() or archive.stat().st_mtime<latest:
 with tarfile.open(archive,'w:gz',compresslevel=1) as tar:
  for folder in ['cardland-library','cardland-public']:
   for p in (root/'data'/folder).rglob('*'):
    if p.is_file() and not p.name.endswith(('.tmp','.part')) and not (folder=='cardland-public' and 'media' in p.relative_to(root/'data'/folder).parts):tar.add(p,arcname=str(p.relative_to(root/'data')))
script=r'''
from pathlib import Path
import tarfile,os,pwd,time,shutil,json,sys
base=Path('/var/lib/candy-mvp');base=(base/'cardland-library').resolve().parent if (base/'cardland-library').is_symlink() else base;stage=base/('cardland-stage-'+str(time.time_ns()));stage.mkdir(mode=0o700)
with tarfile.open(fileobj=sys.stdin.buffer,mode='r|gz') as tar:tar.extractall(stage,filter='data')
report=json.loads((stage/'cardland-public/report.json').read_text());assert report['publishedCandidates']>0
site=json.loads((stage/'cardland-public/site.json').read_text());media=stage/'cardland-public/media';media.mkdir()
for asset in site['assets']:
 name=Path(asset['path']).name;src=stage/'cardland-library/media'/name;assert src.is_file();os.link(src,media/name)
user=pwd.getpwnam('candy-mvp')
for p in [stage,*stage.rglob('*')]:os.chown(p,user.pw_uid,user.pw_gid);p.chmod(0o700 if p.is_dir() else 0o600)
assets=Path('/opt/candy-mvp/current/public/assets').resolve();target=assets/'cardland';new=assets/('cardland-next-'+str(time.time_ns()))
shutil.copytree(stage/'cardland-public/media',new,copy_function=os.link)
for p in [new,*new.rglob('*')]:os.chown(p,user.pw_uid,user.pw_gid);p.chmod(0o755 if p.is_dir() else 0o644)
if target.exists():target.rename(assets/('cardland-previous-'+str(time.time_ns())))
new.rename(target)
for name in ['cardland-library','cardland-public']:
 target=base/name
 if target.exists():target.rename(base/(name+'-previous-'+str(time.time_ns())))
 (stage/name).rename(target)
stage.rmdir()
print(json.dumps({k:v for k,v in report.items() if k!='pending'}))
'''
s=paramiko.SSHClient();s.set_missing_host_key_policy(paramiko.AutoAddPolicy());s.connect(os.environ.get('DEPLOY_SSH_HOST','192.168.101.52'),username='semon',password=os.environ['DEPLOY_SSH_PASSWORD'],look_for_keys=False,allow_agent=False,timeout=15)
try:
 _,check,err=s.exec_command('sudo -n true');assert check.channel.recv_exit_status()==0,'Streaming upload requires the configured noninteractive sudo access'
 i,o,e=s.exec_command('sudo -n python3 -c '+shlex.quote(script),timeout=900)
 sent=0;last=0
 with archive.open('rb') as f:
  while chunk:=f.read(1024*1024):
   i.channel.sendall(chunk);sent+=len(chunk)
   if sent-last>=128*1024*1024:last=sent;print('Streamed MB',sent//1048576,'/',archive.stat().st_size//1048576,flush=True)
 i.channel.shutdown_write();print(o.read().decode());print(e.read().decode());assert o.channel.recv_exit_status()==0

except Exception:
 print(o.read().decode());print(e.read().decode());raise
finally:s.close()
