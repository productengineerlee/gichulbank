# 주택관리사보 문제지 행 텍스트(extract_la.py 출력) → 문항 JSON 초안.
# 사용: python -I parse_hm.py <rows.txt> <out.json> <wraps.txt> [corpus.txt ...]
#   줄바꿈 이음은 말뭉치(문제지 전체 + 기존 해설)에 붙인 낱말이 있으면 붙이고, 아니면 띄운다. 결과는 wraps.txt로 검수한다.
#   표·2단 박스·그림처럼 자동으로 못 맞추는 문항은 "review"에 남는다 → fixes_{회}.py에서 손으로 고친다.
import sys, re, json
from collections import Counter

rows_f, out_f, wraps_f = sys.argv[1:4]
corpus_files = [f for f in sys.argv[4:] if not f.startswith("--over=")]
over_f = next((f[7:] for f in sys.argv[4:] if f.startswith("--over=")), None)
OVER = dict(l.split("\t")[:2] for l in open(over_f, encoding="utf-8").read().splitlines() if "\t" in l) if over_f else {}
rows = [l.split("\t") for l in open(rows_f, encoding="utf-8").read().splitlines()]
MARK = "①②③④⑤"
SKIP = {"회계원리", "공동주택시설개론", "민법", "주택관리관계법규", "공동주택관리실무"}

words = Counter()
for f in [rows_f, *corpus_files]:
    for w in re.findall(r"[가-힣]+", open(f, encoding="utf-8").read()):
        words[w] += 1
# 줄 앞에 오면 앞말에 붙는 조사·어미(낱말 첫머리)
FUNC = set("은 는 이 가 을 를 의 에 에서 에게 으로 로 와 과 도 만 부터 까지 보다 으로는 으로도 으로서 로서 에는 에도 하는 하여 하고 하지 하며 하여야 해야 하므로 하기 되는 되어 될 되지 된다 되므로 이다 이며 이고 이나 인지".split())


def join(a, b, wraps, key):
    ta = re.findall(r"[가-힣]+$", a)
    tb = re.findall(r"^[가-힣]+", b)
    glue = False
    if ta and tb:
        merged = ta[0] + tb[0]
        # 붙인 낱말이 말뭉치에 있거나(뒤 조각이 홀로는 드묾), 뒤 조각이 조사·어미로 시작하면 붙인다
        if words[merged] > 0 and words[merged] >= words[tb[0]] * 0.2:
            glue = True
        elif tb[0] in FUNC:
            glue = True
    elif re.search(r"[\d,]$", a) and re.match(r"^[\d,]", b):
        glue = True
    elif tb and re.search(r"[\d)]$", a) and tb[0] in FUNC:
        glue = True
    if key in OVER:
        glue = OVER[key] == "붙임"
    wraps.append(f"{key}\t{'붙임' if glue else '띄움'}\t{a[-14:]} ⏎ {b[:14]}")
    return a + ("" if glue else " ") + b


qs, cur = {}, None
for page, x, flag, text in rows:
    x = int(x)
    m = re.match(r"^(\d{1,2})\. (.*)$", text)
    if m and x <= 55 and flag == "-":
        n = int(m.group(1))
        cur = {"n": n, "page": int(page), "items": [("stem", m.group(2), x)]}
        qs[n] = cur
        continue
    if cur is None or text in SKIP:
        continue
    if flag == "B":
        cur["items"].append(("box", text, x))
    elif text[0] in MARK and len(text) > 1:
        for part in re.split(r"(?=[①②③④⑤])", text):
            if part.strip():
                cur["items"].append(("choice", part.strip(), x))
    elif 69 <= x <= 73:
        cur["items"].append(("cont", text, x))
    else:
        cur["items"].append(("other", text, x))

wraps, out = [], {}
for n in sorted(qs):
    q = qs[n]
    stem, box, choices, other = [], [], [], []
    target, wi = None, 0
    for kind, text, x in q["items"]:
        key = f"{n}:{wi + 1}"
        if kind == "stem":
            stem.append(text); target = "stem"
        elif kind == "cont":
            wi += 1
            if target == "stem": stem[-1] = join(stem[-1], text, wraps, key)
            elif target == "choice": choices[-1] = join(choices[-1], text, wraps, key)
            else: other.append(text)
        elif kind == "choice":
            choices.append(text); target = "choice"
        elif kind == "box":
            parts = [p for p in re.split(r"\s(?=[ㄱ-ㅎ]\.\s|○\s)", text) if p]
            for p in parts:
                if not box or re.match(r"^([ㄱ-ㅎ]\.|○|[①-⑳]|\d+\.|제\d+조|-|•|\(\d+\)|가\.|나\.|다\.)", p):
                    box.append(p)
                else:
                    wi += 1
                    box[-1] = join(box[-1], p, wraps, f"{n}:{wi}")
            target = "box"
        else:
            other.append(f"[{x}] {text}"); target = "other"
    s = stem[0]
    if box:
        s += "\n\n:::box\n" + "\n".join(box) + "\n:::"
    labels = [c[0] for c in choices]
    item = {
        "number": n, "page": q["page"], "stem": s,
        "choices": [{"label": MARK.index(c[0]) + 1, "content": c[1:].strip()} for c in choices],
    }
    if other or labels != list(MARK):
        item["review"] = other + ([f"choices {''.join(labels)}"] if labels != list(MARK) else [])
    out[str(n)] = item
json.dump(out, open(out_f, "w", encoding="utf-8"), ensure_ascii=False, indent=2)
open(wraps_f, "w", encoding="utf-8").write("\n".join(wraps))
print("questions", len(out), "wraps", len(wraps), "review", [k for k, v in out.items() if "review" in v])
