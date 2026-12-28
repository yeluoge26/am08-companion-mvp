"""Recover failed jobs and repair flagged segments without resubmitting accepted fields."""

import runpy, sys, re, time, concurrent.futures as pool
from pathlib import Path

globals().update(
    {
        k: v
        for k, v in runpy.run_path(
            str(Path(__file__).with_name("catalog-quality.py"))
        ).items()
        if not k.startswith("_")
    }
)
parts = d / "claude-parts"
parts.mkdir(exist_ok=True)


def chunks(x):
    blocks = []
    for line in x.splitlines():
        if not line.strip():
            continue
        while len(line) > 170:
            n = max(
                [m.end() for m in re.finditer("[。！？；，、 ]", line[:170])] or [160]
            )
            if n < 55:
                n = 160
            blocks.append(line[:n])
            line = line[n:]
        if line.strip():
            blocks.append(line)
    return blocks or [x]


def batch(i, entries, ls, attempt=0):
    x = source(i)
    payload = {
        "title": x["name"],
        "names": {l: x["names"][l] for l in ls},
        "lines": entries,
    }
    dest = parts / (sha(json.dumps(payload)) + ".json")
    if dest.exists():
        return read(dest)
    try:
        v, u = request(
            payload,
            "Output only these language keys: "
            + ",".join(ls)
            + ". Each value must be an object mapping each of the supplied line IDs to exactly one fully translated string. Keep every ID, even one-word fragments. Do not translate the IDs. No Chinese text in output (except native Japanese kanji). Preserve ALL details including narration, stage directions and dialogue. Use no explanations or summaries. Spell out names in the target script.",
        )
        assert all(
            isinstance(v.get(l), dict)
            and set(entries) <= set(v[l])
            and all(type(v[l][k]) == str and v[l][k].strip() for k in entries)
            for l in ls
        )
        dump(dest, v)
        return v
    except Exception as e:
        if isinstance(e, RuntimeError):
            if str(e) in ["authentication_error", "billing_error", "permission_error"]:
                stop.set()
                raise
            if str(e) == "rate_limit_error":
                time.sleep(35)
        if attempt >= 2 or stop.is_set():
            raise
        if attempt and len(ls) > 1:
            return {
                **batch(i, entries, ls[: len(ls) // 2], 2),
                **batch(i, entries, ls[len(ls) // 2 :], 2),
            }
        time.sleep(1)
        return batch(i, entries, ls, attempt + 1)


def recover(i):
    if stop.is_set():
        return
    try:
        x = source(i)
        path = file(i)
        n = len(x["text"])
        base = (
            read(path)
            if path.exists()
            else dict(model=model, translations={l: [""] * n for l in langs})
        )
        v = base["translations"]
        issues = (
            inspect_one(i)
            if path.exists()
            else [(i, l, j, "missing") for j in range(n) for l in langs]
        )
        targets = {j for _, l, j, t in issues}
        if not targets:
            return
        # Use separate numbered sentences so dialogue or narration cannot disappear unnoticed.
        groups = []
        current = {}
        for j in sorted(targets):
            for a, line in enumerate(chunks(x["text"][j])):
                if current and sum(map(len, current.values())) + len(line) > 310:
                    groups.append(current)
                    current = {}
                current[str(j) + "_" + str(a)] = line
        if current:
            groups.append(current)
        result = {l: {} for l in langs}
        for group in groups:
            ls = [
                l
                for l in langs
                if any(
                    t[1] == l and str(t[2]) in {key.split("_")[0] for key in group}
                    for t in issues
                )
            ]
            for l, a in batch(i, group, ls).items():
                if l in result:
                    result[l].update(a)
        for _, l, j, t in issues:
            y = "\n".join(
                result[l][str(j) + "_" + str(a)]
                for a in range(len(chunks(x["text"][j])))
            )
            if not problem(x["text"][j], y, l) or not v[l][j]:
                v[l][j] = y
        base["rechecked"] = True
        dump(path, base)
        print(i, "saved", len(inspect_one(i)), flush=True)
    except Exception as e:
        print(i, "failed", type(e).__name__, flush=True)


if __name__ == "__main__":
    done = set()
    with pool.ThreadPoolExecutor(int(sys.argv[1])) as ex:
        while not stop.is_set():
            failed = {
                int(m)
                for f in ["pilot", "claude-full"]
                for m in re.findall(r"(\d+) incomplete", (d / (f + ".log")).read_text())
            }
            jobs = []
            for i in range(len(meta)):
                if i in skip or i in done:
                    continue
                if file(i).exists():
                    if inspect_one(i):
                        jobs.append(i)
                elif i in failed or sys.argv[2] == "all":
                    jobs.append(i)
                else:
                    continue
                done.add(i)
            for i in jobs:
                ex.submit(recover, i)
            if len(done) == 800 or sys.argv[2] == "all" or (d / "stop-watch").exists():
                break
            time.sleep(10)
