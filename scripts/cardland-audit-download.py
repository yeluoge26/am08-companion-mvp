"""Export directory metadata and download only the reviewed non-explicit manifest.

Python 3 standard library only. Does not download source-flagged adult media,
change classifications, publish characters, or call model services.
"""
import argparse
import csv
import hashlib
import json
from pathlib import Path
import time
from urllib.parse import urlencode, urlparse
from urllib.request import Request, urlopen

ROOT = Path(__file__).resolve().parents[1]


def fetch(url):
    for attempt in range(3):
        try:
            with urlopen(Request(url, headers={"User-Agent": "AM08-directory-audit/1.0"}), timeout=40) as response:
                return response.read()
        except Exception:
            if attempt == 2:
                raise
            time.sleep(attempt + 1)


def inventory(out):
    rows = {}
    page, last, total = 1, 1, 0
    while page <= last:
        result = json.loads(fetch("https://api.card.land/api/v1/characters?" + urlencode({"scope": "public", "page": page, "sort": "hot"})))
        last, total = result["meta"]["last_page"], result["meta"]["total"]
        for item in result["data"]:
            rows[item["id"]] = {"id": item["id"], "name": item.get("name", ""), "source_r18": bool(item.get("r18")), "classification": "pending_independent_review", "evidence_type": "", "evidence_reference": "", "evidence_note": ""}
        print(f"Directory {page}/{last}: {len(rows)} unique IDs", flush=True)
        page += 1
    # Deliberately omit descriptions, greetings and media URLs from unreviewed entries.
    with (out / "directory-review.csv").open("w", encoding="utf-8-sig", newline="") as handle:
        writer = csv.DictWriter(handle, fieldnames=["id", "name", "source_r18", "classification", "evidence_type", "evidence_reference", "evidence_note"])
        writer.writeheader()
        for row in rows.values():
            writer.writerow({k: "'" + v if isinstance(v, str) and v.startswith(("=", "+", "-", "@")) else v for k, v in row.items()})
    summary = {"captured_utc": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()), "reported_total": total, "unique_ids": len(rows), "source_r18_flags": sum(r["source_r18"] for r in rows.values()), "note": "Source R18 flags are not verified explicit-content evidence. Live pagination can change during capture."}
    (out / "inventory-summary.json").write_text(json.dumps(summary, ensure_ascii=False, indent=2), encoding="utf-8")


def reviewed(out, download, limit):
    base = ROOT / "data/cardland-public"
    manifest = json.loads((base / "site.json").read_text(encoding="utf-8"))
    for name in ["site.json", "personas.json", "report.json"]:
        (out / name).write_bytes((base / name).read_bytes())
    if not download:
        return
    assets = manifest["assets"][:limit] if limit else manifest["assets"]
    failures = []
    for index, asset in enumerate(assets, 1):
        try:
            source = urlparse(asset["source"])
            if source.scheme != "https" or not (source.hostname == "card.land" or source.hostname.endswith(".card.land")):
                raise ValueError("Unexpected media host")
            relative = Path(asset["path"])
            target = (out / relative).resolve()
            if not target.is_relative_to(out.resolve()):
                raise ValueError("Unsafe output path")
            if target.exists() and hashlib.sha256(target.read_bytes()).hexdigest() == asset["sha256"]:
                continue
            content = fetch(asset["source"])
            # Changed upstream bytes must be reviewed again; never accept silently.
            if hashlib.sha256(content).hexdigest() != asset["sha256"]:
                raise ValueError("Source changed since review; not saved")
            target.parent.mkdir(parents=True, exist_ok=True)
            target.write_bytes(content)
            print(f"Reviewed media {index}/{len(assets)} saved", flush=True)
        except Exception as error:
            failures.append({"path": asset.get("path"), "error": str(error)})
    (out / "download-failures.json").write_text(json.dumps(failures, indent=2), encoding="utf-8")
    if failures:
        raise SystemExit(f"{len(failures)} items failed; see download-failures.json")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--inventory", action="store_true", help="Fetch all public IDs and source flags, not unreviewed media")
    parser.add_argument("--export-reviewed", action="store_true", help="Export the existing reviewed catalog, personas and report")
    parser.add_argument("--download-reviewed", action="store_true", help="Download media from the existing reviewed manifest and verify hashes")
    parser.add_argument("--limit", type=int, default=0, help="Limit reviewed media downloads for a smoke test; zero means all")
    parser.add_argument("--out", type=Path, default=ROOT / "data/cardland-user-export")
    args = parser.parse_args()
    if args.limit < 0:
        parser.error("--limit must be nonnegative")
    if not (args.inventory or args.export_reviewed or args.download_reviewed):
        parser.error("Choose --inventory, --export-reviewed or --download-reviewed")
    args.out.mkdir(parents=True, exist_ok=True)
    if args.inventory:
        inventory(args.out)
    if args.export_reviewed or args.download_reviewed:
        reviewed(args.out, args.download_reviewed, args.limit)
