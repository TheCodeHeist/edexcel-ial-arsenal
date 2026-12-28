"""New papers, start to finish: where every paper stands, the mechanical steps, and the AI agents' briefs.

Usage:
    pipeline/.venv/bin/python pipeline/intake.py status [prefix] [--all]     what each paper still needs
    pipeline/.venv/bin/python pipeline/intake.py prepare <id|prefix> …       verify covers, cut, publish crops
    pipeline/.venv/bin/python pipeline/intake.py briefs read <id|prefix> … [--papers N]
    pipeline/.venv/bin/python pipeline/intake.py briefs tags <unit> [--parts N]

The routine for a new series (README.md, "A new series") strings these together:

    1. links     the user runs the PaperLords scraper and the download (fetch.py, maths/fetch_pdfs.py): the site
                 is off limits to AI agents; PMT mirrors may be collected by anyone (scrape_pmt.py, maths/pmt_links.py)
    2. prepare   check each PDF's cover, cut the papers and publish their crops to the data repo
    3. read      AI readers check every question's crops, set kinds and suggest topic tags  (briefs read)
    4. fix       whatever the readers raise; re-cut, re-read the changed questions (recut.py, ai_read carry)
    5. review    the user reviews what needs a person (review.py)
    6. tags      AI auditors check the tags spec point by spec point  (briefs tags)
    7. mcq-why   explain every MCQ that has a mark-scheme key: draft, blind check, review against the crops
                 (mcq_why.py briefs draft|verify <unit>; Physics, Chemistry and Biology only)
    8. push      commit, full build in a clean worktree, push (crops first, then the registry)

`status` reads only what is on disk (manifests, PDF cache, registry, data repo), so it is safe to run any time.
Briefs are written to pipeline/cache/briefs/ from the templates in pipeline/briefs/; each agent gets the line
"Read the file <brief> and follow its instructions exactly. It is your whole task."
"""

import json
import os
import re
import subprocess
import sys
from collections import Counter
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import mcq_why  # noqa: E402
import reviews  # noqa: E402
from ai_read import DRAWS_ON  # noqa: E402

ROOT = Path(__file__).resolve().parent.parent
PY = str(ROOT / "pipeline" / ".venv" / "bin" / "python")
PDF = ROOT / "pipeline" / "cache" / "pdf"
DATA = ROOT.parent / "edexcel-ial-arsenal-data"
TEMPLATES = ROOT / "pipeline" / "briefs"
OUT = ROOT / "pipeline" / "cache" / "briefs"

SUBJECTS = {
    "physics": {
        "name": "Physics", "manifest": "registry/sources.json", "codes": ("WPH1",),
        "verify": ["pipeline/verify.py"], "segment": "pipeline/segment.py",
        "template": "read.txt",
        "cut_off": "text, a diagram or circuit, a table, a graph's axes or labels",
        "kind_notes": "Physics specifics: drawing or completing a diagram, circuit, ray path, field pattern, graph "
                      "or sketch is draw; a part whose mark scheme is mostly numerical working (including 'show "
                      "that') is calc.",
    },
    "chemistry": {
        "name": "Chemistry", "manifest": "registry/sources.json", "codes": ("WCH1",),
        "verify": ["pipeline/verify.py"], "segment": "pipeline/segment.py",
        "template": "read.txt",
        "cut_off": "text, a structure, a table, a graph's axes or labels, a spectrum or an energy-cycle diagram",
        "kind_notes": "Chemistry specifics: drawing or completing a structure, displayed/skeletal formula, "
                      "mechanism with curly arrows, energy-level or Born-Haber diagram, graph or apparatus is draw; "
                      "writing an equation or naming a compound is short; a part whose mark scheme is mostly "
                      "numerical working is calc.",
    },
    "biology": {
        "name": "Biology", "manifest": "registry/sources.json", "codes": ("WBI1",),
        "verify": ["pipeline/verify.py"], "segment": "pipeline/segment.py",
        "template": "read.txt",
        "cut_off": "text, a diagram, a table, a graph's axes or labels, a photograph or micrograph, or a pedigree "
                   "or genetic diagram",
        "kind_notes": "Biology specifics: drawing or completing a diagram, graph, table of results or genetic "
                      "cross is draw; a part whose mark scheme is mostly numerical working (a mean, a percentage "
                      "change, a rate, an index, a magnification) is calc; a long 'describe and explain' or "
                      "'discuss' answer marked against indicative content is extended.",
    },
    "maths": {
        "name": "Mathematics", "manifest": "registry/maths/sources.json", "codes": ("WMA1", "WFM0", "WME0", "WST0", "WDM1"),
        "verify": ["pipeline/maths/verify_covers.py"],
        "segment": "pipeline/maths/segment.py", "template": "read_maths.txt",
    },
}

