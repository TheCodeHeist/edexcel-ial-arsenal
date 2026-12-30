"""Split a mark scheme into the rows belonging to each question label.

Usage:  pipeline/.venv/bin/python pipeline/markscheme.py WPH14_2026_06 [--preview]

A current-spec IAL mark scheme is one table per question: Question Number | Answer | (Additional Guidance) | Mark,
with a header row repeated on every page and a 'Total for question N' row closing each question. Section A
sits on portrait pages, the rest on landscape ones.

Text positions can't be used to find the rows: the maths fonts (Cambria Math) report line boxes far taller than
the text, so on some lines "Or Lepton number" claims to sit above the "Antilepton" printed over it. Instead:
  - rows are the gaps between the table's ruled horizontal lines (its drawn cell borders),
  - text is placed by its baseline, which those fonts don't distort,
  - a row belongs to the question label printed in it; a row with no label continues the previous one
    (a long answer split over rows or pages), and header and 'Total for question' rows belong to nobody.
"""

import re
import sys
from dataclasses import dataclass, field
from pathlib import Path

import pymupdf

pymupdf.TOOLS.mupdf_display_errors(False)

CACHE = Path(__file__).resolve().parent / "cache" / "pdf"
FIXES = Path(__file__).resolve().parent.parent / "registry" / "label-fixes.json"

# '13(b)(i)', '13 (b) (i)', '*15', and the bracketless '12ai', '14cii', '11a' some years use.
# A letter (a–h) always comes before a roman numeral, so '12ai' is (a)(i), never part (ai).
LABEL = re.compile(r"^\*?(\d{1,2})\s*(?:\(?([a-hjk])\)?)?\s*(?:\(?(i|ii|iii|iv|v|vi|vii|viii|ix|x)\)?)?\*?$")
# The same label with the start of its answer on the same line: '18(b)(iii) Shorter wire gives…'
LABEL_LEAD = re.compile(r"^\*?(\d{1,2})\s*(?:\(([a-hjk])\))?\s*(?:\((i|ii|iii|iv|v|vi|vii|viii|ix|x)\))?\*?(?=\s+\S)")
TOTAL_ROW = re.compile(r"^\(?Total for (question|section|paper)", re.I)
HEADING_WORDS = re.compile(r"^(Question|Number|Question Number|Answers?|Acceptable( Answers?)?|Additional( Guidance)?|Guidance|Mark|Marks|Mar|k|Ma|rk)$", re.I)   # "Mar" + "k", "Ma" + "rk": Mark wrapped in its cell (WBI13 Jan 2021 p15)
NEXT_NOTE = re.compile(r"^.{0,80}\bin question \d{1,2}\.?$", re.I)
# The wordings Pearson has used: 'The only correct answer is B', 'The only correct answer D because…',
# 'D is the correct answer (as …)', 'B is the only correct answer'. 'A is not the correct answer' never matches.
MCQ_KEY = re.compile(r"correct\s+answer\s+(?:is\s*)?\(?([A-D])\b"
                     r"|\b([A-D])\s+is\s+the\s+(?:only\s+)?correct\s+answer")


@dataclass
class Row:
    page: int
    y0: float
    y1: float
    x0: float
    x1: float
    label: str | None = None      # the question label printed in its first column, if any
    texts: list = field(default_factory=list)
    kind: str = "body"            # 'header' | 'total' | 'restated' | 'body'


def norm(m):
    """A LABEL match -> the standard form: '*15' -> '15', '13 (b) (i)' and '13bi' -> '13(b)(i)'."""
    return m[1] + (f"({m[2]})" if m[2] else "") + (f"({m[3]})" if m[3] else "")


