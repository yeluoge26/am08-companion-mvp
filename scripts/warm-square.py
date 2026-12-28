"""Warm public AM08 square images at the calling network's Cloudflare edge."""
import argparse
import concurrent.futures
import json
import os
import re
import subprocess
from collections import Counter

ORIGIN = 'https://am08.one'
IMAGE = re.compile(r'/square-thumb/[\w-]+/[a-f0-9]{64}\.(?:jpe?g|webp|png)(?:\.small)?\.webp', re.ASCII)

def get(path, headers=False):
    args = ['curl', '-q', '-fsS', '--max-time', '15']
    if headers:
        args.extend(['-D', '-', '-o', os.devnull])
    return subprocess.check_output(args + [ORIGIN + path]).decode()

def warm(path, verify=True):
    result = []
    for _ in range(2 if verify else 1):
        raw = get(path, True)
        h = {k.lower(): v.strip() for line in raw.splitlines() if ':' in line for k,v in [line.split(':',1)]}
        if h.get('content-type') != 'image/webp' or 'set-cookie' in h:
            raise ValueError('Unexpected thumbnail response')
        result.append((h.get('cf-ray','').split('-')[-1], h.get('cf-cache-status','unknown')))
    return tuple(result)

if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--count', type=int, choices=range(1,19), default=4)
    parser.add_argument('--once', action='store_true', help='Single GET per size for scheduled warming')
    args = parser.parse_args()
    cards = json.loads(get('/api/square'))['characters'][:args.count]
    paths = list(dict.fromkeys(card[key] for card in cards for key in ('small','thumb')
                               if IMAGE.fullmatch(card.get(key) or '')))
    if not paths:
        raise SystemExit('No public thumbnails')
    with concurrent.futures.ThreadPoolExecutor(max_workers=4) as pool:
        counts = Counter(pool.map(lambda path: warm(path, not args.once), paths))
    for pair, n in counts.items():
        print(n, pair)
    if not args.once and any(pair[-1][1] != 'HIT' for pair in counts):
        raise SystemExit('Some repeat requests missed the edge cache')
