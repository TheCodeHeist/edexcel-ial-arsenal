"""Build registry/chemistry/topics.json from the IAL Chemistry specification (2018, Issue 1).

Usage:  pipeline/.venv/bin/python pipeline/chemistry/build_topics.py

Content statements are numbered by topic across the content units ('14.19' = Topic 14, statement 19), so the
statement number is the tag. Topics 1–5 are Unit 1, 6–10 Unit 2, 11–15 Unit 4 and 16–20 Unit 5; the spec's own
sub-topics ('3A: Ionic bonding') are the groups. Units 3 and 6 are practical papers: their tags are the spec's
practical abilities and question areas ('U3.7', 'skill': true), and their questions also take content tags
from Units 1–2 (WCH13) or 1–5 (WCH16).

The statement texts come from the spec's text layer (pipeline/cache/pdf/chem-spec.txt, via `pdftotext
-layout`), cut at sub-topic headings and the 'Further suggested practicals' boxes; TEXT_FIXES then puts back the
formulas the text layer mangles (sub- and superscripts), checked against the spec's page images. `short` is the
chip label in the UI.
"""

import json
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
SPEC_TXT = ROOT / "pipeline" / "cache" / "pdf" / "chem-spec.txt"
OUT = ROOT / "registry" / "chemistry" / "topics.json"

UNITS = [
    ("WCH11", "Structure, Bonding and Introduction to Organic Chemistry", range(1, 6)),
    ("WCH12", "Energetics, Group Chemistry, Halogenoalkanes and Alcohols", range(6, 11)),
    ("WCH13", "Practical Skills in Chemistry I", None),
    ("WCH14", "Rates, Equilibria and Further Organic Chemistry", range(11, 16)),
    ("WCH15", "Transition Metals and Organic Nitrogen Chemistry", range(16, 21)),
    ("WCH16", "Practical Skills in Chemistry II", None),
]

GROUP_TITLES = {"8C": "Inorganic chemistry of Group 7 (limited to chlorine, bromine and iodine)"}

