"""Offline pipeline for student-facing MCQ explanations (registry/<subject>/mcq-why/<paper>.json).

Usage:
    python3 pipeline/mcq_why.py status [unit_or_subject]
    python3 pipeline/mcq_why.py todo <unit> [--stage draft|verify]
    python3 pipeline/mcq_why.py briefs <draft|verify> <unit> [--papers N]
    python3 pipeline/mcq_why.py show <paper_id>
    python3 pipeline/mcq_why.py draft <paper_id> [--file PATH | '<json>' | -] [--force]
    python3 pipeline/mcq_why.py verify-show <paper_id>
    python3 pipeline/mcq_why.py verify-solve <paper_id> [--file PATH | '<json>' | -]
    python3 pipeline/mcq_why.py verify-record <paper_id> [--file PATH | '<json>' | -]
    python3 pipeline/mcq_why.py check [unit_or_paper]

Workflow (per unit, newest series first):
  1. Pass 1 (`show` -> `draft`): an AI agent inspects full-resolution stitched question + mark-scheme PNGs
     and writes `status: "draft"` files with the official key recorded on every part.
  2. Pass 2 (`verify-show` -> `verify-solve` -> `verify-show` -> `verify-record`): a second agent first sees
     ONLY question crops (no mark scheme, no keys, no drafts), records its blind picks in cache, then sees the
     mark schemes, official keys, comparison and drafts to record `ok`, `fix`, or `flag` (genuine doubt).
  3. Papers where every keyed MCQ is `machine`/`human`-checked with no open `concern` become `status: "checked"`.
     Papers with an open `concern` stay `status: "draft"` (kept off the live site) and appear in `review.py /mcq-why`.

Inline KaTeX `$...$` (including `$\\ce{...}$`) is supported and validated via `scripts/check-mcq-why-katex.mjs`.
"""

import argparse
import fcntl
import json
import os
import re
import subprocess
import sys
import tempfile
from datetime import date
from pathlib import Path

from PIL import Image, ImageDraw

sys.path.insert(0, str(Path(__file__).resolve().parent))
import reviews  # noqa: E402
from ai_read import CAPTION_H, GAP, font  # noqa: E402
from publish import DATA  # noqa: E402

ROOT = Path(__file__).resolve().parent.parent
CACHE = ROOT / "pipeline" / "cache" / "mcq_why"
BRIEFS_DIR = ROOT / "pipeline" / "briefs"
KATEX_CHECK = ROOT / "scripts" / "check-mcq-why-katex.mjs"

SUBJECTS = ("physics", "chemistry", "biology")
SUBJECT_NAMES = {"physics": "Physics", "chemistry": "Chemistry", "biology": "Biology"}
LETTERS = ("A", "B", "C", "D")
STATUSES = ("draft", "checked", "pilot", "community")
CHUNK_SIZE = 5

# Validation regexes (run on prose segments outside inline $...$ maths spans).
BARE_LATEX_RE = re.compile(
    r"\\(?:frac|sqrt|times|div|cdot|pm|sin|cos|tan|theta|lambda|mu|pi|omega|Omega|Delta|sigma|alpha|beta|gamma|"
    r"ce|begin|text|le|ge|ne|approx|propto|to|rightarrow|rightleftharpoons)\b"
)
MD_LINK_RE = re.compile(r"\[[^\]]+\]\([^)]+\)")
HEADING_RE = re.compile(r"^(?:Key idea|Why(?: not)? [A-D])\s*:", re.I)

JARGON_CASE_RE = re.compile(r"\b(?:ECF|OWTTE|ORA|BOD)\b")
JARGON_ICASE_RE = re.compile(
    r"\b(?:do not accept|do not allow|not allowed|mark scheme|examiner'?s?|error carried forward|"
    r"consequential mark|reverse argument|words to that effect|credit given|award\s+\d+\s+mark)\b",
    re.I,
)
JARGON_START_RE = re.compile(r"(?:^|[.!?]\s+)(?:accept|allow)\s+", re.I)

US_SPELLING_RE = re.compile(
    r"\b(?:sulphur\w*|aluminum|color|colors|colored|coloring|colorless|decolori[sz]\w*|vapor|vapors|vaporiz\w*|"
    r"ioniz\w*|polariz\w*|neutraliz\w*|polymeriz\w*|delocaliz\w*|catalyz\w*|hydrolyz\w*|oxidiz\w*|behavior\w*|"
    r"meters?|centimeters?|millimeters?|kilometers?|nanometers?|liters?|fibers?|centers?|centered|centering|"
    r"traveling|traveled|labeled|modeled|canceled)\b",
    re.I,
)


def natural_key(label):
    return [int(x) if x.isdigit() else x for x in re.findall(r"\d+|[a-z]+", label)]


def atomic_write_json(path, data, indent=2):
    path.parent.mkdir(parents=True, exist_ok=True)
    fd, tmp = tempfile.mkstemp(dir=path.parent, prefix=f".{path.name}.", suffix=".tmp")
    try:
        with os.fdopen(fd, "w", encoding="utf-8") as fh:
            fh.write(json.dumps(data, indent=indent, ensure_ascii=False) + "\n")
            fh.flush()
            os.fsync(fh.fileno())
        os.replace(tmp, path)
    except Exception:
        try:
            os.unlink(tmp)
        except OSError:
            pass
        raise


def lock_path(paper_id):
    reviews.safe_name(paper_id)
    CACHE.mkdir(parents=True, exist_ok=True)
    return CACHE / f"{paper_id}.lock"


def why_path(subject, paper_id):
    return ROOT / "registry" / reviews.safe_name(subject) / "mcq-why" / f"{reviews.safe_name(paper_id)}.json"


def blind_path(paper_id):
    return CACHE / f"{reviews.safe_name(paper_id)}_blind.json"


def verify_log_path(paper_id):
    return CACHE / f"{reviews.safe_name(paper_id)}_verify_log.json"


def load_paper(paper_id):
    reviews.safe_name(paper_id)
    f = next((ROOT / "registry").glob(f"*/papers/{paper_id}.json"), None)
    if f is None:
        return None
    return json.loads(f.read_text(encoding="utf-8"))


def require_paper(paper_id):
    paper = load_paper(paper_id)
    if paper is None:
        raise ValueError(f"no such paper: {paper_id}")
    return paper


def load_why(paper):
    f = why_path(paper["subject"], paper["id"])
    if not f.exists():
        return None
    return json.loads(f.read_text(encoding="utf-8"))


def load_blind(paper_id):
    f = blind_path(paper_id)
    if not f.exists():
        return {"paper": paper_id, "parts": {}}
    return json.loads(f.read_text(encoding="utf-8"))


