# 정답표 이미지의 답 칸을 잘라 글자 모양끼리 묶고, 손으로 옮긴 정답과 어긋나는 칸을 찾는다.
# 사용: python -I verify_keys.py <keys.txt> <name>=<image.png> ...
import sys
import numpy as np
import fitz


def load(path):
    pix = fitz.Pixmap(path)
    a = np.frombuffer(pix.samples, dtype=np.uint8).reshape(pix.height, pix.width, pix.n)[:, :, :3]
    return a.mean(axis=2)


def runs(mask, min_len):
    out, start = [], None
    for i, v in enumerate(list(mask) + [False]):
        if v and start is None:
            start = i
        elif not v and start is not None:
            if i - start >= min_len:
                out.append((start, i))
            start = None
    return out


def answer_cells(g):
    gray = (g > 165) & (g < 215)
    row_bands = runs(gray.mean(axis=1) > 0.15, 8)
    cells = []
    for y0, y1 in row_bands:
        band = gray[y0:y1]
        col_runs = runs(band.mean(axis=0) > 0.5, 15)
        for i, (x0, x1) in enumerate(col_runs):
            nx = col_runs[i + 1][0] if i + 1 < len(col_runs) else None
            # 회색(번호) 칸 다음의 흰 칸 = 답. 마지막 칸은 번호칸 폭만큼.
            ax0 = x1 + 2
            ax1 = (nx - 2) if nx else min(g.shape[1] - 1, x1 + (x1 - x0))
            cell = g[y0 + 2:y1 - 2, ax0:ax1]
            cells.append(cell)
    return cells


def glyph(cell):
    ink = cell < 120
    ys, xs = np.where(ink)
    if not len(ys):
        return None
    return ink[ys.min():ys.max() + 1, xs.min():xs.max() + 1]


def main():
    keys = {}
    for line in open(sys.argv[1], encoding="utf-8"):
        parts = line.split()
        if parts:
            keys[parts[0]] = [int(x) for x in parts[1:]]
    samples = []
    for arg in sys.argv[2:]:
        name, path = arg.split("=", 1)
        g = load(path)
        cells = answer_cells(g)
        boxes = [c for c in cells if glyph(c) is not None]
        key = keys[name]
        print(name, "cells", len(boxes), "keys", len(key))
        for n, c in enumerate(boxes[:len(key)], start=1):
            gl = glyph(c).astype(float)
            patch = np.zeros((17, 11))
            patch[:min(17, gl.shape[0]), :min(11, gl.shape[1])] = gl[:17, :11]
            samples.append((name, n, key[n - 1], patch))
    cents = {d: np.mean([s[3] for s in samples if s[2] == d], axis=0) for d in range(1, 6)}
    bad = 0
    margins = []
    for name, n, k, patch in samples:
        dist = {d: float(((patch - c) ** 2).sum()) for d, c in cents.items()}
        best = min(dist, key=dist.get)
        others = sorted(v for d, v in dist.items() if d != k)
        margins.append(others[0] - dist[k])
        if best != k:
            bad += 1
            print("  MISMATCH", name, n, "typed", k, "looks like", best, {d: round(v, 1) for d, v in dist.items()})
    print("min margin", round(min(margins), 1), "median", round(float(np.median(margins)), 1))
    print("OK" if not bad else f"{bad} mismatches")


main()
