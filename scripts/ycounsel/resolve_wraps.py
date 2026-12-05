# 줄바꿈 이음 표시(U+2063)를 붙여 쓸지(단어 중간 끊김) 띄어 쓸지 정한다.
# 기준: 시험지 전체 텍스트의 낱말 목록. 이어 붙인 말이 다른 곳에 한 낱말로 나오면 붙여 쓴다.
# 사용: python -I resolve_wraps.py <overrides.txt> <out_dir> <vocab_txt...> -- <json...>
import sys, json, re, collections, os

SOFT = "⁣"
args = sys.argv[1:]
overrides_path, out_dir = args[0], args[1]
sep = args.index("--")
vocab_files, json_files = args[2:sep], args[sep + 1:]

strip = lambda t: re.sub(r"^[\"“‘(\[｢<]+|[\"”’)\]｣>.,?!:;]+$", "", t)
vocab = collections.Counter()
for f in vocab_files:
    for tok in open(f, encoding="utf-8").read().split():
        vocab[strip(tok)] += 1

# 수동 결정: "A|B join" 또는 "A|B space"
overrides = {}
if os.path.exists(overrides_path):
    for line in open(overrides_path, encoding="utf-8"):
        line = line.strip()
        if line and not line.startswith("#"):
            pair, decision = line.rsplit(" ", 1)
            overrides[pair] = decision

report = []


def resolve(text, where):
    parts = text.split(SOFT)
    out = parts[0]
    for nxt in parts[1:]:
        a = out.split()[-1] if out.split() else ""
        b = nxt.split()[0] if nxt.split() else ""
        key = f"{a}|{b}"
        sa, sb = strip(a), strip(b)
        joined = strip(a + b)
        if key in overrides:
            decision, why = overrides[key], "override"
        elif not re.search(r"[가-힣]$", a) or not re.match(r"^[가-힣]", b):
            decision, why = "space", "non-hangul"
        elif vocab[joined] > 0:
            decision, why = "join", f"vocab({vocab[joined]})"
        elif vocab[sa] > 1 and vocab[sb] > 1:
            decision, why = "space", "both-words"
        else:
            decision, why = "space", "UNSURE"
        report.append((why, where, key, decision))
        out = out + ("" if decision == "join" else " ") + nxt
    return out


for f in json_files:
    data = json.load(open(f, encoding="utf-8"))
    name = os.path.basename(f)
    for n, q in data.items():
        q["stem"] = resolve(q["stem"], f"{name} q{n} stem")
        for c in q["choices"]:
            c["content"] = resolve(c["content"], f"{name} q{n} ch{c['label']}")
    json.dump(data, open(os.path.join(out_dir, name), "w", encoding="utf-8"), ensure_ascii=False, indent=2)

with open(os.path.join(out_dir, "wrap_report.txt"), "w", encoding="utf-8") as r:
    for why, where, key, decision in sorted(report, key=lambda x: (x[0] != "UNSURE", x[0], x[1])):
        r.write(f"{why}\t{decision}\t{key}\t{where}\n")
c = collections.Counter(w.split("(")[0] for w, *_ in report)
print(dict(c))