def rules(page):
    """y positions of the table's horizontal borders, and the table's left/right edges.

    Everything here is measured as the page is displayed: a page stored portrait with /Rotate 90 has its
    drawings and text mapped through page.rotation_matrix, the frame get_pixmap(clip=…) also uses.

    Borders are often drawn cell by cell, so segments at the same height are pooled: a height counts as a
    row border when its segments together span most of the table."""
    segs = []
    m = page.rotation_matrix
    for d in page.get_drawings():
        for item in d["items"]:
            if item[0] == "l":
                p, q = item[1] * m, item[2] * m
                if abs(p.y - q.y) < 1 and abs(p.x - q.x) > 8:
                    segs.append((min(p.x, q.x), max(p.x, q.x), (p.y + q.y) / 2))
            elif item[0] == "re":
                r = item[1] * m
                if r.height < 2.5 and r.width > 8:       # hairline drawn as a thin filled rectangle
                    segs.append((r.x0, r.x1, (r.y0 + r.y1) / 2))
                elif r.height >= 2.5 and r.width > 8:    # a cell drawn as a box: its top and bottom edges
                    segs += [(r.x0, r.x1, r.y0), (r.x0, r.x1, r.y1)]
    if not segs:
        return [], None, None
    left, right = min(s[0] for s in segs), max(s[1] for s in segs)
    by_y = {}
    for x0, x1, y in segs:
        by_y.setdefault(round(y), []).append((x0, x1))
    ys = []
    for y, spans in sorted(by_y.items()):
        covered = sum(x1 - x0 for x0, x1 in spans)
        if covered > 0.5 * (right - left):
            if ys and y - ys[-1] < 3:            # double-drawn border: keep one
                continue
            ys.append(y)
    return ys, left, right


def picture_boxes(page):
    """Boxes of what is drawn on the page but isn't ruling: images, and paths with curves or slanted lines (a
    skeletal formula, a curly arrow). Table borders and cell boxes are straight and level or upright."""
    m = page.rotation_matrix
    out = [r for r in (pymupdf.Rect(i["bbox"]) * m for i in page.get_image_info()) if r.width > 20 and r.height > 10]
    for d in page.get_drawings():
        if any(it[0] == "c" or (it[0] == "l" and abs(it[1].x - it[2].x) > 1 and abs(it[1].y - it[2].y) > 1)
               for it in d["items"]):
            out.append(d["rect"] * m)
    return out


def pictures(page):
    """(top, bottom) of each of picture_boxes()."""
    return [(r.y0, r.y1) for r in picture_boxes(page)]


def tinted(page):
    """Rectangles filled with a colour (not white or grey). Some mark schemes (WPH14 Jan 2026 A) reprint each
    part's question on a lavender tint between the answer rows; grey fills are headers and totals, everywhere."""
    out = []
    for d in page.get_drawings():
        f, r = d.get("fill"), d["rect"] * page.rotation_matrix
        if f and len(f) == 3 and max(f) - min(f) > 0.1 and r.width > 20 and r.height > 5:
            out.append(r)
    return out


def page_texts(page, tops=None):
    """(x0, baseline y, text) for each line; the baseline is reliable even where the line box isn't.
    `tops`, if given, is filled with each line's cap height above its baseline (from the font size, not the box)."""
    out = []
    m = page.rotation_matrix        # landscape pages stored as rotated portrait ones (Chemistry 2020–22)
    for b in page.get_text("dict")["blocks"]:
        for l in b.get("lines", []):
            spans = [s for s in l["spans"] if s["text"].strip()]
            if not spans:
                continue
            text = " ".join("".join(s["text"] for s in l["spans"]).split())
            x0 = (pymupdf.Rect(l["bbox"]) * m).x0
            out.append((x0, (pymupdf.Point(spans[0]["origin"]) * m).y, text))
            if tops is not None:
                tops[out[-1]] = out[-1][1] - 0.75 * max(s["size"] for s in spans)
    return out


