"""Tests for contribute.py: the site's form matches its options, and each kind of suggestion is checked and
applied correctly. Runs on a temporary copy of the registry files it needs, never the real ones.

    python3 pipeline/test_contribute.py
"""

import json
import re
import shutil
import sys
import tempfile
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import contribute  # noqa: E402
import reviews  # noqa: E402

REAL = Path(__file__).resolve().parent.parent
DIALOG = REAL / "src" / "components" / "contribute" / "ContributionDialog.astro"
PAPER = "WPH11_2023_06"         # has MCQ explanations (the pilot) and a mark scheme


def body(fields):
    """What the site's form writes into a post: '### Label' then the answer."""
    return "\n\n".join(f"### {k}\n\n{v if v else '_No response_'}" for k, v in fields.items()) + "\n"


def sandbox():
    tmp = Path(tempfile.mkdtemp())
    for rel in ["registry/physics/topics.json", f"registry/physics/papers/{PAPER}.json",
                f"registry/physics/reviews/{PAPER}.json", f"registry/physics/ai/{PAPER}.json",
                f"registry/physics/tags/{PAPER}.json", f"registry/physics/mcq-why/{PAPER}.json"]:
        src = REAL / rel
        if src.exists():
            (tmp / rel).parent.mkdir(parents=True, exist_ok=True)
            shutil.copy(src, tmp / rel)
    contribute.REG = tmp / "registry"
    contribute.PREVIEW = lambda url: "framed" in url       # no network in tests
    reviews.ROOT = tmp
    return tmp


def paper(tmp):
    return json.loads((tmp / f"registry/physics/papers/{PAPER}.json").read_text())


def part(p, label):
    return next(x for q in p["questions"] for x in q["parts"] if x["label"] == label)


def test_form_options_known():
    """The site's dropdowns offer exactly the answers contribute.py understands. The field labels are checked by
    scripts/test-contribution-post.mjs, which sends the site's real posts through `check`."""
    page = DIALOG.read_text()
    for name, known in (("what", contribute.WHAT), ("type", contribute.TYPES)):
        # The form draws its dropdowns with the NativeSelect component; a plain <select> still counts.
        select = re.search(rf'<(select|NativeSelect)\b[^>]*\bname="{name}".*?</\1>', page, re.S)
        assert select, f"{name}: no dropdown named {name!r} in the form"
        assert re.findall(r"<option>(.+?)</option>", select.group(0)) == list(known), f"{name}: options differ from contribute.py"


def test_labels():
    n = contribute.norm_label
    assert n("12 b i") == n("12b(i)") == n("12 (b)(i)") == n("Q12bi") == "12(b)(i)"
    assert n("3") == "3" and n("question 7a") == "7(a)" and n("abc") == ""


def test_key_fix():
    tmp = sandbox()
    before = part(paper(tmp), "1")
    new = next(L for L in "ABCD" if L != before["answer"])
    b = body({"Paper": PAPER.lower(), "Question or part": "Q1", "What's wrong?": "The MCQ answer is wrong",
              "Correct MCQ answer": new, "Tell us more": "The mark scheme says otherwise.", "Credit": "My GitHub username"})
    c = contribute.check("correction", b, 5, "someone")
    assert c["ok"] and not c["manual"], c
    assert "taken down" in c["comment"]           # the pilot explains Q1: it goes with the old key
    out = contribute.apply("correction", b, 5, "someone")
    assert "Closes #5" in out["body"]
    after = part(paper(tmp), "1")
    assert after["answer"] == new and after["answerRead"] == before["answer"]
    rv = json.loads((tmp / f"registry/physics/reviews/{PAPER}.json").read_text())
    assert rv["parts"]["1"] == {"answer": new, "issue": 5}
    why = json.loads((tmp / f"registry/physics/mcq-why/{PAPER}.json").read_text())
    assert "1" not in why["parts"]
    people = json.loads((tmp / "registry/contributors.json").read_text())["contributions"]
    assert people == [{"issue": 5, "kind": "correction", "at": people[0]["at"], "name": "someone", "github": "someone"}]
    # the same letter again is refused
    assert not contribute.check("correction", b, 6, "someone")["ok"]