def load_verify_log(paper_id):
    f = verify_log_path(paper_id)
    if not f.exists():
        return {"paper": paper_id, "history": []}
    return json.loads(f.read_text(encoding="utf-8"))


def paper_mcqs(paper):
    """Return [(question, part), ...] for published MCQs with an official mark-scheme key."""
    if not paper["source"].get("ms"):
        return []
    out = []
    for q in paper["questions"]:
        if q.get("check") not in ("human", "machine"):
            continue
        for part in q["parts"]:
            if part["kind"] == "mcq" and part.get("answer") in LETTERS:
                out.append((q, part))
    return out


def topic_shorts(subject):
    tf = ROOT / "registry" / reviews.safe_name(subject) / "topics.json"
    if not tf.exists():
        return {}
    data = json.loads(tf.read_text(encoding="utf-8"))
    return {pt["id"]: pt["short"] for u in data["units"] for g in u["groups"] for pt in g["points"]}


def site_note_for(paper, qnum):
    nf = ROOT / "registry" / reviews.safe_name(paper["subject"]) / "notes.json"
    if not nf.exists():
        return None
    return json.loads(nf.read_text(encoding="utf-8")).get(paper["id"], {}).get("questions", {}).get(str(qnum))


def all_mcq_papers():
    """Return all papers that have at least one published MCQ with a mark-scheme key."""
    papers = []
    for subj in SUBJECTS:
        pdir = ROOT / "registry" / subj / "papers"
        if not pdir.exists():
            continue
        for f in sorted(pdir.glob("*.json")):
            p = json.loads(f.read_text(encoding="utf-8"))
            if paper_mcqs(p):
                papers.append(p)
    return papers


def sort_newest_first(papers):
    return sorted(papers, key=lambda p: (p["series"], p.get("variant") or ""), reverse=True)


def pilot_file_for(subject):
    p = ROOT / "registry" / subject / "mcq-why"
    if p.exists():
        for f in sorted(p.glob("*.json")):
            try:
                if json.loads(f.read_text(encoding="utf-8")).get("status") == "pilot":
                    return f
            except (OSError, json.JSONDecodeError):
                continue
    return ROOT / "registry" / "physics" / "mcq-why" / "WPH11_2023_06.json"


# ---------- inline KaTeX & prose validation ----------

def split_math(text):
    """Split a string into ('prose' | 'math', segment) tuples and report delimiter errors.

    Matches src/lib/kernel/render.ts's inline MATH rules strictly:
    - Only single `$...$` inline spans are allowed (no `$$...$$`, no `\\(...\\)`, no `\\[...\\]`).
    - No leading/trailing whitespace just inside `$...$`.
    - No backtick inside `$...$`.
    - No digit immediately after a closing `$`.
    - Balanced `{` and `}` inside every `$...$`.
    """
    errors = []
    if "$$" in text:
        errors.append("display math '$$' is not allowed (use inline $...$)")
        return [], errors
    if r"\(" in text or r"\)" in text or r"\[" in text or r"\]" in text:
        errors.append(r"use inline $...$ instead of \(...\) or \[...\]")
        return [], errors

    dollar_positions = [i for i, ch in enumerate(text) if ch == "$"]
    if len(dollar_positions) % 2 != 0:
        errors.append("unmatched '$' delimiter")
        return [], errors

    parts = []
    cur = 0
    for k in range(0, len(dollar_positions), 2):
        s = dollar_positions[k]
        e = dollar_positions[k + 1]
        if s > cur:
            parts.append(("prose", text[cur:s]))
        inner = text[s + 1:e]
        if not inner:
            errors.append("empty '$...$' maths span")
        elif inner[0].isspace() or inner[-1].isspace():
            errors.append(f"spaces just inside '$...$' break rendering: '${inner}$'")
        elif "`" in inner:
            errors.append(f"backtick inside '$...$' is not allowed: '${inner}$'")
        elif e + 1 < len(text) and text[e + 1].isdigit():
            errors.append(f"digit immediately after closing '$' breaks rendering: '${inner}${text[e + 1]}'")
        else:
            depth = 0
            bad_brace = False
            i = 0
            while i < len(inner):
                ch = inner[i]
                if ch == "\\" and i + 1 < len(inner):
                    i += 2
                    continue
                if ch == "{":
                    depth += 1
                elif ch == "}":
                    depth -= 1
                    if depth < 0:
                        bad_brace = True
                        break
                i += 1
            if bad_brace or depth != 0:
                errors.append(f"unmatched braces inside '${inner}$'")
        parts.append(("math", inner))
        cur = e + 1
    if cur < len(text):
        parts.append(("prose", text[cur:]))
    return parts, errors


def check_katex_expressions(exprs):
    """Validate TeX strings using real KaTeX + mhchem via scripts/check-mcq-why-katex.mjs.

    Returns a dict mapping index -> error string. Skips with a note only when node_modules/katex is absent.
    """
    if not exprs:
        return {}
    if not (ROOT / "node_modules" / "katex").exists() or not KATEX_CHECK.exists():
        print("note: node_modules/katex not found; skipping live KaTeX parse check", file=sys.stderr)
        return {}
    proc = subprocess.run(
        ["node", str(KATEX_CHECK)],
        input=json.dumps(exprs),
        text=True,
        capture_output=True,
        cwd=ROOT,
    )
    if proc.returncode not in (0, 1):
        raise RuntimeError(f"KaTeX checker failed (exit {proc.returncode}): {proc.stderr.strip()}")
    raw = proc.stdout.strip()
    if not raw:
        return {}
    return {item["index"]: item["error"] for item in json.loads(raw)}


def count_sentence_words(text):
    """Return max word count across sentences, ignoring decimal points and e.g./i.e., counting $...$ as 1 word."""
    s = re.sub(r"\$[^$\n]+\$", "MATH", text)
    s = re.sub(r"\b(e\.g|i\.e)\.", lambda m: m.group(0).replace(".", "\u0000"), s, flags=re.I)
    s = re.sub(r"(?<=\d)\.(?=\d)", "\u0000", s)
    sents = [chunk.strip() for chunk in re.split(r"(?<=[.!?])\s+", s) if chunk.strip()]
    return max((len(sent.split()) for sent in sents), default=0)