SHORT = {
    # Topic 1: Formulae, Equations and Amount of Substance
    "1.1": "Atoms, ions & formulae terms", "1.2": "The mole & Avogadro constant", "1.3": "Balanced & ionic equations",
    "1.4": "Relative masses, molar mass, ppm", "1.5": "Solution concentration", "1.6": "Empirical & molecular formulae",
    "1.7": "Reacting masses", "1.8": "Gas volumes & pV = nRT", "1.9": "Percentage yield & atom economy",
    "1.10": "Formulae from experiment", "1.11": "CP1: Molar volume of a gas", "1.12": "Equations from test-tube reactions",
    # Topic 2: Atomic Structure and the Periodic Table
    "2.1": "Structure of the atom", "2.2": "Subatomic particles' mass & charge", "2.3": "Atomic & mass number",
    "2.4": "Counting subatomic particles", "2.5": "Isotopes", "2.6": "Mass spectrometry & relative atomic mass",
    "2.7": "Mass spectra of diatomic molecules", "2.8": "Ionisation energies", "2.9": "Orbitals & electron spin",
    "2.10": "Factors affecting ionisation energy", "2.11": "Evidence for shells & sub-shells", "2.12": "Shapes of s & p orbitals",
    "2.13": "Filling orbitals (pairing)", "2.14": "Electronic configurations (H–Kr)", "2.15": "Configuration & chemical properties",
    "2.16": "s, p & d blocks", "2.17": "Ionisation energy graphs & periodicity", "2.18": "Periodic trends: Periods 2 & 3",
    # Topic 3: Bonding and Structure
    "3.1": "Evidence for ions", "3.2": "Formation of ions", "3.3": "Dot-and-cross: ions", "3.4": "Giant ionic lattices",
    "3.5": "Ionic bonding", "3.6": "Ionic radius, charge & bond strength", "3.7": "Trends in ionic radii",
    "3.8": "Polarisation of ions", "3.9": "Polarising power & polarisability", "3.10": "Covalent bonding",
    "3.11": "Dot-and-cross: covalent", "3.12": "Giant carbon structures", "3.13": "Electronegativity",
    "3.14": "Ionic–covalent continuum", "3.15": "Polar bonds & polar molecules", "3.16": "Electron-pair repulsion theory",
    "3.17": "Bond length & bond angle", "3.18": "Shapes of named molecules", "3.19": "Predicting shapes & bond angles",
    "3.20": "Metallic structure", "3.21": "Metallic bonding", "3.22": "Properties of metals",
    # Topic 4: Introductory Organic Chemistry and Alkanes
    "4.1": "Hazard & risk", "4.2": "Hazards of organic compounds", "4.3": "Reducing risk",
    "4.4": "Homologous series & functional groups", "4.5": "IUPAC naming & formulae", "4.6": "Classifying reactions",
    "4.7": "Homolytic & heterolytic fission", "4.8": "Free radicals & electrophiles", "4.9": "Alkanes & cycloalkanes",
    "4.10": "Structural isomerism", "4.11": "Isomers of alkanes", "4.12": "Crude oil: cracking & reforming",
    "4.13": "Pollutants from combustion", "4.14": "Problems from pollutants", "4.15": "Alternative fuels",
    "4.16": "Carbon neutrality", "4.17": "Reactions of alkanes", "4.18": "Free-radical substitution",
    # Topic 5: Alkenes
    "5.1": "Alkenes & unsaturation", "5.2": "Geometric isomerism", "5.3": "E–Z naming", "5.4": "Reactions of alkenes",
    "5.5": "Test for C=C", "5.6": "Electrophilic addition mechanism", "5.7": "Addition polymerisation",
    "5.8": "Polymer disposal",
    # Topic 6: Energetics
    "6.1": "Enthalpy change & standard conditions", "6.2": "Exothermic & endothermic", "6.3": "Enthalpy level diagrams",
    "6.4": "Standard enthalpy change definitions", "6.5": "Enthalpy from experiment (mcΔT)", "6.6": "Hess's Law",
    "6.7": "CP2: Enthalpy change via Hess's Law", "6.8": "Errors in enthalpy experiments", "6.9": "Bond enthalpies",
    "6.10": "Calculating mean bond enthalpies", "6.11": "Bond enthalpy & reactivity",
    # Topic 7: Intermolecular Forces
    "7.1": "Intermolecular forces", "7.2": "Hydrogen bonding", "7.3": "Anomalous properties of water",
    "7.4": "Predicting hydrogen bonding", "7.5": "Intermolecular forces & physical properties", "7.6": "Choice of solvent",
    # Topic 8: Redox Chemistry and Groups 1, 2 and 7
    "8.1": "Oxidation number rules", "8.2": "Calculating oxidation numbers", "8.3": "Roman numerals in names",
    "8.4": "Formulae from oxidation numbers", "8.5": "Oxidation & reduction", "8.6": "Oxidising & reducing agents",
    "8.7": "Disproportionation", "8.8": "Classifying redox reactions", "8.9": "Metal & non-metal ions",
    "8.10": "Ionic half-equations", "8.11": "Ionisation energy down Groups 1 & 2", "8.12": "Reactivity down Groups 1 & 2",
    "8.13": "Group 1 & 2 elements' reactions", "8.14": "Group 1 & 2 oxides & hydroxides", "8.15": "Group 2 solubility trends",
    "8.16": "Thermal stability of nitrates & carbonates", "8.17": "Flame colours", "8.18": "Thermal decomposition & flame tests",
    "8.19": "Tests for ions", "8.20": "Titration calculations", "8.21": "CP3: Concentration of HCl",
    "8.22": "Uncertainty in volumetric analysis", "8.23": "CP4: Standard solution & NaOH concentration",
    "8.24": "Group 7 physical trends", "8.25": "Halogen displacement reactions", "8.26": "Halogen redox reactions",
    "8.27": "Halides with conc. H₂SO₄ & other reactions", "8.28": "Predicting fluorine & astatine",
    # Topic 9: Introduction to Kinetics and Equilibria
    "9.1": "Collision theory & rate", "9.2": "Activation energy", "9.3": "Calculating rate",
    "9.4": "Maxwell–Boltzmann & temperature", "9.5": "Catalysts", "9.6": "Reaction profiles",
    "9.7": "Catalysts & sustainability", "9.8": "Maxwell–Boltzmann & catalysts", "9.9": "Dynamic equilibrium",
    "9.10": "Le Chatelier: position of equilibrium", "9.11": "Yield vs rate compromise",
    # Topic 10: Organic Chemistry: Halogenoalkanes, Alcohols and Spectra
    "10.1": "Classifying organic reactions", "10.2": "Reaction mechanisms", "10.3": "Electrophiles & nucleophiles",
    "10.4": "Nucleophiles", "10.5": "Bond polarity & mechanism", "10.6": "Naming halogenoalkanes",
    "10.7": "Primary, secondary, tertiary halogenoalkanes", "10.8": "Reactions of halogenoalkanes",
    "10.9": "Nucleophilic substitution mechanism", "10.10": "Rates of hydrolysis", "10.11": "CP5: Hydrolysis of halogenoalkanes",
    "10.12": "Reactivity of halogenoalkanes", "10.13": "C–X bond enthalpy & reactivity",
    "10.14": "CP6: Chlorination of 2-methylpropan-2-ol", "10.15": "Naming alcohols", "10.16": "Primary, secondary, tertiary alcohols",
    "10.17": "Reactions of alcohols", "10.18": "Oxidation of alcohols", "10.19": "Preparing & purifying a liquid",
    "10.20": "CP7: Oxidation of propan-1-ol", "10.21": "Mass spectra of organic compounds", "10.22": "Infrared spectra",
    "10.23": "CP8: Inorganic & organic unknowns",
    # Topic 11: Kinetics
    "11.1": "Rate equations & orders", "11.2": "Half-life", "11.3": "Techniques for rate data",
    "11.4": "Initial-rate & continuous methods", "11.5": "Deducing orders", "11.6": "Iodination of propanone & hydrolysis",
    "11.7": "Rate-determining step", "11.8": "Mechanism from rate equation", "11.9": "Rate equations & SN1/SN2",
    "11.10": "Activation energy & Arrhenius", "11.11": "Heterogeneous catalysts", "11.12": "CP9: Iodine–propanone & clock reaction",
    "11.13": "CP10: Activation energy",
    # Topic 12: Entropy and Energetics
    "12.1": "Spontaneous endothermic reactions", "12.2": "Entropy & disorder", "12.3": "Entropy of substances",
    "12.4": "Direction of change & total entropy", "12.5": "Entropy changes in processes", "12.6": "ΔS total = ΔS system + ΔS surroundings",
    "12.7": "Calculating ΔS system", "12.8": "ΔS surroundings = −ΔH/T", "12.9": "Feasibility of reactions",
    "12.10": "Positive ΔS total", "12.11": "Thermodynamic vs kinetic stability", "12.12": "Atomisation, electron affinity, lattice energy",
    "12.13": "Born–Haber cycles", "12.14": "Experimental vs theoretical lattice energy", "12.15": "Polarisation & covalent character",
    "12.16": "Enthalpy of solution & hydration", "12.17": "Enthalpy of solution from cycles", "12.18": "Ion size & charge: hydration, lattice",
    "12.19": "Solubility from entropy & enthalpy",
    # Topic 13: Chemical Equilibria
    "13.1": "Kc expressions", "13.2": "Kp expressions", "13.3": "Calculating Kc & Kp", "13.4": "Factors affecting equilibrium",
    "13.5": "What doesn't change K", "13.6": "Temperature & K", "13.7": "Temperature, K & position",
    "13.8": "ΔS total, K & temperature", "13.9": "K & extent of reaction",
    # Topic 14: Acid-base Equilibria
    "14.1": "Brønsted–Lowry acids & bases", "14.2": "Conjugate acid–base pairs", "14.3": "Definition of pH",
    "14.4": "pH from [H⁺]", "14.5": "[H⁺] from pH", "14.6": "Strong vs weak acids", "14.7": "pH of a strong acid",
    "14.8": "Ka expression", "14.9": "pH of a weak acid", "14.10": "Ionic product of water, Kw",
    "14.11": "pH of a strong base", "14.12": "pKa & pKw", "14.13": "pH experiments", "14.14": "Ka from experimental data",
    "14.15": "Titration curves", "14.16": "Choosing an indicator", "14.17": "Buffer solutions", "14.18": "Buffer action",
    "14.19": "pH of a buffer", "14.20": "Preparing a buffer", "14.21": "Buffers on titration curves",
    "14.22": "Buffers in biology & food", "14.23": "CP11: Ka of a weak acid",
    # Topic 15: Organic Chemistry: Carbonyls, Carboxylic Acids and Chirality
    "15.1": "Optical isomerism", "15.2": "Chiral centres & enantiomers", "15.3": "Optical activity",
    "15.4": "Racemic mixtures", "15.5": "Optical activity & mechanisms", "15.6": "Naming aldehydes & ketones",
    "15.7": "Properties of aldehydes & ketones", "15.8": "Reactions of carbonyls", "15.9": "Naming carboxylic acids",
    "15.10": "Properties of carboxylic acids", "15.11": "Preparing carboxylic acids", "15.12": "Reactions of carboxylic acids",
    "15.13": "Naming acyl chlorides & esters", "15.14": "Reactions of acyl chlorides", "15.15": "Hydrolysis of esters",
    "15.16": "Polyesters", "15.17": "High-resolution mass spectra", "15.18": "¹³C NMR", "15.19": "Interpreting ¹³C NMR",
    "15.20": "Proton NMR", "15.21": "Chromatography principles", "15.22": "Rf values (paper & TLC)", "15.23": "HPLC & GC",
    # Topic 16: Redox Equilibria
    "16.1": "Redox in s-, p- & d-block", "16.2": "Standard electrode potential", "16.3": "Standard conditions for E°",
    "16.4": "Standard hydrogen electrode", "16.5": "Measuring electrode potentials", "16.6": "CP12: Electrochemical cells",
    "16.7": "Calculating E°cell", "16.8": "Cell diagrams", "16.9": "Conditions & electrode potential",
    "16.10": "Feasibility from E°", "16.11": "E°cell, ΔS total & ln K", "16.12": "Limits of E° predictions",
    "16.13": "Electrochemical series", "16.14": "Feasibility of disproportionation", "16.15": "Redox titration calculations",
    "16.16": "Measurement uncertainty", "16.17": "CP13: Redox titrations", "16.18": "Fuel cells", "16.19": "Hydrogen–oxygen fuel cell",
    # Topic 17: Transition Metals and their Chemistry
    "17.1": "Transition metals", "17.2": "d-block electronic configurations", "17.3": "Variable oxidation number",
    "17.4": "Ligands", "17.5": "Dative covalent bonds", "17.6": "Complex ions", "17.7": "Coloured ions",
    "17.8": "Colour & d-orbital splitting", "17.9": "Colourless ions", "17.10": "Coordination number",
    "17.11": "Causes of colour change", "17.12": "Monodentate ligands", "17.13": "Octahedral complexes",
    "17.14": "Tetrahedral complexes", "17.15": "Square planar & cis-platin", "17.16": "Bidentate & hexadentate ligands",
    "17.17": "Haemoglobin", "17.18": "Vanadium oxidation states' colours", "17.19": "Vanadium redox",
    "17.20": "Dichromate(VI) reduction & chromium", "17.21": "Dichromate–chromate equilibrium",
    "17.22": "Reactions of metal aqua ions", "17.23": "Amphoterism & ligand exchange equations",
    "17.24": "Ligand exchange & colour", "17.25": "Chelate effect & entropy", "17.26": "Transition metal catalysts",
    "17.27": "Heterogeneous catalysis", "17.28": "V₂O₅ in the contact process", "17.29": "Catalytic converters",
    "17.30": "Homogeneous catalysis", "17.31": "Fe²⁺ catalysing I⁻ + S₂O₈²⁻", "17.32": "Mn²⁺ autocatalysis",
    "17.33": "CP14: Preparing a complex",
    # Topic 18: Organic Chemistry – Arenes
    "18.1": "Evidence for benzene's structure", "18.2": "Delocalised model of benzene", "18.3": "Benzene's resistance to bromination",
    "18.4": "Reactions of benzene", "18.5": "Electrophilic substitution mechanism", "18.6": "Phenol & bromine water",
    # Topic 19: Organic Nitrogen Compounds
    "19.1": "Naming amines, amides & amino acids", "19.2": "Reactions of amines", "19.3": "Amines: solubility & basicity",
    "19.4": "Preparing aliphatic amines", "19.5": "Preparing aromatic amines", "19.6": "Diazonium ions & azo dyes",
    "19.7": "Preparing amides", "19.8": "Polyamides & poly(ethenol)", "19.9": "Repeat units of polymers",
    "19.10": "Properties of polyamides & poly(ethenol)", "19.11": "Amino acids & chromatography",
    "19.12": "CP15: Inorganic & organic unknowns",
    # Topic 20: Organic Synthesis
    "20.1": "Formulae from analysis data", "20.2": "Grignard reagents & chain length", "20.3": "Organic problem solving & synthesis",
    "20.4": "CP16: Preparing aspirin", "20.5": "Preparing & purifying organic compounds",
}

