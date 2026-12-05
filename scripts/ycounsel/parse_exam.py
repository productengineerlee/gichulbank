# 청소년상담사 시험지 PDF → 교시별 문항 JSON(과목 머리줄 "제N과목(필수|선택) : 과목명"으로 과목·선택 여부 인식).
# 사용: python -I scripts/ycounsel/parse_exam.py <pdf> <교시> <out.json>   (2·3급처럼 표 영역이 모두 박스면 TAB=box)
# - 글자 좌표 간격으로 띄어쓰기 복원
# - 선으로 그린 영역: 세로선 2개·가로선 2개면 박스(:::box), 그 이상이면 표(TABLE 표시 → 손으로 마크다운 표 작성)
import fitz, sys, json, re

OPEN, CLOSE = "｢", "｣"
CIRCLED = "①②③④⑤"
SOFT = "⁣"  # 줄바꿈 이음 표시(나중에 붙여 쓸지 띄어 쓸지 결정)
SUBJECTS = ["청소년연구방법론", "청소년 인권과 참여", "청소년정책론", "청소년기관 운영", "청소년지도자론", "청소년육성제도론", "청소년지도방법론", "청소년심리 및 상담", "청소년문화", "청소년활동", "청소년복지", "청소년프로그램 개발과 평가", "청소년문제와 보호"]


def page_lines(p):
    lines = []
    for b in p.get_text("rawdict")["blocks"]:
        for l in b.get("lines", []):
            chars = [c for s in l["spans"] for c in s["chars"]]
            if not chars:
                continue
            size = max(s["size"] for s in l["spans"])
            out, prev = "", None
            for c in chars:
                if prev is not None and c["c"] != " ":
                    if c["bbox"][0] - prev["bbox"][2] > size * 0.18 and not out.endswith(" "):
                        out += " "
                out += c["c"]
                prev = c
            if out.strip():
                lines.append((chars[0]["bbox"][0], (l["bbox"][1] + l["bbox"][3]) / 2, out.strip()))
    return lines


def regions(p):
    segs = []
    for dr in p.get_drawings():
        for it in dr["items"]:
            if it[0] == "l":
                a, b = it[1], it[2]
                if abs(a.y - b.y) < 1 and abs(a.x - b.x) > 40:
                    segs.append(("h", min(a.x, b.x), a.y, max(a.x, b.x), a.y))
                elif abs(a.x - b.x) < 1 and abs(a.y - b.y) > 8:
                    segs.append(("v", a.x, min(a.y, b.y), a.x, max(a.y, b.y)))
            elif it[0] == "re":
                r = it[1]
                if r.width > 40 and r.height > 8:
                    segs += [("h", r.x0, r.y0, r.x1, r.y0), ("h", r.x0, r.y1, r.x1, r.y1), ("v", r.x0, r.y0, r.x0, r.y1), ("v", r.x1, r.y0, r.x1, r.y1)]
    comps = []
    for s in segs:
        box = [s[1] - 2, s[2] - 2, s[3] + 2, s[4] + 2]
        merged = [c for c in comps if not (box[2] < c["b"][0] or box[0] > c["b"][2] or box[3] < c["b"][1] or box[1] > c["b"][3])]
        for c in merged:
            comps.remove(c)
            box = [min(box[0], c["b"][0]), min(box[1], c["b"][1]), max(box[2], c["b"][2]), max(box[3], c["b"][3])]
        segs_all = [s] + [x for c in merged for x in c["s"]]
        comps.append({"b": box, "s": segs_all})
    out = []
    for c in comps:
        vx = sorted({round(s[1]) for s in c["s"] if s[0] == "v"})
        hy = sorted({round(s[2]) for s in c["s"] if s[0] == "h"})
        w, h = c["b"][2] - c["b"][0], c["b"][3] - c["b"][1]
        if w < 150 or h < 12 or (not vx and len(hy) < 2):
            continue  # 글자 획·밑줄 등
        if c["b"][1] < 90 and p.number == 0:
            continue  # 1쪽 시험 제목 박스
        kind = "box" if len(vx) <= 2 and len(hy) <= 2 else "table"
        out.append((kind, c["b"]))
    return out


def page_rows(p):
    regs = regions(p)
    ls = sorted(page_lines(p), key=lambda l: (l[1], l[0]))
    rows = []
    for x, y, t in ls:
        if rows and abs(y - rows[-1]["y"]) < 3.5:
            rows[-1]["parts"].append((x, t))
        else:
            rows.append({"y": y, "parts": [(x, t)]})
    out = []
    for r in rows:
        r["parts"].sort()
        line = ""
        for x, t in r["parts"]:
            if line and not line.endswith(OPEN) and not t.startswith(CLOSE):
                line += " "
            line += t
        tag = None
        for i, (kind, b) in enumerate(regs):
            if b[1] <= r["y"] <= b[3]:
                tag = (kind, i)
        out.append((tag, line, r["parts"][0][0]))
    return out