def validate_field(field_name, text, min_len, max_len, katex_queue=None, ctx=""):
    errors = []
    if not isinstance(text, str):
        return [f"{field_name}: must be a string"]
    if text != text.strip():
        errors.append(f"{field_name}: leading or trailing whitespace")
    if any(ord(ch) < 32 or ord(ch) == 127 for ch in text):
        errors.append(f"{field_name}: must be a single line with no control characters")
    if len(text) < min_len:
        errors.append(f"{field_name}: too short ({len(text)} chars; min {min_len})")
    if len(text) > max_len:
        errors.append(f"{field_name}: too long ({len(text)} chars; max {max_len})")
    if HEADING_RE.match(text):
        errors.append(f"{field_name}: repeats UI heading at start")

    segments, delim_errs = split_math(text)
    for err in delim_errs:
        errors.append(f"{field_name}: {err}")

    if not delim_errs:
        prose = " ".join(seg for kind, seg in segments if kind == "prose")
        if "**" in prose or "__" in prose or "`" in prose or MD_LINK_RE.search(prose):
            errors.append(f"{field_name}: contains Markdown formatting (use plain text and inline $...$)")
        m = BARE_LATEX_RE.search(prose)
        if m:
            errors.append(f"{field_name}: bare LaTeX command '{m.group(0)}' outside $...$")
        if "^" in prose:
            errors.append(f"{field_name}: bare '^' outside $...$ (use $...$ or Unicode superscript)")

        jm = JARGON_CASE_RE.search(prose) or JARGON_ICASE_RE.search(prose) or JARGON_START_RE.search(prose)
        if jm:
            errors.append(f"{field_name}: examiner jargon '{jm.group(0).strip()}'")

        sm = US_SPELLING_RE.search(prose)
        if sm:
            errors.append(f"{field_name}: US/non-Edexcel spelling '{sm.group(0)}'")

        if katex_queue is not None:
            for kind, seg in segments:
                if kind == "math":
                    katex_queue.append((f"{ctx}{field_name}", seg))

    longest = count_sentence_words(text)
    if longest > 35:
        errors.append(f"{field_name}: sentence too long ({longest} words; max 35)")
    return errors


def validate_entry(label, entry, official_key, community=False, katex_queue=None, paper_id=""):
    prefix = f"{paper_id} {label}: " if paper_id else f"{label}: "
    errors = []
    if not isinstance(entry, dict):
        return [f"{prefix}entry must be an object"]
    if "key" in entry and entry["key"] != official_key:
        errors.append(f"{prefix}key mismatch (entry says {entry['key']!r}, mark scheme says {official_key!r})")

    is_comm = community or ("issue" in entry)
    if is_comm:
        if "idea" in entry and entry["idea"] not in (None, ""):
            errors += [f"{prefix}{e}" for e in validate_field("idea", entry["idea"], 1, 300, katex_queue, prefix)]
        errors += [f"{prefix}{e}" for e in validate_field("right", entry.get("right"), 20, 700, katex_queue, prefix)]
    else:
        errors += [f"{prefix}{e}" for e in validate_field("idea", entry.get("idea"), 15, 280, katex_queue, prefix)]
        errors += [f"{prefix}{e}" for e in validate_field("right", entry.get("right"), 20, 500, katex_queue, prefix)]

    wrong = entry.get("wrong")
    expected_wrong = set(LETTERS) - {official_key}
    if not isinstance(wrong, dict):
        errors.append(f"{prefix}wrong must be an object mapping wrong letters to reasons")
    else:
        if official_key in wrong:
            errors.append(f"{prefix}wrong must not include the correct answer {official_key}")
        extra = set(wrong) - set(LETTERS)
        if extra:
            errors.append(f"{prefix}wrong has invalid letter(s): {sorted(extra)}")
        if is_comm:
            if not (set(wrong) & expected_wrong):
                errors.append(f"{prefix}wrong must explain at least one wrong letter")
        elif set(wrong) != expected_wrong:
            errors.append(f"{prefix}wrong must have exact keys {sorted(expected_wrong)}, got {sorted(wrong)}")
        seen = {}
        for L in sorted(wrong):
            if L not in expected_wrong:
                continue
            wmin, wmax = (1, 500) if is_comm else (15, 360)
            errors += [f"{prefix}{e}" for e in validate_field(f"wrong.{L}", wrong[L], wmin, wmax, katex_queue, prefix)]
            if isinstance(wrong[L], str):
                norm = " ".join(wrong[L].lower().split())
                if norm in seen:
                    errors.append(f"{prefix}wrong.{L} duplicates wrong.{seen[norm]}")
                else:
                    seen[norm] = L

    if "checked" in entry and entry["checked"] not in ("machine", "human"):
        errors.append(f"{prefix}invalid checked value {entry['checked']!r}")
    if "concern" in entry and (not isinstance(entry["concern"], str) or not entry["concern"].strip()):
        errors.append(f"{prefix}concern must be a non-empty string")
    return errors


def run_katex_queue(katex_queue):
    if not katex_queue:
        return []
    exprs = [tex for _, tex in katex_queue]
    bad = check_katex_expressions(exprs)
    return [f"{katex_queue[idx][0]}: invalid KaTeX '${exprs[idx]}$': {msg}" for idx, msg in sorted(bad.items())]


def validate_file(paper, data, run_katex=True):
    """Validate an entire mcq-why file against its paper. Returns a list of error strings."""
    errors = []
    pid = paper["id"]
    if not paper["source"].get("ms"):
        return [f"{pid}: paper has no published mark scheme"]
    if not isinstance(data, dict):
        return [f"{pid}: file must be a JSON object"]
    if data.get("paper") != pid:
        errors.append(f"{pid}: 'paper' field is {data.get('paper')!r}, expected {pid!r}")
    status = data.get("status")
    if status not in STATUSES:
        errors.append(f"{pid}: invalid status {status!r} (expected one of {STATUSES})")
    parts = data.get("parts")
    if not isinstance(parts, dict):
        return errors + [f"{pid}: 'parts' must be an object"]

    mcqs = {part["label"]: part["answer"] for _, part in paper_mcqs(paper)}
    is_comm = status == "community"
    if not is_comm:
        missing = sorted(set(mcqs) - set(parts), key=natural_key)
        if missing:
            errors.append(f"{pid}: missing MCQ part(s): {', '.join(missing)}")
    extra = sorted(set(parts) - set(mcqs), key=natural_key)
    if extra:
        errors.append(f"{pid}: unknown or non-MCQ part(s): {', '.join(extra)}")

    katex_queue = [] if run_katex else None
    for label in sorted(parts, key=natural_key):
        if label not in mcqs:
            continue
        entry = parts[label]
        errors += validate_entry(label, entry, mcqs[label], community=is_comm, katex_queue=katex_queue, paper_id=pid)
        if status == "checked" and isinstance(entry, dict):
            if entry.get("checked") not in ("machine", "human"):
                errors.append(f"{pid} {label}: status is 'checked' but part has checked={entry.get('checked')!r}")
            if entry.get("concern"):
                errors.append(f"{pid} {label}: status is 'checked' but part has an open concern")

    if katex_queue:
        errors += run_katex_queue(katex_queue)
    return errors


# ---------- sorting & status ----------