def test_topic_fix():
    tmp = sandbox()
    b = body({"Paper": PAPER, "Question or part": "20 b iii", "What's wrong?": "The topic tags are wrong",
              "Correct MCQ answer": "Not an MCQ answer fix", "Correct topics": "28, 29",
              "Tell us more": "It also uses the second spec point.", "Credit": "Don't credit me"})
    assert contribute.check("correction", b)["ok"]
    contribute.apply("correction", b, 7, "x")
    p = part(paper(tmp), "20(b)(iii)")
    assert p["topics"] == ["28", "29"] and p["tagStatus"] == "reviewed"
    assert not (tmp / "registry/contributors.json").exists()
    bad = b.replace("28, 29", "28, 9999")
    c = contribute.check("correction", bad)
    assert not c["ok"] and "9999" in c["comment"]


def test_manual_and_bad_input():
    sandbox()
    b = body({"Paper": PAPER, "Question or part": "20", "What's wrong?": "A picture is cut off, missing or wrong",
              "Correct MCQ answer": "Not an MCQ answer fix", "Tell us more": "The graph's axis labels are cut off.",
              "Credit": "My GitHub username"})
    c = contribute.check("correction", b, 1, "a")
    assert c["ok"] and c["manual"]
    try:
        contribute.apply("correction", b, 1, "a")
        raise AssertionError("a manual fix must not apply")
    except contribute.Invalid:
        pass
    # the maintainer makes the fix, then adds the credit the bot promised
    assert "once a maintainer has made the fix" in c["comment"]
    contribute.credit_by_hand("correction", b, 1, "a")
    people = json.loads((contribute.REG / "contributors.json").read_text())["contributions"]
    assert [x["name"] for x in people if x["issue"] == 1] == ["a"], people
    try:
        contribute.credit_by_hand("correction", b.replace("My GitHub username", "Don't credit me"), 2, "a")
        raise AssertionError("someone who asked not to be credited was")
    except contribute.Invalid:
        pass
    assert not contribute.check("correction", b.replace(PAPER, "WPH99_2001_01"))["ok"]
    assert not contribute.check("correction", b.replace("### Question or part\n\n20", "### Question or part\n\n99(z)"))["ok"]


