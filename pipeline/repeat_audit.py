"""Repeat audit: find the past-paper parts that ask the same thing, spec point by spec point.

Usage (meant for an AI agent, one unit at a time):
    python3 pipeline/repeat_audit.py todo <unit>              spec points still to check, with how many parts each
    python3 pipeline/repeat_audit.py show <unit> <point>      the parts whose main tag is <point>, oldest first
    python3 pipeline/repeat_audit.py record <unit> '<json>'   the groups found among them
    python3 pipeline/repeat_audit.py stats [subject]          progress per unit

Matching the words of two questions finds a question reused word for word (the site does that itself, at build
time), but not one asked again in other words: "Explain the conditions required to bring about and maintain fusion
in a main sequence star" and "...in the core of the Sun" are the same 6-mark question. Reading down one spec point's
list of parts shows those. `show` prints each checked part whose first (main) tag is the point: its key, marks,
type, the question's opening when the part isn't the first, and its text (equations come out mangled).

Record every group of two or more parts, from different papers, that ask the same thing, with a short label:

    {"point": "151", "groups": [
      {"label": "Conditions to bring about and maintain fusion in a star",
       "parts": ["WPH15_2021_10 15", "WPH15_2024_01 21(a)", "WPH15_2024_10 20(b)"]}]}

Record {"point": "151", "groups": []} when nothing repeats. A record replaces the point's groups and remembers which
parts it covered: when a new series adds parts to a point, `todo` lists the point again and `show` marks the new
parts and prints the groups so far, to be recorded again with the new parts added. Results go to
registry/<subject>/repeats/<unit>.json;
the site joins a part's groups (lib/papers/insightsData.ts) and stars it on its paper page.
"""

import fcntl
import json
import re
import sys
from datetime import date
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SUBJECTS = {"WCH": "chemistry", "WPH": "physics"}

GUIDE = """\
How to group (put parts together only when they ask the same thing):
  - Same thing = a student who learned the mark-scheme answer to one would earn the marks on the other. Wording,
    context (a star / the Sun, a car / a train) and marks (a 6-mark and a 4-mark version) may differ.
  - Definitions and "state what is meant by" of the same term: group them.
  - Explanations / descriptions: group when the expected points are the same (same phenomenon, same reasoning).
  - Calculations: group only when the setup and the chain of steps are the same (same kind of situation, same
    method), not merely the same formula. Different numbers are fine.
  - Multiple choice: group when they test the same fact or the same short reasoning.
  - Never group parts only because they are on the same topic. Never two parts of one paper in a group.
  - A part whose text is too mangled or too short to tell (e.g. "Calculate the time." with no setup shown)
    goes in no group. When unsure, leave it out: a missed repeat is better than a wrong one.
  - The label says what is asked, in a few words a student would recognise."""


def subject_of(unit):
    return SUBJECTS.get(unit[:3], "maths")


def out_path(unit):
    return ROOT / "registry" / subject_of(unit) / "repeats" / f"{unit}.json"


def load(unit):
    f = out_path(unit)
    return json.loads(f.read_text()) if f.exists() else {"unit": unit, "points": {}}


def papers(unit):
    for f in sorted((ROOT / "registry" / subject_of(unit) / "papers").glob(f"{unit}_*.json")):
        p = json.loads(f.read_text())
        if p["unit"] == unit:
            yield p


def squeeze(t, n):
    t = re.sub(r"\s+", " ", t or "").strip()
    return t if len(t) <= n else t[: n - 1] + "…"


def parts_by_point(unit):
    """{point: [(key, marks, kind, opening, text)]}, by main tag, oldest paper first."""
    out = {}
    for p in sorted(papers(unit), key=lambda p: (p["series"], p.get("variant") or "")):
        for q in p["questions"]:
            if q.get("check") not in ("human", "machine"):
                continue
            opening = squeeze(q["parts"][0].get("text"), 220) if q["parts"] else ""
            for i, part in enumerate(q["parts"]):
                if not part.get("topics"):
                    continue
                out.setdefault(part["topics"][0], []).append(
                    (f"{p['id']} {part['label']}", part["marks"], part["kind"], opening if i else "",
                     squeeze(part.get("text"), 500)))
    return out


def shorts(subject):
    t = json.loads((ROOT / "registry" / subject / "topics.json").read_text())
    return {pt["id"]: pt for u in t["units"] for g in u["groups"] for pt in g["points"]}


def new_parts(done, point, xs):
    """Parts of a point that its record hasn't seen (all of them when it has no record)."""
    if point not in done:
        return [k for k, *_ in xs]
    seen = set(done[point].get("seen", []))
    return [k for k, *_ in xs if k not in seen]


def needs_check(done, point, xs):
    return len({k.split()[0] for k, *_ in xs}) > 1 and bool(new_parts(done, point, xs))