# Per-unit notes for the readers and auditors. The written practical papers: a skill tag first, then the content
# the mark scheme marks. Biology Unit 5: its last question is about a pre-released article (segment.py article()).
PRACTICAL = {
    "WPH13": "Unit 3 is a written practical exam, so a part usually gets the 3.x practical skill it tests first "
             "(planning, measuring, uncertainties, graphs, evaluating) and a content statement from Units 1 or 2 "
             "only where the mark scheme gives marks for that physics.",
    "WPH16": "Unit 6 is a written practical exam, so a part usually gets the 6.x practical skill it tests first "
             "(planning, measuring, uncertainties, graphs, evaluating) and a content statement from Units 1, 2, 4 "
             "or 5 only where the mark scheme gives marks for that physics.",
    "WCH13": "Unit 3 is a written practical exam, so a part usually gets (a) the U3 skill it tests (U3.16 tests for "
             "ions and gases, U3.17 tests for functional groups, U3.18 quantitative experiments such as titrations, "
             "U3.19 preparations, U3.6 uncertainties, U3.7 commenting on a method, U3.8 graphs, U3.15 safety, and so "
             "on) and (b) the content statement from Units 1 or 2 whose chemistry it needs (e.g. 8.x for a Group 2 "
             "or halide test, 10.x for an organic test or preparation, a core-practical CPn statement when it is "
             "that experiment). Completing a test/observation/inference table is short; a calculation from "
             "titration or other results is calc.",
    "WCH16": "Unit 6 is a written practical exam, so a part usually gets (a) the U6 skill it tests (U6.16 tests for "
             "ions and gases, U6.17 tests for functional groups, U6.18 quantitative experiments such as titrations, "
             "U6.19 preparations, U6.6 uncertainties, U6.7 commenting on a method, U6.8 graphs, U6.15 safety, and so "
             "on) and (b) the content statement from Units 4, 5, 1 or 2 whose chemistry it needs (e.g. 17.x for a "
             "transition-metal test, 15.x/19.x for an organic test or preparation, a core-practical CPn statement "
             "when it is that experiment). Completing a test/observation/inference table is short; a calculation "
             "from titration or other results is calc.",
    "WBI13": "Unit 3 is a written practical exam, so a part usually gets (a) the U3 skill it tests (U3.2 variables, "
             "U3.4 controlling variables, U3.6 safety, U3.8 sources of uncertainty, U3.15 calculations, U3.16 graphs, "
             "U3.19 gradients, U3.20–U3.21 modifications, and so on) and (b) the content statement from Units 1 or 2 "
             "whose biology it needs (a core-practical CPn statement when it is that experiment).",
    "WBI15": "Use an earlier unit's tags only when the part really tests that earlier content. The last question "
             "(Question 8, Question 9 in a few papers) is about a scientific article students study before the exam. "
             "The article's pages are shown to students with the question but are NOT in these crops, so a part that "
             "refers to the article or its paragraphs is not cut off: don't raise that as a concern. Tag those parts "
             "by the biology the mark scheme gives marks for; it may come from Unit 4 or earlier units.",
    "WBI16": "Unit 6 is a written practical exam, so a part usually gets (a) the U6 skill it tests (U6.2 null "
             "hypothesis, U6.3 variables, U6.6 controlling variables, U6.9 ethics of using organisms, U6.19 plotting "
             "graphs, U6.23–U6.24 modifications, and so on) and (b) the content statement from Units 4, 5, 1 or 2 "
             "whose biology it needs (a core-practical CPn statement when it is that experiment).",
}


def subject_of(paper_id):
    return next((s for s, c in SUBJECTS.items() if paper_id.startswith(c["codes"])), None)


def manifest(subject):
    return json.loads((ROOT / SUBJECTS[subject]["manifest"]).read_text())["papers"]


def all_entries():
    seen, out = set(), []
    for s in SUBJECTS:
        for e in manifest(s):
            if subject_of(e["id"]) == s and e["id"] not in seen:
                seen.add(e["id"])
                out.append((s, e))
    return out


def select(args):
    """Paper ids matching any of args (full ids or prefixes)."""
    ids = [e["id"] for _, e in all_entries()]
    return [i for i in ids if any(i == a or i.startswith(a) for a in args)]


