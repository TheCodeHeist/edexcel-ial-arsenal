"""Give a scanned question paper the text layer the segmenter reads, so a scan can be cut like any other paper.

Usage:
    pipeline/.venv/bin/python pipeline/ocr.py <paper id>     writes pipeline/cache/pdf/<paper id>_qp_ocr.pdf

Some question papers come only as scans (WBI14 June 2026): every page is one picture, with no words and no drawings
for segment.py to find. This keeps each page as it is and lays over it, invisibly:

- the words Tesseract reads, line by line, without the 'DO NOT WRITE IN THIS AREA' margins and without the noise
  it reads in pictures and in rows of dots (low-confidence or mostly-symbol words are dropped);
- a dotted answer line, as a line of '.' text, wherever the scan has a long row of evenly spaced dots, so the
  segmenter trims answer space exactly as it does on a printed paper;
- an empty rectangle over every other patch of ink (graphs, diagrams, table rules), so a crop reaches a figure
  as it would a vector drawing;
- an empty rectangle on the page's own frame, the rounded box round the printable area. A scanned page sits
  a little off, and at its own size (WBI14 June 2026: the frame's left edge is anywhere from 23 to 37 pt in), so
  without it segment.py would take every page for a standard one, and its fixed crop edges would cut off question
  numbers on some pages and take in the frame's grey line on others (#109).

segment.py opens <id>_qp_ocr.pdf instead of <id>_qp.pdf when it exists. The original file is never changed, so
its checksum still matches sources.json. The scan's cover is read by a person (registry/covers-by-eye.json).
Needs the tesseract program (dnf install tesseract).
"""

import csv
import hashlib
import io
import re
import subprocess
import sys
from pathlib import Path

import numpy as np
import pymupdf
from PIL import Image

sys.path.insert(0, str(Path(__file__).resolve().parent))
import segment as S  # noqa: E402

DPI = 300
K = 72 / DPI                     # pixels to points
K150 = 72 / 150                  # pixels to points at the dpi the frame is found at
INK = 150                        # grey level below which a pixel is ink
FAINT = 200                      # the same for the grey marks, '(1)', which barely reach INK
MIN_CONF = 55                    # Tesseract word confidence to keep a word


def words(img, psm=3):
    """Tesseract's words as (x0, y0, x1, y1, text, conf, line key), in pixels. psm 3 reads the page as blocks of
    text; psm 11 ('sparse text') also finds the small grey marks, '(2)', that sit alone at the right."""
    buf = io.BytesIO()
    img.save(buf, format="PNG")
    out = subprocess.run(["tesseract", "stdin", "stdout", "--psm", str(psm), "tsv"], input=buf.getvalue(),
                         capture_output=True, check=True).stdout.decode()
    rows = csv.DictReader(io.StringIO(out), delimiter="\t", quoting=csv.QUOTE_NONE)
    got = []
    for r in rows:
        t = (r.get("text") or "").strip()
        if not t or float(r["conf"]) < 0:
            continue
        x, y, w, h = (int(r[k]) for k in ("left", "top", "width", "height"))
        got.append((x, y, x + w, y + h, t, float(r["conf"]), (psm, r["block_num"], r["par_num"], r["line_num"])))
    return got


LABEL = re.compile(r"\*?\((?:[a-z]|[ivx]{1,4}|\d{1,2})\)[.,:;]?|\*?\d{1,2}[.,]?")


def read_alone(img, box, chars, pattern):
    """One short token read on its own from a box of the page (psm 7, only `chars`), or None unless it matches."""
    buf = io.BytesIO()
    img.crop(box).save(buf, format="PNG")
    out = subprocess.run(["tesseract", "stdin", "stdout", "--psm", "7", "-c", f"tessedit_char_whitelist={chars}"],
                         input=buf.getvalue(), capture_output=True, check=True).stdout.decode().strip()
    return out if re.fullmatch(pattern, out) else None


def wordy(t):
    """A real word, number or label rather than noise read off a picture: mostly letters or digits, or one of
    the short tokens a paper prints ('(a)', '(2)', '=', '%')."""
    if LABEL.fullmatch(t):
        return True                                   # a label or a mark: '(b)', '(iii)', '*(c)', '(2)', '7'
    core = sum(c.isalnum() for c in t)
    return core >= max(1, 0.6 * len(t)) or t in ("=", "%", "+", "-", "×", "÷", "/", "*")


