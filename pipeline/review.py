"""Review tool: check by eye the questions the pipeline isn't sure of, and mark them right or flag them.

Usage:  pipeline/.venv/bin/python pipeline/review.py            then open http://127.0.0.1:8765
        pipeline/.venv/bin/python pipeline/review.py --port 9000

It shows every question the way the site will (stem, part intro, part) with its mark-scheme rows, plus what
the pipeline decided: labels, marks, kind, MCQ answer. You mark each question "looks right" or flag it with a
note, and can correct a part's kind or MCQ answer. A "note for students" (where Pearson's own papers disagree,
or something is missing) is shown on the site with a '!' (registry/<subject>/notes.json). Verdicts go to registry/<subject>/reviews/<id>.json (see
reviews.py) and the paper's registry file is updated at once, so `check` is always current.

You don't review everything. By default only questions that need a person are shown: those with a risk signal
(risks.py), an AI concern, or a verdict made before the question changed. Clean questions are left to the AI
reader; you can still show them all and judge any of them.

/repeats is the same check for the repeat audit (repeat_audit.py): each group of parts said to ask the same thing,
shown as the questions themselves, to confirm, reject, relabel, or trim.

Images come from the local clone of the data repo, so they appear instantly. Source PDFs come from the
pipeline cache, so a crop can be compared with its page. Local only: it listens on 127.0.0.1.
"""

import argparse
import json
import mimetypes
import re
import sys
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import unquote

sys.path.insert(0, str(Path(__file__).resolve().parent))
import mcq_why  # noqa: E402
import reviews  # noqa: E402
import repeat_audit  # noqa: E402
from publish import DATA  # noqa: E402

ROOT = Path(__file__).resolve().parent.parent
PAGE = Path(__file__).resolve().parent / "review.html"
REPEATS_PAGE = Path(__file__).resolve().parent / "repeat_review.html"
MCQ_WHY_PAGE = Path(__file__).resolve().parent / "mcq_why_review.html"

# Every review page, in the tab bar at the top of each. A new kind of review: add its page here, and a count of what
# waits for a person in waiting() below.
REVIEWS = [
    {"path": "/", "title": "Questions", "page": PAGE},
    {"path": "/repeats", "title": "Repeats", "page": REPEATS_PAGE},
    {"path": "/mcq-why", "title": "MCQ why", "page": MCQ_WHY_PAGE},
]

NAV = """<nav class="reviews">%s<span class="waiting-note">numbers: waiting for you</span></nav>
<style>
  body { grid-template-rows: auto minmax(0, 1fr); }
  nav.reviews { grid-column: 1 / -1; display: flex; gap: 2px; align-items: stretch; padding: 0 10px;
                background: var(--panel); border-bottom: 1px solid var(--line); font-size: 13px; }
  nav.reviews a { padding: 8px 12px; color: var(--muted); text-decoration: none; border-bottom: 2px solid transparent;
                  display: flex; gap: 6px; align-items: center; }
  nav.reviews a:hover { color: var(--ink); }
  nav.reviews a[aria-current] { color: var(--ink); border-bottom-color: var(--accent); font-weight: 600; }
  nav.reviews b { font-size: 11px; min-width: 18px; text-align: center; padding: 0 5px; border-radius: 99px;
                  background: var(--flag-bg); color: var(--flag); }
  nav.reviews b:empty { display: none; }
  nav.reviews .waiting-note { margin-left: auto; align-self: center; font-size: 11px; color: var(--muted); }
</style>
<script>
  fetch('/api/reviews').then(r => r.json()).then(rs => rs.forEach(r => {
    const b = document.querySelector(`nav.reviews a[href="${r.path}"] b`);
    if (b) b.textContent = r.waiting || '';
  })).catch(() => {});
</script>"""


def waiting():
    """How many things each review page has waiting for a person."""
    return {"/": sum(p.get("you", 0) for p in summary()),
            "/repeats": sum(u["concern"] for u in repeat_units()),
            "/mcq-why": sum(p["flagged"] for p in mcq_why.review_summary())}


def review_page(path):
    tabs = "".join(f'<a href="{r["path"]}"{" aria-current=page" if r["path"] == path else ""}>{r["title"]}<b></b></a>'
                   for r in REVIEWS)
    page = next(r["page"] for r in REVIEWS if r["path"] == path).read_text()
    return page.replace("<body>", "<body>\n" + NAV % tabs, 1).encode()
MONTHS = {"01": "Jan", "06": "Jun", "10": "Oct"}
PDFS = ROOT / "pipeline" / "cache" / "pdf"
ID = r"[A-Z0-9_]+"


def registry_file(paper_id):
    return next((ROOT / "registry").glob(f"*/papers/{paper_id}.json"), None)


def load_paper(paper_id):
    f = registry_file(paper_id)
    return (json.loads(f.read_text()), f) if f else (None, None)