# Units 3 and 6: the same abilities and question areas, with each unit's own scope.
SKILL_GROUPS = [
    ("Independent thinking in a practical context", [
        ("Solving practical problems", "Solve problems set in a practical context."),
        ("Applying knowledge to practicals", "Apply scientific knowledge to practical contexts."),
    ]),
    ("Use and application of scientific methods and practices", [
        ("Controlling variables", "Identify and state how to control variables to improve experimental validity."),
        ("Presenting data", "Present data in appropriate ways."),
        ("Evaluating results & conclusions", "Evaluate results and draw conclusions."),
        ("Uncertainties & errors", "Appreciate measurement uncertainties and errors."),
        ("Commenting on a method", "Comment on the method for an experiment."),
    ]),
    ("Numeracy and the application of mathematical concepts in a practical context", [
        ("Plotting & interpreting graphs", "Plot and interpret graphs."),
        ("Processing & analysing data", "Process and analyse data using appropriate mathematical skills."),
        ("Significant figures", "Use appropriate numbers of significant figures based on the experimental data."),
        ("Accuracy & precision", "Consider the accuracy and precision of data."),
    ]),
    ("Use of apparatus and equipment", [
        ("Choosing apparatus", "Recognise a range of laboratory apparatus and select appropriate apparatus for a "
                               "particular scenario."),
        ("Using apparatus & techniques", "Understand how to use a range of apparatus and techniques appropriate to the "
                                         "knowledge and understanding included in this specification."),
        ("Range & resolution", "Consider the range and resolution of apparatus."),
        ("Health & safety", "Identify health and safety issues and discuss how these may be dealt with."),
    ]),
]
AREAS = {
    "WCH13": [
        ("Tests for ions & gases", "Recall and/or interpret observations relating to tests for ions and gases in Units 1 and 2."),
        ("Tests for functional groups", "Recall and/or interpret observations relating to tests for organic functional "
                                        "groups in Units 1 and 2."),
        ("Quantitative experiments", "Manipulate data and comment on experimental methods and techniques for a range of "
                                     "experiments involving measurements in Units 1 and 2, including molar mass "
                                     "calculations, titrations, thermochemical investigations and simple kinetics experiments."),
        ("Preparations", "Comment on experimental methods and techniques in the preparation of inorganic or organic "
                         "compounds in Units 1 and 2."),
    ],
    "WCH16": [
        ("Tests for ions & gases", "Recall and/or interpret observations relating to tests for ions and gases across the "
                                   "whole specification."),
        ("Tests for functional groups", "Recall and/or interpret observations relating to tests for organic functional "
                                        "groups across the whole specification."),
        ("Quantitative experiments", "Manipulate data and comment on experimental methods and techniques for a range of "
                                     "experiments involving measurements across the whole specification, including "
                                     "titrations, thermochemical investigations, equilibrium systems and kinetics experiments."),
        ("Preparations", "Comment on experimental methods and techniques in the preparation of inorganic or organic "
                         "compounds across the whole specification."),
    ],
}

