# 손해평가사 1차 문제지 → 행 단위 텍스트(띄어쓰기 복원, 박스 표시). 사용: python -I extract_la.py <pdf> <out.txt>
import sys, fitz

pdf, out = sys.argv[1], sys.argv[2]
doc = fitz.open(pdf)
res = []
for pn, page in enumerate(doc):
    # 박스: 세로선 두 개(높이 25 이상)로 둘러싼 영역. 머리 과목 제목 상자(y 80~112, x 190~405)는 제외
    verts = []
    for dr in page.get_drawings():
        r = dr["rect"]
        if r.height > 25 and r.width < 2 and all(it[0] == "l" for it in dr["items"]):
            verts.append((round(r.x0), round(r.y0), round(r.y1)))
    boxes = set()
    for x, y0, y1 in verts:
        for x2, a, b in verts:
            if x2 - x > 300 and abs(a - y0) < 2 and abs(b - y1) < 2:
                boxes.add((x, y0, x2, y1))
    boxes = sorted(boxes, key=lambda b: b[1])
    chars = []
    raw = page.get_text("rawdict")
    for b in raw["blocks"]:
        for l in b.get("lines", []):
            for s in l["spans"]:
                for c in s["chars"]:
                    x0, y0, x1, y1 = c["bbox"]
                    chars.append((round((y0 + y1) / 2 / 3), x0, x1, c["c"], s["size"], (y0 + y1) / 2))
    # 행 묶기
    rows = {}
    for ch in chars:
        key = ch[0]
        rows.setdefault(key, []).append(ch)
    merged = []
    for key in sorted(rows):
        if merged and key - merged[-1][0] <= 1 and abs(rows[key][0][5] - merged[-1][1][0][5]) < 4:
            merged[-1][1].extend(rows[key])
        else:
            merged.append([key, rows[key]])
    for key, row in merged:
        row.sort(key=lambda c: c[1])
        y = sum(c[5] for c in row) / len(row)
        if y < 75 or y > 795:
            continue
        if 80 < y < 112 and row[0][1] > 180:
            continue  # 과목 제목
        size = max(c[4] for c in row)
        segs, cur, prev = [], "", None
        for c in row:
            if c[3] == " ":
                continue
            if prev is not None:
                gap = c[1] - prev[2]
                if gap > 25:
                    segs.append((cur_x, cur)); cur = ""
                elif gap > size * 0.28:
                    cur += " "
            if cur == "":
                cur_x = c[1]
            cur += c[3]
            prev = c
        if cur:
            segs.append((cur_x, cur))
        inbox = any(b[0] < row[0][1] < b[2] and b[1] < y < b[3] for b in boxes)
        for x, t in segs:
            res.append(f"{pn+1}\t{round(x)}\t{'B' if inbox else '-'}\t{t}")
open(out, "w", encoding="utf-8").write("\n".join(res))
