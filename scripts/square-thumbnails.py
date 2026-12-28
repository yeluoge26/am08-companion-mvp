"""Create cached WebP previews from existing catalog artwork, outside the public tree.
Run as the application user with Pillow installed. Rerun after new imports.
"""
import argparse
import os
from pathlib import Path
import re
import sqlite3
from PIL import Image, ImageOps

parser = argparse.ArgumentParser()
parser.add_argument("data", type=Path)
parser.add_argument("assets", type=Path)
args = parser.parse_args()
out = args.data / "square-v1"
out.mkdir(exist_ok=True, mode=0o700)
db = sqlite3.connect((args.data / "app.sqlite").resolve().as_uri() + "?mode=ro", uri=True)
paths = list(db.execute("SELECT DISTINCT image FROM characters WHERE owner_id IS NULL"))
db.close()
count = failed = saved = 0
for (src,) in paths:
    match = re.fullmatch(r"/?assets/cardland/([a-f0-9]{64}\.(?:jpe?g|webp|png))", src or "")
    if not match:
        continue
    name = match[1]
    target = out / (name + ".webp")
    temp = target.with_suffix(f".{os.getpid()}.tmp")
    try:
        if not target.exists():
            with Image.open(args.assets / "cardland" / name) as original:
                original.draft("RGB", (360, 600))
                img = ImageOps.exif_transpose(original)
                img.thumbnail((360, 600), Image.Resampling.LANCZOS)
                img.save(temp, "WEBP", quality=74, method=3)
                temp.replace(target)
        mobile = out / (name + ".small.webp")
        if not mobile.exists():
            with Image.open(target) as img:
                img.thumbnail((224, 364), Image.Resampling.LANCZOS)
                img.save(temp, "WEBP", quality=62, method=4)
                temp.replace(mobile)
        saved += mobile.stat().st_size
        count += 1
    except (OSError, ValueError, Image.DecompressionBombError) as exc:
        temp.unlink(missing_ok=True)
        failed += 1
        print(name, type(exc).__name__)
print("Mobile thumbnails", count, "bytes", saved, "errors", failed)
