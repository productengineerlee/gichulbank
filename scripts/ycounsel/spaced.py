# 글자 좌표 간격으로 띄어쓰기를 복원해 텍스트를 뽑는다. 1단 편집: 줄 높이(y) 순서, 같은 줄 조각은 x 순서로 합친다.
import fitz, sys

OPEN, CLOSE = "｢", "｣"


def page_lines(p):
    raw = p.get_text("rawdict")
    lines = []
    for b in raw["blocks"]:
        for l in b.get("lines", []):
            chars = [c for s in l["spans"] for c in s["chars"]]
            if not chars:
                continue
            size = max(s["size"] for s in l["spans"])
            out = ""
            prev = None
            for c in chars:
                if prev is not None and c["c"] != " ":
                    gap = c["bbox"][0] - prev["bbox"][2]
                    if gap > size * 0.18 and not out.endswith(" "):
                        out += " "
                out += c["c"]
                prev = c
            lines.append((chars[0]["bbox"][0], (l["bbox"][1] + l["bbox"][3]) / 2, out.strip()))
    return lines


d = fitz.open(sys.argv[1])
res = []
for i, p in enumerate(d):
    res.append(f"<<PAGE {i+1}>>")
    ls = sorted(page_lines(p), key=lambda l: (l[1], l[0]))
    rows = []
    for x, y, t in ls:
        if not t:
            continue
        if rows and abs(y - rows[-1][0]) < 3.5:
            rows[-1][1].append((x, t))
        else:
            rows.append([y, [(x, t)]])
    for y, parts in rows:
        parts.sort()
        line = ""
        for x, t in parts:
            if line and not line.endswith(OPEN) and not t.startswith(CLOSE):
                line += " "
            line += t
        res.append(line)
open(sys.argv[2], "w", encoding="utf-8").write("\n".join(res))
