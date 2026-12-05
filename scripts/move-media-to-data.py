"""Verified move of existing media to the mounted data disk; retain API paths."""
import os,paramiko,shlex

remote=r'''
from pathlib import Path
import subprocess,json,hashlib,os,pwd,time,shutil,urllib.request,sqlite3
base=Path('/var/lib/candy-mvp');mount=Path('/data');target=mount/'candy-mvp/materials'
assert mount.is_mount(),'Data disk is not mounted'
assert os.stat(mount).st_dev!=os.stat('/').st_dev,'Data target is on the system disk'
names=['public-assets','cardland-library','cardland-public','cardland-preview']
assert all((base/n).is_dir() for n in names)
if all((base/n).is_symlink() and (base/n).resolve()==target/n for n in names):
 print('Media already uses data disk');raise SystemExit(0)
assert all(not (base/n).is_symlink() for n in names),'Unexpected existing media links'
target.mkdir(parents=True,exist_ok=True)
assert not any((target/n).exists() for n in names),'Refusing to overwrite existing data-disk material'
assert shutil.disk_usage(mount).free>4*1024**3,'Insufficient free data-disk space'
user=pwd.getpwnam('candy-mvp');os.chown(target,user.pw_uid,user.pw_gid);target.chmod(0o750)
print('Copying media with hard-link preservation',flush=True)
subprocess.run(['rsync','-aH','--numeric-ids',*[str(base/n) for n in names],str(target)+'/'],check=True)
diff=subprocess.check_output(['rsync','-aHcn','--numeric-ids','--itemize-changes',*[str(base/n) for n in names],str(target)+'/'],text=True)
assert not diff.strip(),'Copy checksum verification failed: '+diff[:1000]
site=json.loads((target/'cardland-public/site.json').read_text())
for a in site['assets']:
 p=target/'public-assets'/a['path'].removeprefix('assets/')
 assert p.is_file() and p.stat().st_size==a['bytes'] and hashlib.sha256(p.read_bytes()).hexdigest()==a['sha256'],'Media hash mismatch'
print('Full directory checksums and '+str(len(site['assets']))+' media hashes verified',flush=True)
db=sqlite3.connect(base/'app.sqlite')
for attempt in range(45):
 count=db.execute("SELECT COUNT(*) FROM call_requests WHERE status IN ('queued','starting','active','ending')").fetchone()[0]
 if not count:break
 if attempt%10==0:print('Waiting for active calls to finish:',count,flush=True)
 time.sleep(3)
else:raise RuntimeError('Active calls still present; copy retained, no switch made')
db.close()
drop=Path('/etc/systemd/system/candy-mvp.service.d/media-disk.conf');drop.parent.mkdir(exist_ok=True)
oldDrop=drop.read_text() if drop.exists() else None
stamp=str(time.time_ns());backups={};subprocess.run(['systemctl','stop','candy-mvp'],check=True)
try:
 for name in names:
  src=base/name;backup=base/(name+'.before-data-'+stamp);src.rename(backup);backups[name]=backup;src.symlink_to(target/name,target_is_directory=True)
 drop.write_text('[Unit]\nRequiresMountsFor=/data/candy-mvp/materials\nConditionPathIsMountPoint=/data\n[Service]\nReadWritePaths=/data/candy-mvp/materials\n')
 subprocess.run(['systemctl','daemon-reload'],check=True);subprocess.run(['systemctl','start','candy-mvp'],check=True)
 for attempt in range(30):
  try:
   assert json.load(urllib.request.urlopen('http://127.0.0.1:4180/api/health',timeout=3))['ok'];break
  except Exception:time.sleep(.5)
 else:raise RuntimeError('Health check failed')
 for ext in ['.jpg','.mp4','.mp3']:
  a=next(a for a in site['assets'] if a['path'].endswith(ext));req=urllib.request.Request('http://127.0.0.1:4180/'+a['path'],headers={'Range':'bytes=0-31'})
  with urllib.request.urlopen(req,timeout=5) as response:assert response.status==206 and len(response.read())==32
 assert all((base/n).resolve()==target/n for n in names)
 assert os.stat(base/'public-assets').st_dev==os.stat(mount).st_dev
except Exception:
 subprocess.run(['systemctl','stop','candy-mvp'],check=False)
 for name,backup in backups.items():
  link=base/name
  if link.is_symlink():link.unlink()
  backup.rename(link)
 if oldDrop is None:drop.unlink(missing_ok=True)
 else:drop.write_text(oldDrop)
 subprocess.run(['systemctl','daemon-reload'],check=False);subprocess.run(['systemctl','start','candy-mvp'],check=False)
 raise
print('Service and image/video/audio access verified on data disk',flush=True)
for name,backup in backups.items():
 # Delete only the verified old copies, never the live link or data-disk target.
 assert backup.parent==base and backup.name==name+'.before-data-'+stamp and not backup.is_symlink()
 assert backup.resolve().parent==base.resolve() and backup.is_dir()
 shutil.rmtree(backup)
report={'target':str(target),'moved':names,'verifiedMedia':len(site['assets']),'systemFreeGB':round(shutil.disk_usage('/').free/1e9,2),'dataFreeGB':round(shutil.disk_usage(mount).free/1e9,2),'time':time.strftime('%Y-%m-%dT%H:%M:%SZ',time.gmtime())}
(target/'migration-report.json').write_text(json.dumps(report,indent=2));print(json.dumps(report))
'''
s=paramiko.SSHClient();s.set_missing_host_key_policy(paramiko.AutoAddPolicy())
s.connect(os.environ.get('DEPLOY_SSH_HOST','192.168.101.52'),username='semon',password=os.environ['DEPLOY_SSH_PASSWORD'],look_for_keys=False,allow_agent=False,timeout=15)
try:
 i,o,e=s.exec_command('sudo -n python3 -u -c '+shlex.quote(remote),timeout=600)
 for line in o:print(line.rstrip(),flush=True)
 error=e.read().decode()
 if error:print(error)
 assert o.channel.recv_exit_status()==0,'Data-disk migration failed'
finally:s.close()