def split(doc, paper_id=None):
    """Every table row on every page, labelled, in reading order.

    `paper_id` picks up that paper's hand-checked label corrections from registry/label-fixes.json."""
    import json
    fixes = json.loads(FIXES.read_text()).get(paper_id, {}) if paper_id and FIXES.exists() else {}
    rows = []
    for pno, page in enumerate(doc):
        ys, left, right = rules(page)
        if len(ys) < 2:
            continue
        tops = {}
        texts = page_texts(page, tops)
        tints = tinted(page)
        boxes = picture_boxes(page)
        ink = [(r.y0, r.y1) for r in boxes]
        label_x = left + 0.12 * (right - left)          # the Question Number column
        # 'Clip with 3bii' under a label says two parts are marked together; its '3bii', wrapped onto a line of its
        # own, can fall into the next row and pass for that row's label (WBI16 Jun 2024 3(b)(i))
        col = sorted((t for t in texts if t[0] < label_x), key=lambda t: t[1])
        clip = {b for a, b in zip(col, col[1:]) if re.search(r"(?i)\bclip(\s+with)?$", a[2])}
        for y0, y1 in zip(ys, ys[1:]):
            row = Row(pno, y0, y1, left, right)
            row.texts = [t for t in texts if y0 < t[1] <= y1 + 1]
            firsts = [t for t in row.texts if t[0] < label_x and t not in clip]
            words = " ".join(t[2] for t in row.texts)
            # The column headings, repeated on each page ('Question Number' may be one line or two).
            # (Not when it also holds a line of answer text: a box pasted over a page, its hidden headings still
            # in the text layer, WBI11 Jun 2023 p29's levels for 7(b).)
            if re.search(r"\bQuestion\b", words) and re.search(r"\bAnswers?\b", words) and not any(
                    LABEL.match(t[2]) for t in firsts) and not any(
                    len(t[2].split()) >= 5 and not re.search(r"\b(Question|Answers?|Guidance|Mark)\b", t[2], re.I)
                    for t in row.texts):
                row.kind = "header"
            elif not row.texts and any(a < y1 - 2 and b > y0 + 2 for a, b in ink) and not any(
                    r.y0 < y1 - 2 and r.y1 > y0 + 2 for r in tints):   # (a 2026 A paper's reprinted question is on a tint)
                # no words but a picture: an example table printed as an image, a drawn structure, under the
                # rows of text of the answer above. It continues that answer.
                row.kind = "body"
            elif not row.texts or all(HEADING_WORDS.match(t[2]) for t in row.texts):
                # empty slivers and leftovers of the header cell (its shading adds ruled lines inside it,
                # e.g. a slice holding just 'Number')
                row.kind = "header"
            elif any(TOTAL_ROW.match(t[2]) for t in row.texts):
                row.kind = "total"
            elif len(row.texts) == 1 and NEXT_NOTE.match(row.texts[0][2]):
                # a note heading the next question's table ('Penalise incorrect units once only in question 9'):
                # not part of the answer above it
                row.kind = "header"
            else:
                for i, t in enumerate(firsts):
                    # a misprint checked by a person; 'page N: label' when the same misprint means different
                    # parts on different pages (WCH12 June 2024: 18(b)(iv) printed for both (ii) and (iv))
                    fix = fixes.get(f"page {pno + 1}: {t[2].strip()}") or fixes.get(t[2])
                    if fix:
                        row.label = fix
                        break
                    text = re.sub(r"\(\s*([a-z]+)\s*\)", r"(\1)", t[2])   # '17(b)( i)' -> '17(b)(i)'
                    text = re.sub(r"^\((\d{1,2})\)(?=\([a-z])", r"\1", text)   # '(2)(a)(iii)' (WBI15 Jun 2026 A)
                    text = text.replace("©", "(c)")                   # '2©': a font's (c) ligature (WBI16 Jan 2024)
                    text = re.sub(r"^(\d{1,2}(?:\([a-z]+\))+)\)+", r"\1", text)   # '4(e))' (WBI15 Jun 2021)
                    text = re.sub(r"(?<=\([a-hjk]\))\((I{1,3}|IV|VI{0,3}|IX|X)\)",
                                  lambda m: f"({m[1].lower()})", text)   # '8(a)(I)' (WBI12 Jan 2026)
                    # a label wrapped in its narrow cell: '15(b)' then '(ii)' on the next line
                    if i + 1 < len(firsts) and re.fullmatch(r"\((?:[a-hjk]|i|ii|iii|iv|v|vi|vii|viii|ix|x)\)", firsts[i + 1][2]):
                        text += firsts[i + 1][2]
                    if m := LABEL.match(text) or LABEL_LEAD.match(text):
                        row.label = norm(m)
                        break
                # a label cell Pearson left blank: 'page 13' in the fixes names the first unlabelled answer row there
                blank = f"page {pno + 1}"
                if not row.label and blank in fixes and row.texts and not any(r.page == pno and r.label == fixes[blank]
                                                                                for r in rows):
                    row.label = fixes[blank]
                # The question reprinted on a tint between the answer rows (2026 A papers). It keeps its label
                # (the part's label cell can start here, the answer rows under it unlabelled) but is not cropped.
                # Only the label itself is set aside: an answer starting left of label_x (WBI11 Oct 2025 *8(c)(ii),
                # a narrow label column) is tested like the rest, and isn't on a tint.
                rest = [t for t in row.texts if not (row.label and t[0] < label_x and LABEL.match(t[2]))]
                if tints and all(any(r.x0 <= t[0] <= r.x1 and r.y0 <= t[1] <= r.y1 + 1 for r in tints)
                                 for t in rest):
                    row.kind = "restated"
            # A table inside an answer can draw a rule that passes for a row border just under the label, leaving
            # the label's top in an empty sliver above (WCH14 June 2021 17(c)(ii)): take the sliver back.
            above = rows[-1] if rows and rows[-1].page == pno else None
            if (row.kind == "body" and row.texts and above is not None and above.kind == "header"
                    and not above.texts and above.y1 == row.y0
                    and min(tops[t] for t in row.texts) < row.y0 - 1):
                row.y0 = above.y0
            rows.append(row)
        # A thin picture strip of its own that runs straight into the next labelled row is that part's question
        # reprinted as an image (WPH12 June 2026 A), not the end of the answer above (a graph is tall, or carries
        # on from the row above).
        page_rows = [r for r in rows if r.page == pno]
        for r, nxt in zip(page_rows, page_rows[1:]):
            if (r.kind == "body" and not r.texts and nxt.label and r.y1 - r.y0 < 60
                    and all(a >= r.y0 - 2 for a, b in ink if a < r.y1 - 2 and b > r.y0 + 2)):
                r.kind = "header"
        # A 'Section B' heading printed between two tables is no answer content (WCH11 Oct 2019, below Q20)
        for r in page_rows:
            if r.kind == "body" and not r.label and r.texts and re.fullmatch(r"Section [A-D]", " ".join(t[2].strip() for t in r.texts).strip(), re.I):
                r.kind = "header"
        # An empty sliver just above the next table's header is that header's top, whatever large picture
        # (a graph further down) it happens to overlap (WCH12 June 2024: 16(b)(iii) took the top of page 15)
        if len(page_rows) > 1:
            r, nxt = page_rows[0], page_rows[1]
            if r.kind == "body" and not r.texts and not r.label and nxt.kind == "header" and r.y1 - r.y0 < 12:
                r.kind = "header"
        shading_bottoms(page, page_rows)
        # Pictures below the page's last rule continue the last row: a page that is only a heading and its
        # example diagram, with no table around them (WCH12 Jan 2021 'Example of diagram for Q20bii'); the row
        # widens to the picture too, as a graph is often wider than the small table above it (WPH16 Oct 2020)
        last = page_rows[-1] if page_rows else None
        if last is not None and last.kind == "body":
            for r in sorted(boxes, key=lambda r: r.y0):
                if last.y1 - 2 <= r.y0 <= last.y1 + 40 and r.y1 > last.y1:
                    last.y1 = r.y1 + 2
                    last.x0, last.x1 = min(last.x0, r.x0 - 2), max(last.x1, r.x1 + 2)
        spills(rows, pno, label_x)
    return rows


