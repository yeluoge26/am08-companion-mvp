"""Report the source image actually submitted to Vidu by each isolated renderer."""
import os, shlex, paramiko
remote = r"""
from pathlib import Path
import json,urllib.request,subprocess,time
for port in (8796,8797):
    with urllib.request.urlopen(f'http://127.0.0.1:{port}/api/live/status',timeout=10) as r:
        if json.load(r).get('active'):raise RuntimeError('Renderer occupied; retry after call ends')
paths=[Path('/home/semon/apps')/name/'src/bridge.py' for name in ('candy-digital-human','candy-digital-human-2')]
old='        return await engine.start((body.model_dump(exclude_none=True) if body else {}))'
new='''        payload = body.model_dump(exclude_none=True) if body else {}
        result = await engine.start(payload)
        result["avatar_binding"] = {"image_uri": payload.get("image_uri"), "provider": "vidu", "model": engine.model}
        return result'''
for p in paths:
    text=p.read_text()
    if 'result["avatar_binding"]' not in text:
        if old not in text:raise RuntimeError('Unexpected renderer source')
        compile(text.replace(old,new),str(p),'exec')
backups={p:p.read_text() for p in paths}
try:
    for p,text in backups.items():
        p.with_suffix('.py.avatar-backup-'+str(int(time.time()))).write_text(text)
        p.write_text(text.replace(old,new))
    subprocess.run(['systemctl','restart','candy-digital-human','candy-digital-human-2'],check=True)
    time.sleep(3)
    for port in (8796,8797):
        with urllib.request.urlopen(f'http://127.0.0.1:{port}/api/live/status',timeout=10) as r:assert r.status==200
except Exception:
    for p,text in backups.items():p.write_text(text)
    subprocess.run(['systemctl','restart','candy-digital-human','candy-digital-human-2'],check=True)
    raise
print('Both renderers healthy; source image binding enabled')
"""
ssh=paramiko.SSHClient();ssh.load_system_host_keys()
ssh.connect(os.environ.get('RENDERER_HOST','192.168.101.51'),username='semon',password=os.environ['DEPLOY_SSH_PASSWORD'],look_for_keys=False,allow_agent=False,timeout=20)
try:
    _,out,err=ssh.exec_command('sudo -n python3 -c '+shlex.quote(remote),timeout=45)
    result=out.read().decode();error=err.read().decode()
    if out.channel.recv_exit_status():raise RuntimeError(error)
    print(result)
finally:ssh.close()