def queue(q, verdict, ai):
    """Where a question stands for the reviewer: 'you' when it waits on a person (a risk, an AI concern, or a
    verdict that no longer matches), 'ai' when it only waits for the AI reader, else its check status."""
    stale = verdict is not None and verdict.get("fingerprint") != reviews.fingerprint(q)
    # a flag on an older cut waits for the person who raised it, even once the AI reads the new cut as clean
    if stale and verdict.get("status") == "flagged":
        return "you"
    if q["check"] != "pending":
        return q["check"]
    return "you" if q.get("risks") or (ai or {}).get("concerns") or stale else "ai"


def decorate(paper):
    """Each question's queue, its AI concerns and its saved verdict (and whether that still applies)."""
    rv = reviews.load(paper["subject"], paper["id"])
    ai_file = reviews.load_ai(paper["subject"], paper["id"])
    reviews.apply(paper, rv, ai_file)       # work `check` out afresh: the file may predate a review or a rerun
    ai = ai_file["questions"]
    for q in paper["questions"]:
        n = str(q["number"])
        v = rv["questions"].get(n)
        q["verdict"] = v and {**v, "current": v.get("fingerprint") == reviews.fingerprint(q)}
        q["concerns"] = (ai.get(n) or {}).get("concerns", [])
        q["queue"] = queue(q, v, ai.get(n))
    return rv


def counts(paper):
    out = {"questions": len(paper["questions"])}
    for q in paper["questions"]:
        out[q["queue"]] = out.get(q["queue"], 0) + 1
    return out


def summary():
    """Every paper with where its questions stand, for the sidebar."""
    out = []
    for f in sorted((ROOT / "registry").glob("*/papers/*.json")):
        paper = json.loads(f.read_text())
        decorate(paper)
        out.append({"id": paper["id"], "subject": paper["subject"], "unit": paper["unit"], "series": paper["series"],
                    "variant": paper.get("variant"), **counts(paper)})
    return out


def with_reviews(paper):
    rv = decorate(paper)
    return {"paper": paper, "parts": rv["parts"], "counts": counts(paper),
            "notes": reviews.load_notes(paper["subject"], paper["id"])}


def update(paper_id, change):
    """Apply one change from the page, save the review file and rewrite the registry file."""
    paper, f = load_paper(paper_id)
    rv = reviews.load(paper["subject"], paper_id)
    if change["action"] == "note":                  # a note for students: no verdict, no registry change
        reviews.set_note(paper["subject"], paper_id, change.get("number"), change.get("text", ""))
        return with_reviews(paper)
    if change["action"] == "judge":
        q = next(q for q in paper["questions"] if q["number"] == change["number"])
        reviews.judge(rv, q, change["status"], change.get("note", ""))
    elif change["action"] == "clear":
        rv["questions"].pop(str(change["number"]), None)
    elif change["action"] == "part":
        fix = rv["parts"].setdefault(change["label"], {})
        for key in ("kind", "answer"):
            if key in change:
                if change[key] in (None, ""):
                    fix.pop(key, None)
                else:
                    fix[key] = change[key]
        if not fix:
            del rv["parts"][change["label"]]
    else:
        raise ValueError(f"unknown action {change['action']!r}")
    reviews.save(paper["subject"], paper_id, rv)
    reviews.apply(paper, rv)
    for q in paper["questions"]:            # decorate()'s additions must not be written to the registry
        for key in ("verdict", "concerns", "queue"):
            q.pop(key, None)
    f.write_text(json.dumps(paper, indent=1, ensure_ascii=False) + "\n")
    return with_reviews(paper)


def paper_name(p):
    y, m = p["series"].split("-")
    return f"{p['unit']} {MONTHS.get(m, m)} {y}" + (f" ({p['variant']})" if p.get("variant") else "")


def repeat_units():
    out = []
    for s in ("physics", "chemistry", "biology", "maths"):
        for f in sorted((ROOT / "registry" / s / "repeats").glob("*.json")):
            d = json.loads(f.read_text())
            gs = [g for v in d["points"].values() for g in v["groups"]]
            out.append({"unit": d["unit"], "subject": s, "groups": len(gs), "checked": sum(bool(g.get("checked")) for g in gs),
                        "human": sum(g.get("checked") == "human" for g in gs),
                        "concern": sum(bool(g.get("concern")) and g.get("checked") != "human" for g in gs),
                        "rejected": sum(len(v.get("rejected", [])) for v in d["points"].values())})
    return out