def shading_bottoms(page, page_rows):
    """Start a row under the shading of the header above it, not inside it. A shaded header cell can be painted
    as boxes of slightly different heights, ending 1–2 pt apart, with the real border drawn under the tallest.
    rules() keeps the first of heights under 3 pt apart, so the row below started at the shorter box's edge and
    its crop showed a grey strip with the tails of the header's letters ('Additional guidance', WBI14 June 2026
    page 27, at the top of 8(c)'s levels table). Moved only when the shading ends 1.5 pt or more below the border:
    closer than that is rounding, which shows nothing (and would change crops no one has a reason to re-check)."""
    m = page.rotation_matrix
    fills = []
    for d in page.get_drawings():
        f = d.get("fill")
        if f and len(f) == 3 and min(f) < 0.97 and max(f) > 0.3:      # shaded: not white, not a black hairline
            fills.append(d["rect"] * m)
    for above, row in zip(page_rows, page_rows[1:]):
        if above.kind != "header" or row.kind != "body" or above.y1 != row.y0:
            continue
        low = [r.y1 for r in fills if r.width > 0.3 * (above.x1 - above.x0) and r.y0 < above.y1 - 2
               and above.y1 + 1.5 <= r.y1 <= above.y1 + 4]
        if not low:
            continue
        # just past the shading, so the 1 pt a crop keeps above its row is the border, not the grey
        y = round(max(low) + 1, 1)
        if y < min((t[1] - 8 for t in row.texts), default=row.y1):   # never into the row's first line
            above.y1 = row.y0 = y


