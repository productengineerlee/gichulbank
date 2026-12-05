# 해설 작성용 문항 출력(1·2교시 합친 번호): python -I scripts/ycounsel/dump.py <급> <회> <from> <to>
import json, os, sys
sys.stdout.reconfigure(encoding="utf-8")
lv, rnd, a, b = sys.argv[1], sys.argv[2], int(sys.argv[3]), int(sys.argv[4])
base = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..", "data", "ycounsel")
qs = []
for g in (1, 2):
    d = json.load(open(os.path.join(base, f"{lv}-{rnd}-{g}.json"), encoding="utf-8"))
    qs += [d[k] for k in sorted(d, key=int)]
C = "①②③④⑤"
for n, q in enumerate(qs, 1):
    if a <= n <= b:
        multi = "".join(C[x - 1] for x in q.get("acceptedAnswers", []))
        print(f"@{n} [{q['subject']}] 정답{C[q['answer'] - 1]}" + (f"(복수 {multi})" if multi else "") + f"\n{q['stem']}")
        print(" / ".join(f"{C[c['label'] - 1]}{c['content']}" for c in q["choices"]))
