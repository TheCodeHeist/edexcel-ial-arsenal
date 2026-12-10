"""Build registry/biology/topics.json from the IAL Biology specification (2018, Issue 2, February 2021).

Usage:  pipeline/.venv/bin/python pipeline/biology/build_topics.py [--dump]

The spec is Pearson's own PDF (qualifications.pearson.com, 'International-A-Level-Biology-Spec.pdf'), kept in
pipeline/cache/pdf/bio-spec-2018.pdf; its text layer goes to bio-spec.txt via `pdftotext -layout`.

Content statements are numbered by topic ('5.12' = Topic 5, statement 12), so the statement number is the tag; a
statement's (i), (ii)… stay inside it, as the papers' mark schemes cite '5.12' rather than its sub-items. Topics 1–2
are Unit 1, 3–4 Unit 2, 5–6 Unit 4 and 7–8 Unit 5. Biology's topics have no sub-topics, so each topic is one group.
Core practicals are statements of their own ('1.3 CORE PRACTICAL 1 …'), labelled 'CP1: …'. The spec's 'recommended
additional practical' boxes aren't statements and are left out.

Units 3 and 6 are practical papers: their tags are the spec's listed practical abilities ('U3.4', 'skill': true),
grouped as the spec groups them (planning, implementation, processing/analysis); their questions also take content
tags from Units 1–2 (WBI13) or 1, 2, 4 and 5 (WBI16), as Chemistry's do.

`short` is the chip label in the UI; `--dump` prints each statement's id and text, for writing them.
"""

import json
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
SPEC_TXT = ROOT / "pipeline" / "cache" / "pdf" / "bio-spec.txt"
OUT = ROOT / "registry" / "biology" / "topics.json"

UNITS = [
    ("WBI11", "Molecules, Diet, Transport and Health", (1, 2)),
    ("WBI12", "Cells, Development, Biodiversity and Conservation", (3, 4)),
    ("WBI13", "Practical Skills in Biology I", None),
    ("WBI14", "Energy, Environment, Microbiology and Immunity", (5, 6)),
    ("WBI15", "Respiration, Internal Environment, Coordination and Gene Technology", (7, 8)),
    ("WBI16", "Practical Skills in Biology II", None),
]

