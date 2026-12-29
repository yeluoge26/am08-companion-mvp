"""Code-only rolling release; preserve assets, environment, TLS and live database."""
from pathlib import Path
import os, time, tarfile, paramiko, shlex, hashlib, json, subprocess, io

root = Path(__file__).resolve().parents[1]
release = '/opt/candy-mvp/releases/' + time.strftime('%Y%m%d-%H%M%S')
archive = root / 'data' / 'code-update.tar.gz'
# Package a committed revision, never unrelated local work or private runtime files.
revision=subprocess.check_output(['git','rev-parse',os.environ.get('DEPLOY_REVISION','HEAD')+'^{commit}'],cwd=root,text=True).strip()
names=subprocess.check_output(['git','ls-tree','-r','--name-only',revision],cwd=root,text=True).splitlines()
names=[n for n in names if ('/' not in n and n.endswith('.mjs')) or n in ['package.json','package-lock.json','scripts/warm-square.py','scripts/operator.mjs','scripts/health-check.mjs','scripts/apply-character-prompts.mjs','character-personas.json'] or (n.startswith('public/') and n.count('/')==1) or n.startswith('public/assets/demo/')]
retired={'wallet-signer.mjs','wallet-vault.mjs','wallet-policy.mjs'}
if retired.intersection(names):
    raise RuntimeError("Refusing retired wallet components")
manifest={'commit':revision,'files':{}}
with tarfile.open(archive, 'w:gz') as tar:
    for name in names:
        payload=subprocess.check_output(['git','show',revision+':'+name],cwd=root)
        if name.endswith(('.mjs','.js','.py')) and any(marker in payload.lower() for marker in
                (b'privatekey',b'private_key',b'signtransaction(',b'.trx.sign(',b'sendrawtransaction(',b'-----begin private key')):
            raise RuntimeError('Review signing or private key reference in '+name)
        manifest['files'][name]=hashlib.sha256(payload).hexdigest()
        info=tarfile.TarInfo('deployment-demo/'+Path(name).name if name.startswith('public/assets/demo/') else name);info.size=len(payload);info.mode=0o644;tar.addfile(info,io.BytesIO(payload))
    payload=json.dumps(manifest).encode(); info=tarfile.TarInfo('release.json'); info.size=len(payload);info.mode=0o644;tar.addfile(info,io.BytesIO(payload))
ssh = paramiko.SSHClient()
ssh.set_missing_host_key_policy(paramiko.AutoAddPolicy())
ssh_user=os.environ.get('DEPLOY_SSH_USER','semon')
ssh.connect(os.environ.get('DEPLOY_SSH_HOST','192.168.101.52'), username=ssh_user, password=os.environ['DEPLOY_SSH_PASSWORD'], look_for_keys=False, allow_agent=False, timeout=20)
def run(command):
    if ssh_user!='root':command="sudo -S -p '' sh -c "+shlex.quote(command)
    stdin, out, err = ssh.exec_command(command, timeout=180)
    if ssh_user!='root':stdin.write(os.environ['DEPLOY_SSH_PASSWORD']+'\n');stdin.flush()
    output = out.read().decode(); error = err.read().decode()
    if out.channel.recv_exit_status(): raise RuntimeError(output + error)
    return output.strip()
try:
    old = run('readlink -f /opt/candy-mvp/current')
    run('cd '+shlex.quote(old)+' && test ! -e wallet-signer.mjs && test ! -e wallet-vault.mjs && test ! -e wallet-policy.mjs')
    print(run('if systemctl cat candy-mvp-backup.service >/dev/null 2>&1; then systemctl start candy-mvp-backup.service; else cd /opt/candy-mvp/current && runuser -u candy-mvp -- env DATA_DIR=/var/lib/candy-mvp /usr/local/bin/node scripts/operator.mjs backup; fi && systemctl is-active candy-mvp'))
    run('mkdir '+shlex.quote(release)+' && cp -a /opt/candy-mvp/current/. '+shlex.quote(release)+'/')
    with ssh.open_sftp() as s: s.put(str(archive), '/tmp/candy-code-update.tar.gz')
    run('tar -xzf /tmp/candy-code-update.tar.gz -C '+shlex.quote(release)+' && mkdir -p '+shlex.quote(release+'/public/assets/demo')+' && cp -a '+shlex.quote(release+'/deployment-demo/.')+' '+shlex.quote(release+'/public/assets/demo/')+' && cd '+shlex.quote(release)+' && /usr/local/bin/node --check server.mjs && /usr/local/bin/node --check management.mjs && /usr/local/bin/node --check public/admin-ui.js')
    try:
        run('ln -sfn '+shlex.quote(release)+' /opt/candy-mvp/current && systemctl restart candy-mvp')
        time.sleep(1)
        print(run('systemctl is-active candy-mvp && curl -fsS --retry 8 --retry-connrefused --retry-delay 1 --max-time 5 http://127.0.0.1:4180/api/health'))
    except Exception:
        run('ln -sfn '+shlex.quote(old)+' /opt/candy-mvp/current && systemctl restart candy-mvp')
        raise
    print('Deployed:', release, '| Previous:', old, '| Uploaded bytes:', archive.stat().st_size)
finally:
    ssh.close()