def clean_entry(entry):
    out = {}
    if "key" in entry:
        out["key"] = entry["key"]
    if entry.get("idea"):
        out["idea"] = entry["idea"]
    out["right"] = entry["right"]
    out["wrong"] = {L: entry["wrong"][L] for L in LETTERS if L in entry.get("wrong", {})}
    for k in ("checked", "concern", "issue", "by"):
        if k in entry:
            out[k] = entry[k]
    return out


def sort_parts(parts):
    return {k: clean_entry(parts[k]) for k in sorted(parts, key=natural_key)}


def recompute_status(paper, data, promote=False):
    cur = data.get("status", "draft")
    if cur in ("pilot", "community") and not promote:
        return cur
    mcqs = {part["label"]: part["answer"] for _, part in paper_mcqs(paper)}
    parts = data.get("parts", {})
    all_ok = bool(mcqs) and all(
        label in parts
        and parts[label].get("key") == key
        and parts[label].get("checked") in ("machine", "human")
        and not parts[label].get("concern")
        for label, key in mcqs.items()
    )
    if cur in ("pilot", "community"):
        return "checked" if all_ok else cur
    return "checked" if all_ok else "draft"


# ---------- image stitching ----------

def _chunk_mcqs(items, size=CHUNK_SIZE):
    """Group (question, part) pairs into chunks of <= `size`, keeping sibling parts together when possible."""
    by_q = []
    seen_q = {}
    for q, part in items:
        qn = q["number"]
        if qn not in seen_q:
            seen_q[qn] = []
            by_q.append(seen_q[qn])
        seen_q[qn].append((q, part))

    chunks, cur = [], []
    for group in by_q:
        if len(group) > size:
            if cur:
                chunks.append(cur)
                cur = []
            for i in range(0, len(group), size):
                chunks.append(group[i:i + size])
            continue
        if cur and len(cur) + len(group) > size:
            chunks.append(cur)
            cur = []
        cur.extend(group)
    if cur:
        chunks.append(cur)
    return chunks


def _render_chunk(pieces, path):
    blocks = []
    for caption, colour, crops in pieces:
        imgs = [Image.open(DATA / c["src"]).convert("L") for c in crops]
        if imgs:
            blocks.append((caption, colour, imgs))
    if not blocks:
        raise ValueError(f"no crop images found to render {path.name}")
    width = max(im.width for _, _, imgs in blocks for im in imgs)
    height = sum(CAPTION_H + sum(im.height for im in imgs) + GAP for _, _, imgs in blocks)
    sheet = Image.new("RGB", (width, height), "white")
    draw, f, y = ImageDraw.Draw(sheet), font(20), 0
    for caption, colour, imgs in blocks:
        draw.rectangle((0, y, width, y + CAPTION_H - 4), fill=colour)
        draw.text((10, y + 5), caption, fill="white", font=f)
        y += CAPTION_H
        for im in imgs:
            sheet.paste(im, (0, y))
            y += im.height
        y += GAP
    path.parent.mkdir(parents=True, exist_ok=True)
    sheet.save(path)


def stitch_paper_mcqs(paper, mode):
    """Stitch full-resolution crops for all keyed MCQs of `paper`.

    mode == 'blind': QP crops only, NO mark scheme, NO keys.
    mode in ('draft', 'review'): QP crops (with official key in bar) + MS rows.
    """
    if mode not in ("blind", "draft", "review"):
        raise ValueError(f"unknown stitch mode: {mode!r}")
    items = paper_mcqs(paper)
    if not items:
        raise ValueError(f"{paper['id']} has no published MCQs with a mark scheme")
    CACHE.mkdir(parents=True, exist_ok=True)
    chunks = _chunk_mcqs(items)
    paths = []
    for idx, chunk in enumerate(chunks, 1):
        pieces = []
        last_stem_q = None
        last_intro = None
        for q, part in chunk:
            if q["stem"] and last_stem_q != q["number"]:
                pieces.append((f"Question {q['number']} — shared opening", "#555555", q["stem"]))
                last_stem_q = q["number"]
                last_intro = None
            intro = part.get("intro") or []
            if intro and intro != last_intro:
                pieces.append((f"Question {q['number']} — shared lead-in", "#555555", intro))
                last_intro = intro
            if mode == "blind":
                qcap = f"Part {part['label']} — QUESTION"
            else:
                qcap = f"Part {part['label']} — QUESTION  (key: {part['answer']})"
            pieces.append((qcap, "#1c5fb4", part["qp"]))
            if mode != "blind" and part.get("ms"):
                pieces.append((f"Part {part['label']} — MARK SCHEME", "#7a3db8", part["ms"]))
        out = CACHE / f"{paper['id']}_{mode}_{idx}.png"
        _render_chunk(pieces, out)
        paths.append(str(out))

    # Remove stale higher-indexed chunks from previous runs.
    for old in CACHE.glob(f"{paper['id']}_{mode}_*.png"):
        m = re.fullmatch(rf"{re.escape(paper['id'])}_{mode}_(\d+)\.png", old.name)
        if m and int(m.group(1)) > len(chunks):
            old.unlink()
    return paths


# ---------- input reading ----------

def read_json_payload(args):
    if getattr(args, "file", None):
        raw = Path(args.file).read_text(encoding="utf-8")
    elif getattr(args, "json_arg", None) and args.json_arg != "-":
        raw = args.json_arg
    else:
        raw = sys.stdin.read()
    try:
        obj = json.loads(raw)
    except json.JSONDecodeError as e:
        raise ValueError(f"invalid JSON input: {e}") from None
    if not isinstance(obj, dict):
        raise ValueError("JSON input must be an object")
    parts = obj["parts"] if "parts" in obj and isinstance(obj["parts"], dict) else obj
    if not isinstance(parts, dict) or not parts:
        raise ValueError("JSON input contains no parts")
    return parts


# ---------- core commands ----------

def papers_needing(unit, stage):
    papers = sort_newest_first([p for p in all_mcq_papers() if p["unit"] == unit])
    out = []
    for p in papers:
        mcqs = {part["label"]: part["answer"] for _, part in paper_mcqs(p)}
        data = load_why(p)
        if stage == "draft":
            if data is None:
                out.append(p)
                continue
            status = data.get("status")
            if status == "pilot":
                continue
            parts = data.get("parts", {})
            missing = any(lbl not in parts for lbl in mcqs)
            mismatch = any(lbl in parts and "key" in parts[lbl] and parts[lbl]["key"] != k for lbl, k in mcqs.items())
            if missing or mismatch:
                out.append(p)
        elif stage == "verify":
            if data is None or data.get("status") != "draft":
                continue
            parts = data.get("parts", {})
            if not all(lbl in parts for lbl in mcqs):
                continue
            unverified = any(
                parts[lbl].get("checked") not in ("machine", "human") and not parts[lbl].get("concern")
                for lbl in mcqs
            )
            if unverified:
                out.append(p)
        else:
            raise ValueError(f"unknown stage: {stage!r}")
    return out


