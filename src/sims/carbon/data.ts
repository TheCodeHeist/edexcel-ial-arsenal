/* Carbon Alchemy: chemistry data. Compounds (with SMILES for drawing), pure reagents (no baked-in conditions),
   reactions with mandatory bench conditions, "no reaction" explanations, identification tests, route maps and
   preparation procedures for Edexcel IAL organic chemistry, plus pure logic (condition-aware lookup, reachability,
   challenge generation). No DOM, no UI state. */

import { chem, esc, plain } from '../../lib/chem';
import { shuffle, pick, unique } from '../../lib/util';
import { molFormula } from '../../lib/molecule';

export type ClassId = 'alkane' | 'alkene' | 'arene' | 'polymer' | 'halo' | 'haloarene' | 'grignard' | 'alc1' | 'alc2' | 'alc3' | 'diol' | 'phenol'
  | 'ald' | 'ket' | 'nitrile' | 'hnitrile' | 'acid' | 'salt' | 'acylcl' | 'anhydride' | 'ester' | 'amine' | 'amide' | 'nitroarene' | 'diazonium' | 'azo' | 'aminoacid';
export type Fam = 'redox' | 'subst' | 'addn' | 'elim' | 'cond' | 'acid';
export type Level = 'AS' | 'A2';
export type ReagentGroup = 'hal' | 'ox' | 'ab' | 'nu' | 'sp';
/** st: structural formula (chem() notation) */
export interface Compound { id: string; n: string; smi: string; st: string; cls: ClassId; note?: string }
export interface Reagent { id: string; f: string; n: string; g: ReagentGroup }
/** a + b → p (+ by-products). b is a reagent id or a second compound id. need: mandatory bench conditions checked on
    every reaction. gen: made by a functional-group rule (kept out of the codex and challenges). */
export interface Reaction { id: number; a: string; b: string; p: string[]; by: string[]; fam: Fam; mech: string; cond: string; eq: string[]; unit: Level; note: string; need: Need; gen?: boolean }
/* Bench conditions: a temperature, one catalyst, UV light and dryness. */
export type Temp = 'ice' | 'rt' | 'warm' | 'reflux' | 'distil';
export type Cat = 'h2so4' | 'h3po4' | 'ni' | 'pt' | 'fe' | 'alcl3';
export interface Bench { temp: Temp; cat: Cat | null; uv: boolean; dry: boolean }
export interface Need { cat?: Cat[]; temp?: Temp[]; uv?: boolean; dry?: boolean; why: string }
export interface Test { id: string; n: string; f: string; proc: string; pos: string; obs: string; from: string }
export interface TestVis { to?: string; ppt?: string; mirror?: boolean; bubbles?: boolean; fumes?: boolean; paper?: [string, string]; waft?: boolean }
export interface TestResult { pos: boolean; obs: string; vis: TestVis }
/** node: [column, row, label, structure, compound id?] */
export interface Flow { id: string; title: string; blurb: string; nodes: Record<string, [number, number, string | null, string | null, string?]>; edges: [string, string, string, string, Fam][] }
export interface Technique { id: string; n: string; app: string | null; what: string; why: string; tips: string[] }
export interface Prep { id: string; n: string; kind: string; cid: string; steps: [string, string][] }

// Compounds: id, name, SMILES (for drawing), structural formula, class
export const CP: Record<string, Compound> = {};
const M = (id: string, n: string, smi: string, st: string, cls: ClassId, o: { note?: string } = {}) => { CP[id] = { id, n, smi, st, cls, ...o }; };

// hydrocarbons (C1–C8, branched, cyclic, aromatic, polymers)
M('C1', 'methane', 'C', 'CH4', 'alkane');
M('C2', 'ethane', 'CC', 'CH3CH3', 'alkane');
M('C3', 'propane', 'CCC', 'CH3CH2CH3', 'alkane');
M('C4', 'butane', 'CCCC', 'CH3CH2CH2CH3', 'alkane');
M('C5', 'pentane', 'CCCCC', 'CH3(CH2)3CH3', 'alkane');
M('C6', 'hexane', 'CCCCCC', 'CH3(CH2)4CH3', 'alkane');
M('C7', 'heptane', 'CCCCCCC', 'CH3(CH2)5CH3', 'alkane');
M('C8', 'octane', 'CCCCCCCC', 'CH3(CH2)6CH3', 'alkane');
M('chx', 'cyclohexane', 'C1CCCCC1', 'C6H12', 'alkane');
M('ethene', 'ethene', 'C=C', 'CH2=CH2', 'alkene');
M('propene', 'propene', 'C=CC', 'CH2=CHCH3', 'alkene');
M('but1', 'but-1-ene', 'C=CCC', 'CH2=CHCH2CH3', 'alkene');
M('but2', 'but-2-ene', 'CC=CC', 'CH3CH=CHCH3', 'alkene');
M('mprop', '2-methylpropene', 'C=C(C)C', 'CH2=C(CH3)2', 'alkene');
M('pent1', 'pent-1-ene', 'C=CCCC', 'CH2=CHCH2CH2CH3', 'alkene');
M('pent2', 'pent-2-ene', 'CC=CCC', 'CH3CH=CHCH2CH3', 'alkene');
M('hex1', 'hex-1-ene', 'C=CCCCC', 'CH2=CH(CH2)3CH3', 'alkene');
M('hex2', 'hex-2-ene', 'CC=CCCC', 'CH3CH=CH(CH2)2CH3', 'alkene');
M('hept1', 'hept-1-ene', 'C=CCCCCC', 'CH2=CH(CH2)4CH3', 'alkene');
M('hept2', 'hept-2-ene', 'CC=CCCCC', 'CH3CH=CH(CH2)3CH3', 'alkene');
M('oct1', 'oct-1-ene', 'C=CCCCCCC', 'CH2=CH(CH2)5CH3', 'alkene');
M('oct2', 'oct-2-ene', 'CC=CCCCCC', 'CH3CH=CH(CH2)4CH3', 'alkene');
M('chxe', 'cyclohexene', 'C1=CCCCC1', 'C6H10', 'alkene');
M('cl_ethene', 'chloroethene', 'C=CCl', 'CH2=CHCl', 'alkene');
M('styrene', 'phenylethene', 'C=Cc1ccccc1', 'C6H5CH=CH2', 'alkene');
M('benzene', 'benzene', 'c1ccccc1', 'C6H6', 'arene');
M('tol', 'methylbenzene', 'Cc1ccccc1', 'C6H5CH3', 'arene');
M('etbz', 'ethylbenzene', 'CCc1ccccc1', 'C6H5CH2CH3', 'arene');
M('pe', 'poly(ethene)', '*CC*', '–[CH2–CH2]n–', 'polymer');
M('pp', 'poly(propene)', '*CC(C)*', '–[CH2–CH(CH3)]n–', 'polymer');
M('pvc', 'poly(chloroethene)', '*CC(Cl)*', '–[CH2–CHCl]n–', 'polymer');
M('psty', 'poly(phenylethene)', '*CC(c1ccccc1)*', '–[CH2–CH(C6H5)]n–', 'polymer');

// halogen compounds & Grignards (C1–C8 + aromatic)
M('clme', 'chloromethane', 'CCl', 'CH3Cl', 'halo');
M('brme', 'bromomethane', 'CBr', 'CH3Br', 'halo');
M('ime', 'iodomethane', 'CI', 'CH3I', 'halo');
M('clet', 'chloroethane', 'CCCl', 'CH3CH2Cl', 'halo');
M('bret', 'bromoethane', 'CCBr', 'CH3CH2Br', 'halo');
M('iet', 'iodoethane', 'CCI', 'CH3CH2I', 'halo');
M('cl1p', '1-chloropropane', 'CCCCl', 'CH3CH2CH2Cl', 'halo');
M('cl2p', '2-chloropropane', 'CC(Cl)C', 'CH3CHClCH3', 'halo');
M('br1p', '1-bromopropane', 'CCCBr', 'CH3CH2CH2Br', 'halo');
M('br2p', '2-bromopropane', 'CC(Br)C', 'CH3CHBrCH3', 'halo');
M('i1p', '1-iodopropane', 'CCCI', 'CH3CH2CH2I', 'halo');
M('i2p', '2-iodopropane', 'CC(I)C', 'CH3CHICH3', 'halo');
M('cl1b', '1-chlorobutane', 'CCCCCl', 'CH3(CH2)3Cl', 'halo');
M('cl2b', '2-chlorobutane', 'CCC(Cl)C', 'CH3CH2CHClCH3', 'halo');
M('br1b', '1-bromobutane', 'CCCCBr', 'CH3(CH2)3Br', 'halo');
M('br2b', '2-bromobutane', 'CCC(Br)C', 'CH3CH2CHBrCH3', 'halo');
M('i1b', '1-iodobutane', 'CCCCI', 'CH3(CH2)3I', 'halo');
M('cl1pe', '1-chloropentane', 'CCCCCCl', 'CH3(CH2)4Cl', 'halo');
M('cl2pe', '2-chloropentane', 'CCCC(Cl)C', 'CH3(CH2)2CHClCH3', 'halo');
M('br1pe', '1-bromopentane', 'CCCCCBr', 'CH3(CH2)4Br', 'halo');
M('br2pe', '2-bromopentane', 'CCCC(Br)C', 'CH3(CH2)2CHBrCH3', 'halo');
M('i1pe', '1-iodopentane', 'CCCCCI', 'CH3(CH2)4I', 'halo');
M('cl1hx', '1-chlorohexane', 'CCCCCCCl', 'CH3(CH2)5Cl', 'halo');
M('cl2hx', '2-chlorohexane', 'CCCCC(Cl)C', 'CH3(CH2)3CHClCH3', 'halo');
M('br1hx', '1-bromohexane', 'CCCCCCBr', 'CH3(CH2)5Br', 'halo');
M('br2hx', '2-bromohexane', 'CCCCC(Br)C', 'CH3(CH2)3CHBrCH3', 'halo');
M('i1hx', '1-iodohexane', 'CCCCCCI', 'CH3(CH2)5I', 'halo');
M('cl1hp', '1-chloroheptane', 'CCCCCCCCl', 'CH3(CH2)6Cl', 'halo');
M('cl2hp', '2-chloroheptane', 'CCCCCC(Cl)C', 'CH3(CH2)4CHClCH3', 'halo');
M('br1hp', '1-bromoheptane', 'CCCCCCCBr', 'CH3(CH2)6Br', 'halo');
M('br2hp', '2-bromoheptane', 'CCCCCC(Br)C', 'CH3(CH2)4CHBrCH3', 'halo');
M('i1hp', '1-iodoheptane', 'CCCCCCCI', 'CH3(CH2)6I', 'halo');
M('cl1oc', '1-chlorooctane', 'CCCCCCCCCl', 'CH3(CH2)7Cl', 'halo');
M('cl2oc', '2-chlorooctane', 'CCCCCCC(Cl)C', 'CH3(CH2)5CHClCH3', 'halo');
M('br1oc', '1-bromooctane', 'CCCCCCCCBr', 'CH3(CH2)7Br', 'halo');
M('br2oc', '2-bromooctane', 'CCCCCCC(Br)C', 'CH3(CH2)5CHBrCH3', 'halo');
M('i1oc', '1-iodooctane', 'CCCCCCCCI', 'CH3(CH2)7I', 'halo');
M('brtb', '2-bromo-2-methylpropane', 'CC(C)(Br)C', '(CH3)3CBr', 'halo');
M('cltb', '2-chloro-2-methylpropane', 'CC(C)(Cl)C', '(CH3)3CCl', 'halo');
M('dce', '1,2-dichloroethane', 'ClCCCl', 'CH2ClCH2Cl', 'halo');
M('dcp', '1,2-dichloropropane', 'CC(Cl)CCl', 'CH3CHClCH2Cl', 'halo');
M('dbe', '1,2-dibromoethane', 'BrCCBr', 'CH2BrCH2Br', 'halo');
M('dbp', '1,2-dibromopropane', 'CC(Br)CBr', 'CH3CHBrCH2Br', 'halo');
M('dbb', '1,2-dibromobutane', 'CCC(Br)CBr', 'CH3CH2CHBrCH2Br', 'halo');
M('dbpe', '1,2-dibromopentane', 'CCCC(Br)CBr', 'CH3(CH2)2CHBrCH2Br', 'halo');
M('dbhx', '1,2-dibromohexane', 'CCCCC(Br)CBr', 'CH3(CH2)3CHBrCH2Br', 'halo');
M('dbhp', '1,2-dibromoheptane', 'CCCCCC(Br)CBr', 'CH3(CH2)4CHBrCH2Br', 'halo');
M('dboc', '1,2-dibromooctane', 'CCCCCCC(Br)CBr', 'CH3(CH2)5CHBrCH2Br', 'halo');
M('bzbr', '(bromomethyl)benzene', 'BrCc1ccccc1', 'C6H5CH2Br', 'halo');
M('bzcl_m', '(chloromethyl)benzene', 'ClCc1ccccc1', 'C6H5CH2Cl', 'halo');
M('clbz', 'chlorobenzene', 'Clc1ccccc1', 'C6H5Cl', 'haloarene');
M('brbz', 'bromobenzene', 'Brc1ccccc1', 'C6H5Br', 'haloarene');
M('brtol', '4-bromomethylbenzene', 'Cc1ccc(Br)cc1', 'CH3C6H4Br', 'haloarene');
M('mgme', 'methylmagnesium bromide', 'C[Mg]Br', 'CH3MgBr', 'grignard');
M('mget', 'ethylmagnesium bromide', 'CC[Mg]Br', 'CH3CH2MgBr', 'grignard');
M('mgpr', 'propylmagnesium bromide', 'CCC[Mg]Br', 'CH3CH2CH2MgBr', 'grignard');
M('mgbu', 'butylmagnesium bromide', 'CCCC[Mg]Br', 'CH3(CH2)3MgBr', 'grignard');
M('mgpe', 'pentylmagnesium bromide', 'CCCCC[Mg]Br', 'CH3(CH2)4MgBr', 'grignard');
M('mghx', 'hexylmagnesium bromide', 'CCCCCC[Mg]Br', 'CH3(CH2)5MgBr', 'grignard');
M('mghp', 'heptylmagnesium bromide', 'CCCCCCC[Mg]Br', 'CH3(CH2)6MgBr', 'grignard');
M('mgoc', 'octylmagnesium bromide', 'CCCCCCCC[Mg]Br', 'CH3(CH2)7MgBr', 'grignard');
M('mgph', 'phenylmagnesium bromide', 'Br[Mg]c1ccccc1', 'C6H5MgBr', 'grignard');

// alcohols, diols & phenols (C1–C8 + aromatic)
M('meoh', 'methanol', 'CO', 'CH3OH', 'alc1');
M('etoh', 'ethanol', 'CCO', 'CH3CH2OH', 'alc1');
M('p1ol', 'propan-1-ol', 'CCCO', 'CH3CH2CH2OH', 'alc1');
M('b1ol', 'butan-1-ol', 'CCCCO', 'CH3(CH2)3OH', 'alc1');
M('pe1ol', 'pentan-1-ol', 'CCCCCO', 'CH3(CH2)4OH', 'alc1');
M('hx1ol', 'hexan-1-ol', 'CCCCCCO', 'CH3(CH2)5OH', 'alc1');
M('hp1ol', 'heptan-1-ol', 'CCCCCCCO', 'CH3(CH2)6OH', 'alc1');
M('oc1ol', 'octan-1-ol', 'CCCCCCCCO', 'CH3(CH2)7OH', 'alc1');
M('phmeoh', 'phenylmethanol', 'OCc1ccccc1', 'C6H5CH2OH', 'alc1');
M('p2ol', 'propan-2-ol', 'CC(O)C', 'CH3CH(OH)CH3', 'alc2');
M('b2ol', 'butan-2-ol', 'CCC(O)C', 'CH3CH2CH(OH)CH3', 'alc2');
M('pe2ol', 'pentan-2-ol', 'CCCC(O)C', 'CH3(CH2)2CH(OH)CH3', 'alc2');
M('pe3ol', 'pentan-3-ol', 'CCC(O)CC', 'CH3CH2CH(OH)CH2CH3', 'alc2');
M('hx2ol', 'hexan-2-ol', 'CCCCC(O)C', 'CH3(CH2)3CH(OH)CH3', 'alc2');
M('hp2ol', 'heptan-2-ol', 'CCCCCC(O)C', 'CH3(CH2)4CH(OH)CH3', 'alc2');
M('oc2ol', 'octan-2-ol', 'CCCCCCC(O)C', 'CH3(CH2)5CH(OH)CH3', 'alc2');
M('phetoh', '1-phenylethanol', 'CC(O)c1ccccc1', 'C6H5CH(OH)CH3', 'alc2');
M('tbuoh', '2-methylpropan-2-ol', 'CC(C)(O)C', '(CH3)3COH', 'alc3');
M('mb2ol', '2-methylbutan-2-ol', 'CCC(C)(C)O', 'CH3CH2C(CH3)2OH', 'alc3');
M('diol', 'ethane-1,2-diol', 'OCCO', 'HOCH2CH2OH', 'diol');
M('pdiol', 'propane-1,2-diol', 'CC(O)CO', 'CH3CH(OH)CH2OH', 'diol');
M('bdiol', 'butane-1,2-diol', 'CCC(O)CO', 'CH3CH2CH(OH)CH2OH', 'diol');
M('pediol', 'pentane-1,2-diol', 'CCCC(O)CO', 'CH3(CH2)2CH(OH)CH2OH', 'diol');
M('hxdiol', 'hexane-1,2-diol', 'CCCCC(O)CO', 'CH3(CH2)3CH(OH)CH2OH', 'diol');
M('hpdiol', 'heptane-1,2-diol', 'CCCCCC(O)CO', 'CH3(CH2)4CH(OH)CH2OH', 'diol');
M('ocdiol', 'octane-1,2-diol', 'CCCCCCC(O)CO', 'CH3(CH2)5CH(OH)CH2OH', 'diol');
M('phoh', 'phenol', 'Oc1ccccc1', 'C6H5OH', 'phenol');
M('tbp', '2,4,6-tribromophenol', 'Oc1c(Br)cc(Br)cc1Br', 'C6H2Br3OH', 'phenol');
M('nphoh', '4-nitrophenol', 'Oc1ccc(cc1){NO2|O2N}', 'HOC6H4NO2', 'phenol');

