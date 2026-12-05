import sys, fitz, re
sys.stdout.reconfigure(encoding='utf-8')
doc = fitz.open(sys.argv[1])
for pno, page in enumerate(doc):
    print(f"== p{pno+1} size {page.rect.width:.0f}x{page.rect.height:.0f}")
    for b in page.get_text("dict")["blocks"]:
        for l in b.get("lines", []):
            t = "".join(s["text"] for s in l["spans"]).strip()
            if re.match(r"^(【문제|물음|조건|○|※|-)", t.replace(" ","")) or "문제" in t[:4]:
                print(f"  y={l['bbox'][1]:.0f}-{l['bbox'][3]:.0f} x={l['bbox'][0]:.0f} {t[:50]}")
    # drawings extents
    ys=[d['rect'] for d in page.get_drawings()]
    if ys:
        print("  draw y-range", min(r.y0 for r in ys), max(r.y1 for r in ys))