# Statements whose formulas the text layer scrambles beyond what pretty() can mend, read off the spec's pages.
TEXT_FIXES = {
    "1.2": "Know that the mole (mol) is the unit for the amount of a substance and be able to perform calculations "
           "using the Avogadro constant L (6.02 × 10²³ mol⁻¹)",
    "3.18": "Know and be able to explain the shapes of, and bond angles in, BeCl₂, BCl₃, CH₄, NH₃, NH₄⁺, H₂O, CO₂, "
            "gaseous PCl₅, SF₆ and C₂H₄",
    "8.19": "Know reactions, including ionic equations where appropriate, for identifying: (i) carbonate ions, CO₃²⁻, "
            "and hydrogencarbonate ions, HCO₃⁻, using an aqueous acid to form carbon dioxide (and testing the gas with "
            "limewater) (ii) sulfate ions, SO₄²⁻, using acidified barium chloride solution (iii) ammonium ions, NH₄⁺, "
            "using sodium hydroxide solution and warming to form ammonia (and testing with litmus and HCl fumes)",
    "11.1": "Understand the terms: (i) rate of reaction (ii) rate equation, rate = k[A]ᵐ[B]ⁿ where m and n are 0, 1 "
            "or 2 (iii) order with respect to a substance in a rate equation (iv) overall order of a reaction (v) rate "
            "constant (vi) half-life (vii) rate-determining step (viii) activation energy (ix) heterogeneous and "
            "homogeneous catalyst",
    "12.8": "Be able to calculate the entropy change in the surroundings, and hence ΔS(total), using the expression "
            "ΔS(surroundings) = −ΔH/T",
    "13.8": "Understand the effect of a change in temperature on: (i) the value of ΔS(total) (ii) the magnitude of the "
            "equilibrium constant, since ΔS(total) = R ln K",
    "14.22": "Understand the importance of buffer solutions in biological environments: (i) buffers in cells and in "
             "blood (H₂CO₃/HCO₃⁻) (ii) in foods to prevent deterioration due to pH change (caused by bacterial or "
             "fungal activity)",
    "17.20": "Understand, in terms of the relevant E⦵ values, that the dichromate(VI) ion, Cr₂O₇²⁻: (i) can be reduced "
             "to Cr³⁺ and Cr²⁺ ions using zinc in acidic conditions (ii) can be produced by the oxidation of Cr³⁺ ions "
             "using hydrogen peroxide in alkaline conditions (followed by acidification)",
    "17.32": "Know the role of Mn²⁺ ions in autocatalysing the reaction between MnO₄⁻ and C₂O₄²⁻ ions",
    "17.21": "Know that the dichromate(VI) ion, Cr₂O₇²⁻, can be converted into chromate(VI) ions as a result of the "
             "equilibrium Cr₂O₇²⁻ + H₂O ⇌ 2CrO₄²⁻ + 2H⁺",
}