// carbonyls (C1–C8 + aromatic)
M('hcho', 'methanal', 'C=O', 'HCHO', 'ald');
M('mecho', 'ethanal', 'CC=O', 'CH3CHO', 'ald');
M('etcho', 'propanal', 'CCC=O', 'CH3CH2CHO', 'ald');
M('prcho', 'butanal', 'CCCC=O', 'CH3CH2CH2CHO', 'ald');
M('bucho', 'pentanal', 'CCCCC=O', 'CH3(CH2)3CHO', 'ald');
M('hxcho', 'hexanal', 'CCCCCC=O', 'CH3(CH2)4CHO', 'ald');
M('hpcho', 'heptanal', 'CCCCCCC=O', 'CH3(CH2)5CHO', 'ald');
M('occho', 'octanal', 'CCCCCCCC=O', 'CH3(CH2)6CHO', 'ald');
M('bzald', 'benzaldehyde', 'O=Cc1ccccc1', 'C6H5CHO', 'ald');
M('acetone', 'propanone', 'CC(=O)C', 'CH3COCH3', 'ket');
M('butanone', 'butanone', 'CCC(=O)C', 'CH3CH2COCH3', 'ket');
M('pent2one', 'pentan-2-one', 'CCCC(=O)C', 'CH3CH2CH2COCH3', 'ket');
M('pent3one', 'pentan-3-one', 'CCC(=O)CC', 'CH3CH2COCH2CH3', 'ket');
M('hex2one', 'hexan-2-one', 'CCCCC(=O)C', 'CH3(CH2)3COCH3', 'ket');
M('hept2one', 'heptan-2-one', 'CCCCCC(=O)C', 'CH3(CH2)4COCH3', 'ket');
M('oct2one', 'octan-2-one', 'CCCCCCC(=O)C', 'CH3(CH2)5COCH3', 'ket');
M('acph', 'phenylethanone', 'CC(=O)c1ccccc1', 'C6H5COCH3', 'ket');
M('propph', '1-phenylpropan-1-one', 'CCC(=O)c1ccccc1', 'C6H5COCH2CH3', 'ket');

// nitriles & hydroxynitriles (C2–C8)
M('mecn', 'ethanenitrile', 'CC#N', 'CH3CN', 'nitrile');
M('etcn', 'propanenitrile', 'CCC#N', 'CH3CH2CN', 'nitrile');
M('prcn', 'butanenitrile', 'CCCC#N', 'CH3CH2CH2CN', 'nitrile');
M('bucn', 'pentanenitrile', 'CCCCC#N', 'CH3(CH2)3CN', 'nitrile');
M('hxcn', 'hexanenitrile', 'CCCCCC#N', 'CH3(CH2)4CN', 'nitrile');
M('hpcn', 'heptanenitrile', 'CCCCCCC#N', 'CH3(CH2)5CN', 'nitrile');
M('occn', 'octanenitrile', 'CCCCCCCC#N', 'CH3(CH2)6CN', 'nitrile');
M('hn1', '2-hydroxypropanenitrile', 'CC(O)C#N', 'CH3CH(OH)CN', 'hnitrile');
M('hn3', '2-hydroxybutanenitrile', 'CCC(O)C#N', 'CH3CH2CH(OH)CN', 'hnitrile');
M('hn4', '2-hydroxypentanenitrile', 'CCCC(O)C#N', 'CH3CH2CH2CH(OH)CN', 'hnitrile');
M('hn6', '2-hydroxyhexanenitrile', 'CCCCC(O)C#N', 'CH3(CH2)3CH(OH)CN', 'hnitrile');
M('hn7', '2-hydroxyheptanenitrile', 'CCCCCC(O)C#N', 'CH3(CH2)4CH(OH)CN', 'hnitrile');
M('hn8', '2-hydroxyoctanenitrile', 'CCCCCCC(O)C#N', 'CH3(CH2)5CH(OH)CN', 'hnitrile');
M('hn2', '2-hydroxy-2-methylpropanenitrile', 'CC(C)(O)C#N', '(CH3)2C(OH)CN', 'hnitrile');
M('hn5', '2-hydroxy-2-methylbutanenitrile', 'CCC(C)(O)C#N', 'CH3CH2C(CH3)(OH)CN', 'hnitrile');

// acids & derivatives (C1–C8 + aromatic + anhydride)
M('methoh', 'methanoic acid', 'C(=O)O', 'HCOOH', 'acid');
M('acoh', 'ethanoic acid', 'CC(=O)O', 'CH3COOH', 'acid');
M('pacoh', 'propanoic acid', 'CCC(=O)O', 'CH3CH2COOH', 'acid');
M('buoh', 'butanoic acid', 'CCCC(=O)O', 'CH3CH2CH2COOH', 'acid');
M('peoh', 'pentanoic acid', 'CCCCC(=O)O', 'CH3(CH2)3COOH', 'acid');
M('hxoh', 'hexanoic acid', 'CCCCCC(=O)O', 'CH3(CH2)4COOH', 'acid');
M('hpoh', 'heptanoic acid', 'CCCCCCC(=O)O', 'CH3(CH2)5COOH', 'acid');
M('ocoh', 'octanoic acid', 'CCCCCCCC(=O)O', 'CH3(CH2)6COOH', 'acid');
M('bzoh', 'benzoic acid', 'OC(=O)c1ccccc1', 'C6H5COOH', 'acid');
M('lact', '2-hydroxypropanoic acid', 'CC(O)C(=O)O', 'CH3CH(OH)COOH', 'acid');
M('hba', '2-hydroxybutanoic acid', 'CCC(O)C(=O)O', 'CH3CH2CH(OH)COOH', 'acid');
M('hpa', '2-hydroxypentanoic acid', 'CCCC(O)C(=O)O', 'CH3CH2CH2CH(OH)COOH', 'acid');
M('hha', '2-hydroxyhexanoic acid', 'CCCCC(O)C(=O)O', 'CH3(CH2)3CH(OH)COOH', 'acid');
M('hhpa', '2-hydroxyheptanoic acid', 'CCCCCC(O)C(=O)O', 'CH3(CH2)4CH(OH)COOH', 'acid');
M('hoa', '2-hydroxyoctanoic acid', 'CCCCCCC(O)C(=O)O', 'CH3(CH2)5CH(OH)COOH', 'acid');
M('hmpa', '2-hydroxy-2-methylpropanoic acid', 'CC(C)(O)C(=O)O', '(CH3)2C(OH)COOH', 'acid');
M('hmba', '2-hydroxy-2-methylbutanoic acid', 'CCC(C)(O)C(=O)O', 'CH3CH2C(CH3)(OH)COOH', 'acid');
M('naoac', 'sodium ethanoate', 'CC(=O)[O-].[Na+]', 'CH3COO^-Na^+', 'salt');
M('naprop', 'sodium propanoate', 'CCC(=O)[O-].[Na+]', 'CH3CH2COO^-Na^+', 'salt');
M('nabut', 'sodium butanoate', 'CCCC(=O)[O-].[Na+]', 'CH3CH2CH2COO^-Na^+', 'salt');
M('naphenox', 'sodium phenoxide', '[O-]c1ccccc1.[Na+]', 'C6H5O^-Na^+', 'salt');
M('accl', 'ethanoyl chloride', 'CC(=O)Cl', 'CH3COCl', 'acylcl');
M('prcl', 'propanoyl chloride', 'CCC(=O)Cl', 'CH3CH2COCl', 'acylcl');
M('bucl', 'butanoyl chloride', 'CCCC(=O)Cl', 'CH3CH2CH2COCl', 'acylcl');
M('pecl', 'pentanoyl chloride', 'CCCCC(=O)Cl', 'CH3(CH2)3COCl', 'acylcl');
M('hxcl', 'hexanoyl chloride', 'CCCCCC(=O)Cl', 'CH3(CH2)4COCl', 'acylcl');
M('hpcl', 'heptanoyl chloride', 'CCCCCCC(=O)Cl', 'CH3(CH2)5COCl', 'acylcl');
M('occl', 'octanoyl chloride', 'CCCCCCCC(=O)Cl', 'CH3(CH2)6COCl', 'acylcl');
M('bzcl', 'benzoyl chloride', 'ClC(=O)c1ccccc1', 'C6H5COCl', 'acylcl');
M('acanh', 'ethanoic anhydride', 'CC(=O)OC(=O)C', '(CH3CO)2O', 'anhydride');
M('meoac', 'methyl ethanoate', 'CC(=O)OC', 'CH3COOCH3', 'ester');
M('etoac', 'ethyl ethanoate', 'CC(=O)OCC', 'CH3COOCH2CH3', 'ester');
M('etprop', 'ethyl propanoate', 'CCC(=O)OCC', 'CH3CH2COOCH2CH3', 'ester');
M('buoac', 'butyl ethanoate', 'CC(=O)OCCCC', 'CH3COO(CH2)3CH3', 'ester');
M('etbut', 'ethyl butanoate', 'CCCC(=O)OCC', 'CH3CH2CH2COOCH2CH3', 'ester');

// nitrogen compounds (C1–C8 + secondary amine + amino acids)
M('menh2', 'methylamine', 'CN', 'CH3NH2', 'amine');
M('etnh2', 'ethylamine', 'CCN', 'CH3CH2NH2', 'amine');
M('prnh2', 'propylamine', 'CCCN', 'CH3CH2CH2NH2', 'amine');
M('bunh2', 'butylamine', 'CCCCN', 'CH3(CH2)3NH2', 'amine');
M('penh2', 'pentylamine', 'CCCCCN', 'CH3(CH2)4NH2', 'amine');
M('hxnh2', 'hexylamine', 'CCCCCCN', 'CH3(CH2)5NH2', 'amine');
M('hpnh2', 'heptylamine', 'CCCCCCCN', 'CH3(CH2)6NH2', 'amine');
M('ocnh2', 'octylamine', 'CCCCCCCCN', 'CH3(CH2)7NH2', 'amine');
M('dietnh', 'diethylamine', 'CCNCC', '(CH3CH2)2NH', 'amine');
M('phnh2', 'phenylamine', 'Nc1ccccc1', 'C6H5NH2', 'amine');
M('etnh3cl', 'ethylammonium chloride', 'CC[NH3+].[Cl-]', 'CH3CH2NH3^+Cl^-', 'salt');
M('phnh3cl', 'phenylammonium chloride', '[NH3+]c1ccccc1.[Cl-]', 'C6H5NH3^+Cl^-', 'salt');
M('acnh2', 'ethanamide', 'CC(=O)N', 'CH3CONH2', 'amide');
M('pram', 'propanamide', 'CCC(=O)N', 'CH3CH2CONH2', 'amide');
M('buam', 'butanamide', 'CCCC(=O)N', 'CH3CH2CH2CONH2', 'amide');
M('peam', 'pentanamide', 'CCCCC(=O)N', 'CH3(CH2)3CONH2', 'amide');
M('hxam', 'hexanamide', 'CCCCCC(=O)N', 'CH3(CH2)4CONH2', 'amide');
M('hpam', 'heptanamide', 'CCCCCCC(=O)N', 'CH3(CH2)5CONH2', 'amide');
M('ocam', 'octanamide', 'CCCCCCCC(=O)N', 'CH3(CH2)6CONH2', 'amide');
M('nmeam', 'N-methylethanamide', 'CC(=O)NC', 'CH3CONHCH3', 'amide');
M('netam', 'N-ethylethanamide', 'CC(=O)NCC', 'CH3CONHCH2CH3', 'amide');
M('ndietam', 'N,N-diethylethanamide', 'CC(=O)N(CC)CC', 'CH3CON(CH2CH3)2', 'amide');
M('nphenam', 'N-phenylethanamide', 'CC(=O)Nc1ccccc1', 'CH3CONHC6H5', 'amide');
M('nitrobz', 'nitrobenzene', '{NO2|O2N}c1ccccc1', 'C6H5NO2', 'nitroarene');
M('nitrotol', '4-nitromethylbenzene', 'Cc1ccc(cc1){NO2|O2N}', 'CH3C6H4NO2', 'nitroarene');
M('diaz', 'benzenediazonium chloride', 'N#[N+]c1ccccc1.[Cl-]', 'C6H5N2^+Cl^-', 'diazonium');
M('azo', '4-hydroxyazobenzene', 'Oc1ccc(cc1)N=Nc1ccccc1', 'C6H5N=NC6H4OH', 'azo', { note: 'An azo dye (yellow–orange).' });
M('gly', 'glycine (2-aminoethanoic acid)', 'NCC(=O)O', 'H2NCH2COOH', 'aminoacid');
M('glyH', 'glycine cation (in acid)', '[NH3+]CC(=O)O.[Cl-]', '^+H3NCH2COOH Cl^-', 'salt');
M('glyNa', 'sodium glycinate (in alkali)', 'NCC(=O)[O-].[Na+]', 'H2NCH2COO^-Na^+', 'salt');
M('ala', 'alanine (2-aminopropanoic acid)', 'CC(N)C(=O)O', 'CH3CH(NH2)COOH', 'aminoacid');
M('alaH', 'alanine cation (in acid)', 'CC([NH3+])C(=O)O.[Cl-]', 'CH3CH(NH3^+)COOH Cl^-', 'salt');
M('alaNa', 'sodium alaninate (in alkali)', 'CC(N)C(=O)[O-].[Na+]', 'CH3CH(NH2)COO^-Na^+', 'salt');

export const CLASSN: Record<ClassId, string> = {
  alkane: 'Alkane', alkene: 'Alkene', arene: 'Arene', polymer: 'Polymer', halo: 'Halogenoalkane', haloarene: 'Halogenoarene', grignard: 'Grignard reagent',
  alc1: 'Primary alcohol', alc2: 'Secondary alcohol', alc3: 'Tertiary alcohol', diol: 'Diol', phenol: 'Phenol', ald: 'Aldehyde', ket: 'Ketone',
  nitrile: 'Nitrile', hnitrile: 'Hydroxynitrile', acid: 'Carboxylic acid', salt: 'Salt', acylcl: 'Acyl chloride', anhydride: 'Acid anhydride', ester: 'Ester',
  amine: 'Amine', amide: 'Amide', nitroarene: 'Nitroarene', diazonium: 'Diazonium salt', azo: 'Azo compound', aminoacid: 'Amino acid',
};
export const GROUPS: [string, string, ClassId[] | null][] = [
  ['all', 'All', null],
  ['hc', 'Hydrocarbons', ['alkane', 'alkene', 'arene', 'polymer']],
  ['hal', 'Halogen & Mg', ['halo', 'haloarene', 'grignard']],
  ['oh', 'Alcohols & phenols', ['alc1', 'alc2', 'alc3', 'diol', 'phenol']],
  ['co', 'Carbonyls', ['ald', 'ket']],
  ['acid', 'Acids & derivatives', ['acid', 'acylcl', 'anhydride', 'ester', 'salt']],
  ['n', 'Nitrogen', ['amine', 'amide', 'nitrile', 'hnitrile', 'nitroarene', 'diazonium', 'azo', 'aminoacid']],
];
export const STARTERS = ['C1', 'C2', 'C3', 'C4', 'C5', 'C6', 'C7', 'C8', 'ethene', 'propene', 'but1', 'pent1', 'hex1', 'hept1', 'oct1', 'cl_ethene', 'styrene', 'chxe', 'benzene', 'phoh', 'acanh', 'dietnh', 'gly', 'ala'];

/* Pure reagents — NO conditions baked into reagent cards; bench conditions are always mandatory. */
export const RG: Record<string, Reagent> = {};
export const RGLIST: string[] = [];
const G_ = (id: string, f: string, n: string, g: ReagentGroup) => { RG[id] = { id, f, n, g }; RGLIST.push(id); };
G_('cl2', 'Cl2', 'chlorine', 'hal');
G_('br2', 'Br2', 'bromine', 'hal');
G_('hbr', 'HBr', 'hydrogen bromide', 'hal');
G_('hi', 'HI', 'hydrogen iodide', 'hal');
G_('kbr', 'KBr', 'potassium bromide', 'hal');
G_('ki', 'KI', 'potassium iodide', 'hal');
G_('pcl5', 'PCl5', 'phosphorus(V) chloride', 'hal');
G_('socl2', 'SOCl2', 'thionyl chloride', 'hal');
G_('cr', 'Cr2O7^2- / H^+', 'acidified dichromate(VI)', 'ox');
G_('kmno4', 'KMnO4 / H^+', 'acidified manganate(VII)', 'ox');
G_('tollens', '[Ag(NH3)2]^+', 'Tollens’ reagent', 'ox');
G_('nabh4', 'NaBH4', 'sodium tetrahydridoborate(III)', 'ox');
G_('lialh4', 'LiAlH4', 'lithium aluminium hydride', 'ox');
G_('h2', 'H2', 'hydrogen gas', 'ox');
G_('snhcl', 'Sn / HCl', 'tin and conc. HCl', 'ox');
G_('naoh', 'NaOH(aq)', 'aqueous sodium hydroxide', 'ab');
G_('kohalc', 'KOH(eth)', 'ethanolic potassium hydroxide', 'ab');
G_('hcl', 'HCl', 'hydrochloric acid / HCl(g)', 'ab');
G_('na2co3', 'NaHCO3', 'sodium hydrogencarbonate', 'ab');
G_('h2so4', 'conc. H2SO4', 'concentrated sulfuric acid', 'ab');
G_('water', 'H2O', 'water / steam', 'nu');
G_('kcn', 'KCN(eth)', 'ethanolic potassium cyanide', 'nu');
G_('hcn', 'HCN / KCN', 'hydrogen cyanide', 'nu');
G_('nh3', 'NH3', 'ammonia', 'nu');
G_('hno3', 'HNO3', 'concentrated nitric acid', 'sp');
G_('hno2', 'NaNO2 / HCl', 'nitrous acid', 'sp');
G_('mg', 'Mg', 'magnesium', 'sp');
G_('co2', 'CO2', 'carbon dioxide (dry ice)', 'sp');
G_('poly', 'Initiator', 'addition polymerisation', 'sp');
export const RG_GROUPS: [ReagentGroup, string][] = [
  ['hal', 'Halogenation'], ['ox', 'Oxidation & reduction'], ['ab', 'Acids, bases & dehydration'],
  ['nu', 'Nucleophiles'], ['sp', 'Arenes, Grignard & polymers'],
];

/* Reaction families (colour + label) */
export const FAM: Record<Fam, [string, string]> = {
  redox: ['Redox', 'var(--redox)'],
  subst: ['Substitution', 'var(--ligand)'],
  addn: ['Addition', 'var(--accent)'],
  elim: ['Elimination', 'var(--amph)'],
  cond: ['Condensation / hydrolysis', 'var(--cond)'],
  acid: ['Acid–base', 'var(--acidbase)'],
};