SHORT = {
    # Topic 1: Molecules, Transport and Health
    "1.1": "Water as a solvent", "1.2": "Mono-, di- & polysaccharides", "1.3": "CP1: Reducing sugars & starch",
    "1.4": "Glycosidic bonds", "1.5": "Triglycerides & saturated lipids", "1.6": "Why hearts & circulation",
    "1.7": "Blood vessels", "1.8": "Heart & cardiac cycle", "1.9": "Haemoglobin & dissociation curves",
    "1.10": "Atherosclerosis", "1.11": "Blood clotting", "1.12": "CVD risk factors", "1.13": "Antioxidants & CVD",
    "1.14": "CP2: Vitamin C content", "1.15": "Health risk data & correlation", "1.16": "Evaluating health studies",
    "1.17": "Perceived vs actual risk", "1.18": "Cholesterol, HDL & LDL", "1.19": "Reducing CHD risk (BMI, diet)",
    "1.20": "CVD treatments",
    # Topic 2: Membranes, Proteins, DNA and Gene Expression
    "2.1": "Gas exchange & Fick's law", "2.2": "Cell membranes & fluid mosaic", "2.3": "CP3: Membrane permeability",
    "2.4": "Osmosis & water potential", "2.5": "Membrane transport", "2.6": "Amino acids & protein structure",
    "2.7": "Enzymes: action & specificity", "2.8": "CP4: Enzyme initial rates", "2.9": "Nucleotides, DNA & RNA",
    "2.10": "DNA replication", "2.11": "The genetic code", "2.12": "What a gene is", "2.13": "Protein synthesis",
    "2.14": "Mutations", "2.15": "Inheritance & genetic crosses", "2.16": "Cystic fibrosis",
    "2.17": "Genetic screening", "2.18": "Ethics of genetic screening",
    # Topic 3: Cell Structure, Reproduction and Development
    "3.1": "Cells: common features", "3.2": "Cells, tissues, organs, systems", "3.3": "Eukaryotic ultrastructure",
    "3.4": "rER & Golgi: protein transport", "3.5": "Prokaryotic ultrastructure", "3.6": "Organelles in EM images",
    "3.7": "Microscopy: magnification & resolution", "3.8": "CP5: Microscope & graticule", "3.9": "Loci & gene linkage",
    "3.10": "Meiosis & genetic variation", "3.11": "Gametes", "3.12": "Fertilisation in mammals",
    "3.13": "Fertilisation in flowering plants", "3.14": "Mitosis & the cell cycle", "3.15": "CP6: Root tip squash",
    "3.16": "Mitotic index", "3.17": "Stem cells", "3.18": "Differential gene expression",
    "3.19": "One gene, many proteins", "3.20": "Genotype, environment & epigenetics", "3.21": "Multiple alleles & polygenes",
    # Topic 4: Plant Structure and Function, Biodiversity and Conservation
    "4.1": "Plant cell ultrastructure", "4.2": "Plant organelles in EM images", "4.3": "Starch & cellulose",
    "4.4": "Cell walls & plant fibres", "4.5": "Sclerenchyma, xylem & phloem", "4.6": "CP7: Plant tissue sections",
    "4.7": "Plant fibres & sustainability", "4.8": "Water & mineral ions in plants", "4.9": "CP8: Tensile strength of fibres",
    "4.10": "Conditions for bacterial growth", "4.11": "Plant-derived medicines", "4.12": "CP9: Antimicrobial plants",
    "4.13": "Drug testing", "4.14": "Classification", "4.15": "Variety of life under threat",
    "4.16": "Biodiversity & endemism", "4.17": "Species richness & heterozygosity", "4.18": "Index of diversity",
    "4.19": "Niche & adaptations", "4.20": "Hardy-Weinberg & allele frequency", "4.21": "Zoos & seed banks",
    # Topic 5: Energy Flow, Ecosystems and the Environment
    "5.1": "Photosynthesis overall", "5.2": "ATP & photophosphorylation", "5.3": "Light-dependent reactions",
    "5.4": "Light-independent reactions", "5.5": "Chloroplast structure", "5.6": "Absorption & action spectra",
    "5.7": "Pigment chromatography & Rf", "5.8": "CP10: Rate of photosynthesis", "5.9": "GPP, NPP & respiration",
    "5.10": "Efficiency of energy transfer", "5.11": "Population, community, ecosystem",
    "5.12": "Biotic & abiotic factors", "5.13": "Niche & distribution", "5.14": "CP11: Ecology of a habitat",
    "5.15": "Succession", "5.16": "Evidence for climate change", "5.17": "Causes of climate change",
    "5.18": "Carbon cycle & reducing CO₂", "5.19": "Climate models", "5.20": "Effects of climate change",
    "5.21": "Temperature, enzymes & Q10", "5.22": "CP12: Temperature & development", "5.23": "Evolution & natural selection",
    "5.24": "Isolation & speciation", "5.25": "Controversy & climate science", "5.26": "Reforestation & biofuels",
    # Topic 6: Microbiology, Immunity and Forensics
    "6.1": "Culturing microorganisms", "6.2": "Measuring microbial growth", "6.3": "Bacterial growth curve",
    "6.4": "CP13: Growth in liquid culture", "6.5": "Bacteria & viruses", "6.6": "TB & HIV infection",
    "6.7": "Routes of entry & barriers", "6.8": "Non-specific responses", "6.9": "Antigens & antibodies",
    "6.10": "B cells & T cells", "6.11": "Types of immunity", "6.12": "Evolutionary race & evasion",
    "6.13": "Bacteriostatic vs bactericidal", "6.14": "CP14: Antibiotics on bacteria",
    "6.15": "Hospital-acquired infections", "6.16": "Decomposition & carbon recycling", "6.17": "PCR",
    "6.18": "Gel electrophoresis", "6.19": "DNA profiling", "6.20": "Time of death",
    # Topic 7: Respiration, Muscles and the Internal Environment
    "7.1": "Aerobic respiration overall", "7.2": "Glycolysis", "7.3": "Link reaction & Krebs cycle",
    "7.4": "Oxidative phosphorylation", "7.5": "Lactate after anaerobic respiration", "7.6": "Respiratory quotient",
    "7.7": "CP15: Redox indicator & yeast", "7.8": "CP16: Respirometer & RQ", "7.9": "Muscles, joints & movement",
    "7.10": "Muscle fibres: fast & slow twitch", "7.11": "Sliding filament theory", "7.12": "Heartbeat control (SAN, AVN)",
    "7.13": "Cardiac output & ventilation", "7.14": "Adrenaline: fight or flight", "7.15": "CP17: Exercise & spirometer",
    "7.16": "Negative & positive feedback", "7.17": "Homeostasis & thermoregulation", "7.18": "Kidney structure",
    "7.19": "Urea & ultrafiltration", "7.20": "Reabsorption & loop of Henle", "7.21": "ADH & osmoregulation",
    "7.22": "Transcription factors & hormones",
    # Topic 8: Coordination, Response and Gene Technology
    "8.1": "Neurones & myelination", "8.2": "Stimulus to response", "8.3": "Spinal reflex arc",
    "8.4": "Action potentials", "8.5": "Saltatory conduction", "8.6": "Synapses & the pupil reflex",
    "8.7": "Drugs & synapses", "8.8": "Rods & rhodopsin", "8.9": "Habituation", "8.10": "CNS & PNS",
    "8.11": "Plant responses: phytochrome, auxin & gibberellins", "8.12": "CP18: Amylase in cereal grains",
    "8.13": "Nervous vs hormonal control", "8.14": "Brain regions", "8.15": "Brain imaging (MRI, PET, CT)",
    "8.16": "Brain chemicals & ill health", "8.17": "Drugs from GMOs", "8.18": "Making recombinant DNA",
    "8.19": "Inserting recombinant DNA", "8.20": "Microarrays", "8.21": "Bioinformatics", "8.22": "Risks & benefits of GMOs",
}