def cmd_status(target=None):
    papers = all_mcq_papers()
    if target:
        if target.lower() in SUBJECTS:
            papers = [p for p in papers if p["subject"] == target.lower()]
        else:
            papers = [p for p in papers if p["unit"] == target.upper()]
    if not papers:
        sys.exit(f"no MCQ papers matched {target!r}")

    by_unit = {}
    for p in papers:
        by_unit.setdefault(p["unit"], []).append(p)

    print(f"{'unit':<7} {'papers':>6} {'mcqs':>5} {'pilot':>5} {'checked':>7} {'draft':>5} {'flagged':>7} {'left':>5} {'concerns':>8}")
    for unit in sorted(by_unit):
        ps = sort_newest_first(by_unit[unit])
        mcqs_tot = pilot = checked = draft = flagged = left = concerns = 0
        for p in ps:
            mcqs = paper_mcqs(p)
            mcqs_tot += len(mcqs)
            data = load_why(p)
            if data is None:
                left += len(mcqs)
                continue
            st = data.get("status")
            parts = data.get("parts", {})
            p_concerns = sum(1 for _, pt in mcqs if parts.get(pt["label"], {}).get("concern"))
            concerns += p_concerns
            if st == "pilot":
                pilot += 1
            elif st == "checked":
                checked += 1
            elif st == "draft":
                if p_concerns:
                    flagged += 1
                else:
                    draft += 1
                left += sum(1 for _, pt in mcqs if pt["label"] not in parts)
            else:
                left += sum(1 for _, pt in mcqs if pt["label"] not in parts)
        print(f"{unit:<7} {len(ps):>6} {mcqs_tot:>5} {pilot:>5} {checked:>7} {draft:>5} {flagged:>7} {left:>5} {concerns:>8}")

    if target and target.upper() in by_unit:
        print()
        for p in sort_newest_first(by_unit[target.upper()]):
            mcqs = paper_mcqs(p)
            data = load_why(p)
            if data is None:
                print(f"  {p['id']:<18} {'missing':<10} 0/{len(mcqs)} mcqs")
                continue
            parts = data.get("parts", {})
            have = sum(1 for _, pt in mcqs if pt["label"] in parts)
            chk = sum(1 for _, pt in mcqs if parts.get(pt["label"], {}).get("checked") in ("machine", "human"))
            flg = sum(1 for _, pt in mcqs if parts.get(pt["label"], {}).get("concern"))
            extra = f"  checked={chk} flagged={flg}" if data.get("status") in ("draft", "checked") else ""
            print(f"  {p['id']:<18} {data.get('status', '?'):<10} {have}/{len(mcqs)} mcqs{extra}")


def cmd_todo(unit, stage="draft"):
    unit = unit.upper()
    ps = papers_needing(unit, stage)
    print(f"{unit} ({stage}): {len(ps)} paper(s)")
    for p in ps:
        print(f"  {p['id']}  ({len(paper_mcqs(p))} mcqs)")


def cmd_briefs(stage, unit, per_batch=None):
    unit = unit.upper()
    ps = papers_needing(unit, stage)
    if not ps:
        print(f"{unit} ({stage}): nothing to do")
        return
    subject = ps[0]["subject"]
    if per_batch is None:
        per_batch = 5 if subject == "chemistry" else 8
    template = (BRIEFS_DIR / f"mcq_why_{stage}.txt").read_text(encoding="utf-8")
    pilot = pilot_file_for(subject)
    CACHE.mkdir(parents=True, exist_ok=True)
    # Remove stale briefs for this stage/unit so only the new set sits there.
    for old in CACHE.glob(f"brief_{stage}_{unit}_*.txt"):
        old.unlink()
    for i in range(0, len(ps), per_batch):
        batch = ps[i:i + per_batch]
        idx = i // per_batch + 1
        out = CACHE / f"brief_{stage}_{unit}_{idx}.txt"
        ids = ", ".join(p["id"] for p in batch)
        text = (
            template
            .replace("{REPO}", str(ROOT))
            .replace("{UNIT}", unit)
            .replace("{SUBJECT_NAME}", SUBJECT_NAMES[subject])
            .replace("{PAPERS}", ids)
            .replace("{PILOT_PATH}", str(pilot))
        )
        out.write_text(text, encoding="utf-8")
        print(f"{out}\n  papers ({len(batch)}): {ids}")


def cmd_show(paper_id):
    paper = require_paper(paper_id)
    items = paper_mcqs(paper)
    if not items:
        sys.exit(f"{paper_id}: no published MCQs with a mark scheme")
    images = stitch_paper_mcqs(paper, "draft")
    shorts = topic_shorts(paper["subject"])
    parts_out = []
    for q, part in items:
        note = site_note_for(paper, q["number"])
        parts_out.append({
            "label": part["label"],
            "question": q["number"],
            "marks": part["marks"],
            "answer": part["answer"],
            "topics": [{"id": tid, "short": shorts.get(tid, "")} for tid in part.get("topics", [])],
            "text": (part.get("text") or "")[:600],
            **({"site_note": note} if note else {}),
        })
    print(json.dumps({
        "paper": paper["id"],
        "subject": paper["subject"],
        "unit": paper["unit"],
        "images": images,
        "parts": parts_out,
    }, indent=2, ensure_ascii=False))


def cmd_draft(paper_id, incoming, force=False):
    paper = require_paper(paper_id)
    mcqs = {part["label"]: part["answer"] for _, part in paper_mcqs(paper)}
    if not mcqs:
        sys.exit(f"{paper_id}: no published MCQs with a mark scheme")

    with open(lock_path(paper_id), "w", encoding="utf-8") as lk:
        fcntl.flock(lk, fcntl.LOCK_EX)
        existing = load_why(paper)
        if existing and existing.get("status") == "pilot" and not force:
            sys.exit(f"{paper_id}: refusing to overwrite pilot file without --force")

        old_parts = existing.get("parts", {}) if existing else {}
        new_parts = dict(old_parts)
        errors = []
        katex_queue = []

        unknown = sorted(set(incoming) - set(mcqs), key=natural_key)
        if unknown:
            errors.append(f"unknown or non-MCQ part(s): {', '.join(unknown)}")

        preserved = []
        for label in sorted(incoming, key=natural_key):
            if label not in mcqs:
                continue
            prev = old_parts.get(label)
            if prev and not force and (prev.get("checked") == "human" or "issue" in prev):
                preserved.append(label)
                continue
            raw_entry = incoming[label]
            if not isinstance(raw_entry, dict):
                errors.append(f"{label}: entry must be an object")
                continue
            entry = {
                "key": mcqs[label],
                "idea": raw_entry.get("idea"),
                "right": raw_entry.get("right"),
                "wrong": raw_entry.get("wrong"),
            }
            if "key" in raw_entry and raw_entry["key"] != mcqs[label]:
                errors.append(f"{label}: key mismatch (draft says {raw_entry['key']!r}, mark scheme says {mcqs[label]!r})")
            errors += validate_entry(label, entry, mcqs[label], community=False, katex_queue=katex_queue, paper_id=paper_id)
            new_parts[label] = clean_entry(entry)

        missing = sorted(set(mcqs) - set(new_parts), key=natural_key)
        if missing:
            errors.append(f"missing MCQ part(s): {', '.join(missing)}")

        errors += run_katex_queue(katex_queue)
        if errors:
            sys.exit("not saved:\n  - " + "\n  - ".join(errors))

        data = {
            "paper": paper["id"],
            "status": "draft",
            "parts": sort_parts(new_parts),
        }
        atomic_write_json(why_path(paper["subject"], paper["id"]), data)
    note = f" (preserved human/community: {', '.join(preserved)})" if preserved else ""
    print(f"drafted {paper['id']}: {len(mcqs)} parts saved as status=draft{note}")