/* ---------- Mandatory bench condition presets ---------- */
const HOT: Temp[] = ['reflux', 'warm', 'distil'];
const NEED_RT: Need = { temp: ['rt', 'ice'], why: 'This reaction runs readily at room temperature (no heating needed).' };
const NEED_RT_WARM: Need = { temp: ['rt', 'warm'], why: 'This reaction runs at room temperature or gentle warming.' };
const NEED_WARM: Need = { temp: ['warm', 'reflux'], why: 'This reaction needs gentle heating (warm or reflux).' };
const NEED_REFLUX: Need = { temp: ['reflux'], why: 'Heat under reflux so volatile reactants stay in the flask until the reaction completes.' };
const NEED_REFLUX_OR_WARM: Need = { temp: ['reflux', 'warm'], why: 'Heat under reflux (or warm thoroughly) to drive this reaction.' };
const NEED_DISTIL: Need = { temp: ['distil'], why: 'Distil off the aldehyde as it forms so it is not oxidised further to the carboxylic acid.' };
const NEED_ICE: Need = { temp: ['ice'], why: 'Keep below 10 °C in an ice bath: warmer diazonium ions decompose and give off N₂.' };
const NEED_UV: Need = { uv: true, why: 'Free-radical substitution needs UV light to homolytically split the X–X bond.' };
const NEED_DRY_RT: Need = { dry: true, temp: ['rt', 'warm'], why: 'Must be kept dry (anhydrous): moisture hydrolyses this reagent immediately.' };
const NEED_DRY_REFLUX: Need = { dry: true, temp: ['reflux', 'warm'], why: 'Must be kept completely dry (in dry ether) and heated under reflux.' };
const NEED_DRY: Need = { dry: true, why: 'Grignard and LiAlH₄ reactions are destroyed by water, so the bench must be set to Dry.' };
const NEED_CAT_HAL: Need = { cat: ['fe', 'alcl3'], temp: ['rt', 'warm'], why: 'Arenes need a halogen carrier catalyst (FeBr₃ / Fe or AlCl₃) to generate the electrophile.' };
const NEED_FC: Need = { cat: ['alcl3', 'fe'], dry: true, temp: ['warm', 'reflux'], why: 'Friedel–Crafts reactions need an anhydrous halogen carrier catalyst (AlCl₃) and heat.' };
const NEED_HYD: Need = { cat: ['ni', 'pt'], temp: ['warm', 'reflux', 'rt'], why: 'Hydrogenation needs a nickel (150 °C) or platinum catalyst.' };
const NEED_HYD_ARENE: Need = { cat: ['ni', 'pt'], temp: ['reflux'], why: 'Hydrogenating benzene’s delocalised ring needs a Ni/Pt catalyst and high temperature (~200 °C, reflux).' };
const NEED_STEAM: Need = { cat: ['h3po4', 'h2so4'], temp: HOT, why: 'Hydrating an alkene requires hot steam with an H₃PO₄ (or H₂SO₄) catalyst.' };
const NEED_KBR: Need = { cat: ['h2so4'], temp: HOT, why: 'KBr needs conc. H₂SO₄ catalyst and heat to generate HBr in situ.' };
const NEED_KI: Need = { cat: ['h3po4'], temp: HOT, why: 'KI needs H₃PO₄ catalyst and heat (H₂SO₄ would oxidise I⁻ to I₂!).' };
const NEED_NITR: Need = { cat: ['h2so4'], temp: ['warm'], why: 'Nitrating an arene requires conc. H₂SO₄ catalyst and warming (~55 °C) to form the NO₂⁺ electrophile.' };
const NEED_DEHYD: Need = { temp: HOT, why: 'Dehydrating an alcohol with conc. H₂SO₄ requires heating (~170 °C / reflux or distil).' };
const NEED_EST: Need = { cat: ['h2so4', 'h3po4'], temp: ['reflux', 'distil', 'warm'], why: 'Esterification needs an acid catalyst (conc. H₂SO₄) and heat under reflux.' };
const NEED_POLY: Need = { temp: ['warm', 'reflux'], why: 'Addition polymerisation needs heat/pressure with the initiator.' };

/* Reactions */
export const RX: Reaction[] = [];
export const UNIT: Record<Level, string> = { AS: 'AS · Units 1–3', A2: 'A2 · Units 4–6' };
function rx(a: string, b: string, p: string | string[], fam: Fam, mech: string, cond: string, eq: string | string[], unit: Level, need: Need, note?: string) {
  RX.push({ id: RX.length, a, b, p: ([] as string[]).concat(p), by: [], fam, mech, cond, eq: ([] as string[]).concat(eq), unit, need, note: note || '' });
}

// 1. Free-radical substitution (Alkanes C1–C8 + methylbenzene side-chain) — requires UV!
const FRS = 'Free-radical substitution', FRN = 'Initiation, propagation and termination steps. Further substitution gives a mixture of products.';
rx('C1', 'cl2', 'clme', 'subst', FRS, 'UV light', 'CH4 + Cl2 -> CH3Cl + HCl', 'AS', NEED_UV, FRN);
rx('C1', 'br2', 'brme', 'subst', FRS, 'UV light', 'CH4 + Br2 -> CH3Br + HBr', 'AS', NEED_UV, FRN);
rx('C2', 'cl2', 'clet', 'subst', FRS, 'UV light', 'CH3CH3 + Cl2 -> CH3CH2Cl + HCl', 'AS', NEED_UV, FRN);
rx('C2', 'br2', 'bret', 'subst', FRS, 'UV light', 'CH3CH3 + Br2 -> CH3CH2Br + HBr', 'AS', NEED_UV, FRN);
rx('C3', 'cl2', ['cl1p', 'cl2p'], 'subst', FRS, 'UV light', ['CH3CH2CH3 + Cl2 -> CH3CH2CH2Cl + HCl', 'CH3CH2CH3 + Cl2 -> CH3CHClCH3 + HCl'], 'AS', NEED_UV, 'Two monochloro isomers form.');
rx('C3', 'br2', ['br1p', 'br2p'], 'subst', FRS, 'UV light', ['CH3CH2CH3 + Br2 -> CH3CH2CH2Br + HBr', 'CH3CH2CH3 + Br2 -> CH3CHBrCH3 + HBr'], 'AS', NEED_UV, 'Two isomers form: H on end or middle carbon can be substituted.');
rx('C4', 'cl2', ['cl1b', 'cl2b'], 'subst', FRS, 'UV light', ['CH3(CH2)2CH3 + Cl2 -> CH3(CH2)3Cl + HCl', 'CH3(CH2)2CH3 + Cl2 -> CH3CH2CHClCH3 + HCl'], 'AS', NEED_UV, 'Forms both 1-chlorobutane and 2-chlorobutane.');
rx('C4', 'br2', ['br1b', 'br2b'], 'subst', FRS, 'UV light', ['CH3(CH2)2CH3 + Br2 -> CH3(CH2)3Br + HBr', 'CH3(CH2)2CH3 + Br2 -> CH3CH2CHBrCH3 + HBr'], 'AS', NEED_UV, 'Forms both 1-bromobutane and 2-bromobutane.');
rx('C5', 'cl2', ['cl1pe', 'cl2pe'], 'subst', FRS, 'UV light', ['CH3(CH2)3CH3 + Cl2 -> CH3(CH2)4Cl + HCl', 'CH3(CH2)3CH3 + Cl2 -> CH3(CH2)2CHClCH3 + HCl'], 'AS', NEED_UV, 'Substitution occurs along the 5-carbon chain.');
rx('C5', 'br2', ['br1pe', 'br2pe'], 'subst', FRS, 'UV light', ['CH3(CH2)3CH3 + Br2 -> CH3(CH2)4Br + HBr', 'CH3(CH2)3CH3 + Br2 -> CH3(CH2)2CHBrCH3 + HBr'], 'AS', NEED_UV, 'Substitution occurs along the 5-carbon chain.');
rx('C6', 'cl2', ['cl1hx', 'cl2hx'], 'subst', FRS, 'UV light', ['CH3(CH2)4CH3 + Cl2 -> CH3(CH2)5Cl + HCl', 'CH3(CH2)4CH3 + Cl2 -> CH3(CH2)3CHClCH3 + HCl'], 'AS', NEED_UV, 'Substitution occurs along the 6-carbon chain.');
rx('C6', 'br2', ['br1hx', 'br2hx'], 'subst', FRS, 'UV light', ['CH3(CH2)4CH3 + Br2 -> CH3(CH2)5Br + HBr', 'CH3(CH2)4CH3 + Br2 -> CH3(CH2)3CHBrCH3 + HBr'], 'AS', NEED_UV, 'Substitution occurs along the 6-carbon chain.');
rx('C7', 'cl2', ['cl1hp', 'cl2hp'], 'subst', FRS, 'UV light', ['CH3(CH2)5CH3 + Cl2 -> CH3(CH2)6Cl + HCl', 'CH3(CH2)5CH3 + Cl2 -> CH3(CH2)4CHClCH3 + HCl'], 'AS', NEED_UV, 'Substitution occurs along the 7-carbon chain.');
rx('C7', 'br2', ['br1hp', 'br2hp'], 'subst', FRS, 'UV light', ['CH3(CH2)5CH3 + Br2 -> CH3(CH2)6Br + HBr', 'CH3(CH2)5CH3 + Br2 -> CH3(CH2)4CHBrCH3 + HBr'], 'AS', NEED_UV, 'Substitution occurs along the 7-carbon chain.');
rx('C8', 'cl2', ['cl1oc', 'cl2oc'], 'subst', FRS, 'UV light', ['CH3(CH2)6CH3 + Cl2 -> CH3(CH2)7Cl + HCl', 'CH3(CH2)6CH3 + Cl2 -> CH3(CH2)5CHClCH3 + HCl'], 'AS', NEED_UV, 'Substitution occurs along the 8-carbon chain.');
rx('C8', 'br2', ['br1oc', 'br2oc'], 'subst', FRS, 'UV light', ['CH3(CH2)6CH3 + Br2 -> CH3(CH2)7Br + HBr', 'CH3(CH2)6CH3 + Br2 -> CH3(CH2)5CHBrCH3 + HBr'], 'AS', NEED_UV, 'Substitution occurs along the 8-carbon chain.');
rx('tol', 'br2', 'bzbr', 'subst', FRS + ' (side-chain)', 'UV light (no halogen carrier)', 'C6H5CH3 + Br2 -> C6H5CH2Br + HBr', 'A2', NEED_UV, 'In UV light, bromine substitutes the methyl side chain rather than the benzene ring!');
rx('tol', 'cl2', 'bzcl_m', 'subst', FRS + ' (side-chain)', 'UV light (no halogen carrier)', 'C6H5CH3 + Cl2 -> C6H5CH2Cl + HCl', 'A2', NEED_UV, 'In UV light, chlorine substitutes the methyl side chain rather than the benzene ring!');

// 2. Alkenes (C2–C8 + styrene + chloroethene + cyclohexene)
const HYD = 'Addition (hydrogenation)';
[['ethene', 'C2'], ['propene', 'C3'], ['but1', 'C4'], ['but2', 'C4'], ['pent1', 'C5'], ['pent2', 'C5'],
 ['hex1', 'C6'], ['hex2', 'C6'], ['hept1', 'C7'], ['hept2', 'C7'], ['oct1', 'C8'], ['oct2', 'C8'], ['styrene', 'etbz']].forEach(([a, b]) =>
  rx(a, 'h2', b, 'addn', HYD, 'Ni or Pt catalyst, ~150 °C', `${CP[a].st} + H2 -> ${CP[b].st}`, 'AS', NEED_HYD));
rx('chxe', 'h2', 'chx', 'addn', HYD, 'Ni catalyst, 150 °C', 'C6H10 + H2 -> C6H12', 'AS', NEED_HYD, 'ΔH ≈ −120 kJ mol⁻¹ — the reference value used to show benzene is extra stable.');
rx('benzene', 'h2', 'chx', 'addn', HYD, 'Ni catalyst, ~200 °C, high pressure', 'C6H6 + 3H2 -> C6H12', 'A2', NEED_HYD_ARENE, 'ΔH is ~150 kJ mol⁻¹ less exothermic than 3 × cyclohexene: evidence for the delocalised ring.');

const EA = 'Electrophilic addition';
rx('ethene', 'br2', 'dbe', 'addn', EA, 'room temperature', 'CH2=CH2 + Br2 -> CH2BrCH2Br', 'AS', NEED_RT, 'Test for C=C: orange bromine water is decolourised.');
rx('propene', 'br2', 'dbp', 'addn', EA, 'room temperature', 'CH2=CHCH3 + Br2 -> CH2BrCHBrCH3', 'AS', NEED_RT, 'Test for C=C: orange bromine water is decolourised.');
rx('but1', 'br2', 'dbb', 'addn', EA, 'room temperature', 'CH2=CHCH2CH3 + Br2 -> CH2BrCHBrCH2CH3', 'AS', NEED_RT, 'Orange bromine water is decolourised.');
[['pent1', 'dbpe'], ['hex1', 'dbhx'], ['hept1', 'dbhp'], ['oct1', 'dboc']].forEach(([a, b]) =>
  rx(a, 'br2', b, 'addn', EA, 'room temperature', `${CP[a].st} + Br2 -> ${CP[b].st}`, 'AS', NEED_RT, 'Orange bromine water is decolourised.'));
rx('ethene', 'cl2', 'dce', 'addn', EA, 'room temperature', 'CH2=CH2 + Cl2 -> CH2ClCH2Cl', 'AS', NEED_RT);
rx('propene', 'cl2', 'dcp', 'addn', EA, 'room temperature', 'CH2=CHCH3 + Cl2 -> CH2ClCHClCH3', 'AS', NEED_RT);
rx('ethene', 'hbr', 'bret', 'addn', EA, 'room temperature', 'CH2=CH2 + HBr -> CH3CH2Br', 'AS', NEED_RT);
rx('propene', 'hbr', 'br2p', 'addn', EA, 'room temperature', 'CH2=CHCH3 + HBr -> CH3CHBrCH3', 'AS', NEED_RT, 'Major product via the more stable secondary carbocation (Markovnikov).');
rx('but1', 'hbr', 'br2b', 'addn', EA, 'room temperature', 'CH2=CHCH2CH3 + HBr -> CH3CH2CHBrCH3', 'AS', NEED_RT, 'Major product: 2-bromobutane via secondary carbocation.');
rx('but2', 'hbr', 'br2b', 'addn', EA, 'room temperature', 'CH3CH=CHCH3 + HBr -> CH3CH2CHBrCH3', 'AS', NEED_RT, 'Symmetrical alkene gives a single product.');
[['pent1', 'br2pe'], ['hex1', 'br2hx'], ['hept1', 'br2hp'], ['oct1', 'br2oc']].forEach(([a, b]) =>
  rx(a, 'hbr', b, 'addn', EA, 'room temperature', `${CP[a].st} + HBr -> ${CP[b].st}`, 'AS', NEED_RT, 'Major product via the secondary carbocation (Markovnikov).'));
rx('mprop', 'hbr', 'brtb', 'addn', EA, 'room temperature', 'CH2=C(CH3)2 + HBr -> (CH3)3CBr', 'AS', NEED_RT, 'Goes via the very stable tertiary carbocation.');
rx('ethene', 'hcl', 'clet', 'addn', EA, 'room temperature', 'CH2=CH2 + HCl -> CH3CH2Cl', 'AS', NEED_RT);
rx('propene', 'hcl', 'cl2p', 'addn', EA, 'room temperature', 'CH2=CHCH3 + HCl -> CH3CHClCH3', 'AS', NEED_RT, 'Major product via secondary carbocation.');
rx('but1', 'hcl', 'cl2b', 'addn', EA, 'room temperature', 'CH2=CHCH2CH3 + HCl -> CH3CH2CHClCH3', 'AS', NEED_RT);
[['pent1', 'cl2pe'], ['hex1', 'cl2hx'], ['hept1', 'cl2hp'], ['oct1', 'cl2oc']].forEach(([a, b]) =>
  rx(a, 'hcl', b, 'addn', EA, 'room temperature', `${CP[a].st} + HCl -> ${CP[b].st}`, 'AS', NEED_RT, 'Major product via the secondary carbocation (Markovnikov).'));
rx('mprop', 'hcl', 'cltb', 'addn', EA, 'room temperature', 'CH2=C(CH3)2 + HCl -> (CH3)3CCl', 'AS', NEED_RT);
rx('ethene', 'hi', 'iet', 'addn', EA, 'room temperature', 'CH2=CH2 + HI -> CH3CH2I', 'AS', NEED_RT);
rx('propene', 'hi', 'i2p', 'addn', EA, 'room temperature', 'CH2=CHCH3 + HI -> CH3CHICH3', 'AS', NEED_RT, 'Major product via secondary carbocation.');

// Alkene hydration (water + H3PO4/H2SO4 + heat!)
[['ethene', 'etoh'], ['propene', 'p2ol'], ['but1', 'b2ol'], ['but2', 'b2ol'], ['pent1', 'pe2ol'], ['hex1', 'hx2ol'], ['hept1', 'hp2ol'], ['oct1', 'oc2ol'], ['mprop', 'tbuoh']].forEach(([a, b]) =>
  rx(a, 'water', b, 'addn', 'Electrophilic addition (hydration)', 'H3PO4 catalyst, steam, ~300 °C, 60 atm', `${CP[a].st} + H2O -> ${CP[b].st}`, 'AS', NEED_STEAM,
    a === 'ethene' ? '' : 'Major product via the more stable carbocation.'));

// Alkene oxidation to diols (cold KMnO4 / H+)
[['ethene', 'diol'], ['propene', 'pdiol'], ['but1', 'bdiol'], ['pent1', 'pediol'], ['hex1', 'hxdiol'], ['hept1', 'hpdiol'], ['oct1', 'ocdiol']].forEach(([a, b]) =>
  rx(a, 'kmno4', b, 'redox', 'Oxidation', 'acidified KMnO4, room temperature', `${CP[a].st} + [O] + H2O -> ${CP[b].st}`, 'AS', NEED_RT, 'Purple manganate(VII) is decolourised.'));

// Addition polymerisation
[['ethene', 'pe'], ['propene', 'pp'], ['cl_ethene', 'pvc'], ['styrene', 'psty']].forEach(([a, b]) =>
  rx(a, 'poly', b, 'addn', 'Addition polymerisation', 'warm/high pressure with initiator', `n ${CP[a].st} -> ${CP[b].st}`, 'AS', NEED_POLY, 'Saturated, unreactive carbon backbone.'));

