"""Tests for pipeline/mcq_why.py: pilot validation, KaTeX checks, prose rules, and blind-verify lifecycle.

Runs lifecycle tests inside a temporary sandbox copy so real registry and cache files are never modified.

    python3 pipeline/test_mcq_why.py
"""

import json
import shutil
import sys
import tempfile
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import mcq_why  # noqa: E402
import reviews  # noqa: E402

REAL = Path(__file__).resolve().parent.parent
PHYS_PILOT = "WPH11_2023_06"
CHEM_PILOT = "WCH11_2023_06"


def make_sandbox(paper_id=PHYS_PILOT, subject="physics", include_why=False):
    tmp = Path(tempfile.mkdtemp())
    for rel in [
        f"registry/{subject}/papers/{paper_id}.json",
        f"registry/{subject}/topics.json",
    ]:
        src = REAL / rel
        if src.exists():
            dst = tmp / rel
            dst.parent.mkdir(parents=True, exist_ok=True)
            shutil.copy(src, dst)
    if include_why:
        src = REAL / f"registry/{subject}/mcq-why/{paper_id}.json"
        dst = tmp / f"registry/{subject}/mcq-why/{paper_id}.json"
        dst.parent.mkdir(parents=True, exist_ok=True)
        shutil.copy(src, dst)
    # Symlink node_modules and scripts so live KaTeX validation runs inside the sandbox.
    (tmp / "scripts").mkdir(parents=True, exist_ok=True)
    shutil.copy(REAL / "scripts" / "check-mcq-why-katex.mjs", tmp / "scripts" / "check-mcq-why-katex.mjs")
    if (REAL / "node_modules").exists():
        (tmp / "node_modules").symlink_to(REAL / "node_modules")
    old = (mcq_why.ROOT, mcq_why.CACHE, mcq_why.KATEX_CHECK, reviews.ROOT)
    mcq_why.ROOT = tmp
    mcq_why.CACHE = tmp / "pipeline" / "cache" / "mcq_why"
    mcq_why.KATEX_CHECK = tmp / "scripts" / "check-mcq-why-katex.mjs"
    reviews.ROOT = tmp
    return tmp, old


def restore_sandbox(tmp, old):
    mcq_why.ROOT, mcq_why.CACHE, mcq_why.KATEX_CHECK, reviews.ROOT = old
    shutil.rmtree(tmp, ignore_errors=True)


def sample_entry(key):
    others = [L for L in "ABCD" if L != key]
    return {
        "idea": "Use $v^2 = u^2 + 2as$ when time is not given.",
        "right": "Rearranging gives $a = \\frac{v^2 - u^2}{2s}$, which matches the correct option.",
        "wrong": {
            others[0]: "This uses distance as if it were a time interval in $a = (v - u)/t$.",
            others[1]: "This misses the factor of 2 in the denominator of $\\frac{v^2 - u^2}{2s}$.",
            others[2]: "This squares the difference instead of subtracting the squared speeds.",
        },
    }


def test_real_pilots_pass():
    for subj, pid in (("physics", PHYS_PILOT), ("chemistry", CHEM_PILOT)):
        paper = json.loads((REAL / f"registry/{subj}/papers/{pid}.json").read_text(encoding="utf-8"))
        data = json.loads((REAL / f"registry/{subj}/mcq-why/{pid}.json").read_text(encoding="utf-8"))
        errs = mcq_why.validate_file(paper, data, run_katex=True)
        assert not errs, f"{pid} pilot failed validation: {errs}"


def test_katex_validation():
    good = [
        "Use $v^2 = u^2 + 2as$ for constant acceleration.",
        "Speed is $\\frac{1}{2}mv^2$ or $\\sqrt{2gs\\sin 23^\\circ}$.",
        "Ion is $\\ce{Mg^{2+}}$ and formula is $\\ce{2H2 + O2 -> 2H2O}$.",
    ]
    kq = []
    for txt in good:
        errs = mcq_why.validate_field("right", txt, 10, 500, katex_queue=kq)
        assert not errs, f"expected valid: {txt!r} -> {errs}"
    assert not mcq_why.run_katex_queue(kq), mcq_why.run_katex_queue(kq)

    bad_syntax = [
        ("display math", "Area is $$\\frac{1}{2}Fx$$ here."),
        ("paren delimiter", "Area is \\(x^2\\) here."),
        ("leading space", "Use $ x^2$ for the square."),
        ("trailing space", "Use $x^2 $ for the square."),
        ("unmatched dollar", "Use $v^2 = u^2 + 2as for speed."),
        ("digit after dollar", "Value is $x$2 metres."),
        ("bare frac", "Use \\frac{1}{2}mv^2 for energy."),
        ("bare caret", "Use v^2 = u^2 + 2as here."),
        ("unmatched brace", "Use $\\frac{1}{2$ here."),
    ]
    for name, txt in bad_syntax:
        errs = mcq_why.validate_field("right", txt, 5, 500)
        assert errs, f"expected failure for {name}: {txt!r}"

    if (REAL / "node_modules" / "katex").exists():
        kq_bad = []
        errs = mcq_why.validate_field("right", "Bad command $\\notacommand{x}$ here.", 5, 500, katex_queue=kq_bad)
        assert not errs
        k_errs = mcq_why.run_katex_queue(kq_bad)
        assert k_errs and "notacommand" in k_errs[0], k_errs