def spills(rows, pno, label_x):
    """Let a row keep what hangs over its bottom rule. Pearson sometimes squeezes a worked fraction into its
    cell so that its last line sits on the rule (WPH11 Oct 2023 18(b)(ii): the denominator's baseline is on
    it), and a crop cut at the rule shows that line's lower half at the top of the next row. A row's last
    line normally clears its rule by 5 pt or more (2–3 pt in the guidance pages' tight
    tables); one closer than 2 pt moves the rule down under it, stopping short of the next row's first line."""
    page_rows = [r for r in rows if r.page == pno]
    for above, row in zip(page_rows, page_rows[1:]):
        if above.kind != "body" or not above.texts or above.y1 != row.y0:
            continue
        last = max(t[1] for t in above.texts)
        if above.y1 - last >= 2:
            continue
        # a line on the rule itself is read into both rows (each takes 1 pt past its bottom rule): it is the
        # upper row's, so the next row starts after it
        row.texts = [t for t in row.texts if t[1] > above.y1 + 1]
        nxt = min((t[1] for t in row.texts), default=row.y1)
        y = round(min(last + 3.5, nxt - 9), 1)
        if y > above.y1:
            above.y1 = row.y0 = y


ROMAN = ["", "i", "ii", "iii", "iv", "v", "vi", "vii", "viii", "ix", "x"]


def order(label):
    """'13(b)(ii)' -> (13, 2, 2): labels sort in the order they're printed."""
    m = re.fullmatch(r"(\d+)(?:\(([a-hjk])\))?(?:\(([ivx]+)\))?", label)
    return int(m[1]), (ord(m[2]) - 96) if m[2] else 0, ROMAN.index(m[3]) if m[3] else 0


def by_label(rows):
    """{label: [Row, …]} — each label's own rows plus the unlabelled rows that follow it."""
    out, current, last = {}, None, (0, 0, 0)
    skipped = None                          # the last bare number read as text, not a label
    # the next lettered label after each row ('7(a)'), to see whether a bare number really starts a question
    after, nxt = [None] * len(rows), None
    for i in range(len(rows) - 1, -1, -1):
        after[i] = nxt
        if rows[i].label and not rows[i].label.isdigit():
            nxt = order(rows[i].label)[0]
    for i, row in enumerate(rows):
        if row.kind == "header":
            continue                        # repeated on every page; a continuation keeps the current label
        if row.kind == "total":
            current = None
            continue
        # Labels are printed in order: a real one comes after the last, and belongs to this question or the
        # next. Anything else in the first column ('27', a '19' from a nuclear equation inside 19(a)(i), a
        # value starting an answer line) is text in a continuing row.
        at = order(row.label) if row.label else None
        if at and at[1:] == (0, ROMAN.index("i")) and last[:2] == (at[0], 8):
            at = (at[0], 9, 0)              # '2(i)' straight after '2(h)' is part (i), not roman i (WCH13 Jun 2024)
        bare = row.label if row.label and row.label.isdigit() else None
        if bare and after[i] is not None and after[i] < int(bare):
            # a number down an indicative-content grid, with the question it sits in still going after it
            # ('7' beside *6(a)(ii)'s levels, then 6(b): WBI15 Jun 2024)
            at = None
        if bare and after[i] == int(bare):
            # a question with lettered parts never also has a bare label: '5' at the top of a page, when 5(a)(i)
            # comes next, is aspect 5 of the indicative content running on from the page before (WBI15 Jun 2025 4(c))
            at = None
        if bare and skipped is not None and int(bare) == skipped + 1:
            # numbered rows down an indicative-content grid ('2', '3' … '8' under *6(b), WBI15 Jan 2024): once
            # the count has been read as text, its next number is text too, not question 7 starting
            skipped, at = int(bare), None
        if at and last < at and at[0] <= last[0] + 1:
            current, last = row.label, at
            skipped = None
        elif at and at[0] == last[0] and at[1] and row.label not in out and current is not None:
            # a part printed out of order, after a later one of its question: 1(c)(ii) then 1(c)(i) (WBI14
            # Jun 2024), 4(b)(ii) then 4(b)(i) (WBI14 Jan 2025). Its rows are its own; the order stays put.
            current = row.label
        elif bare:
            skipped = int(bare)
        if current is None or row.kind == "restated":
            continue                        # before the first question (cover, notes); a reprinted question
        out.setdefault(current, []).append(row)
    return out