def cmd_verify_show(paper_id):
    paper = require_paper(paper_id)
    items = paper_mcqs(paper)
    if not items:
        sys.exit(f"{paper_id}: no published MCQs with a mark scheme")
    labels = [part["label"] for _, part in items]
    blind = load_blind(paper_id)
    blind_parts = blind.get("parts", {})
    complete_blind = all(lbl in blind_parts for lbl in labels)

    if not complete_blind:
        images = stitch_paper_mcqs(paper, "blind")
        parts_out = []
        for q, part in items:
            note = site_note_for(paper, q["number"])
            parts_out.append({
                "label": part["label"],
                "question": q["number"],
                "marks": part["marks"],
                "solved": part["label"] in blind_parts,
                **({"site_note": note} if note else {}),
            })
        print(json.dumps({
            "paper": paper["id"],
            "mode": "blind",
            "images": images,
            "parts": parts_out,
        }, indent=2, ensure_ascii=False))
        return

    data = load_why(paper)
    if data is None:
        sys.exit(f"{paper_id}: no mcq-why file to verify; draft it first")
    images = stitch_paper_mcqs(paper, "review")
    parts_out = []
    for q, part in items:
        lbl = part["label"]
        bp = blind_parts[lbl]
        d = data.get("parts", {}).get(lbl, {})
        parts_out.append({
            "label": lbl,
            "question": q["number"],
            "answer": part["answer"],
            "blind_pick": bp["pick"],
            "blind_note": bp["note"],
            "agreed": bp["pick"] == part["answer"],
            "draft": {k: d[k] for k in ("idea", "right", "wrong") if k in d},
            **({"checked": d["checked"]} if "checked" in d else {}),
            **({"concern": d["concern"]} if "concern" in d else {}),
        })
    print(json.dumps({
        "paper": paper["id"],
        "mode": "review",
        "status": data.get("status"),
        "images": images,
        "parts": parts_out,
    }, indent=2, ensure_ascii=False))


def cmd_verify_solve(paper_id, incoming):
    paper = require_paper(paper_id)
    mcqs = {part["label"]: part["answer"] for _, part in paper_mcqs(paper)}
    if not mcqs:
        sys.exit(f"{paper_id}: no published MCQs with a mark scheme")

    errors = []
    unknown = sorted(set(incoming) - set(mcqs), key=natural_key)
    if unknown:
        errors.append(f"unknown or non-MCQ part(s): {', '.join(unknown)}")
    missing = sorted(set(mcqs) - set(incoming), key=natural_key)
    if missing:
        errors.append(f"missing blind solve for part(s): {', '.join(missing)}")

    saved = {}
    for lbl in sorted(mcqs, key=natural_key):
        if lbl not in incoming:
            continue
        item = incoming[lbl]
        if not isinstance(item, dict):
            errors.append(f"{lbl}: must be an object with 'pick' and 'note'")
            continue
        pick = item.get("pick")
        note = item.get("note")
        if pick not in (*LETTERS, "?"):
            errors.append(f"{lbl}: pick must be A, B, C, D, or '?' (got {pick!r})")
        if not isinstance(note, str) or len(note.strip()) < 5:
            errors.append(f"{lbl}: note must be a string of at least 5 characters")
        else:
            saved[lbl] = {"pick": pick, "note": " ".join(note.split()), "at": date.today().isoformat()}

    if errors:
        sys.exit("blind solve not saved:\n  - " + "\n  - ".join(errors))

    with open(lock_path(paper_id), "w", encoding="utf-8") as lk:
        fcntl.flock(lk, fcntl.LOCK_EX)
        atomic_write_json(blind_path(paper_id), {"paper": paper_id, "parts": saved})

    disagreed = [(lbl, saved[lbl]["pick"], mcqs[lbl]) for lbl in sorted(mcqs, key=natural_key) if saved[lbl]["pick"] != mcqs[lbl]]
    agreed = len(mcqs) - len(disagreed)
    print(f"{paper_id}: blind solve recorded ({agreed}/{len(mcqs)} agreed with mark scheme)")
    for lbl, pick, key in disagreed:
        print(f"  DISAGREE {lbl}: blind={pick} key={key}")