// 3. Halogenoalkanes (C1–C8 + benzyl)
const NS = 'Nucleophilic substitution';
[['clme', 'meoh'], ['brme', 'meoh'], ['ime', 'meoh'], ['clet', 'etoh'], ['bret', 'etoh'], ['iet', 'etoh'],
 ['cl1p', 'p1ol'], ['br1p', 'p1ol'], ['i1p', 'p1ol'], ['cl2p', 'p2ol'], ['br2p', 'p2ol'], ['i2p', 'p2ol'],
 ['cl1b', 'b1ol'], ['br1b', 'b1ol'], ['i1b', 'b1ol'], ['cl2b', 'b2ol'], ['br2b', 'b2ol'],
 ['cl1pe', 'pe1ol'], ['br1pe', 'pe1ol'], ['i1pe', 'pe1ol'], ['cl2pe', 'pe2ol'], ['br2pe', 'pe2ol'],
 ['cl1hx', 'hx1ol'], ['br1hx', 'hx1ol'], ['i1hx', 'hx1ol'], ['cl2hx', 'hx2ol'], ['br2hx', 'hx2ol'],
 ['cl1hp', 'hp1ol'], ['br1hp', 'hp1ol'], ['i1hp', 'hp1ol'], ['cl2hp', 'hp2ol'], ['br2hp', 'hp2ol'],
 ['cl1oc', 'oc1ol'], ['br1oc', 'oc1ol'], ['i1oc', 'oc1ol'], ['cl2oc', 'oc2ol'], ['br2oc', 'oc2ol'],
 ['brtb', 'tbuoh'], ['cltb', 'tbuoh'], ['bzbr', 'phmeoh'], ['bzcl_m', 'phmeoh']].forEach(([h, o]) => {
  const X = CP[h].st.match(/Cl|Br|I/)![0];
  const tert = /^\(CH3\)3/.test(CP[h].st);
  rx(h, 'naoh', o, 'subst', NS, 'NaOH(aq), heat under reflux', `${CP[h].st} + OH^- -> ${CP[o].st} + ${X}^-`, 'AS', NEED_REFLUX_OR_WARM,
    tert ? 'Tertiary: SN1, via a carbocation.' : (X === 'I' ? 'Fastest hydrolysis: the C–I bond is the weakest.' : 'Rate: C–I > C–Br > C–Cl, as C–X bond enthalpy falls.'));
});
rx('dbe', 'naoh', 'diol', 'subst', NS, 'NaOH(aq), heat under reflux', 'CH2BrCH2Br + 2OH^- -> HOCH2CH2OH + 2Br^-', 'AS', NEED_REFLUX_OR_WARM);

// Elimination (KOH(eth) + heat)
[['clet', 'ethene'], ['bret', 'ethene'], ['iet', 'ethene'], ['cl1p', 'propene'], ['br1p', 'propene'], ['i1p', 'propene'],
 ['cl2p', 'propene'], ['br2p', 'propene'], ['i2p', 'propene'], ['cl1b', 'but1'], ['br1b', 'but1'], ['i1b', 'but1'],
 ['cl2b', 'but2'], ['br2b', 'but2'], ['cl1pe', 'pent1'], ['br1pe', 'pent1'], ['i1pe', 'pent1'], ['cl2pe', 'pent2'], ['br2pe', 'pent2'],
 ['cl1hx', 'hex1'], ['br1hx', 'hex1'], ['i1hx', 'hex1'], ['cl2hx', 'hex2'], ['br2hx', 'hex2'],
 ['cl1hp', 'hept1'], ['br1hp', 'hept1'], ['i1hp', 'hept1'], ['cl2hp', 'hept2'], ['br2hp', 'hept2'],
 ['cl1oc', 'oct1'], ['br1oc', 'oct1'], ['i1oc', 'oct1'], ['cl2oc', 'oct2'], ['br2oc', 'oct2'],
 ['brtb', 'mprop'], ['cltb', 'mprop']].forEach(([h, a]) => {
  const X = CP[h].st.match(/Cl|Br|I/)![0];
  rx(h, 'kohalc', a, 'elim', 'Elimination', 'KOH in ethanol, heat under reflux', `${CP[h].st} + KOH -> ${CP[a].st} + K${X} + H2O`, 'AS', NEED_REFLUX_OR_WARM,
    'In ethanol, OH⁻ acts as a base (removes H⁺) rather than a nucleophile.');
});

// Nitrile formation (KCN(eth) + heat) — chain extension C1→C2→C3→C4→C5→C6→C7→C8!
[['clme', 'mecn'], ['brme', 'mecn'], ['ime', 'mecn'], ['clet', 'etcn'], ['bret', 'etcn'], ['iet', 'etcn'],
 ['cl1p', 'prcn'], ['br1p', 'prcn'], ['i1p', 'prcn'], ['cl1b', 'bucn'], ['br1b', 'bucn'], ['i1b', 'bucn'],
 ['cl1pe', 'hxcn'], ['br1pe', 'hxcn'], ['i1pe', 'hxcn'], ['cl1hx', 'hpcn'], ['br1hx', 'hpcn'], ['i1hx', 'hpcn'],
 ['cl1hp', 'occn'], ['br1hp', 'occn'], ['i1hp', 'occn']].forEach(([h, n]) => {
  const X = CP[h].st.match(/Cl|Br|I/)![0];
  rx(h, 'kcn', n, 'subst', NS, 'KCN in ethanol, heat under reflux', `${CP[h].st} + CN^- -> ${CP[n].st} + ${X}^-`, 'A2', NEED_REFLUX_OR_WARM, 'Extends the carbon chain by one carbon.');
});

// Amine formation (excess NH3 + warm/reflux)
[['clme', 'menh2'], ['brme', 'menh2'], ['ime', 'menh2'], ['clet', 'etnh2'], ['bret', 'etnh2'], ['iet', 'etnh2'],
 ['cl1p', 'prnh2'], ['br1p', 'prnh2'], ['i1p', 'prnh2'], ['cl1b', 'bunh2'], ['br1b', 'bunh2'], ['i1b', 'bunh2'],
 ['cl1pe', 'penh2'], ['br1pe', 'penh2'], ['i1pe', 'penh2'], ['cl1hx', 'hxnh2'], ['br1hx', 'hxnh2'], ['i1hx', 'hxnh2'],
 ['cl1hp', 'hpnh2'], ['br1hp', 'hpnh2'], ['i1hp', 'hpnh2'], ['cl1oc', 'ocnh2'], ['br1oc', 'ocnh2'], ['i1oc', 'ocnh2']].forEach(([h, n]) => {
  const X = CP[h].st.match(/Cl|Br|I/)![0];
  rx(h, 'nh3', n, 'subst', NS, 'excess NH3 in ethanol, warm in sealed tube', `${CP[h].st} + 2NH3 -> ${CP[n].st} + NH4${X}`, 'AS', NEED_WARM, 'Excess NH₃ cuts down further substitution to secondary and tertiary amines.');
});

// Grignard formation (Mg, dry ether, reflux)
[['brme', 'mgme'], ['bret', 'mget'], ['br1p', 'mgpr'], ['br1b', 'mgbu'], ['br1pe', 'mgpe'], ['br1hx', 'mghx'], ['br1hp', 'mghp'], ['br1oc', 'mgoc'], ['brbz', 'mgph']].forEach(([h, g]) =>
  rx(h, 'mg', g, 'redox', 'Grignard formation', 'dry ether, heat under reflux', `${CP[h].st} + Mg -> ${CP[g].st}`, 'A2', NEED_DRY_REFLUX, 'Everything must be completely dry: water destroys Grignard reagents.'));

// 4. Alcohols & Carbonyls: Oxidation (ALL via plain `cr` + mandatory distil/reflux/warm!)
const OXD = 'acidified K2Cr2O7, heat and distil off the aldehyde as it forms';
const OXR = 'excess acidified K2Cr2O7, heat under reflux';
const OX2 = 'acidified K2Cr2O7, warm / reflux';
[['meoh', 'hcho'], ['etoh', 'mecho'], ['p1ol', 'etcho'], ['b1ol', 'prcho'], ['pe1ol', 'bucho'], ['hx1ol', 'hxcho'], ['hp1ol', 'hpcho'], ['oc1ol', 'occho'], ['phmeoh', 'bzald']].forEach(([a, b]) =>
  rx(a, 'cr', b, 'redox', 'Oxidation (partial)', OXD, `${CP[a].st} + [O] -> ${CP[b].st} + H2O`, 'AS', NEED_DISTIL, 'Distilling removes the aldehyde before it can be oxidised further. Orange → green.'));
[['meoh', 'methoh'], ['etoh', 'acoh'], ['p1ol', 'pacoh'], ['b1ol', 'buoh'], ['pe1ol', 'peoh'], ['hx1ol', 'hxoh'], ['hp1ol', 'hpoh'], ['oc1ol', 'ocoh'], ['phmeoh', 'bzoh']].forEach(([a, b]) =>
  rx(a, 'cr', b, 'redox', 'Oxidation (complete)', OXR, `${CP[a].st} + 2[O] -> ${CP[b].st} + H2O`, 'AS', NEED_REFLUX, 'Reflux keeps the aldehyde in the flask until fully oxidised to the acid. Orange → green.'));
[['p2ol', 'acetone'], ['b2ol', 'butanone'], ['pe2ol', 'pent2one'], ['pe3ol', 'pent3one'], ['hx2ol', 'hex2one'], ['hp2ol', 'hept2one'], ['oc2ol', 'oct2one'], ['phetoh', 'acph']].forEach(([a, b]) =>
  rx(a, 'cr', b, 'redox', 'Oxidation', OX2, `${CP[a].st} + [O] -> ${CP[b].st} + H2O`, 'AS', { temp: HOT, why: 'Oxidising a secondary alcohol with acidified dichromate requires heating.' }, 'Secondary alcohol → ketone (cannot be oxidised further). Orange → green.'));
[['hcho', 'methoh'], ['mecho', 'acoh'], ['etcho', 'pacoh'], ['prcho', 'buoh'], ['bucho', 'peoh'], ['hxcho', 'hxoh'], ['hpcho', 'hpoh'], ['occho', 'ocoh'], ['bzald', 'bzoh']].forEach(([a, b]) => {
  rx(a, 'cr', b, 'redox', 'Oxidation', OXR, `${CP[a].st} + [O] -> ${CP[b].st}`, 'A2', NEED_REFLUX_OR_WARM, 'Aldehydes are easily oxidised to carboxylic acids. Orange → green.');
  rx(a, 'tollens', b, 'redox', 'Oxidation (Tollens’)', 'warm in a water bath', `${CP[a].st} + [O] -> ${CP[b].st}`, 'A2', NEED_WARM, 'Silver mirror forms as Ag⁺ is reduced to Ag(s). Ketones do not react.');
});

// Alcohol dehydration (conc. H2SO4 + heat)
[['etoh', 'ethene'], ['p1ol', 'propene'], ['p2ol', 'propene'], ['b1ol', 'but1'], ['b2ol', 'but2'],
 ['pe1ol', 'pent1'], ['pe2ol', 'pent2'], ['pe3ol', 'pent2'], ['hx1ol', 'hex1'], ['hx2ol', 'hex2'],
 ['hp1ol', 'hept1'], ['hp2ol', 'hept2'], ['oc1ol', 'oct1'], ['oc2ol', 'oct2'], ['tbuoh', 'mprop']].forEach(([a, b]) =>
  rx(a, 'h2so4', b, 'elim', 'Elimination (dehydration)', 'conc. H2SO4, heat (~170 °C)', `${CP[a].st} -> ${CP[b].st} + H2O`, 'AS', NEED_DEHYD,
    a === 'b2ol' ? 'Forms mainly but-2-ene (E and Z isomers) alongside but-1-ene.' : ''));

// Alcohol & acid halogenation (PCl5, SOCl2, KBr+H2SO4, KI+H3PO4, conc. HCl)
[['meoh', 'clme'], ['etoh', 'clet'], ['p1ol', 'cl1p'], ['p2ol', 'cl2p'], ['b1ol', 'cl1b'], ['b2ol', 'cl2b'],
 ['pe1ol', 'cl1pe'], ['pe2ol', 'cl2pe'], ['hx1ol', 'cl1hx'], ['hx2ol', 'cl2hx'], ['hp1ol', 'cl1hp'], ['hp2ol', 'cl2hp'],
 ['oc1ol', 'cl1oc'], ['oc2ol', 'cl2oc'], ['tbuoh', 'cltb'], ['phmeoh', 'bzcl_m']].forEach(([a, b]) => {
  rx(a, 'pcl5', b, 'subst', 'Substitution', 'room temperature, dry', `${CP[a].st} + PCl5 -> ${CP[b].st} + POCl3 + HCl`, 'AS', NEED_DRY_RT, 'Steamy white fumes of HCl: a test for –OH groups.');
  rx(a, 'socl2', b, 'subst', 'Substitution', 'warm, dry (fume cupboard)', `${CP[a].st} + SOCl2 -> ${CP[b].st} + SO2 + HCl`, 'A2', NEED_DRY_RT, 'Clean chlorination: both by-products (SO₂ and HCl) escape as gases.');
});
[['acoh', 'accl'], ['pacoh', 'prcl'], ['buoh', 'bucl'], ['peoh', 'pecl'], ['hxoh', 'hxcl'], ['hpoh', 'hpcl'], ['ocoh', 'occl'], ['bzoh', 'bzcl']].forEach(([a, b]) => {
  rx(a, 'pcl5', b, 'subst', 'Substitution', 'room temperature, dry', `${CP[a].st} + PCl5 -> ${CP[b].st} + POCl3 + HCl`, 'A2', NEED_DRY_RT, 'Steamy white fumes of HCl. Acyl chlorides are far more reactive than carboxylic acids.');
  rx(a, 'socl2', b, 'subst', 'Substitution', 'warm, dry', `${CP[a].st} + SOCl2 -> ${CP[b].st} + SO2 + HCl`, 'A2', NEED_DRY_RT, 'Produces pure acyl chloride with gaseous SO₂ and HCl by-products.');
});
[['meoh', 'brme'], ['etoh', 'bret'], ['p1ol', 'br1p'], ['p2ol', 'br2p'], ['b1ol', 'br1b'], ['b2ol', 'br2b'],
 ['pe1ol', 'br1pe'], ['pe2ol', 'br2pe'], ['hx1ol', 'br1hx'], ['hx2ol', 'br2hx'], ['hp1ol', 'br1hp'], ['hp2ol', 'br2hp'],
 ['oc1ol', 'br1oc'], ['oc2ol', 'br2oc'], ['tbuoh', 'brtb']].forEach(([a, b]) =>
  rx(a, 'kbr', b, 'subst', NS, 'KBr + conc. H2SO4 catalyst, warm/distil', `${CP[a].st} + HBr -> ${CP[b].st} + H2O`, 'AS', NEED_KBR));
[['meoh', 'ime'], ['etoh', 'iet'], ['p1ol', 'i1p'], ['p2ol', 'i2p'], ['b1ol', 'i1b'], ['pe1ol', 'i1pe'], ['hx1ol', 'i1hx'], ['hp1ol', 'i1hp'], ['oc1ol', 'i1oc']].forEach(([a, b]) =>
  rx(a, 'ki', b, 'subst', NS, 'KI + H3PO4 catalyst, warm/distil', `${CP[a].st} + HI -> ${CP[b].st} + H2O`, 'AS', NEED_KI, 'Uses H₃PO₄ instead of H₂SO₄ because conc. H₂SO₄ oxidises I⁻ to I₂.'));
rx('tbuoh', 'hcl', 'cltb', 'subst', 'Nucleophilic substitution (SN1)', 'conc. HCl, shake at room temperature', '(CH3)3COH + HCl -> (CH3)3CCl + H2O', 'AS', NEED_RT, 'Tertiary alcohols react rapidly at room temperature.');

// 5. Esters, Acyl Chlorides & Acid Anhydride
const EST = 'Esterification (condensation)', ESC = 'conc. H2SO4 catalyst, heat under reflux';
const AE = 'Nucleophilic addition–elimination';
[['acoh', 'etoh', 'etoac'], ['acoh', 'meoh', 'meoac'], ['pacoh', 'etoh', 'etprop'], ['acoh', 'b1ol', 'buoac'], ['buoh', 'etoh', 'etbut']].forEach(([a, o, e]) =>
  rx(a, o, e, 'cond', EST, ESC, `${CP[a].st} + ${CP[o].st} <=> ${CP[e].st} + H2O`, 'A2', NEED_EST, 'Reversible and slow. Fruity-smelling ester.'));
[['accl', 'etoh', 'etoac'], ['accl', 'meoh', 'meoac'], ['prcl', 'etoh', 'etprop'], ['accl', 'b1ol', 'buoac'], ['bucl', 'etoh', 'etbut']].forEach(([a, o, e]) =>
  rx(a, o, e, 'cond', AE, 'room temperature, dry', `${CP[a].st} + ${CP[o].st} -> ${CP[e].st} + HCl`, 'A2', NEED_DRY_RT, 'Fast, irreversible acylation; steamy fumes of HCl.'));
[['accl', 'acoh'], ['prcl', 'pacoh'], ['bucl', 'buoh'], ['pecl', 'peoh'], ['hxcl', 'hxoh'], ['hpcl', 'hpoh'], ['occl', 'ocoh'], ['bzcl', 'bzoh']].forEach(([a, b]) =>
  rx(a, 'water', b, 'cond', AE, 'room temperature (vigorous)', `${CP[a].st} + H2O -> ${CP[b].st} + HCl`, 'A2', NEED_RT, 'Steamy fumes of HCl appear at once.'));
rx('acanh', 'water', 'acoh', 'cond', AE, 'warm / room temperature', '(CH3CO)2O + H2O -> 2CH3COOH', 'A2', NEED_RT_WARM, 'Slower and less vigorous than ethanoyl chloride — no corrosive HCl fumes.');
rx('acanh', 'nh3', 'acnh2', 'cond', AE, 'room temperature', '(CH3CO)2O + NH3 -> CH3CONH2 + CH3COOH', 'A2', NEED_RT_WARM, 'Acid anhydrides acylate ammonia without making corrosive HCl fumes.');
[['accl', 'acnh2'], ['prcl', 'pram'], ['bucl', 'buam'], ['pecl', 'peam'], ['hxcl', 'hxam'], ['hpcl', 'hpam'], ['occl', 'ocam']].forEach(([a, b]) =>
  rx(a, 'nh3', b, 'cond', AE, 'conc. aqueous NH3, room temperature', `${CP[a].st} + 2NH3 -> ${CP[b].st} + NH4Cl`, 'A2', NEED_RT, 'The second NH₃ neutralises the HCl formed.'));
rx('accl', 'menh2', 'nmeam', 'cond', AE, 'room temperature', 'CH3COCl + 2CH3NH2 -> CH3CONHCH3 + CH3NH3^+Cl^-', 'A2', NEED_RT);
rx('accl', 'etnh2', 'netam', 'cond', AE, 'room temperature', 'CH3COCl + 2CH3CH2NH2 -> CH3CONHCH2CH3 + CH3CH2NH3^+Cl^-', 'A2', NEED_RT);
rx('accl', 'dietnh', 'ndietam', 'cond', AE, 'room temperature', 'CH3COCl + (CH3CH2)2NH -> CH3CON(CH2CH3)2 + HCl', 'A2', NEED_RT, 'A secondary amine gives an N,N-disubstituted amide.');
rx('accl', 'phnh2', 'nphenam', 'cond', AE, 'room temperature', 'CH3COCl + C6H5NH2 -> CH3CONHC6H5 + HCl', 'A2', NEED_RT);
[['etoac', 'acoh', 'etoh'], ['meoac', 'acoh', 'meoh'], ['etprop', 'pacoh', 'etoh'], ['buoac', 'acoh', 'b1ol'], ['etbut', 'buoh', 'etoh']].forEach(([e, a, o]) => {
  rx(e, 'hcl', [a, o], 'cond', 'Hydrolysis (acid)', 'dilute HCl, heat under reflux', `${CP[e].st} + H2O <=> ${CP[a].st} + ${CP[o].st}`, 'A2', NEED_REFLUX, 'Reversible, so hydrolysis is incomplete.');
  const s = a === 'acoh' ? 'naoac' : a === 'pacoh' ? 'naprop' : 'nabut';
  rx(e, 'naoh', [s, o], 'cond', 'Hydrolysis (alkaline)', 'NaOH(aq), heat under reflux', `${CP[e].st} + NaOH -> ${CP[s].st} + ${CP[o].st}`, 'A2', NEED_REFLUX, 'Goes to completion. Acidify afterwards to get the free acid.');
});

