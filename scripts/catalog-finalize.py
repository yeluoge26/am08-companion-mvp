"""Final targeted review of fields still flagged after the first two passes."""

from pathlib import Path
import runpy, sys, re, concurrent.futures as pool

globals().update(
    {
        k: v
        for k, v in runpy.run_path(
            str(Path(__file__).with_name("catalog-proofread.py"))
        ).items()
        if not k.startswith("_")
    }
)


def patch(i):
    path = file(i)
    if not path.exists():
        proof(i)
        if not path.exists():
            return
    data = read(path)
    x = source(i)
    for l in langs:
        v = data["translations"][l]
        issues = {str(j): x["text"][j] for _, ll, j, t in inspect_one(i) if ll == l}
        if not issues:
            continue
        lang = {
            "vi": "TIẾNG VIỆT, viết bằng chữ Quốc ngữ, không dùng chữ Hán",
            "ko": "한국어, 한글만 사용하고 한자 금지",
            "ja": "日本語、簡体字を残さない",
            "en": "English only, no Chinese characters",
        }[l]
        for attempt in range(2):
            try:
                prompt = {
                    "required_output_language": lang,
                    "name": x["names"][l],
                    "fields": issues,
                }
                result, _ = request(
                    prompt,
                    "Translate the source fields accurately into "
                    + lang
                    + " ONLY. Even names and specialist terms must be translated into the target script, no original Chinese notes in brackets. Keep every line, no shortening, no placeholders lost. Return ONLY a flat JSON object of ID to translation under the following keys: "
                    + ",".join(issues)
                    + ".",
                )
                for k in list(issues):
                    y = result.get(k)
                    if isinstance(y, str) and not problem(issues[k], y, l):
                        v[int(k)] = y
                        del issues[k]
                if not issues:
                    break
            except Exception:
                continue
    dump(path, data)
    print(i, len(inspect_one(i)), flush=True)


if __name__ == "__main__":
    m, b = scan()
    end = int(sys.argv[1])
    jobs = [
        i for i in sorted(set(m) | {i for i, *_ in b}) if int(sys.argv[2]) <= i < end
    ]
    with pool.ThreadPoolExecutor(6) as ex:
        list(ex.map(patch, jobs))