def registry_file(subject, paper_id):
    return ROOT / "registry" / subject / "papers" / f"{paper_id}.json"


def standing(subject, entry):
    """(stage reached, next step, numbers) for one paper."""
    pid = entry["id"]
    if not entry.get("qp"):
        return "listed", "wait for the question paper", {}
    # A paper goes out on its question paper alone; its mark scheme is added when Pearson publishes it.
    kinds = [k for k in ("qp", "ms") if entry.get(k)]
    if not all((PDF / f"{pid}_{k}.pdf").exists() for k in kinds):
        return "listed", "download (you: ./get-papers.sh)", {}
    f = registry_file(subject, pid)
    # a paper already cut got past its cover check (or a person let it through: a known wrong mark scheme)
    if not f.exists() and any(entry[k].get("check", {}).get("status") != "ok" for k in kinds):
        return "fetched", "prepare (verify covers; a mismatch needs a mirror or a person)", {}
    if not f.exists():
        return "verified", ("prepare (cut" + ("" if "ms" in kinds else ", no mark scheme yet")
                            + "; if refused, see segment.py's problems)"), {}
    paper = json.loads(f.read_text())
    if "ms" in kinds and not paper["source"].get("ms"):
        if entry["ms"].get("check", {}).get("status") != "ok":
            return "fetched", "prepare (its mark scheme is out: verify its cover)", {}
        return "verified", "prepare again: its mark scheme is out (cut, then AI read and tag audit again)", {}
    srcs = [c["src"] for q in paper["questions"] for c in q.get("stem", [])
            + [c for p in q["parts"] for c in p.get("intro", []) + p["qp"] + p.get("ms", [])]]
    folder = DATA / subject / pid
    have = {f"{subject}/{pid}/{name}" for name in (os.listdir(folder) if folder.is_dir() else [])}
    missing = len(set(srcs) - have)
    if missing:
        return "cut", f"publish crops ({missing} missing in the data repo)", {}
    ai = reviews.load_ai(subject, pid)["questions"]
    unread = sum(1 for q in paper["questions"] if q.get("check") != "human"      # a person's verdict needs no reader
                 and (ai.get(str(q["number"])) or {}).get("fingerprint") != reviews.fingerprint(q))
    checks = Counter(q.get("check") for q in paper["questions"])
    parts = [p for q in paper["questions"] for p in q["parts"]]
    unaudited = sum(1 for p in parts if p.get("tagStatus") not in ("audited", "human"))
    n = {"questions": len(paper["questions"]), "unread": unread, "pending": checks.get("pending", 0)
         + checks.get("flagged", 0), "unaudited": unaudited}
    if unread:
        return "published", f"AI read ({unread} questions)", n
    if n["pending"]:
        return "read", f"person reviews {n['pending']} (review.py), or fix AI concerns", n
    if unaudited:
        return "reviewed", f"tag audit ({unaudited} parts)", n
    if not paper["source"].get("ms"):
        return "no-ms", "live without a mark scheme: ./get-papers.sh picks it up when it's out", n
    why = mcq_why_step(paper)
    if why:
        return "audited", why, n
    return "done", "", n


def mcq_why_step(paper):
    """The MCQ-explanation step still owed by a tag-audited paper, or "" when it has none left.

    Only MCQs with a mark-scheme key count (mcq_why.paper_mcqs), so Maths and the papers without MCQs pass
    straight through. recompute_status() also catches a checked file whose key no longer matches the paper,
    which happens when a mark-scheme fix changes a key after the explanation was written."""
    mcqs = mcq_why.paper_mcqs(paper)
    if not mcqs:
        return ""
    data = mcq_why.load_why(paper)
    unit = paper["unit"]
    if data is None:
        return f"MCQ explanations: draft {len(mcqs)} (mcq_why.py briefs draft {unit})"
    if data.get("status") == "pilot" or mcq_why.recompute_status(paper, data) == "checked":
        return ""
    parts = data.get("parts", {})
    if any(part["label"] not in parts or parts[part["label"]].get("key") != part["answer"] for _, part in mcqs):
        return f"MCQ explanations: draft the missing or changed parts (mcq_why.py briefs draft {unit})"
    if any(parts[part["label"]].get("concern") for _, part in mcqs):
        return "MCQ explanations: person reviews the checker's concerns (review.py, /mcq-why)"
    return f"MCQ explanations: blind check (mcq_why.py briefs verify {unit}), then review against the crops"


