# 글자가 도형으로 변환돼 텍스트가 없는 2차 문제지(28회)용: 윈도우 OCR 결과(쪽 TAB x TAB y TAB 줄) → 문항 JSON 초안.
# 사용: python -I ocr_rows_hm.py <ocr.txt> <out.json> [말뭉치 …]  (줄바꿈 이음은 parse_hm.py와 같은 말뭉치 방식)
#   OCR은 ocr_hm.ps1(Windows.Media.Ocr, 한국어)로 220dpi 쪽 이미지에서 뽑는다.
#   보기 번호(①~⑤)는 OCR이 ㉦·2·@ 등으로 잘못 읽으므로 줄 왼쪽 위치(x≈158)로 보기 시작을 판단하고 순서대로 번호를 매긴다.
#   초안은 text_{회}_2.txt로 옮겨 OCR 오자·박스·표를 쪽 이미지와 대조해 고친 뒤 build_from_text.py로 JSON을 만든다.
import sys, re, json
from collections import Counter

words = Counter()
for f in sys.argv[3:]:
    for w in re.findall(r"[가-힣]+", open(f, encoding="utf-8").read()):
        words[w] += 1
FUNC = set("은 는 이 가 을 를 의 에 에서 에게 으로 로 와 과 도 만 부터 까지 보다 으로는 으로도 으로서 로서 에는 에도 하는 하여 하고 하지 하며 하여야 해야 하므로 하기 되는 되어 될 되지 된다 되므로 이다 이며 이고 이나 인지 을 를".split())


def jn(a, b):
    """줄바꿈으로 끊긴 두 줄을 잇는다: 붙인 낱말이 말뭉치에 있거나 뒤 조각이 조사·어미면 붙인다."""
    if not a:
        return b
    ta = re.findall(r"[가-힣]+$", a)
    tb = re.findall(r"^[가-힣]+", b)
    glue = False
    if ta and tb:
        merged = ta[0] + tb[0]
        glue = (words[merged] > 0 and words[merged] >= words[tb[0]] * 0.2) or tb[0] in FUNC
    elif re.search(r"[\d,]$", a) and re.match(r"^[\d,]", b):
        glue = True
    elif tb and re.search(r"[\d)]$", a) and tb[0] in FUNC:
        glue = True
    return a + ("" if glue else " ") + b

rows = []
for line in open(sys.argv[1], encoding="utf-8"):
    parts = line.rstrip("\n").split("\t")
    if len(parts) < 4:
        continue
    page, x, y, text = parts[0], int(parts[1]), int(parts[2]), parts[3]
    rows.append([int(page.split("_")[1]), x, y, text])

# 같은 줄(쪽, y ±18)끼리 묶고 x 순으로 잇는다
rows.sort(key=lambda r: (r[0], r[2], r[1]))
lines = []
for r in rows:
    if lines and lines[-1]["page"] == r[0] and abs(lines[-1]["y"] - r[2]) <= 18:
        lines[-1]["parts"].append((r[1], r[3]))
    else:
        lines.append({"page": r[0], "y": r[2], "parts": [(r[1], r[3])]})
for l in lines:
    l["parts"].sort()
    l["x"] = l["parts"][0][0]

def clean(t):
    t = t.replace(" • ", "·").replace("•", "·").replace(" ·", "·").replace("· ", "·")
    t = t.replace("“", "“").replace('"', "”")
    return re.sub(r"\s+", " ", t).strip()

questions = {}
cur = None
for l in lines:
    texts = [t for _, t in l["parts"]]
    joined = " ".join(texts)
    if re.search(r"제28회 주택관리사보 2차|\(\s*23\s*[_-]", joined) or re.fullmatch(r".*\((객관식|주관식)\)", joined.strip()):
        continue
    first = texts[0].strip()
    m = re.match(r"(\d{1,2})\.\s*(.*)$", joined)
    if m and l["x"] < 200 and int(m.group(1)) > (cur["number"] if cur else 0):
        n = int(m.group(1))
        cur = questions[n] = {"number": n, "stem": [clean(m.group(2))] if m.group(2).strip() else [], "choices": [], "page": l["page"]}
        continue
    if cur is None:
        continue
    if 145 <= l["x"] <= 175 and len(cur["stem"]) and not re.match(r"^[ㄱ-ㅎ]\.", first):
        # 보기 시작: 첫 조각이 번호 표시(짧은 기호)면 떼어 낸다
        body = texts[1:] if len(first) <= 2 else [re.sub(r"^\S{1,2}\s+", "", first)] + texts[1:]
        if body:
            cur["choices"].append(clean(" ".join(body)))
        else:
            cur["choices"].append("")
        continue
    t = clean(joined)
    if cur["choices"] and l["x"] >= 200:
        cur["choices"][-1] = jn(cur["choices"][-1], t)
    elif not cur["choices"]:
        # 문항 첫 줄 텍스트가 번호보다 먼저 정렬된 경우 포함
        cur["stem"].append(t)
    else:
        cur["choices"][-1] = jn(cur["choices"][-1], t)

out = []
for n in sorted(questions):
    q = questions[n]
    folded = []
    for line in (x for x in q["stem"] if x):
        if folded and not folded[-1].endswith(("?", ".", ")")) and not re.match(r"^([ㄱ-ㅎ가-하]\.|\(|[-·○※]|<)", line):
            folded[-1] = jn(folded[-1], line)
        else:
            folded.append(line)
    stem = "\n".join(folded)
    out.append({"number": n, "page": q["page"], "stem": stem, "choices": q["choices"], "review": len(q["choices"]) not in (0, 5)})
json.dump(out, open(sys.argv[2], "w", encoding="utf-8"), ensure_ascii=False, indent=1)
print(len(out), "문항, 보기 수 이상:", [q["number"] for q in out if q["review"]])
