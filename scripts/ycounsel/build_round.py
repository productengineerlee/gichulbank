# 파싱·줄이음 정리된 교시별 JSON + 정답 + 보정표 → data/ycounsel/{급}-{회}-{교시}.json
# 사용(프로젝트 폴더에서): python -I scripts/ycounsel/build_round.py <회> <작업폴더>
#   <작업폴더>/keys.txt      : "1-1 3 2 5 ..." 처럼 "급-교시" 뒤에 정답 번호를 문항 순서대로
#   <작업폴더>/res/g{급}-{교시}.json : parse_exam.py → resolve_wraps.py 결과
#   scripts/ycounsel/fixes_<회>.py (있으면): FIX, CHOICE_FIX, REPL, MULTI, IMAGES (fixes_24.py 참고)
import json, os, sys
rnd, work = sys.argv[1], sys.argv[2]
here = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(here, "..", "..", "data", "ycounsel")
os.makedirs(OUT, exist_ok=True)
fx = {"FIX": {}, "CHOICE_FIX": {}, "REPL": {}, "MULTI": {}, "IMAGES": set()}
fpath = os.path.join(here, f"fixes_{rnd}.py")
if os.path.exists(fpath):
    exec(open(fpath, encoding="utf-8").read(), fx)
FIX, CHOICE_FIX, REPL, MULTI, IMAGES = (fx[k] for k in ("FIX", "CHOICE_FIX", "REPL", "MULTI", "IMAGES"))
KEYS = {l.split()[0]: [int(x) for x in l.split()[1:]] for l in open(os.path.join(work, "keys.txt"), encoding="utf-8") if l.strip()}

for key in KEYS:
    lv, g = key.split("-")
    d = json.load(open(os.path.join(work, "res", f"g{key}.json"), encoding="utf-8"))
    assert len(d) == len(KEYS[key]), (key, len(d), len(KEYS[key]))
    out = {}
    for n_s, q in d.items():
        n = int(n_s)
        stem = FIX.get((key, n), q["stem"])
        choices = q["choices"]
        if (key, n) in CHOICE_FIX:
            choices = [{"label": i + 1, "content": t} for i, t in enumerate(CHOICE_FIX[(key, n)])]
        for a, b in REPL.get((key, n), []):
            hit = a in stem
            stem = stem.replace(a, b)
            for c in choices:
                if a in c["content"]:
                    c["content"] = c["content"].replace(a, b); hit = True
            assert hit, (key, n, a)
        assert len(choices) == 5 and [c["label"] for c in choices] == [1, 2, 3, 4, 5], (key, n)
        t = stem + "".join(c["content"] for c in choices)
        assert not any(0xE000 <= ord(ch) < 0xF900 for ch in t), (key, n, "깨진 글자(사용자 정의 영역)")
        item = {"gyosi": int(g), "gyosiNumber": n, "subject": q["subject"], "elective": q["elective"], "page": q["page"],
                "stem": stem, "tag": q["subject"], "type": "single_choice", "choices": choices, "answer": KEYS[key][n - 1]}
        if (key, n) in MULTI:
            item["acceptedAnswers"] = MULTI[(key, n)]
            assert item["answer"] in item["acceptedAnswers"]
        if (key, n) in IMAGES:
            item["image"] = True
        out[n_s] = item
    json.dump(out, open(os.path.join(OUT, f"{lv}-{rnd}-{g}.json"), "w", encoding="utf-8"), ensure_ascii=False, indent=2)
    print(key, len(out))