SUP = str.maketrans("0123456789+-−", "⁰¹²³⁴⁵⁶⁷⁸⁹⁺⁻⁻")
SUBS = str.maketrans("0123456789", "₀₁₂₃₄₅₆₇₈₉")
ELEMENT = r"(?:[A-Z][a-z]?|\))"


def pretty(text):
    """Sub- and superscripts the text layer flattened: Cl2 -> Cl₂, CO32- -> CO₃²⁻, Fe2+ -> Fe²⁺, dm-3 -> dm⁻³,
    13C -> ¹³C, Eo -> E⦵, ∆Ssystem -> ΔS(system). Only formula-shaped tokens are touched ('Period 2', 'SN1',
    's-block', 'chloro-' are left alone)."""
    text = text.replace("∆", "Δ")
    text = re.sub(r"\b(dm|cm|mol|kJ|J|g|K|s)-(\d)", lambda m: m[1] + ("-" + m[2]).translate(SUP), text)
    text = re.sub(r"\b(1|12|13)(C|H)\b", lambda m: m[1].translate(SUP) + m[2], text)
    text = re.sub(r"\bE(?:o|θ)(?=\b|cell)", "E⦵", text).replace("E⦵cell", "E⦵(cell)")
    text = re.sub(r"ΔS(system|surroundings|total)", r"ΔS(\1)", text)
    text = re.sub(r"Δ(r|f|c|neut|at|sol|hyd)H\b", lambda m: "Δ" + m[1] + "H", text)
    text = text.replace("10-pH", "10⁻ᵖᴴ")

    def formula(m):
        body, charge = m[1], m[2] or ""
        if charge:   # the last digit before the sign is the charge's size, unless a single-digit ion ('Fe2+')
            body, size = (body[:-1], body[-1]) if re.search(r"\d\d$", body) or re.search(r"[A-Za-z)\]]\d$", body) else (body, "")
            charge = (size + charge).translate(SUP)
        return re.sub(r"(?<=[A-Za-z)\]])(\d+)", lambda d: d[1].translate(SUBS), body) + charge

    # formula tokens: start with an element (or '['), hold a digit or a sign, e.g. NH3, Cr3+, [CuCl4]2-, Cl-, EDTA4-
    text = re.sub(r"(?<![\w-])(\[?(?:[A-Z][a-z]?\d*|\(|\)\d*|\]\d*)+)([+\-−](?=[\s,.;/()\[\]]|$))?",
                  lambda m: formula(m) if (re.search(r"\d", m[1]) or m[2]) and not re.fullmatch(r"SN\d|C\d\d", m[1])
                  else m[0], text)
    return text