import os
TABLE_AS_BOX = os.environ.get("TAB") == "box"  # 2·3급은 표로 잡힌 영역이 모두 이중 테두리 박스


def main():
    pdf, gyosi, out_path, subjects = sys.argv[1], int(sys.argv[2]), sys.argv[3], SUBJECTS
    d = fitz.open(pdf)
    rows = []
    for pi, p in enumerate(d):
        for tag, line, x in page_rows(p):
            if re.match(r"^\d{4}년도 제\d+회 \d급 청소년상담사", line):
                continue  # 쪽 꼬리말
            rows.append((pi + 1, (pi, tag) if tag else None, line, x))

    questions, cur, subject, electives = {}, None, None, {}
    for page, tag, line, x in rows:
        hm = re.match(r"^제\d과목\((필수|선택)\)\s*:\s*(.+)$", line)
        if hm:
            subject = hm.group(2).strip()
            electives[subject] = hm.group(1) == "선택"
            continue
        m = re.match(r"^(\d+)\.\s*(.*)$", line)
        if m and tag is None and (cur is None or int(m.group(1)) == cur["n"] + 1):
            cur = {"n": int(m.group(1)), "subject": subject, "page": page, "lines": []}
            questions[cur["n"]] = cur
            line = m.group(2)
            if not line:
                continue
        if cur is None:
            continue
        cur["lines"].append((tag, line))

    result, warnings = {}, []
    for n, q in questions.items():
        stem_parts, choices, region_open = [], {}, None
        choice_text = []
        for tag, line in q["lines"]:
            if tag is None and (line.startswith("①") or (choice_text and line[0] in CIRCLED)):
                choice_text.append(line)
            elif choice_text:
                choice_text[-1] += SOFT + line  # 보기 줄바꿈(표 안 보기 포함)
            else:
                stem_parts.append((tag, line))
        # 보기 분해
        joined = " ".join(choice_text)
        pieces = re.split(r"([①②③④⑤])", joined)
        for i in range(1, len(pieces), 2):
            choices[CIRCLED.index(pieces[i]) + 1] = pieces[i + 1].strip()
        if sorted(choices) != [1, 2, 3, 4, 5]:
            warnings.append(f"q{n}: choices {sorted(choices)}")
        # 지문: 영역별로 묶기
        stem, buf, last_tag = [], [], "INIT"
        def flush(tag, buf):
            if not buf:
                return
            if tag is None:
                stem.append(join_prose(buf))
            elif tag[1][0] == "box" or TABLE_AS_BOX:
                stem.append(":::box\n" + join_box(buf) + "\n:::")
            else:
                stem.append("[[TABLE]]\n" + "\n".join(buf) + "\n[[/TABLE]]")
        for tag, line in stem_parts:
            if TABLE_AS_BOX and tag is not None:
                tag = (0, ("box", 0))  # 이중 테두리로 영역이 둘로 잡혀도 박스 하나로
            if tag != last_tag and last_tag != "INIT":
                flush(last_tag, buf)
                buf = []
            buf.append(line)
            last_tag = tag
        flush(last_tag, buf)
        prompt = "\n".join(stem)
        if "[[TABLE]]" in prompt:
            warnings.append(f"q{n}: TABLE (page {q['page']})")
        result[str(n)] = {"gyosi": gyosi, "gyosiNumber": n, "subject": q["subject"], "elective": electives.get(q["subject"]), "page": q["page"], "stem": prompt,
                          "choices": [{"label": k, "content": v} for k, v in sorted(choices.items())]}
    json.dump(result, open(out_path, "w", encoding="utf-8"), ensure_ascii=False, indent=2)
    print(out_path, len(result), "questions")
    for w in warnings:
        print("  WARN", w)


ITEM = re.compile(r"^[가-힣A-Z]{1,6}\s?:\s|^(ㄱ|ㄴ|ㄷ|ㄹ|ㅁ|ㅂ|ㅅ|ㅇ|가|나|다|라|마|바|A|B|C|D)[.)]\s|^[○◦•·\-※]|^\(\s?[가-힣A-Za-z]\s?\)|^<[^>]+>$|^\[[^\]]+\]$")


def join_prose(lines):
    return SOFT.join(lines).strip()


def join_box(lines):
    out = []
    # 한 줄에 두 항목(ㄱ. … ㄴ. …)이 나란히 놓인 박스는 항목마다 줄을 나눈다
    lines = [piece for line in lines for piece in re.split(r" (?=[ㄱ-ㅎ]\. )", line)]
    for line in lines:
        if out and not ITEM.match(line):
            out[-1] += SOFT + line
        else:
            out.append(line)
    return "\n".join(out)


main()