SKIP = re.compile(r"Pearson Edexcel International|Specification – Issue|^\s*\d{1,3}\s*$|Candidates will be assessed")
END = re.compile(r"RECOMMENDED ADDITIONAL PRACTICAL|IAS compulsory unit|IA2 compulsory unit|^\s*Unit \d|^\s*Topic \d")
STATEMENT = re.compile(r"^\s{0,3}(\d\.\d{1,2})\s+(\S.*)")


def parse():
    """The content topics: {'1': {'title', 'points': [{'id', 'text'}]}, …}."""
    lines = SPEC_TXT.read_text().replace("\f", "\n").split("\n")      # a page break opens a line
    start = next(i for i, l in enumerate(lines) if re.match(r"^Topic 1 – ", l))
    stop = next(i for i, l in enumerate(lines) if i > start and re.match(r"^\s*Unit 6: Practical", l))
    topics, cur, st, dead = {}, None, None, False
    for i in range(start, stop):
        l = lines[i]
        if m := re.match(r"^Topic (\d) – (.*)", l):
            title, nxt = m[2].strip(), lines[i + 1].strip()
            if nxt and not nxt.startswith("Candidates"):         # a title wrapped onto a second line
                title += " " + nxt
            cur = topics[m[1]] = {"title": title, "points": []}
            st, dead = None, False
            continue
        if cur is None:
            continue
        if END.search(l):
            dead = True
            continue
        if (m := STATEMENT.match(l)) and m[1].split(".")[0] in topics and m[1].startswith(f"{len(topics)}."):
            st = {"id": m[1], "text": m[2].strip()}
            cur["points"].append(st)
            dead = False
            continue
        if st and not dead and l.strip() and not SKIP.search(l):
            st["text"] += " " + l.strip()
    return topics


# Statements whose formulas the text layer flattens, read off the spec's pages, and Pearson's own typos.
TEXT_FIXES = {
    "4.17": "Know how biodiversity can be measured within a habitat using species richness, and within a species using "
            "genetic diversity by calculating the heterozygosity index: heterozygosity index = number of heterozygotes ÷ "
            "number of individuals in the population",
    "4.18": "Understand how biodiversity can be compared in different habitats using the formula to calculate an index "
            "of diversity (D): D = N(N − 1) ÷ Σn(n − 1)",
}
TYPOS = {"knderstand": "understand", "CORE PRACTIAL": "CORE PRACTICAL"}