def test_resource():
    tmp = sandbox()
    fields = {"Subject": "physics", "Spec points": "28", "Link": "https://www.youtube.com/watch?v=abc123",
              "Title": "Stationary waves", "Type": "Video", "Made by": "Some Channel", "Start at": "2:15",
              "Why it's good": "Shows the nodes forming step by step.",
              "Checks": "- [X] This links to the original", "Credit": "The name below", "Name to show": "Ria <b>"}
    b = body(fields)
    c = contribute.check("resource", b, 9, "ria")
    assert c["ok"], c
    contribute.apply("resource", b, 9, "ria")
    data = json.loads((tmp / "registry/physics/resources.json").read_text())
    r = data["resources"][0]
    assert r["points"] == ["28"] and r["time"] == "2:15" and r["by"] == {"name": "Ria b"} and r["id"] == "r9"
    assert not contribute.check("resource", b, 10, "ria")["ok"]              # already on the site
    # Checking an unapproved PDF must never call the network probe.
    pdf = {**fields, "Link": "https://example.org/framed/notes.pdf", "Type": "Notes or revision sheet", "Start at": ""}
    previous = contribute.PREVIEW
    def forbidden_probe(url):
        raise AssertionError("unapproved URL was fetched")
    contribute.PREVIEW = forbidden_probe
    assert contribute.check("resource", body(pdf), 12, "ria")["ok"]
    contribute.PREVIEW = previous
    contribute.apply("resource", body(pdf), 12, "ria")
    no = {**pdf, "Link": "https://example.org/blocked/notes.pdf"}
    assert contribute.check("resource", body(no), 13, "ria")["ok"]
    contribute.apply("resource", body(no), 13, "ria")
    # a whole-unit resource, such as a revision guide, takes unit codes; a part's topics never do
    guide = {**pdf, "Link": "https://example.org/guide.pdf", "Spec points": "wph14, WPH15"}
    c = contribute.check("resource", body(guide), 14, "ria")
    assert c["ok"] and "the whole of WPH14" in c["comment"], c
    contribute.apply("resource", body(guide), 14, "ria")
    rs = {r["id"]: r for r in json.loads((tmp / "registry/physics/resources.json").read_text())["resources"]}
    assert rs["r14"]["points"] == ["WPH14", "WPH15"]
    assert rs["r12"]["preview"] is True and "preview" not in rs["r13"] and "preview" not in rs["r9"]
    # notes on a whole topic may list all its points, or give them as a range; more than 6 across topics may not
    topic = sorted(json.loads((tmp / "registry/physics/topics.json").read_text())["units"][0]["groups"],
                   key=lambda g: -len(g["points"]))[0]["points"]
    first, last = topic[0]["id"], topic[-1]["id"]
    assert len(topic) > 6
    for pts in [", ".join(p["id"] for p in topic), f"{first}-{last}", f"{first} \u2013 {last}"]:
        c = contribute.check("resource", body({**pdf, "Link": "https://example.org/topic.pdf", "Spec points": pts}))
        assert c["ok"] and c["comment"].count("`") >= 2 * len(topic), (pts, c)
    # a Chemistry topic printed in lettered parts (3A to 3D) is still one topic; two topics, or practical sections, aren't
    (tmp / "registry/chemistry").mkdir()
    shutil.copy(REAL / "registry/chemistry/topics.json", tmp / "registry/chemistry/topics.json")
    chem = {**pdf, "Subject": "Chemistry", "Link": "https://example.org/chemistry.pdf"}
    for pts in ("3.1-3.22", "4.1-4.18", "3.1, 3.4-3.6, 3.8-3.22"):
        assert contribute.check("resource", body({**chem, "Spec points": pts}))["ok"], pts
    for pts in ("3.20-4.5", "3.1-4.18", "U3.1-U3.7"):
        assert "at most 6" in contribute.check("resource", body({**chem, "Spec points": pts}))["comment"], pts
    others = [p["id"] for p in topic[:6]] + ["WPH14"]
    assert "at most 6" in contribute.check("resource", body({**pdf, "Spec points": ", ".join(others)}))["comment"]
    assert not contribute.check("resource", body({**pdf, "Spec points": f"{last}-{first}"}))["ok"]   # backwards
    for k, v in [("Link", "javascript:alert(1)"), ("Start at", "soon"), ("Checks", "- [ ] no"), ("Subject", "geography")]:
        assert not contribute.check("resource", body({**fields, k: v, "Link": fields["Link"] + "x" if k != "Link" else v}))["ok"], k


def test_explanation():
    tmp = sandbox()
    key = part(paper(tmp), "2")["answer"]
    others = [L for L in "ABCD" if L != key]
    fields = {"Paper": PAPER, "Question or part": "2", "The key idea": "",
              "Why the answer is right": "Only the component of the force along the motion does work.",
              **{f"Why {L} is wrong": "" for L in "ABCD"}, "Checks": "- [X] I wrote this myself",
              "Credit": "My GitHub username"}
    assert not contribute.check("mcq-explanation", body(fields))["ok"]       # no wrong option explained
    fields[f"Why {others[0]} is wrong"] = "This uses the whole force, not its component."
    c = contribute.check("mcq-explanation", body(fields), 11, "kai")
    assert c["ok"] and "replaces" in c["comment"], c
    contribute.apply("mcq-explanation", body(fields), 11, "kai")
    why = json.loads((tmp / f"registry/physics/mcq-why/{PAPER}.json").read_text())
    e = why["parts"]["2"]
    assert e["wrong"] == {others[0]: fields[f"Why {others[0]} is wrong"]} and e["by"]["github"] == "kai"
    assert list(why["parts"]) == sorted(why["parts"], key=lambda s: [int(x) if x.isdigit() else x for x in re.findall(r"\d+|[a-z]+", s)])
    # not an MCQ
    assert not contribute.check("mcq-explanation", body({**fields, "Question or part": "20(a)"}))["ok"]