def test_prose_and_structure_rules():
    e = sample_entry("B")
    assert not mcq_why.validate_entry("1", e, "B")

    # Missing wrong letter / key in wrong
    bad_wrong = {**e, "wrong": {"A": e["wrong"]["A"], "B": "Wrong key included here.", "C": e["wrong"]["C"]}}
    errs = mcq_why.validate_entry("1", bad_wrong, "B")
    assert any("must not include" in x for x in errs), errs

    # Duplicate wrong reasons
    dup = e["wrong"]["A"]
    bad_dup = {**e, "wrong": {"A": dup, "C": dup.lower(), "D": e["wrong"]["D"]}}
    assert any("duplicates" in x for x in mcq_why.validate_entry("1", bad_dup, "B"))

    # Key mismatch
    assert any("key mismatch" in x for x in mcq_why.validate_entry("1", {**e, "key": "A"}, "B"))

    # Markdown, jargon, US spelling, heading repeat, long sentence
    assert mcq_why.validate_field("right", "This is **bold** text for students.", 5, 500)
    assert mcq_why.validate_field("right", "This uses `code` formatting here.", 5, 500)
    assert mcq_why.validate_field("right", "Look at the mark scheme for this.", 5, 500)
    assert mcq_why.validate_field("right", "Use ECF from the earlier part here.", 5, 500)
    assert mcq_why.validate_field("right", "Accept either sign for the speed.", 5, 500)
    assert mcq_why.validate_field("right", "Why B: this repeats the heading.", 5, 500)
    assert mcq_why.validate_field("right", "The aluminum bar has colorless vapors.", 5, 500)
    assert mcq_why.validate_field("right", "Sulphur reacts in the center of the meter.", 5, 500)
    assert not mcq_why.validate_field("right", "Aluminium and sulfur give a colourless reading on a micrometer.", 5, 500)
    long_sent = " ".join(["word"] * 38) + "."
    assert any("sentence too long" in x for x in mcq_why.validate_field("right", long_sent, 5, 500))
    # Decimals and KaTeX must not inflate sentence length falsely
    sci = "At 9.81 m s⁻² the ball drops 0.30 m, e.g. using $s = \\frac{1}{2} g t^2$ to find time."
    assert not mcq_why.validate_field("right", sci, 5, 500)