def cmd_status(args):
    show_all = "--all" in args
    prefixes = [a for a in args if not a.startswith("--")]
    rows, stages = [], Counter()
    for subject, e in all_entries():
        if prefixes and not any(e["id"].startswith(p) for p in prefixes):
            continue
        stage, nxt, _ = standing(subject, e)
        stages[stage] += 1
        if show_all or stage != "done":
            rows.append((e["id"], stage, nxt))
    for pid, stage, nxt in rows:
        print(f"{pid:18} {stage:10} {nxt}")
    print("\n" + ", ".join(f"{k} {v}" for k, v in sorted(stages.items())) + f"  ({sum(stages.values())} papers)")


def run(cmd):
    print("$ " + " ".join(cmd[1:]), flush=True)
    return subprocess.run(cmd, cwd=ROOT, capture_output=True, text=True)


def cmd_prepare(args):
    ids = select(args)
    if not ids:
        sys.exit("no paper in the manifests matches " + " ".join(args))
    subjects = {subject_of(i) for i in ids}
    for s in sorted(subjects):                      # cover checks are per manifest, and idempotent. Downloading is
        r = run([PY] + SUBJECTS[s]["verify"])       # the user's step: the files come from PaperLords
        print("\n".join(r.stdout.strip().splitlines()[-4:]))
        if r.returncode:
            sys.exit(f"verify failed for {s}:\n{r.stderr[-1500:]}")
    cut, refused = [], []
    for pid in ids:
        s = subject_of(pid)
        entry = next(e for subj, e in all_entries() if e["id"] == pid)
        stage, nxt, _ = standing(s, entry)
        if stage in ("listed", "fetched"):
            refused.append((pid, nxt))
            continue
        if stage != "verified":
            continue                                # already cut: re-cutting is recut.py's job, not intake's
        r = run([PY, SUBJECTS[s]["segment"], pid, "--write"])
        if "registry:" in r.stdout:
            cut.append(pid)
        else:
            refused.append((pid, "; ".join(l.strip() for l in r.stdout.splitlines() if "!!" in l)[:400]
                            or (r.stderr.strip().splitlines() or ["no registry file written"])[-1]))
    if cut:
        r = run([PY, "pipeline/publish.py", *cut])
        print("\n".join(r.stdout.strip().splitlines()[-3:]))
        if r.returncode:
            sys.exit("publish failed:\n" + r.stderr[-1500:])
    print(f"\ncut and published: {len(cut)}  {' '.join(cut)}")
    for pid, why in refused:
        print(f"  not cut  {pid}: {why}")
    if cut:
        print("\nnext: intake.py briefs read " + " ".join(cut))


def unit_name(subject, unit):
    t = json.loads((ROOT / "registry" / subject / "topics.json").read_text())
    title = next((u["title"] for u in t["units"] if u["code"] == unit), unit)
    if subject == "maths":
        return f"{title} ({unit})"
    return f"Unit {unit[-1]} ({unit}, {title})"


def scope(unit):
    rest = [u for u in DRAWS_ON.get(unit, [unit]) if u != unit]
    if not rest:
        return f"{unit}'s own topics"
    return f"{unit}'s own topics first, then {', '.join(rest)} for synoptic parts"


def examples(subject, unit):
    """A real reading and a real audit line for this unit, so the agents see its labels and tag ids."""
    for f in sorted((ROOT / "registry" / subject / "papers").glob(f"{unit}_*.json"), reverse=True):
        paper = json.loads(f.read_text())
        for q in paper["questions"]:
            parts = [p for p in q["parts"] if p.get("topics")]
            if len(parts) >= 2 and len(parts) == len(q["parts"]):
                a, b = parts[:2]
                read = {"kinds": {a["label"]: a["kind"], b["label"]: b["kind"]},
                        "topics": {a["label"]: a["topics"], b["label"]: b["topics"]}, "concerns": []}
                audit = {f"{paper['id']} {a['label']}": a["topics"], f"{paper['id']} {b['label']}": b["topics"]}
                return json.dumps(read), json.dumps(audit)
    return ('{"kinds": {"1(a)": "short", "1(b)": "calc"}, "topics": {"1(a)": ["<id>"], "1(b)": ["<id>"]}, '
            '"concerns": []}', '{"<paper id> 1(a)": ["<id>"]}')


def fill(template, **values):
    text = (TEMPLATES / template).read_text()
    for k, v in values.items():
        text = text.replace("{" + k + "}", v)
    left = set(re.findall(r"\{[A-Z_]+\}", text))
    if left:
        sys.exit(f"{template}: no value for {', '.join(sorted(left))}")
    return text