def related(a, b):
    """True if one label is the other's parent or child: '20(a)' and '20(a)(i)', '15' and '15(a)'."""
    return a != b and (b.startswith(a + "(") or a.startswith(b + "("))


def pair(leaf_labels, labelled):
    """Match the paper's leaves to mark-scheme labels.

    Exact matches first. Then, because Pearson's mark schemes sometimes drop or add a level ('20(a)' for the
    paper's 20(a)(i); '15(a)' for a question with no parts), an unmatched leaf may take an unmatched mark-scheme
    label that is its parent or child — only when that is the one candidate, so nothing is guessed.
    Returns ({leaf: ms label}, leaves with no rows, mark-scheme labels left over, notes)."""
    match = {leaf: leaf for leaf in leaf_labels if leaf in labelled}
    free = [m for m in labelled if m not in match.values()]
    notes = []
    for leaf in [l for l in leaf_labels if l not in match]:
        cands = [m for m in free if related(leaf, m)]
        if len(cands) == 1 and sum(related(l, cands[0]) for l in leaf_labels if l not in match) == 1:
            match[leaf] = cands[0]
            free.remove(cands[0])
            notes.append(f"{leaf}: the mark scheme calls it {cands[0]}")
    missing = [l for l in leaf_labels if l not in match]
    # A leftover label that is a parent of matched leaves (a stem row like '4', a guidance table '1') is
    # harmless: nothing needs it.
    leftover = [m for m in free if not any(match.get(l) and l.startswith(m + "(") for l in leaf_labels)]
    return match, missing, leftover, notes


# Biology's mark schemes word an MCQ's key many ways besides 'The only correct answer is B' (MCQ_KEY):
# 'Correct answer C', 'D sensory neurone is correct', 'B (-70 mV) is the correct answer', 'A 1 is the correct
# answer', or just the letter and option ('A cortex'), then why the others are wrong ('B is not correct as …').
# the words between a letter and what's said about it: not reaching another option letter, and not about one of
# the question's statements ('A only the first statement is correct' says nothing about A being the answer)
GAP = r"(?:(?!\b[A-D]\b|✗|statements?\b)[^.;•]){0,60}?"
BIO_SAYS_KEY = re.compile(r"(?i:correct\s+answer)\s*:?\s*(?:is\s*)?\(?([A-D])\b"
                          r"|\b([A-D])\b" + GAP + r"\bis\s+(?:the\s+)?(?:only\s+)?correct\b")
BIO_SAYS_WRONG = re.compile(r"\b[A-D],?\s*(?:is|are)\s+(?:not\s+|in)(?:the\s+)?correct")
BIO_NOT_CORRECT = re.compile(r"\b(?:not\s+(?:the\s+)?|in)correct(?:\s+answer)?", re.I)
BIO_LEAD = re.compile(r"^(?:\d{1,2}(?:\([a-z]+\))*\s+)?(?:choose an item[.:]?\s*)?[•\s]*([A-D])\b(?![.,]?\s*(?:is|are)\b)", re.I)