def todo(unit):
    done = load(unit)["points"]
    by = parts_by_point(unit)
    names = shorts(subject_of(unit))
    left = [(pt, len(xs), pt in done and len(new_parts(done, pt, xs))) for pt, xs in by.items() if needs_check(done, pt, xs)]
    print(f"{unit}: {len(left)} spec points to check ({sum(n for _, n, _ in left)} parts); "
          f"{len(done)} done")
    for pt, n, fresh in left:
        print(f"  {pt:>10}  {n:>4} parts  {names.get(pt, {}).get('short', '')}{f'  ({fresh} new)' if fresh else ''}")


def show(unit, point):
    xs = parts_by_point(unit).get(point, [])
    pt = shorts(subject_of(unit)).get(point, {})
    print(f"{unit} · {point} {pt.get('short', '')}: {pt.get('text', '')}")
    done = load(unit)["points"]
    fresh = set(new_parts(done, point, xs)) if point in done else set()
    print(f"{len(xs)} parts{f', {len(fresh)} new since the last check (marked NEW)' if fresh else ''}\n")
    if point in done:
        print("Groups so far (record them again, with any new parts added; they are replaced):")
        print(json.dumps({"point": point, "groups": done[point]["groups"]}, ensure_ascii=False))
        print()
    for key, marks, kind, opening, text in xs:
        print(f"[{key}] {marks}m {kind}{'  NEW' if key in fresh else ''}")
        if opening:
            print(f"    opening: {opening}")
        print(f"    {text}")
    print("\n" + GUIDE)


def record(unit, raw):
    data = json.loads(raw)
    point = str(data["point"])
    valid = {k for k, *_ in parts_by_point(unit).get(point, [])}
    groups = []
    for g in data.get("groups", []):
        parts = list(dict.fromkeys(g["parts"]))
        bad = [k for k in parts if k not in valid]
        if bad:
            sys.exit(f"not parts of {point} in {unit}: {bad}")
        if len({k.split()[0] for k in parts}) < len(parts):
            sys.exit(f"two parts of one paper in a group: {parts}")
        if len(parts) < 2:
            sys.exit(f"a group needs two parts or more: {parts}")
        groups.append({"label": g["label"].strip(), "parts": parts})
    f = out_path(unit)
    f.parent.mkdir(parents=True, exist_ok=True)
    with open(f, "a+") as fh:
        fcntl.flock(fh, fcntl.LOCK_EX)
        fh.seek(0)
        text = fh.read()
        cur = json.loads(text) if text.strip() else {"unit": unit, "points": {}}
        cur["points"][point] = {"groups": groups, "seen": sorted(valid), "date": date.today().isoformat()}
        cur["points"] = dict(sorted(cur["points"].items()))
        fh.seek(0)
        fh.truncate()
        fh.write(json.dumps(cur, indent=1, ensure_ascii=False) + "\n")
    print(f"{unit} {point}: {len(groups)} group(s) recorded")


def stats(subject=None):
    units = sorted({f.name.split("_")[0] for s in ([subject] if subject else ["physics", "chemistry", "maths"])
                    for f in (ROOT / "registry" / s / "papers").glob("*.json")})
    for u in units:
        done = load(u)["points"]
        by = parts_by_point(u)
        need = [pt for pt, xs in by.items() if len({k.split()[0] for k, *_ in xs}) > 1]
        by = {pt: by[pt] for pt in need}
        groups = sum(len(v["groups"]) for v in done.values())
        print(f"{u}: {sum(not needs_check(done, pt, by[pt]) for pt in need)}/{len(need)} points, {groups} groups")


def mark_seen():
    """One-off: records made before `seen` existed covered every part their point had then."""
    for s in ("physics", "chemistry", "maths"):
        for f in sorted((ROOT / "registry" / s / "repeats").glob("*.json")):
            cur = json.loads(f.read_text())
            by = parts_by_point(cur["unit"])
            for pt, v in cur["points"].items():
                v.setdefault("seen", sorted(k for k, *_ in by.get(pt, [])))
                cur["points"][pt] = {"groups": v["groups"], "seen": v["seen"], "date": v.get("date")}
            f.write_text(json.dumps(cur, indent=1, ensure_ascii=False) + "\n")


def main():
    a = sys.argv[1:]
    if not a:
        sys.exit(__doc__)
    cmd = a[0]
    if cmd == "todo" and len(a) == 2:
        todo(a[1])
    elif cmd == "show" and len(a) == 3:
        show(a[1], a[2])
    elif cmd == "record" and len(a) == 3:
        record(a[1], a[2])
    elif cmd == "mark-seen":
        mark_seen()
    elif cmd == "stats":
        stats(a[1] if len(a) > 1 else None)
    else:
        sys.exit(__doc__)


if __name__ == "__main__":
    main()