def test_recall():
    tmp = sandbox()
    res = {"Subject": "Physics", "Spec points": "1", "Link": "https://www.youtube.com/watch?v=abc123", "Title": "SUVAT",
           "Type": "Video", "Made by": "Some Channel", "Start at": "", "Why it's good": "Clear worked examples.",
           "Checks": "- [X] This links to the original", "Credit": "My GitHub username"}
    contribute.apply("resource", body(res), 20, "ria")
    qs = """Q: Which equation has no time in it?
- v = u + at
* v² = u² + 2as
- s = ut + ½at²
Why: It links v, u, a and s only.

Q: What does the area under a velocity-time graph give?
A: The displacement."""
    fields = {"Resource": "r20", "Questions": qs, "Checks": "- [X] I wrote these myself", "Credit": "The name below",
              "Name to show": "Kai"}
    c = contribute.check("recall", body(fields), 21, "kai")
    assert c["ok"] and "**v² = u² + 2as** (right)" in c["comment"], c
    contribute.apply("recall", body(fields), 21, "kai")
    items = json.loads((tmp / "registry/physics/recall.json").read_text())["resources"]["r20"]
    assert [x["kind"] for x in items] == ["mcq", "card"] and items[0]["answer"] == 1 and items[0]["why"]
    assert items[1]["a"] == "The displacement." and items[1]["id"] == "q21-2" and items[1]["by"] == {"name": "Kai"}
    # found by its link too; asking the same question again is refused
    assert not contribute.check("recall", body({**fields, "Resource": res["Link"]}), 22)["ok"]
    bad = [("Resource", "r999"), ("Questions", "Which is it?\n* a\n- b"), ("Questions", "Q: Which one is right?\n* a\n* b"),
           ("Questions", "Q: Which one is right?\n* only"), ("Questions", "Q: What is the unit of force?"),
           ("Questions", "Q: What is it here?\nA: x\n* a\n- b"), ("Questions", "\n".join(f"Q: Question number {i}?\nA: yes" for i in range(11))),
           ("Checks", "- [ ] no")]
    for k, v in bad:
        assert not contribute.check("recall", body({**fields, k: v}), 23)["ok"], (k, v)
    ok = contribute.check("recall", body({**fields, "Questions": "Q: What is the unit\nof acceleration?\nA: m s⁻²"}), 24)
    assert ok["ok"] and "What is the unit of acceleration?" in ok["comment"], ok


def test_account_free_author():
    app = "arsenal-contributions-test[bot]"
    marker = "<!-- arsenal-submission: 71c54968-430a-41a2-9922-e45a48bdca7d -->\n\n"
    anonymous = marker + body({"Credit": "Don't credit me", "Name to show": ""})
    named = marker + body({"Credit": "The name below", "Name to show": "Kai"})
    for draft, expected in [(anonymous, None), (named, {"name": "Kai"})]:
        author = contribute.validated_contribution_author(draft, app, "Bot", app)
        assert author == ""
        assert contribute.credit_of(contribute.parse(draft), author) == expected
    assert contribute.validated_contribution_author(anonymous, "student", "User", app) == "student"
    assert contribute.credit_of({"credit": "My GitHub username"}, "student") == {
        "name": "student", "github": "student"}
    bad = [
        (anonymous, "other[bot]", "Bot", app),
        (anonymous, app, "User", app),
        (anonymous, app, "Bot", ""),
        (body({"Credit": "My GitHub username"}), app, "Bot", app),
        (body({"Credit": "Don't credit me", "Name to show": "Kai"}), app, "Bot", app),
        (body({"Credit": "The name below", "Name to show": ""}), app, "Bot", app),
        (body({"Credit": ""}), app, "Bot", app),
    ]
    for args in bad:
        try:
            contribute.validated_contribution_author(*args)
        except contribute.Invalid:
            pass
        else:
            raise AssertionError("Accepted an invalid account-free identity or credit.")


