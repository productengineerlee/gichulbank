import sys, fitz
sys.stdout.reconfigure(encoding='utf-8')
# 사용: python -I la2_crop.py <2차.pdf> <출력 폴더> <회차>  → q{문제번호}.png 를 {회}-2-p{n}.png 로 옮긴다
doc = fitz.open(sys.argv[1]); out = sys.argv[2]; rnd = int(sys.argv[3]) if len(sys.argv) > 3 else 12
Z = 2.5
CROPS_BY_ROUND = {}
CROPS_BY_ROUND[12] = {
  5: [(2, 425, 722)],
  6: [(3, 105, 432)],
  7: [(4, 105, 368)],
  8: [(5, 84, 788)],
  10: [(7, 108, 765)],
  11: [(9, 155, 428)],
  12: [(9, 468, 600)],
  14: [(10, 140, 458)],
  15: [(10, 525, 790)],
  16: [(11, 105, 556)],
  17: [(12, 140, 472)],
  18: [(13, 106, 722), (14, 40, 215)],
  19: [(15, 125, 790), (16, 40, 248)],
  20: [(17, 125, 790), (18, 40, 540)],
}
CROPS_BY_ROUND[11] = {
  1: [(1, 266, 532)], 5: [(2, 555, 700)], 6: [(3, 120, 762)], 7: [(5, 100, 626)],
  8: [(6, 100, 600)], 9: [(7, 86, 545)], 10: [(8, 120, 384)], 11: [(9, 203, 626)],
  12: [(10, 88, 302)], 13: [(11, 103, 384)], 14: [(12, 86, 252)], 15: [(12, 397, 544)],
  16: [(13, 120, 486)], 17: [(14, 120, 464)], 18: [(15, 120, 650), (16, 40, 268)],
  19: [(17, 88, 556)], 20: [(18, 126, 446)],
}
CROPS = CROPS_BY_ROUND[rnd]
for q, parts in CROPS.items():
    pixes = [doc[p-1].get_pixmap(matrix=fitz.Matrix(Z, Z), clip=fitz.Rect(18, y0, 578, y1)) for p, y0, y1 in parts]
    w = max(px.width for px in pixes); h = sum(px.height for px in pixes)
    canvas = fitz.Pixmap(fitz.csRGB, fitz.IRect(0, 0, w, h), False); canvas.set_rect(canvas.irect, (255, 255, 255))
    y = 0
    for px in pixes:
        px2 = fitz.Pixmap(fitz.csRGB, px) if px.n != 3 or px.alpha else px
        px2.set_origin(0, y); canvas.copy(px2, px2.irect); y += px.height
    canvas.save(f"{out}/q{q}.png"); print(q, w, h)