def cmd_verify_record(paper_id, incoming):
    paper = require_paper(paper_id)
    mcqs = {part["label"]: part["answer"] for _, part in paper_mcqs(paper)}
    if not mcqs:
        sys.exit(f"{paper_id}: no published MCQs with a mark scheme")

    blind = load_blind(paper_id).get("parts", {})
    if not blind:
        sys.exit(f"{paper_id}: run verify-solve before verify-record")

    with open(lock_path(paper_id), "w", encoding="utf-8") as lk:
        fcntl.flock(lk, fcntl.LOCK_EX)
        data = load_why(paper)
        if data is None:
            sys.exit(f"{paper_id}: no mcq-why file to verify")

        errors = []
        katex_queue = []
        unknown = sorted(set(incoming) - set(mcqs), key=natural_key)
        if unknown:
            errors.append(f"unknown or non-MCQ part(s): {', '.join(unknown)}")

        parts = dict(data.get("parts", {}))
        log_entries = []
        is_comm = data.get("status") == "community"

        for lbl in sorted(incoming, key=natural_key):
            if lbl not in mcqs:
                continue
            if lbl not in blind:
                errors.append(f"{lbl}: missing blind solve in {blind_path(paper_id).name}")
                continue
            if lbl not in parts:
                errors.append(f"{lbl}: no draft entry to verify")
                continue
            v = incoming[lbl]
            if not isinstance(v, dict):
                errors.append(f"{lbl}: verdict must be an object")
                continue
            verdict = v.get("verdict")
            note = " ".join(str(v.get("note", "")).split())
            agreed = blind[lbl]["pick"] == mcqs[lbl]

            if verdict == "ok":
                if not agreed and len(note) < 10:
                    errors.append(f"{lbl}: blind solve disagreed ({blind[lbl]['pick']} vs {mcqs[lbl]}); 'ok' requires a note (>=10 chars)")
                entry = dict(parts[lbl])
                entry["key"] = mcqs[lbl]
                entry["checked"] = "machine"
                entry.pop("concern", None)
                errors += validate_entry(lbl, entry, mcqs[lbl], community=is_comm, katex_queue=katex_queue, paper_id=paper_id)
                parts[lbl] = clean_entry(entry)
                log_entries.append({"part": lbl, "verdict": "ok", "agreed": agreed, "blind_pick": blind[lbl]["pick"], "key": mcqs[lbl], **({"note": note} if note else {}), "at": date.today().isoformat()})
            elif verdict == "fix":
                if len(note) < 5:
                    errors.append(f"{lbl}: 'fix' requires a note (>=5 chars) explaining what changed")
                entry = {
                    "key": mcqs[lbl],
                    "idea": v.get("idea"),
                    "right": v.get("right"),
                    "wrong": v.get("wrong"),
                    "checked": "machine",
                }
                errors += validate_entry(lbl, entry, mcqs[lbl], community=False, katex_queue=katex_queue, paper_id=paper_id)
                parts[lbl] = clean_entry(entry)
                log_entries.append({"part": lbl, "verdict": "fix", "agreed": agreed, "blind_pick": blind[lbl]["pick"], "key": mcqs[lbl], "note": note, "at": date.today().isoformat()})
            elif verdict == "flag":
                concern = " ".join(str(v.get("concern", "")).split())
                if len(concern) < 10:
                    errors.append(f"{lbl}: 'flag' requires a concern (>=10 chars)")
                entry = dict(parts[lbl])
                entry["key"] = mcqs[lbl]
                entry["concern"] = concern
                entry.pop("checked", None)
                if any(k in v for k in ("idea", "right", "wrong")):
                    for k in ("idea", "right", "wrong"):
                        if k in v:
                            entry[k] = v[k]
                errors += validate_entry(lbl, entry, mcqs[lbl], community=is_comm, katex_queue=katex_queue, paper_id=paper_id)
                parts[lbl] = clean_entry(entry)
                log_entries.append({"part": lbl, "verdict": "flag", "agreed": agreed, "blind_pick": blind[lbl]["pick"], "key": mcqs[lbl], "concern": concern, **({"note": note} if note else {}), "at": date.today().isoformat()})
            else:
                errors.append(f"{lbl}: verdict must be ok, fix, or flag (got {verdict!r})")

        errors += run_katex_queue(katex_queue)
        if errors:
            sys.exit("verdicts not saved:\n  - " + "\n  - ".join(errors))

        data["parts"] = sort_parts(parts)
        data["status"] = recompute_status(paper, data, promote=True)
        atomic_write_json(why_path(paper["subject"], paper["id"]), data)

        log = load_verify_log(paper_id)
        log["history"].extend(log_entries)
        atomic_write_json(verify_log_path(paper_id), log)

    counts = {k: sum(1 for e in log_entries if e["verdict"] == k) for k in ("ok", "fix", "flag")}
    unverified = [lbl for lbl in sorted(mcqs, key=natural_key) if data["parts"].get(lbl, {}).get("checked") not in ("machine", "human") and not data["parts"].get(lbl, {}).get("concern")]
    tail = f" (still unverified: {', '.join(unverified)})" if unverified else ""
    print(f"{paper_id}: recorded ok={counts['ok']} fix={counts['fix']} flag={counts['flag']} -> status={data['status']}{tail}")


def cmd_check(target=None):
    files = []
    for subj in SUBJECTS:
        d = ROOT / "registry" / subj / "mcq-why"
        if not d.exists():
            continue
        for f in sorted(d.glob("*.json")):
            pid = f.stem
            if target and not (pid == target.upper() or pid.startswith(target.upper() + "_") or subj == target.lower()):
                continue
            files.append((subj, pid, f))
    if not files:
        sys.exit(f"no mcq-why files matched {target!r}")

    all_errors = []
    katex_queue = []
    total_parts = 0
    for subj, pid, f in files:
        paper = load_paper(pid)
        if paper is None:
            all_errors.append(f"{f.relative_to(ROOT)}: no registry paper {pid}")
            continue
        try:
            data = json.loads(f.read_text(encoding="utf-8"))
        except json.JSONDecodeError as e:
            all_errors.append(f"{f.relative_to(ROOT)}: invalid JSON: {e}")
            continue
        all_errors += validate_file(paper, data, run_katex=False)
        parts = data.get("parts", {}) if isinstance(data, dict) else {}
        if isinstance(parts, dict):
            total_parts += len(parts)
            for lbl, entry in parts.items():
                if not isinstance(entry, dict):
                    continue
                for fld in ("idea", "right"):
                    if isinstance(entry.get(fld), str):
                        segs, derrs = split_math(entry[fld])
                        if not derrs:
                            for kind, seg in segs:
                                if kind == "math":
                                    katex_queue.append((f"{pid} {lbl}: {fld}", seg))
                if isinstance(entry.get("wrong"), dict):
                    for L, txt in entry["wrong"].items():
                        if isinstance(txt, str):
                            segs, derrs = split_math(txt)
                            if not derrs:
                                for kind, seg in segs:
                                    if kind == "math":
                                        katex_queue.append((f"{pid} {lbl}: wrong.{L}", seg))

    all_errors += run_katex_queue(katex_queue)
    if all_errors:
        print(f"CHECK FAILED: {len(all_errors)} error(s) across {len(files)} file(s) ({total_parts} parts):")
        for e in all_errors:
            print(f"  - {e}")
        sys.exit(1)
    print(f"CHECK PASSED: {len(files)} file(s), {total_parts} parts, {len(katex_queue)} KaTeX span(s), 0 errors")


# ---------- human review helpers (for pipeline/review.py) ----------