def course_post(outline, change="A new course", course="indices-fast", details="", credit="The name below", name="Kai",
                subject="Maths", unit="WMA11"):
    return body({"Subject": subject, "Unit": unit, "Course": course, "Change": change,
                 "Course file": "```json\n" + json.dumps(outline, indent=1) + "\n```", "Tell us more": details,
                 "Checks": "- [x] I wrote this myself.", "Credit": credit, "Name to show": name if credit == "The name below" else ""})


def test_course():
    tmp = sandbox()
    (tmp / "registry/maths").mkdir(parents=True, exist_ok=True)
    shutil.copy(REAL / "registry/maths/topics.json", tmp / "registry/maths/topics.json")
    (tmp / "registry/maths/papers").mkdir(exist_ok=True)
    (tmp / "registry/maths/papers/WMA11_2025_10.json").write_text("{}")
    unit = json.loads((tmp / "registry/maths/topics.json").read_text())["units"][0]
    p1, p2 = [p["id"] for p in unit["groups"][0]["points"][:2]]
    lab = sorted(contribute.lab_slugs())[0]
    link = {"url": "https://example.org/indices", "title": "Indices explained", "creator": "Some channel", "kind": "video"}
    outline = {"title": "Indices, fast", "intro": "A quick run.", "sections": [{"title": "Indices", "lessons": [
        {"id": "watch", "title": "Watch: indices", "points": [p1], "blocks": [{"type": "resource", "link": link}]},
        {"id": "laws", "title": "Laws of indices", "points": [p1, p2], "minutes": 10, "by": {"name": "Someone else"}, "source": "maintainer",
         "blocks": [{"type": "heading", "level": 2, "text": "Multiplying"},
                    {"type": "text", "text": "Multiply by adding: $a^m a^n = a^{m+n}$.\n\nA second paragraph."},
                    {"type": "table", "rows": [["Rule", "Example"], ["$a^m a^n$", "$2^5$"]]},
                    {"type": "heading", "level": 3, "text": "Check"},
                    {"type": "quiz", "questions": [{"q": "What is $2^2 2^3$?", "options": ["$2^5$", "$2^6$"], "answer": 0}]}]},
        {"id": "check", "title": "Check", "blocks": [{"type": "quiz", "questions": [{"q": "What is $2^3$?", "options": ["6", "8"], "answer": 1, "why": "2 x 2 x 2."}]}]},
        {"id": "try", "title": "Try it", "blocks": [{"type": "lab", "slug": lab}]},
        {"id": "practise", "title": "Practise", "blocks": [{"type": "practice", "points": [p1]}]},
        {"id": "paper", "title": "A whole paper", "blocks": [{"type": "paper", "paper": "WMA11_2025_10"}]}]}]}
    out = contribute.check("course", course_post(outline), 7, "")
    assert out["ok"], out["comment"]
    assert "New lessons" in out["comment"] and "example.org/indices" in out["comment"]
    contribute.apply("course", course_post(outline), 7, "")
    f = tmp / "registry/maths/courses/WMA11/indices-fast.json"
    course = json.loads(f.read_text())
    lessons = {l["id"]: l for l in course["sections"][0]["lessons"]}
    assert course["by"] == [{"name": "Kai"}]
    # who wrote a lesson comes from the Credit answer, never from the post
    assert lessons["laws"]["source"] == "student" and lessons["laws"]["by"] == {"name": "Kai"} and lessons["laws"]["issue"] == 7
    assert "\n\n" in lessons["laws"]["blocks"][1]["text"] and lessons["laws"]["blocks"][2]["rows"][1] == ["$a^m a^n$", "$2^5$"]
    # only lessons with something written in them say who wrote them
    assert "source" not in lessons["try"] and lessons["check"]["source"] == "student"
    assert lessons["paper"]["blocks"] == [{"type": "paper", "paper": "WMA11_2025_10"}] and "source" not in lessons["paper"]
    # the pasted link is now a resource, credited to its maker
    res = json.loads((tmp / "registry/maths/resources.json").read_text())["resources"]
    assert res[0]["id"] == "r7-1" and res[0]["creator"] == "Some channel" and res[0]["points"] == [p1]
    assert lessons["watch"] == {"id": "watch", "title": "Watch: indices", "points": [p1], "blocks": [{"type": "resource", "resource": "r7-1"}]}

    # changes: an unchanged lesson goes as its id and keeps its writer; a changed one becomes the new writer's
    course["by"] = [{"name": "Kai", "github": "kai-maths"}]
    lessons["laws"]["source"], lessons["laws"]["checked"] = "ai", True
    f.write_text(json.dumps(course, indent=1))
    changed = {"title": "Indices, fast", "intro": "A quick run.", "sections": [{"title": "Indices", "lessons": [
        "watch", "laws", {**outline["sections"][0]["lessons"][2], "title": "Check yourself"}, "practise", "paper"]}]}
    post = course_post(changed, "Changes to this course", details="Renamed the quiz and took out the lab.", name="Ana")
    out = contribute.check("course", post, 8, "")
    assert out["ok"], out["comment"]
    assert "@kai-maths" in out["comment"] and "Removed lessons: “Try it”" in out["comment"]
    contribute.apply("course", post, 8, "")
    after = json.loads(f.read_text())
    got = {l["id"]: l for l in after["sections"][0]["lessons"]}
    assert got["laws"]["source"] == "ai" and got["laws"]["checked"] is True       # kept exactly
    assert got["check"]["by"] == {"name": "Ana"} and got["check"]["title"] == "Check yourself"
    assert "try" not in got and [c["name"] for c in after["by"]] == ["Kai", "Ana"]

    # a lesson sent whole but unchanged keeps its writer too
    same = {**changed, "sections": [{"title": "Indices", "lessons": ["watch", {k: v for k, v in got["laws"].items() if k not in ("source", "by", "checked", "issue")}, "check", "practise", "paper"]}]}
    out = contribute.check("course", course_post(same, "Changes to this course", details="Nothing really changed."), 9, "")
    assert not out["ok"] and "doesn't change anything" in out["comment"]

    bad = [
        (course_post(outline), "already has a course"),                                   # the id is taken now
        (course_post(outline, course="other", credit="The name below", name="")
         .replace("indices-fast", "other"), "Name to show"),
        (course_post({**outline, "sections": [{"title": "S", "lessons": [{**outline["sections"][0]["lessons"][1], "points": ["P9.9.9"]}]}]}, course="x1"), "isn't a WMA11 spec point"),
        (course_post({**outline, "sections": [{"title": "S", "lessons": [{**outline["sections"][0]["lessons"][2], "blocks": [{"type": "quiz", "questions": [{"q": "Q?", "options": ["a", "b"], "answer": 2}]}]}]}]}, course="x2"), "mark which option is right"),
        (course_post({**outline, "sections": [{"title": "S", "lessons": [{"id": "h", "title": "H", "blocks": [{"type": "heading", "level": 3, "text": "Small first"}]}]}]}, course="x6"), "needs a big one above it"),
        (course_post({**outline, "sections": [{"title": "S", "lessons": [{"id": "h", "title": "H", "blocks": [{"type": "text", "text": "## A heading in text"}]}]}]}, course="x7"), "their own heading block"),
        (course_post({**outline, "sections": [{"title": "S", "lessons": [{"id": "h", "title": "H", "blocks": [{"type": "table", "rows": [["a", "b"], ["c"]]}]}]}]}, course="x8"), "same number of cells"),
        (course_post({**outline, "sections": [{"title": "S", "lessons": [{"id": "h", "title": "H", "blocks": []}]}]}, course="x9"), "1 to 60 blocks"),
        (course_post({**outline, "sections": [{"title": "S", "lessons": ["laws"]}]}, course="x3"), "isn't in the course it's based on"),
        (course_post({**outline, "sections": [{"title": "S", "lessons": [{**outline["sections"][0]["lessons"][0], "blocks": [{"type": "resource", "link": {**link, "url": "javascript:alert(1)"}}]}]}]}, course="x4"), "block 1"),
        (course_post(changed, "Changes to this course", details=""), "Tell us more"),
        (course_post(outline, course="x5", subject="Physics"), "isn't a Physics unit"),
        (course_post({**outline, "sections": [{"title": "S", "lessons": [{"id": "p", "title": "P", "blocks": [{"type": "paper", "paper": "WMA12_2025_10"}]}]}]}, course="x10"), "one of the WMA11 past papers"),
    ]
    for post, says in bad:
        out = contribute.check("course", post, 10, "")
        assert not out["ok"] and says in out["comment"], (says, out["comment"])