def repeat_unit(unit):
    """A unit's groups, each part with what's needed to see it: its question's opening, lead-in, the part, its scheme."""
    d = repeat_audit.load(unit)
    names = repeat_audit.shorts(repeat_audit.subject_of(unit))
    papers = {p["id"]: p for p in repeat_audit.papers(unit)}
    crops = lambda cs: [c["src"] for c in cs or []]

    def part(key):
        pid, label = key.split(" ", 1)
        p = papers.get(pid)
        for q in (p or {}).get("questions", []):
            for i, x in enumerate(q["parts"]):
                if x["label"] == label:
                    return {"key": key, "slug": pid.lower(), "q": q["number"], "name": f"{paper_name(p)} · {label}",
                            "marks": x["marks"], "kind": x["kind"], "series": p["series"],
                            "stem": crops(q["stem"]), "intro": crops(x.get("intro")),
                            "qp": crops(x["qp"]), "ms": crops(x.get("ms")), "answer": x.get("answer")}
        return {"key": key, "name": key, "missing": True}

    points = []
    for pt, v in d["points"].items():
        if not v["groups"]:
            continue
        points.append({"point": pt, "short": names.get(pt, {}).get("short", ""), "text": names.get(pt, {}).get("text", ""),
                       "groups": [{"i": i, "label": g["label"], "checked": g.get("checked"),
                                   "concern": g.get("concern"), "parts": [part(k) for k in g["parts"]]}
                                  for i, g in enumerate(v["groups"])]})
    return {"unit": unit, "points": points}


class Handler(BaseHTTPRequestHandler):
    def log_message(self, fmt, *args):      # keep the terminal quiet; errors still print
        pass

    def send(self, status, body, ctype="application/json"):
        data = body if isinstance(body, bytes) else json.dumps(body).encode()
        self.send_response(status)
        self.send_header("Content-Type", re.sub(r"[\r\n]", "", ctype))   # a header value can never start a new header
        self.send_header("Content-Length", str(len(data)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(data)

    def send_file(self, base, rel):
        f = (base / rel).resolve()
        if not f.is_relative_to(base.resolve()) or not f.is_file():   # no "../" out of the folder being served
            return self.send(404, {"error": "not found"})
        self.send(200, f.read_bytes(), mimetypes.guess_type(f.name)[0] or "application/octet-stream")

    def do_GET(self):
        path = unquote(self.path.split("?")[0])
        if any(r["path"] == path for r in REVIEWS):
            return self.send(200, review_page(path), "text/html; charset=utf-8")
        if path == "/api/reviews":
            w = waiting()
            return self.send(200, [{"path": r["path"], "title": r["title"], "waiting": w.get(r["path"], 0)} for r in REVIEWS])
        if path == "/api/repeats":
            return self.send(200, repeat_units())
        if m := re.fullmatch(rf"/api/repeats/({ID})", path):
            return self.send(200, repeat_unit(m[1]))
        if path == "/api/mcq-why":
            return self.send(200, mcq_why.review_summary())
        if m := re.fullmatch(rf"/api/mcq-why/({ID})", path):
            data = mcq_why.review_paper(m[1])
            return self.send(200, data) if data else self.send(404, {"error": "no such mcq-why paper"})
        if path == "/api/papers":
            return self.send(200, summary())
        if m := re.fullmatch(rf"/api/paper/({ID})", path):
            paper, _ = load_paper(m[1])
            return self.send(200, with_reviews(paper)) if paper else self.send(404, {"error": "no such paper"})
        if path.startswith("/crops/"):
            return self.send_file(DATA, path[len("/crops/"):])
        if path.startswith("/katex/"):
            return self.send_file(ROOT / "node_modules" / "katex" / "dist", path[len("/katex/"):])
        if m := re.fullmatch(rf"/pdf/({ID}_(?:qp|ms)\.pdf)", path):
            return self.send_file(PDFS, m[1])
        self.send(404, {"error": "not found"})

    def do_POST(self):
        if m := re.fullmatch(rf"/api/mcq-why/({ID})", unquote(self.path)):
            try:
                c = json.loads(self.rfile.read(int(self.headers.get("Content-Length", 0))))
                return self.send(200, mcq_why.person(m[1], str(c["label"]), str(c["action"]), c))
            except (ValueError, KeyError) as e:
                return self.send(400, {"error": str(e)})
        if m := re.fullmatch(rf"/api/repeats/({ID})", unquote(self.path)):
            try:
                c = json.loads(self.rfile.read(int(self.headers.get("Content-Length", 0))))
                repeat_audit.person(m[1], str(c["point"]), int(c["i"]), c["action"], c.get("label"), c.get("part"))
                return self.send(200, repeat_unit(m[1]))
            except (ValueError, KeyError) as e:
                return self.send(400, {"error": str(e)})
        m = re.fullmatch(rf"/api/paper/({ID})", unquote(self.path))
        if not m or not registry_file(m[1]):
            return self.send(404, {"error": "no such paper"})
        try:
            change = json.loads(self.rfile.read(int(self.headers.get("Content-Length", 0))))
            self.send(200, update(m[1], change))
        except (ValueError, KeyError, StopIteration) as e:
            self.send(400, {"error": str(e)})


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--port", type=int, default=8765)
    args = ap.parse_args()
    if not DATA.exists():
        sys.exit(f"data repo not found at {DATA}: crops can't be shown")
    server = ThreadingHTTPServer(("127.0.0.1", args.port), Handler)
    print(f"Review tool on http://127.0.0.1:{args.port}  (repeats: /repeats)  (Ctrl+C to stop)")
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass


if __name__ == "__main__":
    main()