// 6. Reductions (NaBH4 selective for aldehydes/ketones; LiAlH4 strong & dry; H2/Ni for nitriles!)
const RD = 'LiAlH4 in dry ether, then dilute acid';
const NB = 'NaBH4 in aqueous ethanol, warm/room temperature';
[['hcho', 'meoh'], ['mecho', 'etoh'], ['etcho', 'p1ol'], ['prcho', 'b1ol'], ['bucho', 'pe1ol'], ['hxcho', 'hx1ol'], ['hpcho', 'hp1ol'], ['occho', 'oc1ol'], ['bzald', 'phmeoh']].forEach(([a, b]) => {
  rx(a, 'lialh4', b, 'redox', 'Reduction', RD, `${CP[a].st} + 2[H] -> ${CP[b].st}`, 'A2', NEED_DRY, 'Aldehyde → primary alcohol.');
  rx(a, 'nabh4', b, 'redox', 'Reduction (selective)', NB, `${CP[a].st} + 2[H] -> ${CP[b].st}`, 'A2', NEED_RT_WARM, 'NaBH₄ safely reduces aldehydes and ketones in aqueous ethanol without needing dry ether.');
});
[['acetone', 'p2ol'], ['butanone', 'b2ol'], ['pent2one', 'pe2ol'], ['pent3one', 'pe3ol'], ['hex2one', 'hx2ol'], ['hept2one', 'hp2ol'], ['oct2one', 'oc2ol'], ['acph', 'phetoh']].forEach(([a, b]) => {
  rx(a, 'lialh4', b, 'redox', 'Reduction', RD, `${CP[a].st} + 2[H] -> ${CP[b].st}`, 'A2', NEED_DRY, 'Ketone → secondary alcohol.');
  rx(a, 'nabh4', b, 'redox', 'Reduction (selective)', NB, `${CP[a].st} + 2[H] -> ${CP[b].st}`, 'A2', NEED_RT_WARM, 'Ketone → secondary alcohol (NaBH₄ does not touch carboxylic acids or alkenes).');
});
[['methoh', 'meoh'], ['acoh', 'etoh'], ['pacoh', 'p1ol'], ['buoh', 'b1ol'], ['peoh', 'pe1ol'], ['hxoh', 'hx1ol'], ['hpoh', 'hp1ol'], ['ocoh', 'oc1ol'], ['bzoh', 'phmeoh']].forEach(([a, b]) =>
  rx(a, 'lialh4', b, 'redox', 'Reduction', RD, `${CP[a].st} + 4[H] -> ${CP[b].st} + H2O`, 'A2', NEED_DRY, 'Carboxylic acid → primary alcohol (requires strong LiAlH₄; NaBH₄ is too weak).'));
[['mecn', 'etnh2'], ['etcn', 'prnh2'], ['prcn', 'bunh2'], ['bucn', 'penh2'], ['hxcn', 'hxnh2'], ['hpcn', 'hpnh2'], ['occn', 'ocnh2']].forEach(([a, b]) => {
  rx(a, 'lialh4', b, 'redox', 'Reduction', RD, `${CP[a].st} + 4[H] -> ${CP[b].st}`, 'A2', NEED_DRY, 'Nitrile → primary amine (–C≡N becomes –CH₂NH₂).');
  rx(a, 'h2', b, 'redox', 'Catalytic hydrogenation', 'H2, Ni catalyst, heat', `${CP[a].st} + 2H2 -> ${CP[b].st}`, 'A2', NEED_HYD, 'Industrial route to primary amines from nitriles.');
});

// Nucleophilic addition of HCN + nitrile hydrolysis
[['mecho', 'hn1'], ['etcho', 'hn3'], ['prcho', 'hn4'], ['bucho', 'hn6'], ['hxcho', 'hn7'], ['hpcho', 'hn8'], ['acetone', 'hn2'], ['butanone', 'hn5']].forEach(([a, b]) =>
  rx(a, 'hcn', b, 'addn', 'Nucleophilic addition', 'HCN with KCN catalyst, room temperature', `${CP[a].st} + HCN -> ${CP[b].st}`, 'A2', NEED_RT_WARM,
    a === 'acetone' ? 'Not chiral: the carbon carries two identical CH₃ groups.' : 'CN⁻ attacks the planar C=O equally from either face → racemic mixture.'));
[['mecn', 'acoh'], ['etcn', 'pacoh'], ['prcn', 'buoh'], ['bucn', 'peoh'], ['hxcn', 'hxoh'], ['hpcn', 'hpoh'], ['occn', 'ocoh'],
 ['hn1', 'lact'], ['hn3', 'hba'], ['hn4', 'hpa'], ['hn6', 'hha'], ['hn7', 'hhpa'], ['hn8', 'hoa'], ['hn2', 'hmpa'], ['hn5', 'hmba']].forEach(([a, b]) =>
  rx(a, 'hcl', b, 'cond', 'Hydrolysis', 'dilute HCl, heat under reflux', `${CP[a].st} + 2H2O + HCl -> ${CP[b].st} + NH4Cl`, 'A2', NEED_REFLUX, 'The –CN carbon becomes –COOH.'));

// 7. Acid–base (room temp)
rx('acoh', 'naoh', 'naoac', 'acid', 'Neutralisation', 'room temperature', 'CH3COOH + NaOH -> CH3COO^-Na^+ + H2O', 'A2', NEED_RT_WARM);
rx('pacoh', 'naoh', 'naprop', 'acid', 'Neutralisation', 'room temperature', 'CH3CH2COOH + NaOH -> CH3CH2COO^-Na^+ + H2O', 'A2', NEED_RT_WARM);
rx('buoh', 'naoh', 'nabut', 'acid', 'Neutralisation', 'room temperature', 'CH3CH2CH2COOH + NaOH -> CH3CH2CH2COO^-Na^+ + H2O', 'A2', NEED_RT_WARM);
rx('acoh', 'na2co3', 'naoac', 'acid', 'Neutralisation', 'room temperature', 'CH3COOH + NaHCO3 -> CH3COO^-Na^+ + CO2 + H2O', 'A2', NEED_RT, 'Effervescence of CO₂: test for carboxylic acids.');
rx('pacoh', 'na2co3', 'naprop', 'acid', 'Neutralisation', 'room temperature', 'CH3CH2COOH + NaHCO3 -> CH3CH2COO^-Na^+ + CO2 + H2O', 'A2', NEED_RT, 'Effervescence of CO₂.');
rx('buoh', 'na2co3', 'nabut', 'acid', 'Neutralisation', 'room temperature', 'CH3CH2CH2COOH + NaHCO3 -> CH3CH2CH2COO^-Na^+ + CO2 + H2O', 'A2', NEED_RT, 'Effervescence of CO₂.');
rx('naoac', 'hcl', 'acoh', 'acid', 'Acid–base (protonation)', 'room temperature', 'CH3COO^-Na^+ + HCl -> CH3COOH + NaCl', 'A2', NEED_RT);
rx('naprop', 'hcl', 'pacoh', 'acid', 'Acid–base (protonation)', 'room temperature', 'CH3CH2COO^-Na^+ + HCl -> CH3CH2COOH + NaCl', 'A2', NEED_RT);
rx('nabut', 'hcl', 'buoh', 'acid', 'Acid–base (protonation)', 'room temperature', 'CH3CH2CH2COO^-Na^+ + HCl -> CH3CH2CH2COOH + NaCl', 'A2', NEED_RT);
rx('phoh', 'naoh', 'naphenox', 'acid', 'Neutralisation', 'room temperature', 'C6H5OH + NaOH -> C6H5O^-Na^+ + H2O', 'A2', NEED_RT_WARM, 'Phenol is weakly acidic: negative charge on O⁻ spreads into the ring.');
rx('naphenox', 'hcl', 'phoh', 'acid', 'Acid–base (protonation)', 'room temperature', 'C6H5O^-Na^+ + HCl -> C6H5OH + NaCl', 'A2', NEED_RT);
rx('etnh2', 'hcl', 'etnh3cl', 'acid', 'Acid–base', 'room temperature', 'CH3CH2NH2 + HCl -> CH3CH2NH3^+Cl^-', 'A2', NEED_RT);
rx('phnh2', 'hcl', 'phnh3cl', 'acid', 'Acid–base', 'room temperature', 'C6H5NH2 + HCl -> C6H5NH3^+Cl^-', 'A2', NEED_RT);
rx('etnh3cl', 'naoh', 'etnh2', 'acid', 'Acid–base', 'room temperature / warm', 'CH3CH2NH3^+Cl^- + NaOH -> CH3CH2NH2 + NaCl + H2O', 'A2', NEED_RT_WARM);
rx('phnh3cl', 'naoh', 'phnh2', 'acid', 'Acid–base', 'room temperature', 'C6H5NH3^+Cl^- + NaOH -> C6H5NH2 + NaCl + H2O', 'A2', NEED_RT_WARM);
rx('gly', 'hcl', 'glyH', 'acid', 'Acid–base', 'room temperature', 'H2NCH2COOH + HCl -> ^+H3NCH2COOH Cl^-', 'A2', NEED_RT);
rx('gly', 'naoh', 'glyNa', 'acid', 'Acid–base', 'room temperature', 'H2NCH2COOH + NaOH -> H2NCH2COO^-Na^+ + H2O', 'A2', NEED_RT_WARM);
rx('ala', 'hcl', 'alaH', 'acid', 'Acid–base', 'room temperature', 'CH3CH(NH2)COOH + HCl -> CH3CH(NH3^+)COOH Cl^-', 'A2', NEED_RT);
rx('ala', 'naoh', 'alaNa', 'acid', 'Acid–base', 'room temperature', 'CH3CH(NH2)COOH + NaOH -> CH3CH(NH2)COO^-Na^+ + H2O', 'A2', NEED_RT_WARM);

// 8. Arenes (all pure reagents + mandatory bench conditions!)
const ES = 'Electrophilic substitution';
rx('benzene', 'hno3', 'nitrobz', 'subst', ES + ' (nitration)', 'conc. HNO3 + conc. H2SO4 catalyst, warm (< 55 °C)', 'C6H6 + HNO3 -> C6H5NO2 + H2O', 'A2', NEED_NITR, 'Electrophile: NO₂⁺. Keep below 55 °C to avoid dinitration.');
rx('tol', 'hno3', 'nitrotol', 'subst', ES + ' (nitration)', 'conc. HNO3 + conc. H2SO4 catalyst, warm', 'C6H5CH3 + HNO3 -> CH3C6H4NO2 + H2O', 'A2', NEED_NITR, 'Methyl is 2,4-directing and activates the ring.');
rx('phoh', 'hno3', 'nphoh', 'subst', ES + ' (nitration)', 'dilute HNO3, room temperature (no H2SO4 catalyst)', 'C6H5OH + HNO3 -> HOC6H4NO2 + H2O', 'A2', NEED_RT, 'Phenol is strongly activated by the –OH lone pair, so no conc. H₂SO₄ catalyst is needed.');
rx('benzene', 'br2', 'brbz', 'subst', ES + ' (bromination)', 'FeBr3 / Fe catalyst, room temperature', 'C6H6 + Br2 -> C6H5Br + HBr', 'A2', NEED_CAT_HAL, 'FeBr₃ polarises Br₂ into Br⁺.');
rx('benzene', 'cl2', 'clbz', 'subst', ES + ' (chlorination)', 'AlCl3 or FeCl3 catalyst, room temperature', 'C6H6 + Cl2 -> C6H5Cl + HCl', 'A2', NEED_CAT_HAL, 'Halogen carrier polarises Cl₂ into Cl⁺.');
rx('tol', 'br2', 'brtol', 'subst', ES + ' (ring bromination)', 'FeBr3 / Fe catalyst, room temperature (dark)', 'C6H5CH3 + Br2 -> CH3C6H4Br + HBr', 'A2', NEED_CAT_HAL, 'With a halogen carrier (no UV), bromine substitutes the ring instead of the methyl group.');
rx('phoh', 'br2', 'tbp', 'subst', ES, 'bromine water, room temperature (no catalyst)', 'C6H5OH + 3Br2 -> C6H2Br3OH + 3HBr', 'A2', NEED_RT, 'White precipitate, orange bromine water decolourised — no halogen carrier needed.');
rx('benzene', 'clme', 'tol', 'subst', ES + ' (Friedel–Crafts alkylation)', 'anhydrous AlCl3 catalyst, warm, dry', 'C6H6 + CH3Cl -> C6H5CH3 + HCl', 'A2', NEED_FC);
rx('benzene', 'brme', 'tol', 'subst', ES + ' (Friedel–Crafts alkylation)', 'anhydrous AlCl3 / Fe catalyst, warm, dry', 'C6H6 + CH3Br -> C6H5CH3 + HBr', 'A2', NEED_FC);
rx('benzene', 'clet', 'etbz', 'subst', ES + ' (Friedel–Crafts alkylation)', 'anhydrous AlCl3 catalyst, warm, dry', 'C6H6 + CH3CH2Cl -> C6H5CH2CH3 + HCl', 'A2', NEED_FC);
rx('benzene', 'bret', 'etbz', 'subst', ES + ' (Friedel–Crafts alkylation)', 'anhydrous AlCl3 / Fe catalyst, warm, dry', 'C6H6 + CH3CH2Br -> C6H5CH2CH3 + HBr', 'A2', NEED_FC);
rx('benzene', 'accl', 'acph', 'subst', ES + ' (Friedel–Crafts acylation)', 'anhydrous AlCl3 catalyst, reflux, dry', 'C6H6 + CH3COCl -> C6H5COCH3 + HCl', 'A2', NEED_FC);
rx('benzene', 'prcl', 'propph', 'subst', ES + ' (Friedel–Crafts acylation)', 'anhydrous AlCl3 catalyst, reflux, dry', 'C6H6 + CH3CH2COCl -> C6H5COCH2CH3 + HCl', 'A2', NEED_FC);
rx('tol', 'kmno4', 'bzoh', 'redox', 'Side-chain oxidation', 'acidified KMnO4, heat under reflux', 'C6H5CH3 + 3[O] -> C6H5COOH + H2O', 'A2', NEED_REFLUX, 'Hot KMnO₄ oxidises any alkyl side chain with a benzylic H all the way to –COOH!');
rx('etbz', 'kmno4', 'bzoh', 'redox', 'Side-chain oxidation', 'acidified KMnO4, heat under reflux', 'C6H5CH2CH3 + 6[O] -> C6H5COOH + CO2 + 2H2O', 'A2', NEED_REFLUX, 'Even an ethyl side chain is cleaved down to benzoic acid under hot reflux.');
rx('nitrobz', 'snhcl', 'phnh2', 'redox', 'Reduction', 'Sn + conc. HCl, heat under reflux; then NaOH(aq)', 'C6H5NO2 + 6[H] -> C6H5NH2 + 2H2O', 'A2', NEED_REFLUX_OR_WARM);
rx('phnh2', 'hno2', 'diaz', 'cond', 'Diazotisation', 'NaNO2 + dilute HCl, ice bath (< 10 °C)', 'C6H5NH2 + HNO2 + HCl -> C6H5N2^+Cl^- + 2H2O', 'A2', NEED_ICE);
rx('diaz', 'phoh', 'azo', 'subst', 'Coupling (electrophilic substitution)', 'phenol in NaOH(aq), ice bath (< 10 °C)', 'C6H5N2^+ + C6H5OH -> C6H5N=NC6H4OH + H^+', 'A2', NEED_ICE, 'Yellow–orange azo dye.');
rx('diaz', 'naphenox', 'azo', 'subst', 'Coupling (electrophilic substitution)', 'alkaline solution, ice bath (< 10 °C)', 'C6H5N2^+ + C6H5O^- -> C6H5N=NC6H4OH', 'A2', NEED_ICE, 'Yellow–orange azo dye.');

// 9. Grignard reactions (all require Dry!)
[['mgme', 'acoh'], ['mget', 'pacoh'], ['mgpr', 'buoh'], ['mgbu', 'peoh'], ['mgpe', 'hxoh'], ['mghx', 'hpoh'], ['mghp', 'ocoh'], ['mgph', 'bzoh']].forEach(([g, a]) => {
  const R = CP[g].st.replace('MgBr', '');
  rx(g, 'co2', a, 'addn', 'Nucleophilic addition', 'dry ice (CO2) in dry ether, then dilute acid',
    [`${R}MgBr + CO2 -> ${R}COOMgBr`, `${R}COOMgBr + H2O -> ${CP[a].st} + Mg(OH)Br`], 'A2', NEED_DRY, 'Adds one carbon as –COOH.');
});
[['mgme', 'hcho', 'etoh'], ['mget', 'hcho', 'p1ol'], ['mgpr', 'hcho', 'b1ol'], ['mgbu', 'hcho', 'pe1ol'], ['mgpe', 'hcho', 'hx1ol'], ['mghx', 'hcho', 'hp1ol'], ['mghp', 'hcho', 'oc1ol'], ['mgph', 'hcho', 'phmeoh'],
 ['mgme', 'mecho', 'p2ol'], ['mget', 'mecho', 'b2ol'], ['mgpr', 'mecho', 'pe2ol'], ['mgbu', 'mecho', 'hx2ol'], ['mgpe', 'mecho', 'hp2ol'], ['mghx', 'mecho', 'oc2ol'], ['mgph', 'mecho', 'phetoh'],
 ['mgme', 'etcho', 'b2ol'], ['mget', 'etcho', 'pe3ol'], ['mgme', 'prcho', 'pe2ol'], ['mgme', 'bucho', 'hx2ol'], ['mgme', 'hxcho', 'hp2ol'], ['mgme', 'hpcho', 'oc2ol'],
 ['mgme', 'acetone', 'tbuoh'], ['mget', 'acetone', 'mb2ol'], ['mgme', 'butanone', 'mb2ol']].forEach(([g, c, p]) => {
  const ps = CP[p].st, i = ps.lastIndexOf('OH'), alk = ps.slice(0, i) + 'OMgBr' + ps.slice(i + 2);
  const kind = c === 'hcho' ? 'Methanal → primary alcohol.' : CP[c].cls === 'ald' ? 'Aldehyde → secondary alcohol.' : 'Ketone → tertiary alcohol.';
  rx(g, c, p, 'addn', 'Nucleophilic addition', 'dry ether, then dilute acid', [`${CP[g].st} + ${CP[c].st} -> ${alk}`, `${alk} + H2O -> ${ps} + Mg(OH)Br`], 'A2', NEED_DRY, 'Forms a new C–C bond. ' + kind);
});
[['mgme', 'C1'], ['mget', 'C2'], ['mgpr', 'C3'], ['mgbu', 'C4'], ['mgpe', 'C5'], ['mghx', 'C6'], ['mghp', 'C7'], ['mgoc', 'C8'], ['mgph', 'benzene']].forEach(([g, h]) =>
  rx(g, 'water', h, 'cond', 'Hydrolysis', 'any trace of water, room temperature', `${CP[g].st} + H2O -> ${CP[h].st} + Mg(OH)Br`, 'A2', NEED_RT, 'This is why Grignard reactions must be kept completely dry.'));

