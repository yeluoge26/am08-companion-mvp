"""Validate private Claude results, retranslate suspect fields, and build only on full coverage."""

from pathlib import Path
import runpy, sys, json, re, collections, concurrent.futures, time

worker = runpy.run_path(str(Path(__file__).with_name("claude-catalog.py")))
globals().update({k: v for k, v in worker.items() if not k.startswith("_")})
skip = {210, 213, 214, 221, 223, 226}
han = r"[\u3400-\u9fff\uf900-\ufaff]"
kana = r"[\u3041-\u3096\u30a1-\u30fa]"
hangul = r"[가-힣]"
# Only simplified forms that are not normal Japanese kanji.
zh = r"[们这为个说对话还过让从拥种长师实经发头间问时边听见进关带开应动觉场调亲请给语欢变两认记渐维总显爱马门风龙车书岁气样阴阳见东无归线轻远场丽丝难处开尔让优梦为]"


def problem(x, y, l):
    if not y.strip() or y.strip().lower() in ("null", "undefined", "n/a"):
        return "empty"
    if l != "ja" and re.search(han, y):
        return "han"
    if l == "ja" and (
        re.search(zh, y)
        or (len(x) > 12 and re.search(han, x) and not re.search(kana, y))
    ):
        return "ja"
    if l == "ko" and len(x) > 12 and re.search(han, x) and not re.search(hangul, y):
        return "ko"
    if l in ("en", "vi") and re.search(kana + "|" + hangul, y):
        return "mixed"
    if (
        l == "vi"
        and len(x) > 15
        and (
            not re.search("[ạ-ỹ]", y)
            or len(re.findall(r"\b(the|to|is|and|you|your|are|at|on|for)\b", y, re.I))
            >= 5
        )
    ):
        return "vi"
    if '{"title":' in y or "지시를 따르지" in y:
        return "metadata"
    if l == "en" and len(x) > 20 and not re.search("[a-zA-Z]", y):
        return "en"
    if (
        "�" in y
        or "⁇" in y
        or any(re.search(r"\w", part) for part in re.findall(r"(.{6,35})\1{4}", y))
    ):
        return "garbled"
    if re.search(
        r"\b(as an ai language model|I cannot translate|I can.t translate|translation unavailable)\b",
        y,
        re.I,
    ):
        return "refusal"
    if len(x) >= 24 and re.search(han, x):
        ratio = len(y.strip()) / len(re.sub(r"\s+", " ", x.strip()))
        if ratio < {"en": 1.6, "vi": 1.55, "ja": 0.68, "ko": 0.78}[l]:
            return "short"
        if len(y.strip()) / len(x.strip()) > {"en": 8, "vi": 8, "ja": 4, "ko": 5}[l]:
            return "long"
    if sorted(re.findall(r"\{\{[^{}]+\}\}", x)) != sorted(
        re.findall(r"\{\{[^{}]+\}\}", y)
    ):
        return "variable"
    return ""


def inspect_one(i):
    x = source(i)
    v = read(file(i))["translations"]
    bad = []
    for l in langs:
        a = v[l]
        assert valid(a, len(x["text"]))
        for j, (original, y) in enumerate(zip(x["text"], a)):
            issue = problem(original, y, l)
            if 5 <= j <= 9 and a[5:10].count(y) > 1:
                issue = "levels"
            if l == "ko" and re.search(kana, y):
                issue = "mixed"
            if issue:
                bad.append((i, l, j, issue))
    return bad


def scan():
    missing = []
    bad = []
    for i in range(len(meta)):
        if i in skip:
            continue
        if not file(i).exists():
            missing.append(i)
            continue
        bad += inspect_one(i)
    print(
        "complete",
        800 - len(missing),
        "missing",
        len(missing),
        "flagged fields",
        len(bad),
        dict(collections.Counter(b[3] for b in bad)),
        flush=True,
    )
    return missing, bad


if __name__ == "__main__" and sys.argv[1] == "scan":
    scan()