def bio_mcq_key(rows):
    """A Biology MCQ's key from its mark-scheme rows → (letter or None, sure).

    `sure` means the rows say outright that this is an MCQ (a key phrase, or 'X is not correct' about another
    option); a key read only from the row's leading letter ('A cortex') is not sure, and segment.py takes it
    only when the question prints options A to D. Two different keys give None: no key beats a wrong one."""
    text = " ".join(t for row in rows for _, _, t in row.texts)
    # 'Computer' (computer-marked) stands next to the key in some years' MCQ rows (WBI15 Oct 2020)
    sure = bool(BIO_SAYS_WRONG.search(text) or re.search(r"\bComputer\b", text))
    # 'A is not the correct answer C is not …' must not read as 'correct answer C'
    kept = BIO_NOT_CORRECT.sub(" ✗ ", text)
    kept = re.sub(r"\b[A-D]\b" + GAP + "✗", "✗", kept)    # 'C 1.3 ✗', 'A, 0 ✗': options ruled out
    said = {m[1] or m[2] for m in BIO_SAYS_KEY.finditer(kept)}
    sure = sure or bool(said)
    if not said:
        lead = BIO_LEAD.match(" ".join(text.split()))
        said = {lead[1].upper()} if lead and lead[1].isupper() else set()
    return (said.pop() if len(said) == 1 else None), sure


def mcq_key(rows):
    """'B' from 'The only correct answer is B', or None.

    None too when the rows hold more than one key: several MCQs sharing one part (WBI11 Jan 2019 1(b), four
    items in a diagram, marked C, C, C, B) have no single answer, and the first must not stand for all of them."""
    keys = [m[1] or m[2] for row in rows for _, _, text in row.texts for m in MCQ_KEY.finditer(text)]
    if keys:
        return keys[0] if len(keys) == 1 else None
    # Some years print just the letter ('C', then '(1)'). Only trusted when it's the one bare letter in the row.
    bare = {text for row in rows for _, _, text in row.texts if re.fullmatch(r"[A-D]", text)}
    return bare.pop() if len(bare) == 1 else None


def bands(rows):
    """Merge a label's rows into one band per page: (page, x0, y0, x1, y1).

    A label's rows run one after another, so everything between its first and last row on a page is its own,
    including the empty slivers some cell borders leave (which belong to no row, and would split the band)."""
    out = []
    for row in rows:
        if out and out[-1][0] == row.page:
            p, x0, y0, x1, _ = out[-1]
            out[-1] = (p, min(x0, row.x0), y0, max(x1, row.x1), row.y1)
        else:
            out.append((row.page, row.x0, row.y0, row.x1, row.y1))
    return out


def preview(doc, labelled, out_dir):
    out_dir.mkdir(parents=True, exist_ok=True)
    colours = [(0.9, 0.45, 0.0), (0.1, 0.45, 0.9)]
    marked = {}
    for i, (label, rows) in enumerate(labelled.items()):
        for page, x0, y0, x1, y1 in bands(rows):
            marked.setdefault(page, []).append((label, colours[i % 2], x0, y0, x1, y1))
    for page, boxes in sorted(marked.items()):
        pg = doc[page]
        shape = pg.new_shape()
        for label, c, x0, y0, x1, y1 in boxes:
            shape.draw_rect(pymupdf.Rect(x0 + 1, y0 + 1, x1 - 1, y1 - 1))
            shape.finish(color=c, fill=c, fill_opacity=0.10, width=1.5)
            shape.insert_text((x1 - 60, y0 + 11), label, fontsize=9, color=c)
        shape.commit()
        pg.get_pixmap(dpi=50).save(out_dir / f"ms_p{page + 1:02}.png")
    return sorted(marked)


def main():
    paper_id = sys.argv[1] if len(sys.argv) > 1 else "WPH14_2026_06"
    doc = pymupdf.open(CACHE / f"{paper_id}_ms.pdf")
    labelled = by_label(split(doc, paper_id))
    for label, rows in labelled.items():
        key = mcq_key(rows)
        pages = sorted({r.page + 1 for r in rows})
        print(f"{label:<11} {len(rows)} row(s) on p{','.join(map(str, pages))}" + (f"   answer {key}" if key else ""))
    print(f"\n{len(labelled)} labels")
    if "--preview" in sys.argv:
        out = CACHE.parent / "segments" / paper_id / "preview"
        pages = preview(pymupdf.open(CACHE / f"{paper_id}_ms.pdf"), labelled, out)
        print(f"preview: {len(pages)} pages in {out}")


if __name__ == "__main__":
    main()