def test_lifecycle_and_blind_rules():
    tmp, old = make_sandbox()
    try:
        paper = mcq_why.require_paper(PHYS_PILOT)
        mcqs = {pt["label"]: pt["answer"] for _, pt in mcq_why.paper_mcqs(paper)}
        assert len(mcqs) == 10

        # Stitch draft PNGs
        draft_imgs = mcq_why.stitch_paper_mcqs(paper, "draft")
        assert len(draft_imgs) == 2 and all(Path(p).exists() for p in draft_imgs)

        # Save draft
        draft_payload = {lbl: sample_entry(key) for lbl, key in mcqs.items()}
        mcq_why.cmd_draft(PHYS_PILOT, draft_payload)
        saved = mcq_why.load_why(paper)
        assert saved["status"] == "draft" and all(saved["parts"][lbl]["key"] == k for lbl, k in mcqs.items())

        # Verify-show starts blind (no answer, no draft, _blind_ images only)
        import io
        from contextlib import redirect_stdout
        buf = io.StringIO()
        with redirect_stdout(buf):
            mcq_why.cmd_verify_show(PHYS_PILOT)
        blind_view = json.loads(buf.getvalue())
        assert blind_view["mode"] == "blind"
        assert all("_blind_" in p for p in blind_view["images"])
        assert all("answer" not in pt and "draft" not in pt for pt in blind_view["parts"])

        # verify-record BEFORE verify-solve must fail
        try:
            mcq_why.cmd_verify_record(PHYS_PILOT, {lbl: {"verdict": "ok"} for lbl in mcqs})
            raise AssertionError("verify-record should refuse before verify-solve")
        except SystemExit:
            pass

        # Blind solve with 1 intentional disagreement on part "1"
        wrong_pick = next(L for L in "ABCD" if L != mcqs["1"])
        solves = {lbl: {"pick": wrong_pick if lbl == "1" else k, "note": "Solved independently from diagram."} for lbl, k in mcqs.items()}
        mcq_why.cmd_verify_solve(PHYS_PILOT, solves)

        # Now verify-show enters review mode
        buf = io.StringIO()
        with redirect_stdout(buf):
            mcq_why.cmd_verify_show(PHYS_PILOT)
        rev_view = json.loads(buf.getvalue())
        assert rev_view["mode"] == "review"
        assert all("_review_" in p for p in rev_view["images"])
        p1 = next(pt for pt in rev_view["parts"] if pt["label"] == "1")
        assert p1["agreed"] is False and p1["blind_pick"] == wrong_pick and p1["answer"] == mcqs["1"]

        # Disagreement with "ok" and no note must fail
        try:
            mcq_why.cmd_verify_record(PHYS_PILOT, {"1": {"verdict": "ok"}})
            raise AssertionError("disagreement ok without note must fail")
        except SystemExit:
            pass

        # Flag part "1" and verify rest (part "2" via fix) -> status stays draft
        verdicts = {}
        for lbl, k in mcqs.items():
            if lbl == "1":
                verdicts[lbl] = {"verdict": "flag", "concern": "Suspected ambiguity in the printed wording."}
            elif lbl == "2":
                verdicts[lbl] = {"verdict": "fix", "note": "Tightened explanation wording.", **sample_entry(k)}
            else:
                verdicts[lbl] = {"verdict": "ok"}
        mcq_why.cmd_verify_record(PHYS_PILOT, verdicts)
        after_flag = mcq_why.load_why(paper)
        assert after_flag["status"] == "draft"
        assert after_flag["parts"]["1"].get("concern")
        assert after_flag["parts"]["2"].get("checked") == "machine"

        # Resolve flag via verify-record ok with note -> promotes to checked
        mcq_why.cmd_verify_record(PHYS_PILOT, {"1": {"verdict": "ok", "note": "Blind solve slipped on sign; official key is right."}})
        after_ok = mcq_why.load_why(paper)
        assert after_ok["status"] == "checked"
        assert not mcq_why.validate_file(paper, after_ok, run_katex=True)

        # Human review transitions: flag -> draft, edit -> checked, clear -> draft, confirm -> checked
        mcq_why.person(PHYS_PILOT, "1", "flag", {"concern": "Checking diagram label again."})
        assert mcq_why.load_why(paper)["status"] == "draft"
        mcq_why.person(PHYS_PILOT, "1", "edit", sample_entry(mcqs["1"]))
        assert mcq_why.load_why(paper)["status"] == "checked"
        assert mcq_why.load_why(paper)["parts"]["1"]["checked"] == "human"
        mcq_why.person(PHYS_PILOT, "1", "clear")
        assert mcq_why.load_why(paper)["status"] == "draft"
        mcq_why.person(PHYS_PILOT, "1", "confirm")
        assert mcq_why.load_why(paper)["status"] == "checked"

        # Refuse papers without source.ms
        p_path = tmp / f"registry/physics/papers/{PHYS_PILOT}.json"
        p_json = json.loads(p_path.read_text(encoding="utf-8"))
        p_json["source"].pop("ms", None)
        p_path.write_text(json.dumps(p_json), encoding="utf-8")
        assert mcq_why.paper_mcqs(p_json) == []
        try:
            mcq_why.cmd_draft(PHYS_PILOT, draft_payload)
            raise AssertionError("paper without ms must be refused")
        except SystemExit:
            pass
    finally:
        restore_sandbox(tmp, old)


def test_pilot_overwrite_refused():
    tmp, old = make_sandbox(include_why=True)
    try:
        paper = mcq_why.require_paper(PHYS_PILOT)
        mcqs = {pt["label"]: pt["answer"] for _, pt in mcq_why.paper_mcqs(paper)}
        payload = {lbl: sample_entry(key) for lbl, key in mcqs.items()}
        try:
            mcq_why.cmd_draft(PHYS_PILOT, payload)
            raise AssertionError("pilot overwrite without --force must fail")
        except SystemExit:
            pass
    finally:
        restore_sandbox(tmp, old)


if __name__ == "__main__":
    tests = [(k, v) for k, v in dict(globals()).items() if k.startswith("test_")]
    for name, fn in tests:
        fn()
        print("ok", name)
    print(f"{len(tests)} passed")