def tidy(text):
    for a, b in TYPOS.items():
        text = text.replace(a, b)
    text = re.sub(r"\s+", " ", text).strip()
    text = re.sub(r"(?<=[a-z][a-z])- (?!and\b|or\b|to\b)(?=[a-z])", "-", text)      # a word split across a line break
    text = re.sub(r"^CORE PRACTICAL (\d+) ", r"Core practical \1: ", text)
    # the spec's small-print limits ('Names of specific enzymes are not required.') run on after a statement:
    # set them off in brackets
    text = re.sub(r"(?<=[A-Za-z)]) ((?:[A-Z][a-z]+|β-[a-z]+) [^.]*? (?:are|is) not (?:required|needed)[^.]*)\.", lambda m: f" ({m[1][0].lower() + m[1][1:]})", text)
    text = re.sub(r"\bCO2\b", "CO₂", text).replace("Ca2+", "Ca²⁺")
    return text[0].upper() + text[1:]


# The practical papers' abilities, in the spec's words and groups (Unit 3, pp. 26–27; Unit 6, pp. 41–42).
SKILLS = {
    "WBI13": [
        ("Planning", [
            ("Choosing apparatus", "Identify the apparatus required."),
            ("Identifying variables", "Identify the dependent and independent variables, standardised or controlled variables."),
            ("Measuring variables", "Describe how to measure relevant variables using the most appropriate instrument and "
                                    "correct measuring techniques."),
            ("Controlling variables", "Identify and state how to control all other relevant variables to make it a fair test."),
            ("Repeat readings", "Discuss whether repeat readings are appropriate."),
            ("Health & safety", "Identify health and safety issues and discuss how they may be dealt with."),
            ("Using the data", "Discuss how the data collected will be used."),
            ("Uncertainty & systematic error", "Identify possible sources of uncertainty and/or systematic error, and "
                                               "explain how they may be reduced or eliminated."),
            ("Implications & context", "Comment on the implications of biology (for example: benefits/risks) and on its "
                                       "context (for example: social/environmental/historical)."),
        ]),
        ("Implementation and measurements", [
            ("Number of readings", "Comment on the number of readings taken."),
            ("Range of measurements", "Comment on the range of measurements taken."),
            ("Significant figures", "Comment on significant figures."),
            ("Anomalous readings", "Check a reading that is inconsistent with other readings – for example, a point that "
                                   "is not on the line of a graph."),
            ("Improving the experiment", "Comment on how the experiment may be improved, possibly by using additional "
                                         "apparatus (for example, to reduce errors)."),
        ]),
        ("Processing results", [
            ("Calculations & sig figs", "Perform calculations, using the correct number of significant figures."),
            ("Plotting graphs", "Plot results on a graph using an appropriate scale."),
            ("Units", "Use the correct units throughout."),
            ("Relationship from a graph", "Comment on the relationship obtained from the graph."),
            ("Gradients & constants", "Determine the relationship between two variables or determine a constant with the "
                                      "aid of a graph – for example, by determining the gradient using a large triangle."),
            ("Modifications to reduce errors", "Suggest realistic modifications to reduce errors."),
            ("Modifications to improve", "Suggest realistic modifications to improve the experiment."),
            ("Discussing uncertainties", "Discuss uncertainties, qualitatively and quantitatively."),
        ]),
    ],
    "WBI16": [
        ("Planning", [
            ("Choosing apparatus", "Identify the most appropriate apparatus, giving details. Apparatus may include the "
                                   "range and resolution of instruments and/or relevant dimensions of apparatus (for "
                                   "example: the area of a quadrat used for an ecological investigation)."),
            ("Null hypothesis", "Formulate a null hypothesis."),
            ("Identifying variables", "Identify the dependent and independent variables, standardised or controlled variables."),
            ("Calibration", "Discuss calibration of instruments – for example, whether a meter reads zero before "
                            "measurements are made."),
            ("Measuring variables", "Describe how to measure relevant variables using the most appropriate instrument(s) "
                                    "and techniques."),
            ("Controlling variables", "Identify and state how to control all other relevant variables to make it a fair test."),
            ("Repeat readings", "Discuss whether repeat readings are appropriate."),
            ("Health & safety", "Identify health and safety issues and discuss how they may be dealt with."),
            ("Ethics of using organisms", "Identify any ethical issues involved with the use of living organisms."),
            ("Using the data", "Discuss how the data collected will be used."),
        ]),
        ("Implementation and measurements", [
            ("Improving the experiment", "Comment on how the experiment could have been improved, possibly by using "
                                         "additional apparatus (for example, to reduce errors)."),
            ("Number of readings", "Comment on the number of readings taken."),
            ("Range of measurements", "Comment on the range of measurements taken."),
            ("Significant figures", "Comment on significant figures – students may be required to identify and/or round "
                                    "up any incorrect figures in a table of results."),
            ("Correcting units", "Identify and/or amend units that are incorrect."),
            ("Anomalous readings", "Identify and check a reading that is inconsistent with other readings – for example, "
                                   "a point that is not on the line of a graph."),
        ]),
        ("Analysis", [
            ("Tabulating data", "Explain how data should be tabulated, with appropriate units."),
            ("Calculations & sig figs", "Perform calculations, using the correct number of significant figures."),
            ("Plotting graphs", "Plot results on a graph using an appropriate scale and units – the graph could be "
                                "logarithmic in nature."),
            ("Units", "Use the correct units throughout."),
            ("Trends & patterns", "Comment on the trend/pattern obtained."),
            ("Gradients & constants", "Determine the relationship between two variables or determine a constant with the "
                                      "aid of the graph – for example, by determining the gradient using a large triangle."),
            ("Modifications to reduce errors", "Suggest realistic modifications to reduce errors."),
            ("Modifications to improve", "Suggest realistic modifications to improve the experiment."),
        ]),
    ],
}


