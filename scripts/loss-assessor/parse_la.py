# la_rows.txt → 문항 JSON. 줄바꿈 이음은 nospace.txt(문항번호:줄바꿈순번 목록)에 있으면 붙이고, 아니면 띄운다.
# 사용: python -I parse_la.py <rows> <answers> <nospace> <out.json> <wraps.txt>
import sys, re, json

rows_f, ans_f, nospace_f, out_f, wraps_f = sys.argv[1:6]
rows = [l.split("\t") for l in open(rows_f, encoding="utf-8").read().splitlines()]
answers = json.load(open(ans_f, encoding="utf-8"))
try:
    nospace = set(open(nospace_f, encoding="utf-8").read().split())
except FileNotFoundError:
    nospace = set()

SUBJECTS = [(1, 25, "상법 보험편"), (26, 50, "농어업재해보험법령"), (51, 75, "재배학 및 원예작물학")]
MARK = "①②③④"
qs = {}
cur = None
for page, x, flag, text in rows:
    x = int(x)
    m = re.match(r"^(\d{1,2})\. (.*)$", text)
    if m and x <= 55 and flag == "-":
        n = int(m.group(1))
        cur = {"n": n, "page": int(page), "items": [("stem", m.group(2))]}
        qs[n] = cur
        continue
    if cur is None or text == "농학개론 중 재배학 및 원예작물학":
        continue
    if flag == "B":
        cur["items"].append(("box", text, x))
    elif text[0] in MARK and any(abs(x - c) <= 5 for c in (50, 176, 302, 428)):  # 12회 50/176/302/428, 11회 51/178/305/432
        for part in re.split(r"(?=[①②③④])", text):
            part = part.strip()
            if part:
                cur["items"].append(("choice", part))
    elif x in (71, 72) or (69 <= x <= 73):
        cur["items"].append(("cont", text))
    else:
        cur["items"].append(("other", text, x))

wraps = []
out = {}
for n in sorted(qs):
    q = qs[n]
    stem_lines, box, choices, other = [], [], [], []
    wrap_i = 0
    def join(a, b):
        global wrap_i
        wrap_i += 1
        key = f"{n}:{wrap_i}"
        wraps.append(f"{key}\t{a[-12:]} ⏎ {b[:12]}")
        return a + ("" if key in nospace else " ") + b
    target = None
    for it in q["items"]:
        kind = it[0]
        if kind == "stem":
            stem_lines.append(it[1]); target = ("stem",)
        elif kind == "cont":
            if target[0] == "stem":
                stem_lines[-1] = join(stem_lines[-1], it[1])
            elif target[0] == "choice":
                choices[-1] = join(choices[-1], it[1])
        elif kind == "choice":
            choices.append(it[1]); target = ("choice",)
        elif kind == "box":
            text, x = it[1], it[2]
            # 글머리(ㄱ. ○ ① 1. 제n조 등)로 시작하면 새 줄, 아니면 앞 줄에 이어 붙임
            if not box or re.match(r"^([ㄱ-ㅎ]\.|○|[①-⑳]|\d+\.|제\d+조|-|•)", text):
                box.append(text)
            else:
                box[-1] = join(box[-1], text)
            target = ("box",)
        else:
            other.append(it[1]); target = ("other",)
    stem = stem_lines[0]
    if other:
        stem += "\n\n" + "\n".join(other)
    if box:
        stem += "\n\n:::box\n" + "\n".join(box) + "\n:::"
    labels = [c[0] for c in choices]
    subj = next(s for a, b, s in SUBJECTS if a <= n <= b)
    ans = answers[str(n)]
    out[str(n)] = {
        "number": n, "subject": subj, "page": q["page"], "stem": stem,
        "choices": [{"label": MARK.index(c[0]) + 1, "content": c[1:].strip()} for c in choices],
        "answer": ans if isinstance(ans, int) else ans[0],
        **({"acceptedAnswers": ans} if isinstance(ans, list) else {}),
        "tag": subj,
    }
    if labels != list(MARK):
        print("CHOICE PROBLEM", n, labels)
json.dump(out, open(out_f, "w", encoding="utf-8"), ensure_ascii=False, indent=2)
open(wraps_f, "w", encoding="utf-8").write("\n".join(wraps))
print("questions", len(out), "wraps", len(wraps))
