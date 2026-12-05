"""Publish a built, explicitly authorized batch using existing verified data-disk assets."""
from pathlib import Path
import argparse,json,os,paramiko,shlex,tarfile

parser=argparse.ArgumentParser(description=__doc__)
parser.add_argument('--apply',action='store_true')
args=parser.parse_args()
root=Path(__file__).resolve().parents[1]
report=json.loads((root/'data/cardland-public-next/report.json').read_text(encoding='utf8'))
if not args.apply:
    print(json.dumps({'new':len(report['newPublishedIds']),'total':report['publishedCandidates'],'apply':False}));raise SystemExit(0)
archive=root/'data/prepared-publication.tar.gz'
with tarfile.open(archive,'w:gz') as tar:
    for name in ['site.json','personas.json','report.json']:
        tar.add(root/'data/cardland-public-next'/name,arcname=name)
remote=r'''
from pathlib import Path
import hashlib,json,os,pwd,shutil,sqlite3,subprocess,tarfile,time,urllib.request,uuid
base=Path('/var/lib/candy-mvp');library=(base/'cardland-library').resolve();public=(base/'cardland-public').resolve();assets=(base/'public-assets/cardland').resolve()
assert all(p.is_relative_to(Path('/data/candy-mvp/materials')) for p in [library,public,assets])
stamp=str(time.time_ns());stage=public.parent/('publication-'+stamp);stage.mkdir(mode=0o700)
with tarfile.open('/tmp/am08-prepared-publication.tar.gz') as tar:tar.extractall(stage,filter='data')
site=json.loads((stage/'site.json').read_text());report=json.loads((stage/'report.json').read_text());personas=json.loads((stage/'personas.json').read_text())
assert hashlib.sha256((public/'site.json').read_bytes()).hexdigest()==report['previousSiteSha256'],'Live catalogue changed; rebuild before publication'
old=json.loads((public/'site.json').read_text());oldids={c['id'] for c in old['characters']};newids=set(report['newPublishedIds'])
assert {c['id'] for c in site['characters']}==oldids|newids and not oldids&newids
assert len(site['characters'])==len(oldids)+len(newids)==report['publishedCandidates']
assert all(c==next(x for x in site['characters'] if x['id']==c['id']) for c in old['characters'])
assert all(cid in personas for cid in newids)
for item in site['assets']:
 name=Path(item['path']).name;assert item['path']=='assets/cardland/'+name
 src=library/'media'/name
 assert src.is_file() and src.stat().st_size==item['bytes'] and hashlib.sha256(src.read_bytes()).hexdigest()==item['sha256'],'Asset integrity check failed'
db=sqlite3.connect(base/'app.sqlite')
assert not any(db.execute('SELECT 1 FROM characters WHERE id=?',(cid,)).fetchone() for cid in newids),'New IDs already exist; reconcile instead of overwriting'
assert db.execute("SELECT COUNT(*) FROM call_requests WHERE status IN ('queued','starting','active','ending')").fetchone()[0]==0,'Active calls; retry when idle'
db.close()
backup=public.parent/('publication-backup-'+stamp);backup.mkdir(mode=0o700)
for name in ['site.json','personas.json','report.json']:shutil.copy2(public/name,backup/name)
user=pwd.getpwnam('candy-mvp')
subprocess.run(['systemctl','stop','candy-mvp'],check=True)
try:
 db=sqlite3.connect(base/'app.sqlite');snapshot=sqlite3.connect(backup/'app.sqlite');db.backup(snapshot);snapshot.close();db.close()
 for item in site['assets']:
  name=Path(item['path']).name;dst=assets/name
  if dst.exists():
   assert hashlib.sha256(dst.read_bytes()).hexdigest()==item['sha256'];continue
  os.link(library/'media'/name,dst)
 for name in ['site.json','personas.json','report.json']:
  src=stage/name;os.chown(src,user.pw_uid,user.pw_gid);src.chmod(0o600);os.replace(src,public/name)
 subprocess.run(['systemctl','start','candy-mvp'],check=True)
 for attempt in range(30):
  try:
   assert json.load(urllib.request.urlopen('http://127.0.0.1:4180/api/health',timeout=3))['ok'];break
  except Exception:time.sleep(.5)
 else:raise RuntimeError('Health check failed')
 db=sqlite3.connect(base/'app.sqlite')
 for cid in newids:
  row=db.execute('SELECT a.status,a.greeting,a.persona_fields,c.settings FROM character_admin a JOIN characters c ON c.id=a.character_id WHERE c.id=?',(cid,)).fetchone()
  assert row and row[0]=='published' and row[1] and json.loads(row[2]).get('level5') and json.loads(row[3]).get('prompt'),'Published persona missing'
 detail={'newIds':sorted(newids),'count':len(newids),'catalogTotal':len(site['characters']),'authorization':report['authorization'],'backup':str(backup)}
 db.execute('INSERT INTO audit VALUES(?,?,?,?,?,?)',(str(uuid.uuid4()),'operator-cli','characters.publish-prepared-batch',stamp,json.dumps(detail),time.strftime('%Y-%m-%dT%H:%M:%SZ',time.gmtime())));db.commit();db.close()
except Exception:
 subprocess.run(['systemctl','stop','candy-mvp'],check=False)
 for name in ['site.json','personas.json','report.json']:shutil.copy2(backup/name,public/name)
 db=sqlite3.connect(base/'app.sqlite')
 for cid in newids:db.execute("UPDATE character_admin SET status='draft' WHERE character_id=?",(cid,))
 db.commit();db.close();subprocess.run(['systemctl','start','candy-mvp'],check=False)
 raise
print(json.dumps({'newPublished':len(newids),'catalogTotal':len(site['characters']),'backup':str(backup),'verifiedAssets':len(site['assets'])}))
'''
ssh=paramiko.SSHClient();ssh.set_missing_host_key_policy(paramiko.AutoAddPolicy())
ssh.connect(os.environ.get('DEPLOY_SSH_HOST','192.168.101.52'),username=os.environ.get('DEPLOY_SSH_USER','semon'),password=os.environ['DEPLOY_SSH_PASSWORD'],look_for_keys=False,allow_agent=False,timeout=20)
try:
    with ssh.open_sftp() as sftp:sftp.put(str(archive),'/tmp/am08-prepared-publication.tar.gz')
    _,out,err=ssh.exec_command('sudo -n python3 -c '+shlex.quote(remote),timeout=180)
    output,error=out.read().decode(),err.read().decode()
    if out.channel.recv_exit_status():raise RuntimeError(output+error)
    print(output.strip())
finally:ssh.close()
# Promote the local manifest only after remote publication succeeds.
import shutil
backup=root/'data/cardland-public-before-publication'
backup.mkdir(exist_ok=True)
for name in ['site.json','personas.json','report.json']:
    shutil.copy2(root/'data/cardland-public'/name,backup/name)
    shutil.copy2(root/'data/cardland-public-next'/name,root/'data/cardland-public'/name)