def review_summary():
    out = []
    for subj in SUBJECTS:
        d = ROOT / "registry" / subj / "mcq-why"
        if not d.exists():
            continue
        for f in sorted(d.glob("*.json")):
            paper = load_paper(f.stem)
            if paper is None:
                continue
            data = json.loads(f.read_text(encoding="utf-8"))
            mcqs = [pt["label"] for _, pt in paper_mcqs(paper)]
            parts = data.get("parts", {})
            human = sum(1 for lbl in mcqs if parts.get(lbl, {}).get("checked") == "human" and not parts.get(lbl, {}).get("concern"))
            machine = sum(1 for lbl in mcqs if parts.get(lbl, {}).get("checked") == "machine" and not parts.get(lbl, {}).get("concern"))
            flagged = sum(1 for lbl in mcqs if parts.get(lbl, {}).get("concern"))
            unverified = sum(1 for lbl in mcqs if lbl in parts and parts[lbl].get("checked") not in ("human", "machine") and not parts[lbl].get("concern"))
            out.append({
                "id": paper["id"],
                "subject": paper["subject"],
                "unit": paper["unit"],
                "series": paper["series"],
                "variant": paper.get("variant"),
                "status": data.get("status", "draft"),
                "total": len(mcqs),
                "checked": human + machine,
                "human": human,
                "machine": machine,
                "flagged": flagged,
                "unverified": unverified,
            })
    return sort_newest_first(out)


def review_paper(paper_id):
    paper = load_paper(paper_id)
    if paper is None:
        return None
    data = load_why(paper)
    if data is None:
        return None
    blind = load_blind(paper_id).get("parts", {})
    parts = data.get("parts", {})
    crops = lambda cs: [c["src"] for c in cs or []]
    out_parts = []
    for q, part in paper_mcqs(paper):
        lbl = part["label"]
        out_parts.append({
            "label": lbl,
            "question": q["number"],
            "answer": part["answer"],
            "stem": crops(q["stem"]),
            "intro": crops(part.get("intro")),
            "qp": crops(part["qp"]),
            "ms": crops(part.get("ms")),
            "entry": parts.get(lbl),
            "blind": blind.get(lbl),
        })
    return {
        "id": paper["id"],
        "subject": paper["subject"],
        "unit": paper["unit"],
        "series": paper["series"],
        "variant": paper.get("variant"),
        "status": data.get("status", "draft"),
        "parts": out_parts,
    }


def person(paper_id, label, action, payload=None):
    paper = require_paper(paper_id)
    mcqs = {part["label"]: part["answer"] for _, part in paper_mcqs(paper)}
    if label not in mcqs:
        raise KeyError(f"{paper_id} has no keyed MCQ part {label!r}")
    payload = payload or {}
    with open(lock_path(paper_id), "w", encoding="utf-8") as lk:
        fcntl.flock(lk, fcntl.LOCK_EX)
        data = load_why(paper)
        if data is None:
            raise KeyError(f"{paper_id} has no mcq-why file")
        parts = dict(data.get("parts", {}))
        is_comm = data.get("status") == "community"
        if action == "confirm":
            if label not in parts:
                raise KeyError(f"no explanation for {label!r}")
            entry = dict(parts[label])
            entry["key"] = mcqs[label]
            entry["checked"] = "human"
            entry.pop("concern", None)
            errs = validate_entry(label, entry, mcqs[label], community=is_comm, paper_id=paper_id)
            if errs:
                raise ValueError("; ".join(errs))
            parts[label] = clean_entry(entry)
        elif action == "edit":
            entry = {
                "key": mcqs[label],
                "idea": payload.get("idea"),
                "right": payload.get("right"),
                "wrong": payload.get("wrong"),
                "checked": "human",
            }
            katex_queue = []
            errs = validate_entry(label, entry, mcqs[label], community=False, katex_queue=katex_queue, paper_id=paper_id)
            errs += run_katex_queue(katex_queue)
            if errs:
                raise ValueError("; ".join(errs))
            parts[label] = clean_entry(entry)
        elif action == "flag":
            if label not in parts:
                raise KeyError(f"no explanation for {label!r}")
            concern = " ".join(str(payload.get("concern", "")).split())
            if not concern:
                raise ValueError("concern is required when flagging")
            entry = dict(parts[label])
            entry["key"] = mcqs[label]
            entry["concern"] = concern
            entry.pop("checked", None)
            parts[label] = clean_entry(entry)
        elif action == "clear":
            if label not in parts:
                raise KeyError(f"no explanation for {label!r}")
            entry = dict(parts[label])
            entry.pop("checked", None)
            entry.pop("concern", None)
            parts[label] = clean_entry(entry)
        else:
            raise ValueError(f"unknown action {action!r}")

        data["parts"] = sort_parts(parts)
        data["status"] = recompute_status(paper, data, promote=False)
        atomic_write_json(why_path(paper["subject"], paper["id"]), data)
    return review_paper(paper_id)


# ---------- CLI ----------

def main():
    ap = argparse.ArgumentParser(description=__doc__.split("\n\n")[0])
    sub = ap.add_subparsers(dest="cmd", required=True)

    p_st = sub.add_parser("status")
    p_st.add_argument("target", nargs="?")

    p_td = sub.add_parser("todo")
    p_td.add_argument("unit")
    p_td.add_argument("--stage", choices=("draft", "verify"), default="draft")

    p_br = sub.add_parser("briefs")
    p_br.add_argument("stage", choices=("draft", "verify"))
    p_br.add_argument("unit")
    p_br.add_argument("--papers", type=int)

    p_sh = sub.add_parser("show")
    p_sh.add_argument("paper_id")

    p_dr = sub.add_parser("draft")
    p_dr.add_argument("paper_id")
    p_dr.add_argument("json_arg", nargs="?")
    p_dr.add_argument("--file")
    p_dr.add_argument("--force", action="store_true")

    p_vs = sub.add_parser("verify-show")
    p_vs.add_argument("paper_id")

    p_vl = sub.add_parser("verify-solve")
    p_vl.add_argument("paper_id")
    p_vl.add_argument("json_arg", nargs="?")
    p_vl.add_argument("--file")

    p_vr = sub.add_parser("verify-record")
    p_vr.add_argument("paper_id")
    p_vr.add_argument("json_arg", nargs="?")
    p_vr.add_argument("--file")

    p_ck = sub.add_parser("check")
    p_ck.add_argument("target", nargs="?")

    args = ap.parse_args()
    try:
        if args.cmd == "status":
            cmd_status(args.target)
        elif args.cmd == "todo":
            cmd_todo(args.unit, args.stage)
        elif args.cmd == "briefs":
            cmd_briefs(args.stage, args.unit, args.papers)
        elif args.cmd == "show":
            cmd_show(args.paper_id)
        elif args.cmd == "draft":
            cmd_draft(args.paper_id, read_json_payload(args), force=args.force)
        elif args.cmd == "verify-show":
            cmd_verify_show(args.paper_id)
        elif args.cmd == "verify-solve":
            cmd_verify_solve(args.paper_id, read_json_payload(args))
        elif args.cmd == "verify-record":
            cmd_verify_record(args.paper_id, read_json_payload(args))
        elif args.cmd == "check":
            cmd_check(args.target)
    except ValueError as e:
        sys.exit(f"error: {e}")


if __name__ == "__main__":
    main()