def test_course_other_subjects():
    """Every subject takes courses (owner, 2026-12-28): a Biology one, whose subject has no resources.json yet, gets
    one made for its pasted link."""
    tmp = sandbox()
    for subject, label in (("physics", "Physics"), ("chemistry", "Chemistry"), ("biology", "Biology")):
        (tmp / f"registry/{subject}").mkdir(parents=True, exist_ok=True)
        shutil.copy(REAL / f"registry/{subject}/topics.json", tmp / f"registry/{subject}/topics.json")
        (tmp / f"registry/{subject}/resources.json").unlink(missing_ok=True)
        unit = json.loads((tmp / f"registry/{subject}/topics.json").read_text())["units"][0]
        p1 = unit["groups"][0]["points"][0]["id"]
        link = {"url": f"https://example.org/{subject}", "title": "A first video", "creator": "Some channel", "kind": "video"}
        outline = {"title": "A first course", "intro": "", "sections": [{"title": "Start", "lessons": [
            {"id": "watch", "title": "Watch", "points": [p1], "blocks": [{"type": "resource", "link": link}]},
            {"id": "practise", "title": "Practise", "blocks": [{"type": "practice", "points": [p1]}]}]}]}
        post = course_post(outline, course="first", subject=label, unit=unit["code"])
        out = contribute.check("course", post, 20, "")
        assert out["ok"], (subject, out["comment"])
        contribute.apply("course", post, 20, "")
        course = json.loads((tmp / f"registry/{subject}/courses/{unit['code']}/first.json").read_text())
        rid = course["sections"][0]["lessons"][0]["blocks"][0]["resource"]
        res = json.loads((tmp / f"registry/{subject}/resources.json").read_text())["resources"]
        assert [r["id"] for r in res] == [rid] and res[0]["points"] == [p1], (subject, res)
    # a practical-skills unit has no courses on the site, so none can be sent for it
    skills = next(u for u in json.loads((tmp / "registry/physics/topics.json").read_text())["units"]
                  if any(p.get("skill") for g in u["groups"] for p in g["points"]))
    post = course_post({"title": "Skills", "intro": "", "sections": [{"title": "S", "lessons": [{"id": "a", "title": "A", "blocks": [{"type": "text", "text": "Hi."}]}]}]},
                       course="skills", subject="Physics", unit=skills["code"])
    out = contribute.check("course", post, 21, "")
    assert not out["ok"] and "practical-skills unit" in out["comment"], out["comment"]


if __name__ == "__main__":
    tests = [(k, v) for k, v in dict(globals()).items() if k.startswith("test_")]
    for name, fn in tests:
        fn()
        print("ok", name)
    print(f"{len(tests)} passed")
