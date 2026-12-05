"""Refresh private preparation payloads without changing any publication/review state."""
from pathlib import Path
import csv
import json
import re

ROOT = Path(__file__).resolve().parents[1]
DATA = ROOT / 'data'
site = json.loads((DATA / 'cardland-public/site.json').read_text(encoding='utf-8'))
published = {c['id'][3:]: c for c in site['characters']}
audit_file = DATA / 'content-evidence-audit/results.json'
audits = {r['id']: r for r in json.loads(audit_file.read_text(encoding='utf-8'))} if audit_file.exists() else {}
entries = []
for row in csv.DictReader((DATA / 'cardland-user-export/directory-review.csv').open(encoding='utf-8-sig')):
    cid = row['id']
    def read(relative):
        file = DATA / relative
        return json.loads(file.read_text(encoding='utf-8')) if file.exists() else None
    record = read(f'cardland-library/records/{cid}.json')
    persona = read(f'cardland-library/personas/{cid}.json')
    check = read(f'cardland-preparation/checks/{cid}.json')
    recheck = read(f'cardland-recheck/text/{cid}.json')
    portrait_review = read(f'cardland-recheck/portraits/{cid}.json')
    existing = published.get(cid)
    source = (record or {}).get('sourceRecord', {})
    gender = existing['gender'] if existing else source.get('gender') or 'unspecified'
    orientation = existing['settings'].get('orientation', 'unspecified') if existing else 'unspecified'
    if not existing:
        match = re.search(r'性取向\s*[:：]\s*(异性恋|双性恋|泛性恋|无性恋|男同性恋|女同性恋|heterosexual|bisexual|pansexual|asexual|lesbian|gay)', source.get('summary') or '', re.I)
        if match:
            value = match.group(1).lower()
            orientation = {'异性恋':'heterosexual','双性恋':'bisexual','泛性恋':'pansexual','无性恋':'asexual','男同性恋':'gay','女同性恋':'lesbian'}.get(value, value)
    media = [{k: a.get(k) for k in ['field','path','bytes','sha256']} for a in (record or {}).get('assets', []) if a.get('status') == 'downloaded' and a.get('path')]
    pending = [{k:a.get(k) for k in ['field','status','reason','error']} for a in (record or {}).get('assets', []) if a.get('status') != 'downloaded']
    content = audits.get(cid) or ({'classification':check.get('category','uncertain'),'rationale':check.get('reason','待人工审核'),'evidence':check.get('evidence',[])} if check else {'classification':'unreviewed','rationale':'尚未完成独立内容核验，源站标签不是证据。'})
    if recheck:
        content = {'classification':recheck.get('category','uncertain'),'rationale':recheck.get('reason','待人工审核'),'evidence':recheck.get('evidence',[]),'method':recheck.get('method'),'capturedUtc':recheck.get('capturedUtc')}
    entries.append({'sourceId':cid,'name':row['name'],'sourceR18':row['source_r18']=='True',
                    'metadataState':'archived' if record else 'directory_only',
                    'promptState':'draft' if persona else 'missing',
                    'mediaState':'reviewed_assets' if existing else 'partial' if media else 'pending',
                    'media':media,'mediaPending':pending,
                    'publishedCharacterId':existing['id'] if existing else None,
                    'gender':gender,'orientation':orientation,
                    'style':existing['style'] if existing else (record or {}).get('review',{}).get('style','Other'),
                    'persona':persona,'sourceSummary':existing['description'] if existing else source.get('summary',''),
                    'contentReview':content,'portraitReview':portrait_review})
out = DATA / 'cardland-preparation/index.json'
out.parent.mkdir(exist_ok=True)
temp = out.with_suffix('.tmp')
temp.write_text(json.dumps(entries,ensure_ascii=False),encoding='utf-8')
temp.replace(out)
print(json.dumps({'directory':len(entries),'archived':sum(x['metadataState']=='archived' for x in entries),'personas':sum(x['promptState']=='draft' for x in entries),'rolesWithMedia':sum(bool(x['media']) for x in entries),'existingPublished':len(published)}))