def dotted_rows(ink):
    """(y0, y1, x0, x1) pixel boxes of dotted answer lines: a thin band of short, evenly spaced runs of ink with
    clear space above and below. (A row sliced through a line of text also has many short runs, but its band is
    tall and its runs are uneven.)"""
    hits = []
    for y in range(ink.shape[0]):
        row = ink[y]
        edges = np.flatnonzero(np.diff(np.concatenate(([0], row.astype(np.int8), [0]))))
        starts, ends = edges[::2], edges[1::2]
        short = (ends - starts) <= 10
        if short.sum() >= 40 and (ends[short][-1] - starts[short][0]) > 600 and short.mean() > 0.8:
            gaps = np.diff(starts[short])
            if gaps.std() < 0.35 * gaps.mean():
                hits.append((y, starts[short][0], ends[short][-1]))
    boxes = []
    for y, x0, x1 in hits:
        if boxes and y - boxes[-1][1] <= 2:
            b = boxes[-1]
            boxes[-1] = (b[0], y, min(b[2], x0), max(b[3], x1))
        else:
            boxes.append((y, y, x0, x1))
    clear = lambda y0, y1, x0, x1: ink[max(0, y0):max(0, y1), x0:x1].mean() < 0.01 if y1 > y0 else True
    return [(y0, y1, x0, x1) for y0, y1, x0, x1 in boxes
            if y1 - y0 <= 8 and clear(y0 - 12, y0 - 2, x0, x1) and clear(y1 + 3, y1 + 13, x0, x1)]


def strip_edge_rules(a, x0, x1, reach=100, tall=150):
    """Clear, in place, the long vertical rules near the column's edges: the sides of the box a question is
    printed in. Left in, one would join every row of the page into a single band."""
    for c in list(range(x0, min(x0 + reach, a.shape[1]))) + list(range(max(0, x1 - reach), x1)):
        col = a[:, c].astype(np.int8)
        edges = np.flatnonzero(np.diff(np.concatenate(([0], col, [0]))))
        for s, e in zip(edges[::2], edges[1::2]):
            if e - s >= tall:
                a[s:e, max(0, c - 2):c + 3] = False


def ink_bands(ink, gap):
    """(y0, y1, x0, x1) pixel boxes of the remaining ink, a box per run of inked rows (gaps up to `gap`)."""
    rows = np.flatnonzero(ink.sum(axis=1) >= 3)
    bands = []
    for y in rows:
        if bands and y - bands[-1][1] <= gap:
            bands[-1][1] = y
        else:
            bands.append([y, y])
    out = []
    for y0, y1 in bands:
        cols = np.flatnonzero(ink[y0:y1 + 1].any(axis=0))
        # skip specks: dust, and what's left of a scan's dark border at a corner of the column (WBI14 June 2026
        # p28, which carried 7(d) onto the next page)
        if (y1 - y0 >= 6 or len(cols) > 300) and (y1 - y0 >= 25 or cols[-1] - cols[0] >= 25):
            out.append((y0, y1 + 1, cols[0], cols[-1] + 1))
    return out


def scan_frame(grey, page_rect):
    """The page frame as the scan shows it, or None. Each side is the frame line's inner edge, so a crop a point
    inside the frame stays clear of the line and the scan's grey blur round it.

    A side is the outermost long line in its margin: a column (or row) dark over 80% of the page's middle
    (one pixel either side allowed, for a slightly turned page). The page's own edge, which a scanner leaves
    dark, is skipped. A side that's missing or out of proportion with the others is worked out from them."""
    dark = grey < 185
    edge = 10                                      # how far in from the page's (or its border's) edge a frame is
    h, w = dark.shape
    px = lambda pt: int(pt / K150)

    def profile(a):
        b = a.copy()
        b[:, 1:] |= a[:, :-1]
        b[:, :-1] |= a[:, 1:]
        return b.mean(axis=0)

    cols = profile(dark[int(h * .2):int(h * .8)])
    rows = profile(dark[:, int(w * .2):int(w * .8)].T)

    def side(prof, lo, hi, inward):
        """The inner edge of the outermost line between lo and hi (points), scanning in the `inward` direction.
        A dark band running in from the page's edge is the scanner's border, however wide (WBI14 June 2026 p28's
        right edge is 14 pt of black): the search starts past it."""
        border = 0 if inward > 0 else len(prof) - 1
        while 0 <= border < len(prof) and prof[border] > .5:
            border += inward
        if inward > 0:
            rng = range(max(px(lo), border + px(edge)), min(len(prof), px(hi)))
        else:
            rng = range(min(px(hi), border - px(edge)), px(lo), -1)
        for i in rng:
            if prof[i] > .8:
                while 0 <= i + inward < len(prof) and prof[i + inward] > .5:
                    i += inward
                return (i + (1 if inward > 0 else 0)) * K150
        return None

    x0 = side(cols, edge, 90, 1)
    x1 = side(cols, 500, page_rect.width - edge, -1)
    y0 = side(rows, edge, 110, 1)
    y1 = side(rows, 700, page_rect.height - edge, -1)
    ratio = S.STD_FRAME.width / S.STD_FRAME.height
    if None not in (x0, x1, y0, y1) and abs((x1 - x0) / (y1 - y0) / ratio - 1) < 0.02:
        return pymupdf.Rect(x0, y0, x1, y1)
    if x0 is not None and x1 is not None and (y0 is None) != (y1 is None):
        height = (x1 - x0) / ratio
        return pymupdf.Rect(x0, y1 - height if y0 is None else y0, x1, y0 + height if y1 is None else y1)
    if y0 is not None and y1 is not None and (x0 is None) != (x1 is None):
        width = (y1 - y0) * ratio
        return pymupdf.Rect(x1 - width if x0 is None else x0, y0, x0 + width if x1 is None else x1, y1)
    return None