const BY_SKIP = new Set<string>(['CH2BrCHBrCH3', 'CH2(OH)CH(OH)CH3', 'CH2BrCHBrCH2CH3', 'CH2ClCHClCH3']);

/* ===== Functional-group rule engine (C1–C8 + aromatic esters, amides, anhydrides, salts & hydrolysis) ===== */
const CORE_HAND = RX.length;
const ACYL: Record<string, [string, string, string]> = {
  methoh: ['C(=O)', 'HCO', 'methan'],
  acoh: ['CC(=O)', 'CH3CO', 'ethan'],
  pacoh: ['CCC(=O)', 'CH3CH2CO', 'propan'],
  buoh: ['CCCC(=O)', 'CH3CH2CH2CO', 'butan'],
  peoh: ['CCCCC(=O)', 'CH3(CH2)3CO', 'pentan'],
  hxoh: ['CCCCCC(=O)', 'CH3(CH2)4CO', 'hexan'],
  hpoh: ['CCCCCCC(=O)', 'CH3(CH2)5CO', 'heptan'],
  ocoh: ['CCCCCCCC(=O)', 'CH3(CH2)6CO', 'octan'],
  bzoh: ['c1ccccc1C(=O)', 'C6H5CO', 'benz'],
  lact: ['CC(O)C(=O)', 'CH3CH(OH)CO', '2-hydroxypropan'],
  hba: ['CCC(O)C(=O)', 'CH3CH2CH(OH)CO', '2-hydroxybutan'],
  hpa: ['CCCC(O)C(=O)', 'CH3CH2CH2CH(OH)CO', '2-hydroxypentan'],
  hha: ['CCCCC(O)C(=O)', 'CH3(CH2)3CH(OH)CO', '2-hydroxyhexan'],
  hhpa: ['CCCCCC(O)C(=O)', 'CH3(CH2)4CH(OH)CO', '2-hydroxyheptan'],
  hoa: ['CCCCCCC(O)C(=O)', 'CH3(CH2)5CH(OH)CO', '2-hydroxyoctan'],
  hmpa: ['CC(C)(O)C(=O)', '(CH3)2C(OH)CO', '2-hydroxy-2-methylpropan'],
  hmba: ['CCC(C)(O)C(=O)', 'CH3CH2C(CH3)(OH)CO', '2-hydroxy-2-methylbutan'],
};
const ACID_OF: Record<string, string> = { accl: 'acoh', prcl: 'pacoh', bucl: 'buoh', pecl: 'peoh', hxcl: 'hxoh', hpcl: 'hpoh', occl: 'ocoh', bzcl: 'bzoh' };
const ALKYL: Record<string, [string, string, string]> = {
  meoh: ['C', 'CH3', 'methyl'], etoh: ['CC', 'CH2CH3', 'ethyl'], p1ol: ['CCC', 'CH2CH2CH3', 'propyl'],
  b1ol: ['CCCC', '(CH2)3CH3', 'butyl'], pe1ol: ['CCCCC', '(CH2)4CH3', 'pentyl'],
  hx1ol: ['CCCCCC', '(CH2)5CH3', 'hexyl'], hp1ol: ['CCCCCCC', '(CH2)6CH3', 'heptyl'], oc1ol: ['CCCCCCCC', '(CH2)7CH3', 'octyl'],
  phmeoh: ['Cc1ccccc1', 'CH2C6H5', 'benzyl'],
  p2ol: ['C(C)C', 'CH(CH3)2', '1-methylethyl'], b2ol: ['C(C)CC', 'CH(CH3)CH2CH3', '1-methylpropyl'],
  pe2ol: ['C(C)CCC', 'CH(CH3)CH2CH2CH3', '1-methylbutyl'], pe3ol: ['C(CC)CC', 'CH(CH2CH3)2', '1-ethylpropyl'],
  hx2ol: ['C(C)CCCC', 'CH(CH3)(CH2)3CH3', '1-methylpentyl'], hp2ol: ['C(C)CCCCC', 'CH(CH3)(CH2)4CH3', '1-methylhexyl'],
  oc2ol: ['C(C)CCCCCC', 'CH(CH3)(CH2)5CH3', '1-methylheptyl'],
  phetoh: ['C(C)c1ccccc1', 'CH(CH3)C6H5', '1-phenylethyl'],
  tbuoh: ['C(C)(C)C', 'C(CH3)3', '1,1-dimethylethyl'], mb2ol: ['C(C)(C)CC', 'C(CH3)2CH2CH3', '1,1-dimethylpropyl'],
  phoh: ['c1ccccc1', 'C6H5', 'phenyl'],
};
const AMINE: Record<string, [string, string, string]> = {
  menh2: ['C', 'CH3', 'methyl'], etnh2: ['CC', 'CH2CH3', 'ethyl'], prnh2: ['CCC', 'CH2CH2CH3', 'propyl'],
  bunh2: ['CCCC', '(CH2)3CH3', 'butyl'], penh2: ['CCCCC', '(CH2)4CH3', 'pentyl'],
  hxnh2: ['CCCCCC', '(CH2)5CH3', 'hexyl'], hpnh2: ['CCCCCCC', '(CH2)6CH3', 'heptyl'], ocnh2: ['CCCCCCCC', '(CH2)7CH3', 'octyl'],
  phnh2: ['c1ccccc1', 'C6H5', 'phenyl'],
};
const SHOWCASE = new Set(['bzoh|phmeoh', 'bzoh|meoh', 'bzoh|etoh', 'bzcl|etoh', 'bzcl|phmeoh', 'bzcl|nh3', 'bzoh|naoh', 'bzoh|na2co3', 'acanh|etoh', 'acanh|phoh', 'acanh|phnh2']);
const BYNAME = new Map(Object.values(CP).map((c) => [c.n, c.id]));
function cpd(n: string, smi: string, st: string, cls: ClassId) {
  let id = BYNAME.get(n);
  if (!id) { id = 'g-' + n.replace(/[^a-z0-9]+/gi, '-').replace(/^-|-$/g, ''); M(id, n, smi, st, cls); BYNAME.set(n, id); }
  return id;
}
const ESTER_OF = new Map<string, [string, string]>([
  ['etoac', ['acoh', 'etoh']], ['meoac', ['acoh', 'meoh']], ['etprop', ['pacoh', 'etoh']],
  ['buoac', ['acoh', 'b1ol']], ['etbut', ['buoh', 'etoh']],
]);
const ester = (acid: string, alc: string) => {
  const [as, at, an] = ACYL[acid], [ls, lt, ln] = ALKYL[alc];
  const id = cpd(`${ln} ${an}oate`, as + 'O' + ls, at + 'O' + lt, 'ester');
  ESTER_OF.set(id, [acid, alc]); return id;
};
const salt = (acid: string) => { const [as, at, an] = ACYL[acid]; return cpd(`sodium ${an}oate`, as + '[O-].[Na+]', at + 'O^-Na^+', 'salt'); };
const amide = (acid: string, am: string | null) => {
  const [as, at, an] = ACYL[acid];
  if (!am) return cpd(`${an}amide`, as + 'N', at + 'NH2', 'amide');
  const [ms, mt, mn] = AMINE[am];
  return cpd(`N-${mn}${an}amide`, as + 'N' + ms, at + 'NH' + mt, 'amide');
};
const amSalt = (am: string) => { const [ms, mt, mn] = AMINE[am]; return cpd(`${mn}ammonium chloride`, ms + '[NH3+].[Cl-]', mt + 'NH3^+Cl^-', 'salt'); };
const st = (id: string) => CP[id].st;
const have = new Set(RX.map((r) => r.a + '|' + r.b).concat(RX.map((r) => r.b + '|' + r.a)));
function grx(a: string, b: string, p: string[], by: string[], fam: Fam, mech: string, cond: string, eq: string, need: Need, note: string) {
  if (have.has(a + '|' + b)) return;
  have.add(a + '|' + b); have.add(b + '|' + a);
  rx(a, b, p, fam, mech, cond, eq, 'A2', need, note);
  const r = RX[RX.length - 1]; r.by = by; r.gen = !SHOWCASE.has(a + '|' + b);
}

const OHCLS = new Set<ClassId>(['alc1', 'alc2']);
for (const acid in ACYL) for (const alc in ALKYL) if (OHCLS.has(CP[alc].cls)) {
  const e = ester(acid, alc);
  grx(acid, alc, [e], ['H2O'], 'cond', EST, ESC, `${st(acid)} + ${st(alc)} <=> ${st(e)} + H2O`, NEED_EST,
    'Reversible and slow. The –OH of the acid and the H of the alcohol leave as water.');
}
for (const acl in ACID_OF) {
  const acid = ACID_OF[acl];
  for (const alc in ALKYL) {
    const e = ester(acid, alc);
    grx(acl, alc, [e], ['HCl'], 'cond', AE, 'room temperature, dry', `${st(acl)} + ${st(alc)} -> ${st(e)} + HCl`, NEED_DRY_RT,
      CP[alc].cls === 'phenol' ? 'Phenols don’t esterify with carboxylic acids, but acyl chlorides work. Steamy fumes of HCl.' : 'Fast and irreversible. Steamy fumes of HCl.');
  }
  const a0 = amide(acid, null);
  grx(acl, 'nh3', [a0], ['NH4Cl'], 'cond', AE, 'conc. aqueous NH3, room temperature', `${st(acl)} + 2NH3 -> ${st(a0)} + NH4Cl`, NEED_RT, 'The second NH₃ neutralises the HCl formed.');
  for (const am in AMINE) {
    const a1 = amide(acid, am);
    grx(acl, am, [a1], ['HCl'], 'cond', AE, 'room temperature', `${st(acl)} + ${st(am)} -> ${st(a1)} + HCl`, NEED_RT, 'A primary amine gives an N-substituted amide.');
  }
}
// Ethanoic anhydride + any alcohol/phenol → ethanoate ester + ethanoic acid; + any primary amine → N-substituted ethanamide!
for (const alc in ALKYL) {
  const e = ester('acoh', alc);
  grx('acanh', alc, [e, 'acoh'], [], 'cond', AE, 'warm / room temperature', `(CH3CO)2O + ${st(alc)} -> ${st(e)} + CH3COOH`, NEED_RT_WARM,
    'Safer, cheaper industrial acylation than ethanoyl chloride (no corrosive HCl fumes — makes ethanoic acid instead).');
}
for (const am in AMINE) {
  const a1 = amide('acoh', am);
  grx('acanh', am, [a1, 'acoh'], [], 'cond', AE, 'warm / room temperature', `(CH3CO)2O + ${st(am)} -> ${st(a1)} + CH3COOH`, NEED_RT_WARM,
    'Acylates the amine cleanly without HCl fumes.');
}
for (const [e, [acid, alc]] of ESTER_OF) {
  const ph = CP[alc].cls === 'phenol', s = salt(acid);
  grx(e, 'hcl', [acid, alc], [], 'cond', 'Hydrolysis (acid)', 'dilute HCl, heat under reflux', `${st(e)} + H2O <=> ${st(acid)} + ${st(alc)}`, NEED_REFLUX, 'Reversible, so hydrolysis is incomplete.');
  grx(e, 'naoh', ph ? [s, 'naphenox'] : [s, alc], ph ? ['H2O'] : [], 'cond', 'Hydrolysis (alkaline)', 'NaOH(aq), heat under reflux',
    ph ? `${st(e)} + 2NaOH -> ${st(s)} + ${st('naphenox')} + H2O` : `${st(e)} + NaOH -> ${st(s)} + ${st(alc)}`, NEED_REFLUX,
    ph ? 'Goes to completion; phenol ends up as sodium phenoxide too.' : 'Goes to completion. Acidify afterwards to get the free acid.');
}
for (const acid in ACYL) {
  const s = salt(acid);
  grx(acid, 'naoh', [s], ['H2O'], 'acid', 'Neutralisation', 'room temperature', `${st(acid)} + NaOH -> ${st(s)} + H2O`, NEED_RT_WARM, 'Carboxylic acid neutralised by alkali.');
  grx(acid, 'na2co3', [s], ['CO2', 'H2O'], 'acid', 'Neutralisation', 'room temperature', `${st(acid)} + NaHCO3 -> ${st(s)} + CO2 + H2O`, NEED_RT, 'Effervescence of CO₂: test for carboxylic acids.');
  grx(s, 'hcl', [acid], ['NaCl'], 'acid', 'Acid–base (protonation)', 'room temperature', `${st(s)} + HCl -> ${st(acid)} + NaCl`, NEED_RT, 'Stronger acid releases the weaker carboxylic acid.');
}
for (const am in AMINE) {
  const s = amSalt(am);
  grx(am, 'hcl', [s], [], 'acid', 'Acid–base', 'room temperature', `${st(am)} + HCl -> ${st(s)}`, NEED_RT, 'The lone pair on N accepts H⁺.');
  grx(s, 'naoh', [am], ['NaCl', 'H2O'], 'acid', 'Acid–base', 'room temperature', `${st(s)} + NaOH -> ${st(am)} + NaCl + H2O`, NEED_RT_WARM, 'Strong base frees the amine from its salt.');
}

// Compute by-products for hand-written reactions
RX.slice(0, CORE_HAND).forEach((r) => {
  const rhs = r.eq[r.eq.length - 1].split(/->|<=>/)[1] || '', ps = new Set(r.p.map(st));
  r.by = rhs.split(' + ').map((t) => t.trim().replace(/^\d+(?=[A-Z])/, '')).filter((t) => t && !ps.has(t) && !BY_SKIP.has(t));
});

/* Specific "no reaction" explanations (order-free keys) */
export const NOREACT: Record<string, string> = {
  'benzene|hbr': 'No reaction. Benzene does not undergo electrophilic addition — that would destroy the delocalised ring.',
  'benzene|hi': 'No reaction. Benzene resists electrophilic addition.',
  'benzene|kmno4': 'No reaction. Benzene is not oxidised by manganate(VII): no C=C or alkyl side chain.',
  'clme|kohalc': 'No reaction. There is no adjacent carbon carrying an H to eliminate.',
  'brme|kohalc': 'No reaction. There is no adjacent carbon carrying an H to eliminate.',
  'ime|kohalc': 'No reaction. There is no adjacent carbon carrying an H to eliminate.',
  'meoh|h2so4': 'No reaction. Methanol has only one carbon, so it cannot form a C=C.',
  'phoh|na2co3': 'No reaction. Phenol is too weak an acid to release CO₂ from NaHCO₃ — this tells it apart from carboxylic acids.',
  'phoh|cr': 'No reaction. Phenol is not oxidised like an alcohol: the dichromate stays orange.',
  'brbz|naoh': 'No reaction. The C–Br bond in bromobenzene is strengthened by overlap with the ring, so OH⁻ cannot substitute it.',
  'clbz|naoh': 'No reaction. The C–Cl bond in chlorobenzene is strengthened by overlap with the ring.',
  'brbz|kcn': 'No reaction. The C–Br bond in bromobenzene resists nucleophilic substitution.',
  'brbz|nh3': 'No reaction. The C–Br bond in bromobenzene resists nucleophilic substitution.',
};
['tbuoh', 'mb2ol'].forEach((a) => (NOREACT[a + '|cr'] = 'No reaction. A tertiary alcohol has no H on the carbon carrying –OH, so it cannot be oxidised: the dichromate stays orange.'));
['acetone', 'butanone', 'pent2one', 'pent3one', 'hex2one', 'hept2one', 'oct2one', 'acph', 'propph'].forEach((a) => {
  NOREACT[a + '|cr'] = 'No reaction. Ketones resist oxidation by dichromate.';
  NOREACT[a + '|tollens'] = 'No reaction. Ketones are not oxidised by Tollens’ reagent (no silver mirror).';
});
['acoh', 'pacoh', 'buoh', 'peoh', 'hxoh', 'hpoh', 'ocoh', 'bzoh', 'mecn', 'etcn', 'prcn', 'bucn', 'hxcn', 'hpcn', 'occn'].forEach((a) => {
  NOREACT[a + '|nabh4'] = 'No reaction. NaBH₄ is too mild to reduce carboxylic acids or nitriles — use LiAlH₄ in dry ether instead.';
});
['mgme', 'mget', 'mgpr', 'mgbu', 'mgpe', 'mghx', 'mghp', 'mgoc', 'mgph'].forEach((a) => ['naoh', 'hcl'].forEach((r) => (NOREACT[a + '|' + r] = 'The Grignard reagent is destroyed by water/acid: it is protonated to the hydrocarbon. Keep Grignard reactions dry.')));

/* For unknown combos: does this reagent touch this class at all? */
export const REACTS: Record<string, ClassId[]> = {
  cl2: ['alkane', 'alkene', 'arene'], br2: ['alkane', 'alkene', 'arene', 'phenol'], hbr: ['alkene'], hi: ['alkene'],
  kbr: ['alc1', 'alc2', 'alc3'], ki: ['alc1', 'alc2', 'alc3'], pcl5: ['alc1', 'alc2', 'alc3', 'acid', 'diol', 'phenol'], socl2: ['alc1', 'alc2', 'alc3', 'acid'],
  cr: ['alc1', 'alc2', 'ald'], kmno4: ['alkene', 'arene'], tollens: ['ald'], nabh4: ['ald', 'ket'], lialh4: ['ald', 'ket', 'acid', 'nitrile', 'hnitrile'],
  h2: ['alkene', 'arene', 'nitrile'], snhcl: ['nitroarene'],
  naoh: ['halo', 'ester', 'acid', 'phenol', 'acylcl', 'salt', 'aminoacid'], kohalc: ['halo'], hcl: ['alkene', 'alc3', 'amine', 'nitrile', 'hnitrile', 'ester', 'salt', 'aminoacid'],
  na2co3: ['acid'], h2so4: ['alc1', 'alc2', 'alc3'], water: ['alkene', 'acylcl', 'anhydride', 'grignard'],
  kcn: ['halo'], hcn: ['ald', 'ket'], nh3: ['halo', 'acylcl', 'anhydride'],
  hno3: ['arene', 'phenol'], hno2: ['amine'], mg: ['halo', 'haloarene'], co2: ['grignard'], poly: ['alkene'],
};

