"""Incrementally upload private preparation material to the data disk; never publish."""
from pathlib import Path
import json
import hashlib
import io
import os
import paramiko
import shlex
import tarfile

ROOT = Path(__file__).resolve().parents[1]
ssh = paramiko.SSHClient()
ssh.set_missing_host_key_policy(paramiko.AutoAddPolicy())
ssh.connect(os.environ.get('DEPLOY_SSH_HOST','192.168.101.52'), username=os.environ.get('DEPLOY_SSH_USER','semon'), password=os.environ['DEPLOY_SSH_PASSWORD'], look_for_keys=False, allow_agent=False, timeout=20)


def run(code):
    _, out, err = ssh.exec_command('sudo -n python3 -c ' + shlex.quote(code), timeout=300)
    result, error = out.read().decode(), err.read().decode()
    if out.channel.recv_exit_status():
        raise RuntimeError(error)
    return result


try:
    current = json.loads(run("from pathlib import Path;import json,hashlib;p=Path('/var/lib/candy-mvp/cardland-library');print(json.dumps({str(x.relative_to(p)):hashlib.sha256(x.read_bytes()).hexdigest() if name=='records' else x.stat().st_size for name in ['records','personas','media'] for x in (p/name).glob('*') if x.is_file()}))"))
    archive = ROOT / 'data/preparation-delta.tar.gz'
    count = 0
    replacements = {}
    with tarfile.open(archive,'w:gz',compresslevel=1) as tar:
        tar.add(ROOT/'data/cardland-preparation/index.json',arcname='preparation/index.json')
        for file in (ROOT/'data/cardland-preparation/checks').glob('*.json'):
            tar.add(file,arcname='preparation/checks/'+file.name)
        for folder in ['records','personas','media']:
            for file in (ROOT/'data/cardland-library'/folder).glob('*'):
                relative = folder+'/'+file.name
                if not file.is_file() or file.name.endswith(('.tmp','.part')):
                    continue
                changed = folder == 'records' and relative in current and hashlib.sha256(file.read_bytes()).hexdigest() != current[relative]
                if relative not in current or changed:
                    tar.add(file,arcname='library/'+relative)
                    count += 1
                    if changed:
                        replacements[relative] = current[relative]
        content = json.dumps(replacements).encode()
        info = tarfile.TarInfo('replacements.json'); info.size = len(content)
        tar.addfile(info, io.BytesIO(content))
    with ssh.open_sftp() as sftp:
        sftp.put(str(archive),'/tmp/am08-preparation-delta.tar.gz')
    result = run(r'''
from pathlib import Path
import tarfile,time,json,os,pwd,shutil,hashlib
base=Path('/data/candy-mvp/materials').resolve()
library=Path('/var/lib/candy-mvp/cardland-library').resolve()
preparation=Path('/var/lib/candy-mvp/cardland-preparation').resolve()
assert library.is_relative_to(base) and preparation.is_relative_to(base)
stage=base/('prep-delta-'+str(time.time_ns()));stage.mkdir(mode=0o700)
with tarfile.open('/tmp/am08-preparation-delta.tar.gz') as tar:tar.extractall(stage,filter='data')
rows=json.loads((stage/'preparation/index.json').read_text());assert isinstance(rows,list) and rows
user=pwd.getpwnam('candy-mvp');added=0;updated=0
replacements=json.loads((stage/'replacements.json').read_text())
for relative,expected in replacements.items():
 dst=library/relative
 assert dst.resolve().is_relative_to(library)
 assert dst.is_file() and hashlib.sha256(dst.read_bytes()).hexdigest()==expected,'Archive changed during upload; retry'
for src in (stage/'library').rglob('*') if (stage/'library').exists() else []:
 if not src.is_file():continue
 dst=library/src.relative_to(stage/'library')
 assert dst.resolve().is_relative_to(library)
 if dst.exists():
  if str(src.relative_to(stage/'library')) not in replacements:continue
  backup=stage/'previous'/src.relative_to(stage/'library');backup.parent.mkdir(parents=True,exist_ok=True);shutil.copy2(dst,backup);updated+=1
 dst.parent.mkdir(parents=True,exist_ok=True);os.replace(src,dst);os.chown(dst,user.pw_uid,user.pw_gid);dst.chmod(0o600);added+=1
if (preparation/'index.json').exists():shutil.copy2(preparation/'index.json',preparation/('index-backup-'+str(time.time_ns())+'.json'))
for src in (stage/'preparation').rglob('*'):
 if not src.is_file():continue
 dst=preparation/src.relative_to(stage/'preparation');dst.parent.mkdir(parents=True,exist_ok=True)
 os.replace(src,dst);os.chown(dst,user.pw_uid,user.pw_gid);dst.chmod(0o600)
for folder in [preparation,preparation/'checks']:
 if folder.exists():os.chown(folder,user.pw_uid,user.pw_gid);folder.chmod(0o700)
print(json.dumps({'directory':len(rows),'writtenPrivateFiles':added,'updatedRecords':updated,'publicCatalogueChanged':False}))
''')
    print(result.strip(), '| uploaded bytes:', archive.stat().st_size, '| candidates:', count)
finally:
    ssh.close()
