"""Second-pass checks. Tiny keyed jobs fix untranslated fragments without overwriting clean neighboring fields."""

import runpy, sys, collections, concurrent.futures as pool, re, time
from pathlib import Path

globals().update(
    {
        k: v
        for k, v in runpy.run_path(
            str(Path(__file__).with_name("catalog-recheck.py"))
        ).items()
        if not k.startswith("_")
    }
)


def proof(i):
    if stop.is_set():
        return
    path = file(i)
    x = source(i)
    base = (
        read(path)
        if path.exists()
        else dict(model=model, translations={l: [""] * len(x["text"]) for l in langs})
    )
    v = base["translations"]
    for l in langs:
        arr = v[l]
        bad = {j: problem(x["text"][j], y, l) for j, y in enumerate(arr)}
        for j, y in enumerate(arr):
            if arr.count(y) > 1:
                bad[j] = "duplicate"
            if l == "ko" and re.search(kana, y):
                bad[j] = "mixed"
        needs = [j for j, t in bad.items() if t]
        if not needs:
            continue
        lineMap = {}
        ids = {}
        for j in needs:
            lines = chunks(x["text"][j])
            ids[j] = []
            for line in lines:
                key = str(len(lineMap))
                lineMap[key] = line
                ids[j].append(key)
        translated = {}
        group = {}
        for k, value in [*lineMap.items(), (None, None)]:
            if group and (
                k is None
                or sum(map(len, group.values())) + len(value) > 470
                or len(group) >= 12
            ):
                req = {"character": x["names"][l], "source": group}
                loc = parts / ("proof-" + sha(l + json.dumps(req)) + ".json")
                try:
                    if loc.exists():
                        ans = read(loc)
                    else:
                        ans, u = request(
                            req,
                            "Translate every source entry into "
                            + {
                                "vi": "Vietnamese (Latin script only)",
                                "ja": "natural Japanese (Shinjitai kanji and kana only, never leave simplified Chinese names)",
                                "ko": "Korean (Hangul only, never Hanja even in parentheses)",
                                "en": "English (Latin script only)",
                            }[l]
                            + ". Return a flat JSON object keyed by the exact numeric string IDs of source with translated strings as values. No nested objects. Translate each sentence completely, including names, descriptions and dialogue. No summaries or glosses.",
                        )
                        if not all(
                            type(ans.get(t)) == str and ans[t].strip() for t in group
                        ):
                            raise ValueError()
                        dump(loc, ans)
                    translated.update(ans)
                except Exception as e:
                    if isinstance(e, RuntimeError) and str(e) in (
                        "authentication_error",
                        "billing_error",
                        "permission_error",
                    ):
                        stop.set()
                        return
                    print("retry", i, l, type(e).__name__, flush=True)
                group = {}
            if k is not None:
                group[k] = value
        for j in needs:
            if all(k in translated for k in ids[j]):
                y = "\n".join(translated[k] for k in ids[j])
                if (
                    not problem(x["text"][j], y, l)
                    or not arr[j]
                    or bad[j] in ["duplicate", "short", "empty"]
                ):
                    arr[j] = y
    if all(valid(v[l], len(x["text"])) for l in langs):
        base["proofread"] = True
        dump(path, base)
        print(i, "ok", len(inspect_one(i)), flush=True)
    else:
        print(i, "missing", flush=True)


if __name__ == "__main__":
    done = set()
    with pool.ThreadPoolExecutor(int(sys.argv[1])) as ex:
        while True:
            for s in (d / "recheck.log").read_text().splitlines():
                if not re.match(r"^\d+ (saved [1-9]|failed)", s):
                    continue
                i = int(s.split()[0])
                if i not in done:
                    ex.submit(proof, i)
                    done.add(i)
            if sys.argv[2] == "all":
                m, b = scan()
                for i in sorted((set(m) | {t[0] for t in b}) - done):
                    ex.submit(proof, i)
                break
            if (d / "watch-complete").exists() or stop.is_set():
                break
            time.sleep(12)