def main():
    topics = parse()
    if "--dump" in sys.argv:
        for n, t in topics.items():
            print(f"== Topic {n}: {t['title']}")
            for p in t["points"]:
                print(f"{p['id']}\t{tidy(p['text'])}")
        return
    units = []
    for code, title, topic_ids in UNITS:
        groups = []
        if topic_ids:
            for n in topic_ids:
                t = topics[str(n)]
                groups.append({"id": str(n), "title": t["title"], "points": [
                    {"id": p["id"], "short": SHORT[p["id"]], "text": TEXT_FIXES.get(p["id"], tidy(p["text"]))} for p in t["points"]]})
        else:
            u, k = code[-1], 0
            for gi, (gtitle, items) in enumerate(SKILLS[code]):
                pts = []
                for short, text in items:
                    k += 1
                    pts.append({"id": f"U{u}.{k}", "short": short, "text": text, "skill": True})
                groups.append({"id": f"U{u}.{chr(65 + gi)}", "title": gtitle, "points": pts})
        units.append({"code": code, "title": title, "groups": groups})
    ids = [p["id"] for u in units for g in u["groups"] for p in g["points"]]
    assert len(ids) == len(set(ids)), "duplicate tag ids"
    missing = set(SHORT) - set(ids)
    assert not missing, f"short labels for unknown statements: {sorted(missing)}"
    out = {
        "$comment": "IAL Biology (2018 spec, Issue 2) topic list, built by pipeline/biology/build_topics.py. Content "
                    "statements are numbered by topic ('5.12' = Topic 5, statement 12); Topics 1–2 are Unit 1, 3–4 "
                    "Unit 2, 5–6 Unit 4, 7–8 Unit 5, and each topic is one group. Units 3 and 6 are practical papers: "
                    "their tags are the spec's practical abilities ('U3.4', \"skill\": true); their questions also "
                    "take content tags from Units 1–2 (WBI13) or 1, 2, 4 and 5 (WBI16). `short` is the chip label in "
                    "the UI; `text` is the spec statement.",
        "subject": "biology",
        "spec": "bio-spec-2018",
        "units": units,
    }
    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_text(json.dumps(out, indent=1, ensure_ascii=False) + "\n")
    print(f"{OUT.relative_to(ROOT)}: {len(units)} units, {len(ids)} tags")


if __name__ == "__main__":
    main()