def ocr_page(src_page, page):
    """Lay the invisible text, dots and figure boxes over `page`, a copy of `src_page`."""
    pix = src_page.get_pixmap(dpi=DPI, colorspace=pymupdf.csGRAY)
    img = Image.frombytes("L", (pix.width, pix.height), pix.samples)
    grey = np.asarray(img)
    ink = grey < INK
    # the column only: the margins hold the sideways 'DO NOT WRITE IN THIS AREA' and the page-edge marks
    small = src_page.get_pixmap(dpi=150, colorspace=pymupdf.csGRAY)
    found_frame = scan_frame(np.frombuffer(small.samples, np.uint8).reshape(small.height, small.width),
                             src_page.rect)
    fr = S.Frame(found_frame) if found_frame else S.page_frame(src_page)
    col = fr.from_std(S.COL_X0, S.COL_Y0, S.COL_X1, S.COL_Y1)
    cx0, cy0, cx1, cy1 = (int(v / K) for v in col)
    mask = np.zeros_like(ink)
    mask[cy0:cy1, cx0:cx1] = True
    ink &= mask
    faint = (grey < FAINT) & mask
    strip_edge_rules(faint, cx0, cx1)
    ink &= faint
    font = pymupdf.Font("helv")
    rest = ink.copy()                                 # what's left once words and dots are taken out: figures

    dots = dotted_rows(ink)
    for y0, y1, x0, x1 in dots:
        rest[max(0, y0 - 3):y1 + 4, x0:x1] = False
        faint[max(0, y0 - 3):y1 + 4, x0:x1] = False

    keep = lambda w: w[5] >= (40 if LABEL.fullmatch(w[4]) else MIN_CONF) and wordy(w[4])
    found = [w for w in words(img) if keep(w)]
    # labels and marks the block reading missed, from a sparse reading (where nothing was kept already)
    found += [w for w in words(img, psm=11) if LABEL.fullmatch(w[4]) and keep(w) and not any(
        w[0] < v[2] and v[0] < w[2] and w[1] < v[3] and v[1] < w[3] for v in found)]
    lines = {}
    for x0, y0, x1, y1, t, conf, key in found:
        if x1 < cx0 or x0 > cx1 or y1 < cy0 or y0 > cy1:
            continue
        if any(y0 <= b1 + 3 and b0 - 3 <= y1 and x0 < bx1 and bx0 < x1 for b0, b1, bx0, bx1 in dots):
            continue                                  # noise read off a dotted line
        lines.setdefault(key, []).append((x0, y0, x1, y1, t))
        rest[y0:y1, x0:x1] = False
        faint[y0:y1, x0:x1] = False
    # a mark, '(1)', small and grey, alone at the right, that neither reading found (WBI14 June 2026 2(a)(i))
    mx0 = int(fr.from_std(470, 0, 470, 0).x0 / K)
    for y0, y1, x0, x1 in ink_bands(faint[:, mx0:cx1], gap=4):
        if 15 <= y1 - y0 <= 70 and (m := read_alone(img, (mx0 + x0 - 8, y0 - 6, mx0 + x1 + 8, y1 + 6),
                                                    "()0123456789", r"\(\d{1,2}\)")):
            lines[("mark", y0)] = [(mx0 + x0, y0, mx0 + x1, y1, m)]
            rest[y0:y1, mx0 + x0:mx0 + x1] = False
    for key, ws in lines.items():
        ws.sort()
        x0, y0, y1 = ws[0][0], min(w[1] for w in ws), max(w[3] for w in ws)
        if x0 - cx0 > 40 and not LABEL.fullmatch(ws[0][4]) and rest[y0:y1, cx0:x0 - 10].sum() > 40:
            # a question number standing alone left of its first line (bold, beside a box edge: Q3)
            if n := read_alone(img, (cx0, y0 - 4, x0 - 10, y1 + 4), "0123456789*", r"\*?\d{1,2}"):
                cols = np.flatnonzero(rest[y0:y1, cx0:x0 - 10].any(axis=0))
                ws.insert(0, (cx0 + cols[0], y0, cx0 + cols[-1] + 1, y1, n))
                rest[y0:y1, cx0:x0 - 10] = False
        # a wide gap splits a line, as on a printed paper ('(a)   (i)   Calculate …', '…   (2)')
        pieces = [[ws[0]]]
        for w in ws[1:]:
            if w[0] - pieces[-1][-1][2] > 60:
                pieces.append([w])
            else:
                pieces[-1].append(w)
        for p in pieces:
            x0, y0 = p[0][0] * K, min(w[1] for w in p) * K
            y1 = max(w[3] for w in p) * K
            text = " ".join(w[4] for w in p)
            size = max(4.0, (y1 - y0) * 0.95)
            width = (p[-1][2] - p[0][0]) * K
            # stretch the text to the words' real width, so the line's box matches the scan
            scale = width / max(1.0, font.text_length(text, size))
            page.insert_text((x0, y1 - 0.2 * size), text, fontname="helv", fontsize=size, render_mode=3,
                             morph=(pymupdf.Point(x0, y1), pymupdf.Matrix(scale, 1)))
    for y0, y1, x0, x1 in dots:
        size = 8.0
        n = max(3, int((x1 - x0) * K / font.text_length(".", size)))
        page.insert_text((x0 * K, (y1 + 1) * K), "." * n, fontname="helv", fontsize=size, render_mode=3)
    figures = ink_bands(rest, gap=int(6 / K))
    # grey marks: a table's rules and checkboxes are grey (WBI14 June 2026 1(a)'s bottom rule). Only narrower
    # than a question's box, whose grey border runs the column's width and isn't content.
    for y0, y1, x0, x1 in figures:
        faint[y0:y1, x0:x1] = False
    figures += [b for b in ink_bands(faint, gap=int(2 / K)) if (b[3] - b[2]) * K < 470]
    for y0, y1, x0, x1 in figures:
        page.draw_rect(pymupdf.Rect(x0 * K, y0 * K, x1 * K, y1 * K), color=None, fill=(1, 1, 1), fill_opacity=0)
    if found_frame:                               # segment.page_frame() takes the largest frame-sized drawing
        page.draw_rect(found_frame, color=None, fill=(1, 1, 1), fill_opacity=0)
    return found_frame


def main():
    if len(sys.argv) != 2:
        sys.exit(__doc__)
    pid = sys.argv[1]
    data = (S.CACHE / f"{pid}_qp.pdf").read_bytes()     # one snapshot: the pages read and the checksum stamped
    src = pymupdf.open("pdf", data)
    out = pymupdf.open()
    out.insert_pdf(src)
    for pno in range(src.page_count):
        found = ocr_page(src[pno], out[pno])
        print(f"page {pno + 1}/{src.page_count}: frame "
              + (", ".join(f"{v:.1f}" for v in found) if found else "not found, standard one used"))
    path = S.CACHE / f"{pid}_qp_ocr.pdf"
    # stamped with the scan's checksum, so segment.qp_path() ignores it once the PDF is replaced
    out.set_metadata({**out.metadata, "keywords": f"ocr-of:{hashlib.sha256(data).hexdigest()}"})
    tmp = path.with_suffix(".tmp")
    try:                                        # never leave a half-written copy where segment.py looks
        out.save(tmp, garbage=3, deflate=True)
        tmp.replace(path)
    finally:
        tmp.unlink(missing_ok=True)
    print(f"\nwrote {path}")


if __name__ == "__main__":
    main()