/* ===== Identification tests ===== */
export const TESTS: Test[] = [
  { id: 'brw', n: 'Bromine water', f: 'Br2(aq)', proc: 'Shake with a few drops of bromine water.', pos: 'Alkenes (C=C) and phenols', obs: 'Orange → colourless (phenol also gives a white precipitate)', from: '#e58a2c' },
  { id: 'crox', n: 'Acidified dichromate(VI)', f: 'K2Cr2O7 / H^+', proc: 'Warm with acidified potassium dichromate(VI).', pos: 'Primary and secondary alcohols, aldehydes', obs: 'Orange → green', from: '#ef8a1c' },
  { id: 'dnph', n: '2,4-DNPH (Brady’s reagent)', f: '2,4-DNPH', proc: 'Add a few drops of 2,4-dinitrophenylhydrazine.', pos: 'Aldehydes and ketones (C=O)', obs: 'Yellow–orange precipitate', from: '#f3cf6a' },
  { id: 'tollens', n: 'Tollens’ reagent', f: '[Ag(NH3)2]^+', proc: 'Warm in a water bath with Tollens’ reagent.', pos: 'Aldehydes', obs: 'Silver mirror on the glass', from: '#e9eef0' },
  { id: 'fehling', n: 'Fehling’s solution', f: 'Cu^2+ (aq), alkaline', proc: 'Warm with Fehling’s (or Benedict’s) solution.', pos: 'Aliphatic aldehydes', obs: 'Blue solution → brick-red precipitate', from: '#2f78d0' },
  { id: 'iodo', n: 'Iodoform test', f: 'I2 / NaOH(aq)', proc: 'Warm with iodine in sodium hydroxide solution.', pos: 'CH3CO– groups and CH3CH(OH)– groups', obs: 'Pale yellow precipitate of CHI₃ (antiseptic smell)', from: '#f1e3a6' },
  { id: 'carb', n: 'Sodium hydrogencarbonate', f: 'NaHCO3', proc: 'Add sodium hydrogencarbonate.', pos: 'Carboxylic acids', obs: 'Effervescence: CO₂ turns limewater milky', from: '#e9eef0' },
  { id: 'pcl5', n: 'Phosphorus(V) chloride', f: 'PCl5', proc: 'Add a little solid PCl₅ (fume cupboard).', pos: '–OH groups (alcohols, carboxylic acids)', obs: 'Steamy white fumes of HCl', from: '#e9eef0' },
  { id: 'agno3', n: 'Hydrolysis + AgNO₃', f: 'NaOH, HNO3, AgNO3', proc: 'Warm with NaOH(aq), acidify with dilute HNO₃, then add AgNO₃(aq).', pos: 'Halogenoalkanes and acyl chlorides', obs: 'White (Cl), cream (Br) or yellow (I) precipitate', from: '#e9eef0' },
  { id: 'litmus', n: 'Damp litmus in the vapour', f: 'litmus', proc: 'Hold damp red and blue litmus paper in the vapour.', pos: 'Amines (red → blue); acids (blue → red)', obs: 'Red litmus turns blue', from: '#e9eef0' },
  { id: 'smell', n: 'Smell (waft gently)', f: 'waft', proc: 'Waft the vapour carefully towards your nose.', pos: 'Esters (fruity), amines (fishy)', obs: 'Sweet, fruity smell', from: '#e9eef0' },
];
const IODO = new Set<string>(['etoh', 'mecho', 'p2ol', 'acetone', 'butanone', 'pent2one', 'hex2one', 'hept2one', 'oct2one', 'b2ol', 'pe2ol', 'hx2ol', 'hp2ol', 'oc2ol', 'phetoh', 'acph']);
const SMELL: Partial<Record<ClassId, string>> = { ester: 'Sweet, fruity smell', amine: 'Fishy smell', acid: 'Sharp, vinegary smell', acylcl: 'Choking — fumes in moist air', ald: 'Sharp, pungent smell' };
export const UNKNOWNS = ['chxe', 'chx', 'but1', 'pent1', 'hex1', 'etoh', 'p1ol', 'b1ol', 'hx1ol', 'oc1ol', 'p2ol', 'b2ol', 'pe2ol', 'pe3ol', 'hx2ol', 'tbuoh', 'mecho', 'etcho', 'prcho', 'hxcho', 'bzald', 'acetone', 'butanone', 'pent2one', 'pent3one', 'hex2one', 'oct2one', 'acoh', 'pacoh', 'buoh', 'hxoh', 'ocoh', 'meoac', 'etoac', 'buoac', 'phoh', 'br1p', 'br1b', 'br1hx', 'cltb', 'iet', 'i1b', 'accl', 'prnh2', 'bunh2', 'hxnh2'];

export function testResult(id: string, t: string): TestResult {
  const C = CP[id], k = C.cls, alc = k === 'alc1' || k === 'alc2' || k === 'alc3' || k === 'diol';
  const R = (pos: boolean, obs: string, vis: TestVis = {}): TestResult => ({ pos, obs, vis });
  switch (t) {
    case 'brw':
      if (k === 'phenol') return R(true, 'Decolourised, white precipitate', { to: '#eef2f3', ppt: '#fbfbf7' });
      if (k === 'alkene') return R(true, 'Orange → colourless', { to: '#eef2f3' });
      return R(false, 'Stays orange');
    case 'crox':
      if (k === 'alc1' || k === 'alc2' || k === 'ald') return R(true, 'Orange → green', { to: '#3e9c62' });
      return R(false, 'Stays orange');
    case 'dnph':
      if (k === 'ald' || k === 'ket') return R(true, 'Yellow–orange precipitate', { ppt: '#ef8f16' });
      return R(false, 'No precipitate');
    case 'tollens':
      if (k === 'ald') return R(true, 'Silver mirror forms', { mirror: true });
      return R(false, 'No change');
    case 'fehling':
      if (k === 'ald' && id !== 'bzald') return R(true, 'Blue → brick-red precipitate', { to: '#c49384', ppt: '#b2442a' });
      return R(false, 'Stays blue');
    case 'iodo':
      if (IODO.has(id)) return R(true, 'Pale yellow precipitate (CHI₃)', { to: '#f5efd6', ppt: '#f0d84e' });
      return R(false, 'No precipitate');
    case 'carb':
      if (k === 'acid') return R(true, 'Effervescence (CO₂)', { bubbles: true });
      if (k === 'acylcl') return R(true, 'Effervescence (it hydrolyses to acids)', { bubbles: true, fumes: true });
      return R(false, 'No effervescence');
    case 'pcl5':
      if (alc || k === 'acid' || k === 'phenol') return R(true, 'Steamy white fumes (HCl)', { fumes: true });
      return R(false, 'No fumes');
    case 'agno3': {
      if (k === 'acylcl') return R(true, 'White precipitate (AgCl), immediately', { ppt: '#f8f8f5' });
      if (k === 'halo') {
        const X = C.st.match(/Cl|Br|I/)![0];
        return X === 'Cl' ? R(true, 'White precipitate (AgCl)', { ppt: '#f8f8f5' }) : X === 'Br' ? R(true, 'Cream precipitate (AgBr)', { ppt: '#eee0b8' }) : R(true, 'Yellow precipitate (AgI)', { ppt: '#f0d64a' });
      }
      return R(false, 'No precipitate');
    }
    case 'litmus':
      if (k === 'amine') return R(true, 'Red litmus → blue', { paper: ['#d65a5a', '#4a73cf'] });
      if (k === 'acid' || k === 'acylcl') return R(true, 'Blue litmus → red', { paper: ['#4a73cf', '#d65a5a'], fumes: k === 'acylcl' });
      return R(false, 'No change to either paper', { paper: ['#d65a5a', '#d65a5a'] });
    case 'smell':
      if (SMELL[k]) return R(k === 'ester' || k === 'amine', SMELL[k]!, { waft: true });
      return R(false, 'No distinctive smell', { waft: true });
  }
  return R(false, '');
}

/* ===== Flowcharts (routes maps) ===== */
export const FLOWS: Flow[] = [
  { id: 'aliphatic', title: 'Aliphatic routes', blurb: 'Functional-group interconversions you need for multi-step syntheses.',
    nodes: {
      alkane: [0, 0, 'Alkane', 'R–H'], nitrile: [2, 0, 'Nitrile', 'R–C≡N'], amine: [3, 0, 'Amine', 'R–NH₂'], amide: [4, 0, 'Amide', 'R–CONH₂'], acylcl: [5, 0, 'Acyl chloride', 'R–COCl'],
      halo: [1, 1, 'Halogenoalkane', 'R–X'], ald: [3, 1, 'Aldehyde', 'R–CHO'], acid: [4, 1, 'Carboxylic acid', 'R–COOH'],
      alkene: [0, 2, 'Alkene', 'C=C'], alcohol: [2, 2, 'Alcohol', 'R–OH'], hn: [4, 2, 'Hydroxynitrile', 'R₂C(OH)CN'], ester: [5, 2, 'Ester', 'R–COOR′'],
      diol: [1, 3, 'Diol', 'HO–C–C–OH'], ket: [3, 3, 'Ketone', 'R–CO–R′'], salt: [5, 3, 'Carboxylate salt', 'R–COO⁻Na⁺'],
      poly: [0, 4, 'Poly(alkene)', '–[C–C]n–'], grig: [2, 4, 'Grignard', 'R–MgBr'],
    },
    edges: [
      ['alkane', 'halo', 'X2', 'UV', 'subst'],
      ['alkene', 'alkane', 'H2', 'Ni, 150 °C', 'addn'],
      ['alkene', 'halo', 'HX', 'RT', 'addn'],
      ['halo', 'alkene', 'KOH(eth)', 'reflux', 'elim'],
      ['alkene', 'alcohol', 'H2O', 'H3PO4, heat', 'addn'],
      ['alcohol', 'alkene', 'conc. H2SO4', 'heat', 'elim'],
      ['alkene', 'diol', 'KMnO4/H^+', 'RT', 'redox'],
      ['alkene', 'poly', 'Initiator', 'heat, P', 'addn'],
      ['halo', 'alcohol', 'NaOH(aq)', 'reflux', 'subst'],
      ['alcohol', 'halo', 'KBr/KI/SOCl2', 'cat / dry', 'subst'],
      ['halo', 'nitrile', 'KCN(eth)', 'reflux', 'subst'],
      ['halo', 'amine', 'NH3', 'warm', 'subst'],
      ['halo', 'grig', 'Mg', 'dry, reflux', 'redox'],
      ['alcohol', 'ald', 'Cr2O7^2-/H^+', '1°, distil', 'redox'],
      ['ald', 'alcohol', 'NaBH4 / LiAlH4', '', 'redox'],
      ['alcohol', 'ket', 'Cr2O7^2-/H^+', '2°, heat', 'redox'],
      ['ket', 'alcohol', 'NaBH4 / LiAlH4', '', 'redox'],
      ['ald', 'acid', 'Cr2O7^2-/H^+', 'reflux', 'redox'],
      ['alcohol', 'acid', 'Cr2O7^2-/H^+', '1°, reflux', 'redox'],
      ['acid', 'alcohol', 'LiAlH4', 'dry', 'redox'],
      ['ald', 'hn', 'HCN/KCN', 'RT', 'addn'],
      ['ket', 'hn', 'HCN/KCN', 'RT', 'addn'],
      ['hn', 'acid', 'HCl(aq)', 'reflux', 'cond'],
      ['nitrile', 'acid', 'HCl(aq)', 'reflux', 'cond'],
      ['nitrile', 'amine', 'LiAlH4 or H2/Ni', '', 'redox'],
      ['acid', 'acylcl', 'PCl5 / SOCl2', 'dry', 'subst'],
      ['acylcl', 'acid', 'H2O', 'RT', 'cond'],
      ['acid', 'ester', 'R′OH', 'H2SO4, reflux', 'cond'],
      ['ester', 'acid', 'HCl(aq)', 'reflux', 'cond'],
      ['acylcl', 'ester', 'R′OH', 'dry, RT', 'cond'],
      ['acylcl', 'amide', 'NH3 / amine', 'RT', 'cond'],
      ['ester', 'salt', 'NaOH(aq)', 'reflux', 'cond'],
      ['grig', 'alcohol', 'C=O', 'dry', 'addn'],
      ['grig', 'acid', 'CO2', 'dry', 'addn'],
    ] },
  { id: 'aromatic', title: 'Aromatic routes', blurb: 'Benzene keeps its ring: it substitutes rather than adds.',
    nodes: {
      nitrobz: [1, 0, null, null, 'nitrobz'], phnh2: [2, 0, null, null, 'phnh2'], diaz: [3, 0, null, null, 'diaz'], azo: [4, 0, null, null, 'azo'],
      tol: [1, 1, null, null, 'tol'], nphenam: [2, 1, null, null, 'nphenam'], phoh: [3, 1, null, null, 'phoh'], tbp: [4, 1, null, null, 'tbp'],
      benzene: [0, 2, null, null, 'benzene'], brbz: [1, 2, null, null, 'brbz'], mgph: [2, 2, null, null, 'mgph'], bzoh: [3, 2, null, null, 'bzoh'], bzcl: [4, 2, null, null, 'bzcl'],
      acph: [1, 3, null, null, 'acph'], phetoh: [2, 3, null, null, 'phetoh'],
      chx: [0, 4, null, null, 'chx'],
    },
    edges: [
      ['benzene', 'nitrobz', 'HNO3', 'H2SO4, warm', 'subst'],
      ['nitrobz', 'phnh2', 'Sn/HCl', 'reflux', 'redox'],
      ['phnh2', 'diaz', 'NaNO2/HCl', '< 10 °C', 'cond'],
      ['diaz', 'azo', 'phenol', '< 10 °C', 'subst'],
      ['phnh2', 'nphenam', 'CH3COCl', 'RT', 'cond'],
      ['benzene', 'tol', 'CH3Cl', 'AlCl3, dry', 'subst'],
      ['tol', 'bzoh', 'KMnO4/H^+', 'reflux', 'redox'],
      ['benzene', 'brbz', 'Br2', 'FeBr3', 'subst'],
      ['brbz', 'mgph', 'Mg', 'dry, reflux', 'redox'],
      ['mgph', 'bzoh', 'CO2', 'dry', 'addn'],
      ['mgph', 'phetoh', 'CH3CHO', 'dry', 'addn'],
      ['bzoh', 'bzcl', 'PCl5 / SOCl2', 'dry', 'subst'],
      ['benzene', 'acph', 'CH3COCl', 'AlCl3, dry', 'subst'],
      ['acph', 'phetoh', 'NaBH4 / LiAlH4', '', 'redox'],
      ['phoh', 'tbp', 'Br2', 'RT, no cat', 'subst'],
      ['benzene', 'chx', 'H2', 'Ni, reflux', 'addn'],
    ] },
];

/* ===== Preparation ===== */
export const TECH: Technique[] = [
  { id: 'reflux', n: 'Heating under reflux', app: 'reflux', what: 'A vertical condenser on top of a round-bottomed flask, heated with an electric heater or water bath.',
    why: 'Volatile reactants and products condense and drip back, so the mixture can be heated for a long time without losing material or boiling dry.',
    tips: ['Water in at the bottom of the condenser, out at the top', 'Add anti-bumping granules for smooth boiling', 'Never stopper the top: a closed system could explode', 'Use an electric heater or water bath — organic liquids are flammable'] },
  { id: 'distil', n: 'Simple distillation', app: 'distil', what: 'Heat the mixture; the vapour passes a thermometer at the side arm into a sloping condenser and a receiver.',
    why: 'Separates a volatile liquid from less volatile substances. Collect the fraction that boils close to the product’s boiling temperature.',
    tips: ['Thermometer bulb level with the side arm', 'Water in at the lower end of the condenser', 'Cool the receiver in ice for very volatile products (e.g. ethanal)', 'Use to remove a product as it forms (aldehyde)'] },
  { id: 'sepfun', n: 'Separating funnel (solvent extraction & washing)', app: 'sepfun', what: 'Shake two immiscible liquids together, let them settle into layers, and run the lower one off through the tap.',
    why: 'Removes water-soluble impurities. Washing with NaHCO₃ or Na₂CO₃ solution removes acid; washing with water removes soluble salts.',
    tips: ['Invert and open the tap often to release pressure (CO₂ when washing with carbonate)', 'The denser layer is at the bottom — check densities', 'Remove the stopper before running off the lower layer'] },
  { id: 'dry', n: 'Drying a liquid', app: null, what: 'Add an anhydrous drying agent, e.g. anhydrous MgSO₄, Na₂SO₄ or CaCl₂, and swirl.',
    why: 'Removes traces of water. Keep adding until the liquid turns from cloudy to clear and some solid moves freely. Then decant or filter off the solid.',
    tips: ['Cloudy → clear means dry', 'Anhydrous CaCl₂ also absorbs alcohols', 'Decant or filter before distilling'] },
  { id: 'recryst', n: 'Recrystallisation', app: null, what: 'Dissolve the impure solid in the minimum volume of hot solvent, filter hot, then cool to crystallise.',
    why: 'The product crystallises as the solution cools; soluble impurities stay dissolved because they are present in small amounts. Insoluble impurities are removed by the hot filtration.',
    tips: ['Minimum hot solvent → maximum recovery', 'Product should be very soluble hot and only slightly soluble cold', 'Cool slowly for purer, larger crystals'] },
  { id: 'buchner', n: 'Filtration under reduced pressure', app: 'buchner', what: 'A Büchner funnel on a side-arm (Büchner) flask connected to a vacuum pump.',
    why: 'Separates crystals from the liquid quickly and leaves them fairly dry. Wash with a little ice-cold solvent to remove surface impurities.',
    tips: ['Wet the filter paper with solvent first so it seals', 'Wash with a small amount of ice-cold solvent', 'Disconnect the vacuum before turning the pump off'] },
  { id: 'mp', n: 'Melting temperature', app: null, what: 'Heat a little of the dry solid in a sealed capillary tube in a melting-point apparatus.',
    why: 'A pure solid melts sharply (over 1–2 °C) at its data-book value. Impurities lower the melting temperature and make it melt over a range.',
    tips: ['Sharp + matches data value → pure', 'Lower and over a range → impure', 'Heat slowly near the expected value'] },
  { id: 'bp', n: 'Boiling temperature', app: null, what: 'Distil the liquid and read the steady thermometer value while it distils.',
    why: 'A pure liquid boils at a fixed temperature. Collect within a narrow range (± ~2 °C) of the data value.',
    tips: ['Read when the temperature is steady', 'A narrow range means a purer fraction'] },
];
export const PREPS: Prep[] = [
  { id: 'cltb', n: '2-chloro-2-methylpropane', kind: 'Liquid · from a tertiary alcohol', cid: 'cltb', steps: [
    ['Shake 2-methylpropan-2-ol with concentrated HCl in a separating funnel for ~20 minutes, often releasing the pressure.', 'Substitution (SN1) is fast at room temperature for a tertiary alcohol.'],
    ['Let the layers separate; run off and discard the lower aqueous layer.', 'The product is less dense than water, so it is the upper organic layer.'],
    ['Add sodium hydrogencarbonate solution, shake (releasing CO₂ pressure) and discard the aqueous layer.', 'Neutralises and removes leftover acid.'],
    ['Wash with distilled water and discard the aqueous layer.', 'Removes remaining water-soluble impurities.'],
    ['Run the organic layer into a dry flask and add anhydrous sodium sulfate; swirl until clear.', 'Removes dissolved water.'],
    ['Decant into a distillation flask and distil, collecting the fraction at 49–53 °C.', 'Purifies the product (boiling temperature ≈ 51 °C).'],
  ] },
  { id: 'ester', n: 'Ethyl ethanoate', kind: 'Liquid · esterification', cid: 'etoac', steps: [
    ['Mix ethanol and ethanoic acid in a round-bottomed flask; add concentrated sulfuric acid slowly with cooling, plus anti-bumping granules.', 'H₂SO₄ is the catalyst; adding it slowly controls the heat released.'],
    ['Heat under reflux for about 15 minutes.', 'The reaction is slow; reflux stops volatile reactants and product escaping.'],
    ['Rearrange the apparatus and distil off the crude ester.', 'Separates the volatile ester from the acid catalyst and less volatile material.'],
    ['Shake the distillate with sodium carbonate solution in a separating funnel, releasing the pressure; discard the aqueous layer.', 'Removes acidic impurities (ethanoic and sulfuric acid) as CO₂ fizzes off.'],
    ['Shake with concentrated calcium chloride solution and discard the aqueous layer.', 'Removes unreacted ethanol.'],
    ['Dry with anhydrous calcium chloride until the liquid is clear.', 'Removes water.'],
    ['Redistil, collecting the fraction at 74–79 °C.', 'Pure ethyl ethanoate boils at 77 °C.'],
  ] },
  { id: 'ethanal', n: 'Ethanal', kind: 'Liquid · partial oxidation', cid: 'mecho', steps: [
    ['Heat acidified potassium dichromate(VI) in a flask set up for distillation.', 'The oxidising agent is ready; the apparatus lets product escape at once.'],
    ['Add ethanol dropwise from a tap funnel into the hot oxidising mixture.', 'Oxidising agent is in excess at every moment, but the aldehyde forms in small amounts.'],
    ['Distil off the ethanal as soon as it forms.', 'Removing it prevents further oxidation to ethanoic acid (ethanal boils at 21 °C).'],
    ['Collect the distillate in a receiver cooled in ice.', 'Ethanal is very volatile; cooling stops it evaporating.'],
  ] },
  { id: 'solid', n: 'Purifying an organic solid', kind: 'Solid · e.g. aspirin, N-phenylethanamide', cid: 'nphenam', steps: [
    ['Dissolve the crude solid in the minimum volume of hot solvent.', 'A saturated hot solution gives the maximum yield of crystals on cooling.'],
    ['Filter the hot solution through a pre-warmed funnel.', 'Removes insoluble impurities; warming stops crystals forming in the funnel.'],
    ['Leave the filtrate to cool slowly, then stand it in ice.', 'The product crystallises; soluble impurities stay in solution.'],
    ['Filter the crystals under reduced pressure (Büchner funnel).', 'A fast separation that leaves the crystals fairly dry.'],
    ['Wash the crystals with a little ice-cold solvent.', 'Removes impurities on the surface without dissolving much product.'],
    ['Dry the crystals between filter papers or in a desiccator.', 'Removes solvent before weighing.'],
    ['Measure the melting temperature.', 'Sharp and close to the data value → pure.'],
  ] },
];