SUB = re.compile(r"(?:^|\s)(\d{1,2}[A-H]):\s+([A-Z][^.]*?)\s*$")
SKIP = re.compile(r"Pearson Edexcel International|Specification – Issue|^\s*\d{1,3}\s*$|Students will be assessed|"
                  r"Application of ideas|Related topics in Units")
END = re.compile(r"Further suggested practical|IAS compulsory unit|IA2 compulsory unit|^\s*Unit \d|^\s*Topic \d")


def parse():
    """The content topics: [{'id', 'title', 'groups': [{'id', 'title', 'points': [{'id', 'text'}]}]}]."""
    lines = SPEC_TXT.read_text().split("\n")
    start = next(i for i, l in enumerate(lines) if re.match(r"^\s*Topic 1: ", l) and i > 650)
    stop = next(i for i, l in enumerate(lines) if i > start and re.match(r"^\s*Unit 6: Practical", l))
    topics, cur, grp, st, dead = [], None, None, None, False
    for i in range(start, stop):
        l = lines[i]
        if m := re.match(r"^\s*Topic (\d+): (.*)", l):
            title, nxt = m[2].strip(), lines[i + 1].strip()
            if title.endswith((",", "Alcohols", "Acids")) and nxt and not nxt.startswith(("Students", "Related")):
                title += " " + nxt
            cur = {"id": m[1], "title": title, "groups": []}
            topics.append(cur)
            grp = st = None
            dead = False
            continue
        if cur is None:
            continue
        if (m := SUB.search(l)) and m[1].rstrip("ABCDEFGH") == cur["id"]:
            dead = dead or st is not None
            grp = {"id": m[1], "title": GROUP_TITLES.get(m[1], m[2].strip()), "points": []}
            cur["groups"].append(grp)
            if l.strip().startswith(m[1]):
                continue
            l = l[:m.start()]
        if END.search(l):
            dead = True
            continue
        if (m := re.match(r"^\s{0,3}(\d{1,2}\.\d{1,2})\s+(\S.*)", l)) and m[1].split(".")[0] == cur["id"]:
            if grp is None:
                grp = {"id": cur["id"], "title": cur["title"], "points": []}
                cur["groups"].append(grp)
            st = {"id": m[1], "text": m[2].strip()}
            grp["points"].append(st)
            dead = False
            continue
        if st and not dead and l.strip() and not SKIP.search(l):
            st["text"] += " " + l.strip()
    return topics