NO_MS_NOTE = """

NO MARK SCHEME YET for {papers}: Pearson hasn't published it, so these papers were cut from the question paper alone. Their parts have no purple MARK SCHEME rows and their MCQs no "mcq_answer_read". That is expected: do not raise it as a concern, and skip the mark-scheme checks in step 3. Judge kinds and topics from the question itself (what a student must know or do to answer it). Everything else (checking the crops) is as above.
"""


def cmd_briefs_read(args):
    per = int(args[args.index("--papers") + 1]) if "--papers" in args else 4
    ids = select([a for i, a in enumerate(args) if not a.startswith("--") and (i == 0 or args[i - 1] != "--papers")])
    by_unit = {}
    for pid in ids:
        if registry_file(subject_of(pid), pid).exists():
            by_unit.setdefault(pid.split("_")[0], []).append(pid)
    OUT.mkdir(parents=True, exist_ok=True)
    written = []
    for unit, pids in sorted(by_unit.items()):
        s = subject_of(unit)
        conf = SUBJECTS[s]
        read_ex, _ = examples(s, unit)
        for n, i in enumerate(range(0, len(pids), per), 1):
            values = dict(REPO=str(ROOT), SUBJECT_NAME=conf["name"], UNIT_NAME=unit_name(s, unit), UNIT=unit,
                          SCOPE=scope(unit), PAPERS=", ".join(pids[i:i + per]), READ_EXAMPLE=read_ex)
            if conf["template"] == "read.txt":
                values.update(CUT_OFF=conf["cut_off"], KIND_NOTES=conf["kind_notes"],
                              TOPIC_NOTES=PRACTICAL.get(unit, "Use an earlier unit's tags only when the part really "
                                                                "tests that earlier content."))
            text = fill(conf["template"], **values)
            no_ms = [pid for pid in pids[i:i + per]
                     if not json.loads(registry_file(s, pid).read_text())["source"].get("ms")]
            if no_ms:
                text += NO_MS_NOTE.format(papers=", ".join(no_ms))
            path = OUT / f"read_{unit.lower()}_{n}.txt"
            path.write_text(text)
            written.append(path)
    report(written)


def cmd_briefs_tags(args):
    unit = args[0]
    size = int(args[args.index("--parts") + 1]) if "--parts" in args else 270
    s = subject_of(unit)
    out = subprocess.run([PY, "pipeline/tag_audit.py", "todo", unit], cwd=ROOT, capture_output=True, text=True).stdout
    if "POINTS" not in out:
        sys.exit(out[-1000:])
    points = [(p, int(n)) for p, n in re.findall(r"^\s+(\S+)\s+(\d+)\s*$", out.split("POINTS", 1)[1], re.M)]
    total = sum(n for _, n in points)
    if not total:
        sys.exit(f"{unit}: every part is audited")
    k = max(1, round(total / size))
    groups, acc = [[]], 0
    for p, n in points:                             # contiguous runs of points, about `size` parts each
        if acc >= total / k * len(groups) and len(groups) < k:
            groups.append([])
        groups[-1].append(p)
        acc += n
    _, audit_ex = examples(s, unit)
    note = f" ({PRACTICAL[unit]})" if unit in PRACTICAL else ""
    OUT.mkdir(parents=True, exist_ok=True)
    written = []
    for i, g in enumerate(groups):
        path = OUT / f"tags_{unit.lower()}_{'ABCDEFGHIJ'[i]}.txt"
        path.write_text(fill("tagaudit.txt", REPO=str(ROOT), SUBJECT_NAME=SUBJECTS[s]["name"], UNIT=unit,
                             UNIT_NOTE=note, POINTS=", ".join(g), AUDIT_EXAMPLE=audit_ex))
        written.append(path)
    report(written)


def report(paths):
    print(f"{len(paths)} brief{'' if len(paths) == 1 else 's'}:")
    for p in paths:
        print(f"  Read the file {p} and follow its instructions exactly. It is your whole task.")


def main():
    args = sys.argv[1:]
    if not args or args[0] not in ("status", "prepare", "briefs") or (args[0] == "briefs" and (
            len(args) < 3 or args[1] not in ("read", "tags"))):
        sys.exit(__doc__)
    if args[0] == "status":
        cmd_status(args[1:])
    elif args[0] == "prepare":
        cmd_prepare(args[1:])
    elif args[1] == "read":
        cmd_briefs_read(args[2:])
    else:
        cmd_briefs_tags(args[2:])


if __name__ == "__main__":
    main()