/* ================= logic ================= */
export const isCompound = (id: string) => id in CP;
export const rgName = (id: string) => (RG[id] ? chem(RG[id].f) : esc(CP[id].n));
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

export const CORE = RX.filter((r) => !r.gen);

/** Multi-map: the same (a, b) pair can yield different products under different bench conditions! */
const RXMAP = new Map<string, Reaction[]>();
for (const r of RX) {
  const k = r.a + '|' + r.b;
  const arr = RXMAP.get(k);
  if (arr) arr.push(r); else RXMAP.set(k, [r]);
}
export function findAllRx(x: string, y: string): Reaction[] {
  const a = RXMAP.get(x + '|' + y), b = RXMAP.get(y + '|' + x);
  if (a && b && x !== y) return [...a, ...b];
  return a || b || [];
}
export const findRx = (x: string, y: string) => findAllRx(x, y)[0] || null;

export function explore(start: string[], list: Reaction[] = CORE) {
  const depth = new Map<string, number>(), par = new Map<string, Reaction>();
  start.forEach((c) => depth.set(c, 0));
  for (let round = 1; round <= 9; round++) {
    const add = new Map<string, Reaction>();
    list.forEach((r) => {
      if (!depth.has(r.a) || depth.get(r.a)! >= round) return;
      if (CP[r.b] && (!depth.has(r.b) || depth.get(r.b)! >= round)) return;
      r.p.forEach((p) => { if (!depth.has(p) && !add.has(p)) add.set(p, r); });
    });
    if (!add.size) break;
    add.forEach((r, p) => { depth.set(p, round); par.set(p, r); });
  }
  return { depth, par };
}
export function route(target: string, ex: ReturnType<typeof explore>) {
  const out: Reaction[] = [], seen = new Set<number>();
  (function need(c: string) { const r = ex.par.get(c); if (!r) return; need(r.a); if (CP[r.b]) need(r.b); if (!seen.has(r.id)) { seen.add(r.id); out.push(r); } })(target);
  return out;
}
export const LABSET = new Set(explore(STARTERS).depth.keys());
export const LABRX = CORE.filter((r) => LABSET.has(r.a) && (RG[r.b] || LABSET.has(r.b)));

/* ---------- the bench: mandatory conditions and mixing ---------- */
export const BENCH0: Bench = { temp: 'rt', cat: null, uv: false, dry: false };
export const TEMPS = [['ice', 'Ice bath, below 10 °C', '< 10 °C'], ['rt', 'Room temperature', 'Room'], ['warm', 'Warm', 'Warm'],
  ['reflux', 'Heat under reflux', 'Reflux'], ['distil', 'Heat and distil', 'Distil']] as const;
export const CATS: [Cat, string][] = [['h2so4', 'conc. H2SO4'], ['h3po4', 'H3PO4'], ['ni', 'Ni'], ['pt', 'Pt'], ['fe', 'FeBr3 / Fe'], ['alcl3', 'AlCl3']];
const CATN = Object.fromEntries(CATS) as Record<Cat, string>;
const TEMPN = Object.fromEntries(TEMPS.map(([t, n]) => [t, n.charAt(0).toLowerCase() + n.slice(1)])) as Record<Temp, string>;
/** conc. H2SO4 dropped alongside two compounds still counts as an acid catalyst for esterification */
export const CATALYST_RG: Record<string, [Cat, Temp]> = { h2so4: ['h2so4', 'reflux'] };

interface Env { cats: Set<Cat>; temp: Temp; uv: boolean; dry: boolean }
const met = (n: Need, e: Env) =>
  (!n.cat || n.cat.some((c) => e.cats.has(c))) &&
  (!n.temp || n.temp.includes(e.temp)) &&
  (!n.uv || e.uv) &&
  (!n.dry || e.dry);

function fixes(n: Need, e: Env) {
  const out: string[] = [];
  if (n.cat && !n.cat.some((c) => e.cats.has(c))) out.push(`choose ${n.cat.slice(0, 2).map((c) => chem(CATN[c])).join(' or ')} under Catalyst`);
  if (n.temp && !n.temp.includes(e.temp)) out.push(`set Temperature to “${n.temp.slice(0, 2).map((t) => TEMPN[t]).join('” or “')}”`);
  if (n.uv && !e.uv) out.push('switch on UV light');
  if (n.dry && !e.dry) out.push('tick Dry');
  return `${esc(n.why)}<span class="fix">On the bench: ${out.join(', ')}, then press React.</span>`;
}

export function needText(n: Need) {
  return [n.cat ? chem(CATN[n.cat[0]]) + ' catalyst' : '', n.temp ? TEMPN[n.temp[0]] : '', n.uv ? 'UV light' : '', n.dry ? 'dry' : '']
    .filter(Boolean).join(', ');
}

export type Mix = { ok: true; r: Reaction; spect: string[] } | { ok: false; title: string; html: string };

export function mix(items: string[], bench: Bench): Mix {
  const cs = items.filter((i) => i[0] === 'c').map((i) => i.slice(2)), rs = items.filter((i) => i[0] === 'r').map((i) => i.slice(2));
  const no = (title: string, html: string): Mix => ({ ok: false, title, html });
  if (!cs.length) return no('No reaction', 'Reagents on their own have nothing to work on — add a compound.');
  if (cs.length > 2) return no('One step at a time', 'Three compounds in one flask is hard to follow. React two at a time, with a reagent or catalyst if it needs one.');
  const two = cs.length === 2;
  const env: Env = { cats: new Set(bench.cat ? [bench.cat] : []), temp: bench.temp, uv: bench.uv, dry: bench.dry };
  for (const r of rs) if (two && CATALYST_RG[r]) { const [c] = CATALYST_RG[r]; env.cats.add(c); }
  const pairs: [string, 'c' | 'r', string, 'c' | 'r'][] = [];
  if (two) pairs.push([cs[0], 'c', cs[1], 'c']);
  for (const r of rs) if (!(two && CATALYST_RG[r])) for (const c of cs) pairs.push([c, 'c', r, 'r']);
  const hits: Reaction[] = [], used: string[][] = [];
  let miss = '';
  for (const [x, , y] of pairs) {
    const t = tryPair(x, y, env);
    if (t.r) { if (!hits.includes(t.r)) { hits.push(t.r); used.push([x, y]); } }
    else if (t.miss && !miss) miss = t.miss;
  }
  if (hits.length === 1) {
    const u = used[0];
    return { ok: true, r: hits[0], spect: items.filter((i) => !u.includes(i.slice(2)) && !(two && CATALYST_RG[i.slice(2)] && i[0] === 'r')) };
  }
  if (hits.length > 1) return no('Two reactions compete', `${hits.map((r) => `<b>${productNames(r)}</b> (${needText(r.need)})`).join(' and ')} both match your current bench settings. Adjust the conditions or remove one item so only one reaction runs.`);
  if (miss) return no('Check the bench conditions', miss);
  const [x, kx, y, ky] = pairs[0];
  return no('No reaction', whyNot(x, kx, y, ky));
}

function tryPair(c: string, y: string, env: Env): { r?: Reaction; miss?: string } {
  const list = findAllRx(c, y);
  if (!list.length) return {};
  const matched = list.filter((r) => met(r.need, env));
  if (matched.length === 1) return { r: matched[0] };
  if (matched.length > 1) {
    // Prefer the most specific condition match (e.g., UV or catalyst explicitly set)
    const spec = (n: Need) => (n.uv ? 2 : 0) + (n.cat ? 2 : 0) + (n.dry ? 1 : 0) + (n.temp ? 1 : 0);
    matched.sort((a, b) => spec(b.need) - spec(a.need));
    return { r: matched[0] };
  }
  if (list.length === 1) return { miss: fixes(list[0].need, env) };
  // Multiple possible products depending on conditions (e.g. distil vs reflux for 1° alcohol + Cr2O7^2-, or UV vs FeBr3 for tol + Br2)
  const opts = list.map((r) => `<b>${productNames(r)}</b>: ${needText(r.need)}`).join(' · or · ');
  return { miss: `Different bench conditions give different products here: ${opts}.<span class="fix">Set the conditions you want on the bench, then press React.</span>` };
}

const PAIR_WHY: [ClassId[], ClassId[], string][] = [
  [['acid'], ['alc3'], 'Tertiary alcohols hardly esterify with carboxylic acids: hot acid dehydrates them to alkenes instead. Use an acyl chloride or ethanoic anhydride.'],
  [['acid'], ['phenol'], 'Phenols don’t form esters with carboxylic acids. Use an acyl chloride or ethanoic anhydride instead.'],
  [['acid'], ['diol'], 'Both –OH groups of a diol react with acid groups (forming a polyester with a dicarboxylic acid). This bench models single esters.'],
  [['acid'], ['amine'], 'A carboxylic acid and an amine only make a salt (acid–base). To make an amide, use an acyl chloride or anhydride with the amine.'],
  [['acid', 'acylcl', 'alc1', 'alc2', 'alc3'], ['ester'], 'An ester doesn’t react further with these. Hydrolyse it with dilute HCl or NaOH(aq) under reflux.'],
  [['ald', 'ket'], ['alc1', 'alc2', 'alc3'], 'Carbonyls and alcohols don’t react together in this course. To form a C–C bond to a carbonyl, use a Grignard reagent or HCN.'],
];

export function whyNot(x: string, kx: 'c' | 'r', y: string, ky: 'c' | 'r'): string {
  const n1 = NOREACT[x + '|' + y] || NOREACT[y + '|' + x];
  if (n1) return esc(n1);
  if (kx === 'c' && ky === 'c') {
    if (x === y) return `Two portions of ${esc(CP[x].n)} won’t react with each other. Add a reagent, or a different compound.`;
    const a = CP[x].cls, b = CP[y].cls;
    const w = PAIR_WHY.find(([p, q]) => (p.includes(a) && q.includes(b)) || (p.includes(b) && q.includes(a)));
    if (w) return esc(w[2]);
    return `${cap(esc(CP[x].n))} and ${esc(CP[y].n)} don’t react together in the Edexcel IAL course (or not in a way this bench can show). Try a reagent, or check the Codex.`;
  }
  const c = kx === 'c' ? x : y, r = kx === 'r' ? x : y, cls = CP[c].cls, list = REACTS[r] || [];
  if (list.includes(cls)) return `${cap(CLASSN[cls].toLowerCase())}s do react with ${rgName(r)}, but this bench can’t draw the product from ${esc(CP[c].n)} yet. Try another ${CLASSN[cls].toLowerCase()}.`;
  return `No reaction. ${rgName(r)} is used on ${list.map((k) => CLASSN[k].toLowerCase() + 's').join(', ') || 'other compounds'}.`;
}

export function rxPlain(r: Reaction): string {
  const with_ = RG[r.b] ? `${plain(RG[r.b].f)} (${plain(RG[r.b].n)})` : CP[r.b].n;
  return [`${CP[r.a].n} + ${with_} → ${[...r.p.map((p) => CP[p].n), ...r.by.map(plain)].join(' + ')}`, ...r.eq.map(plain), `Type: ${FAM[r.fam][0]} — ${r.mech}`, `Conditions: ${plain(r.cond)}`, r.note ? `Note: ${r.note}` : '']
    .filter(Boolean).join('\n');
}
export const productNames = (r: Reaction) => r.p.map((p) => CP[p].n).join(' + ');

/* ---------- synthesis challenges ---------- */
const FEED = ['C1', 'C2', 'C3', 'C4', 'C5', 'C6', 'ethene', 'propene', 'but1', 'pent1', 'hex1', 'hept1', 'oct1', 'benzene', 'phoh', 'etoh', 'bret', 'brme', 'p1ol', 'b1ol', 'hx1ol', 'p2ol', 'acetone', 'mecho', 'acoh', 'tbuoh', 'meoh'];
const NOT_TARGET = new Set<ClassId>(['salt', 'grignard']);
export type Difficulty = 'easy' | 'medium' | 'hard';
export function genChallenge(diff: Difficulty, avoid: string | null) {
  const [lo, hi] = { easy: [1, 2], medium: [2, 3], hard: [3, 6] }[diff];
  for (let t = 0; t < 400; t++) {
    const start = [pick(FEED)];
    if (Math.random() < 0.3) { const s2 = pick(FEED); if (!start.includes(s2)) start.push(s2); }
    const ex = explore(start);
    const cands = [...ex.depth.keys()].filter((c) => !start.includes(c) && !NOT_TARGET.has(CP[c].cls) && c !== avoid)
      .map((c) => [c, route(c, ex)] as const).filter(([, rt]) => rt.length >= lo && rt.length <= hi);
    if (cands.length) { const [c, rt] = pick(cands); return { start, target: c, sol: rt }; }
  }
  return { start: ['ethene'], target: 'etoac', sol: route('etoac', explore(['ethene'])) };
}
export function nextStep(bench: string[], target: string) {
  return route(target, explore(bench)).find((r) => bench.includes(r.a) && (RG[r.b] || bench.includes(r.b)));
}

/* ---------- identification ---------- */
// Immutable compound/test data: compute each signature and formula on demand,
// then reuse them on subsequent identification challenges.
const signatures = new Map<string, string>(), formulae = new Map<string, string>();
function sig(id: string) {
  let value = signatures.get(id);
  if (value === undefined) {
    value = TESTS.map((t) => testResult(id, t.id).obs).join('|');
    signatures.set(id, value);
  }
  return value;
}
function formula(id: string) {
  let value = formulae.get(id);
  if (value === undefined) { value = molFormula(CP[id].smi); formulae.set(id, value); }
  return value;
}
export function makeOpts(cid: string): string[] {
  const f = formula(cid), s = sig(cid), ORDER = Object.keys(CP);
  const pool = ORDER.filter((id) => id !== cid && !(['salt', 'grignard', 'polymer', 'diazonium'] as ClassId[]).includes(CP[id].cls) && sig(id) !== s);
  const iso = shuffle(pool.filter((id) => formula(id) === f));
  const fam = GROUPS.find((g) => g[2] && g[2].includes(CP[cid].cls));
  const near = shuffle(pool.filter((id) => !iso.includes(id) && UNKNOWNS.includes(id) && fam && fam[2]!.includes(CP[id].cls)));
  const rest = shuffle(pool.filter((id) => !iso.includes(id) && !near.includes(id) && UNKNOWNS.includes(id)));
  return shuffle([cid, ...[...iso, ...near, ...rest].slice(0, 3)]);
}
export const sampleCode = () => 'Sample ' + String.fromCharCode(65 + Math.floor(Math.random() * 26)) + '-' + (10 + Math.floor(Math.random() * 89));
export const TEST_EX: Record<string, string> = { brw: 'chxe', crox: 'etoh', dnph: 'acetone', tollens: 'mecho', fehling: 'mecho', iodo: 'acetone', carb: 'acoh', pcl5: 'etoh', agno3: 'br1p', litmus: 'prnh2', smell: 'etoac' };

/* ---------- codex self-test options ---------- */
export function rxQuizOptions(r: Reaction): string[] {
  const ans = productNames(r);
  const alts = shuffle(unique(CORE.filter((x) => x !== r && (x.a === r.a || x.fam === r.fam || CP[x.p[0]].cls === CP[r.p[0]].cls)).map(productNames)).filter((n) => n !== ans)).slice(0, 3);
  return shuffle([ans, ...alts]);
}
export function testQuizOptions(t: Test): string[] {
  return shuffle([t.pos, ...shuffle(TESTS.filter((x) => x !== t).map((x) => x.pos)).slice(0, 3)]);
}