def tidy(text):
    text = re.sub(r"\s+", " ", text).strip()
    # sub-items: ' i the …' / ': i [Cu…' -> ' (i) the …'  ('x' only when not '6.02 x 10')
    text = re.sub(r"(?<=[\s:])(i{1,3}|iv|vi{0,3}|ix|(?<!\d )x)\s+(?=[\w‘'(\[])", r"(\1) ", text)
    text = re.sub(r"(?<=[a-z][a-z])- (?!and\b|or\b|to\b)(?=[a-z])", "-", text)          # 'electron-in- boxes' (a line break in the spec)
    text = pretty(text)
    return text[0].upper() + text[1:]


def main():
    topics = {t["id"]: t for t in parse()}
    units = []
    for code, title, topic_ids in UNITS:
        groups = []
        if topic_ids:
            for n in topic_ids:
                t = topics[str(n)]
                for g in t["groups"]:
                    gtitle = g["title"] if g["id"] == t["id"] else f"{t['title']}: {g['title']}"
                    groups.append({"id": g["id"], "title": gtitle, "points": [
                        {"id": p["id"], "short": SHORT[p["id"]], "text": TEXT_FIXES.get(p["id"], tidy(p["text"]))}
                        for p in g["points"]]})
        else:
            u = code[-1]
            k = 0
            for gi, (gtitle, items) in enumerate(SKILL_GROUPS + [("Questions may require students to", AREAS[code])]):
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
        "$comment": "IAL Chemistry (2018 spec, Issue 1) topic list, built by pipeline/chemistry/build_topics.py. Content "
                    "statements are numbered by topic ('14.19' = Topic 14, statement 19); Topics 1–5 are Unit 1, 6–10 "
                    "Unit 2, 11–15 Unit 4, 16–20 Unit 5, and the groups are the spec's sub-topics. Units 3 and 6 are "
                    "practical papers: their tags are the spec's practical abilities and question areas ('U3.7', "
                    "\"skill\": true); their questions also take content tags from Units 1–2 (WCH13) or 1–5 (WCH16). "
                    "`short` is the chip label in the UI; `text` is the spec statement.",
        "subject": "chemistry",
        "spec": "chem-spec-2018",
        "units": units,
    }
    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_text(json.dumps(out, indent=1, ensure_ascii=False) + "\n")
    print(f"{OUT.relative_to(ROOT)}: {len(units)} units, {len(ids)} tags")


if __name__ == "__main__":
    main()
