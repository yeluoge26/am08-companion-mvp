"""Read-only integrity and duplicate-draft audit; does not approve or publish roles."""
from pathlib import Path
from collections import Counter, defaultdict
import hashlib
import json

ROOT = Path(__file__).resolve().parents[1]
library = ROOT / 'data/cardland-library'
records = {p.stem: json.loads(p.read_text(encoding='utf8')) for p in (library/'records').glob('*.json')}
personas = {p.stem: json.loads(p.read_text(encoding='utf8')) for p in (library/'personas').glob('*.json')}
issues, duplicates = [], {}
for field in ['background', 'personality', 'speech', 'greeting']:
    groups = defaultdict(list)
    for cid, persona in personas.items():
        value = persona.get(field)
        if not isinstance(value, str) or len(value.strip()) < 20:
            issues.append({'id': cid, 'issue': 'invalid_persona_field', 'field': field})
        else:
            groups[''.join(value.split())].append(cid)
    duplicates[field] = [ids for ids in groups.values() if len(ids) > 1]
for cid, persona in personas.items():
    hints = persona.get('levelHints')
    if not isinstance(hints, list) or len(hints) != 5 or any(not isinstance(x,str) or not x.strip() for x in hints):
        issues.append({'id': cid, 'issue': 'invalid_level_hints'})
    if cid not in records:
        issues.append({'id': cid, 'issue': 'missing_source_record'})
pending = Counter()
checked = set()
for cid, record in records.items():
    for asset in record.get('assets', []):
        if asset.get('status') != 'downloaded':
            pending[asset.get('status', 'unknown')] += 1
            continue
        relative = asset.get('path', '')
        path = (library/relative).resolve()
        if not path.is_relative_to((library/'media').resolve()) or not path.is_file():
            issues.append({'id': cid, 'issue': 'missing_or_invalid_asset', 'path': relative})
            continue
        key = (relative, asset.get('sha256'), asset.get('bytes'))
        if key in checked:
            continue
        checked.add(key)
        raw = path.read_bytes()
        if asset.get('sha256') and hashlib.sha256(raw).hexdigest() != asset['sha256']:
            issues.append({'id': cid, 'issue': 'asset_hash_mismatch', 'path': relative})
        if asset.get('bytes') is not None and len(raw) != asset['bytes']:
            issues.append({'id': cid, 'issue': 'asset_size_mismatch', 'path': relative})
report = {'records': len(records), 'personas': len(personas),
          'missingPersonas': sorted(set(records)-set(personas)),
          'checkedAssets': len(checked), 'pendingAssetTasks': dict(pending),
          'exactDuplicateFields': duplicates, 'integrityIssues': issues,
          'humanPublicationReviewRequired': True,
          'limitations': 'Exact-duplicate checks do not establish semantic uniqueness or editorial approval.'}
target = ROOT/'data/cardland-preparation/integrity-report.json'
target.parent.mkdir(parents=True,exist_ok=True)
target.write_text(json.dumps(report,ensure_ascii=False,indent=2),encoding='utf8')
print(json.dumps({k:v for k,v in report.items() if k not in ['missingPersonas','exactDuplicateFields','integrityIssues']},ensure_ascii=False))
print('Missing drafts:',len(report['missingPersonas']),'Integrity issues:',len(issues),'Duplicate groups:',sum(map(len,duplicates.values())))
if issues:
    raise SystemExit(1)
