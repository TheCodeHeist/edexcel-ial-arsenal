/* The Formula & Data Booklet as the panel shows it (DataBooklet.svelte): four books, each a run of printed sections in
   the order of the real thing, with the page they are on and the papers they come with. What isn't given is a section
   of its own marked `learn`, so Exam Mode can take it away whole and the two are never mixed up. */
import { SUBJECTS } from './subjects';
import { MATHS_UNITS } from './mathsbooklet';
import {
  BIO_LEARN, BIO_PAPERS, CHEM_BOOKLET_PAPERS, CHEM_CONSTANTS, CHEM_ELECTRODE, CHEM_EXTRA_CONSTANTS, CHEM_INDICATORS, CHEM_IR,
  CHEM_LEARN, CHEM_PAPERS, ELEMENTS, PHYS_CONSTANTS, PHYS_EQNS, PHYS_EXTRA, PHYS_EXTRA_CONSTANTS, PHYS_PAPERS,
  type BookGroup, type ConstantItem,
} from './databooklet';

export type BookId = 'phys' | 'chem' | 'maths' | 'bio';
/** What a section holds, when it isn't plain rows. */
export type SectionKind = 'rows' | 'ir' | 'nmr' | 'pauling' | 'indicators' | 'electrode' | 'periodic' | 'tables';

export interface BookSection {
  id: string;
  title: string;
  /** Its name in the contents row. Left out for a section that sits under the one before it. */
  tab?: string;
  kind: SectionKind;
  /** The printed page, as the contents page of the real booklet gives it. */
  page?: string;
  given: readonly string[];
  learn?: boolean;
  /** The Pearson unit this section is for, so choosing a paper can go to it. */
  code?: string;
  note?: string;
  constants?: ConstantItem[];
  groups?: BookGroup[];
  /** Words a search should find it by, for a section that isn't rows. */
  words?: string;
}

const MATHS_PAPERS: readonly string[] = MATHS_UNITS.map((u) => u.code);
const names = (rows: { name: string }[]) => rows.map((r) => r.name).join(' ');

const PHYSICS: BookSection[] = [
  { id: 'p-data', title: 'Data', tab: 'Data', kind: 'rows', given: PHYS_PAPERS, constants: PHYS_CONSTANTS },
  ...PHYS_EQNS.map((u): BookSection => ({ id: `p-${u.unit}`, title: `Unit ${u.unit}: ${u.title}`, tab: `Unit ${u.unit}`, kind: 'rows', given: u.given, code: u.code, groups: u.groups })),
  { id: 'p-learn', title: 'Handy forms that aren’t printed', tab: 'Not given', kind: 'rows', given: [], learn: true, constants: PHYS_EXTRA_CONSTANTS, groups: PHYS_EXTRA,
    note: 'Pearson says you don’t have to memorise any Physics formula: if you need one that isn’t in the list, the question gives it. These follow from the list and save you time.' },
];

const CHEMISTRY: BookSection[] = [
  { id: 'c-const', title: 'Physical constants', tab: 'Constants', kind: 'rows', page: '6', given: CHEM_BOOKLET_PAPERS, constants: CHEM_CONSTANTS },
  { id: 'c-ir', title: 'Infrared spectroscopy', tab: 'Infrared', kind: 'ir', page: '7', given: CHEM_BOOKLET_PAPERS, groups: CHEM_IR },
  { id: 'c-nmr', title: 'Nuclear magnetic resonance', tab: 'NMR', kind: 'nmr', page: '8', given: CHEM_BOOKLET_PAPERS,
    words: 'nmr nuclear magnetic resonance chemical shift ppm tms tetramethylsilane proton carbon-13 1h 13c' },
  { id: 'c-en', title: 'Pauling electronegativities', tab: 'Electronegativity', kind: 'pauling', page: '9', given: CHEM_BOOKLET_PAPERS,
    words: 'pauling electronegativity electronegativities index' },
  { id: 'c-ind', title: 'Indicators', tab: 'Indicators', kind: 'indicators', page: '9', given: CHEM_BOOKLET_PAPERS,
    words: `indicator indicators ph range pkin ${names(CHEM_INDICATORS)}` },
  { id: 'c-e', title: 'Standard electrode potentials', tab: 'E° values', kind: 'electrode', page: '10', given: CHEM_BOOKLET_PAPERS, groups: [{ rows: CHEM_ELECTRODE }] },
  { id: 'c-pt', title: 'The Periodic Table of Elements', tab: 'Periodic Table', kind: 'periodic', page: '11', given: CHEM_PAPERS,
    words: `periodic table relative atomic mass proton number ${ELEMENTS.map((e) => `${e.name} ${e.sym}`).join(' ')}` },
  { id: 'c-learn', title: 'Not given: know these', tab: 'Not given', kind: 'rows', given: [], learn: true, constants: CHEM_EXTRA_CONSTANTS, groups: CHEM_LEARN,
    note: 'The Data Booklet has no equations at all. The numbers are the specification’s points.' },
];

const MATHS: BookSection[] = [
  ...MATHS_UNITS.flatMap((u): BookSection[] => [
    { id: `m-${u.badge}`, title: `${u.title}`, tab: u.badge, kind: 'rows', page: String(u.page), given: MATHS_PAPERS, code: u.code,
      note: [u.also && `May also need the formulae for ${u.also}.`, u.note].filter(Boolean).join(' ') || undefined,
      groups: u.sections.map((s) => ({ title: s.title, rows: s.items })) },
    ...(u.learn ? [{ id: `m-${u.badge}-learn`, title: `${u.badge}: not in the booklet, know these`, kind: 'rows' as const, given: [], learn: true, code: u.code,
      groups: [{ rows: u.learn }] }] : []),
  ]),
  { id: 'm-tables', title: 'Statistical tables', tab: 'Stat tables', kind: 'tables', page: '16–28', given: MATHS_PAPERS,
    words: 'statistical tables normal distribution percentage points binomial poisson cumulative chi squared χ² critical values correlation coefficient spearman random numbers' },
];

const BIOLOGY: BookSection[] = [
  { id: 'b-learn', title: 'Not given: know these', tab: 'Not given', kind: 'rows', given: [], learn: true, groups: BIO_LEARN,
    note: 'The numbers are the specification’s points.' },
];

export interface Book { id: BookId; name: string; sections: BookSection[]; papers: { code: string; name: string }[]; source: string; url?: string }

const papers = (codes: readonly string[], unit: (code: string) => string) => codes.map((code) => ({ code, name: unit(code) }));
const byNumber = (code: string) => `Unit ${code.slice(-1)}`;
const badge = (code: string) => SUBJECTS.find((s) => s.id === 'maths')!.units.find((u) => u.code === code)?.badge ?? code;

export const BOOKS: Record<BookId, Book> = {
  phys: { id: 'phys', name: 'Physics', sections: PHYSICS, papers: papers(PHYS_PAPERS, byNumber),
    source: 'List of data, formulae and relationships' },
  chem: { id: 'chem', name: 'Chemistry', sections: CHEMISTRY, papers: papers(CHEM_PAPERS, byNumber),
    source: 'IAL Chemistry Data Booklet, Issue 1' },
  maths: { id: 'maths', name: 'Maths', sections: MATHS, papers: papers(MATHS_PAPERS, badge),
    source: 'Mathematical Formulae and Statistical Tables, Issue 2' },
  bio: { id: 'bio', name: 'Biology', sections: BIOLOGY, papers: papers(BIO_PAPERS, byNumber), source: '' },
};

/** Is this given in the exam: in the chosen paper, or with none chosen, in any. */
export const isGiven = (given: readonly string[], paper: string) => (paper ? given.includes(paper) : given.length > 0);

/** "every paper", "Units 2, 4, 5": who gets it, for the label on a section. */
export function givenTo(given: readonly string[], book: Book): string {
  if (given.length === book.papers.length) return 'every paper';
  const units = book.papers.filter((p) => given.includes(p.code)).map((p) => p.name.replace('Unit ', ''));
  return `Unit${units.length > 1 ? 's' : ''} ${units.join(', ')}`;
}

/** What the student walks in to, in a sentence, for the chosen paper. */
export function whatYouGet(book: BookId, paper: string): string {
  if (book === 'phys') return paper ? `This list is printed at the back of every ${paper} paper.` : 'Printed at the back of every Physics paper, up to the unit you’re sitting.';
  if (book === 'maths') return paper === 'WDM11' ? 'You get the whole booklet, but D1 needs no formulae from it.' : 'You get this whole booklet in every Maths paper.';
  if (book === 'bio') return 'No data or formula sheet comes with a Biology paper. A formula you need is usually printed in the question.';
  if (!paper) return 'The Data Booklet comes with Units 2, 4 and 5. Every Chemistry paper has the Periodic Table on its back cover.';
  return CHEM_BOOKLET_PAPERS.includes(paper)
    ? `You get a clean copy of this Data Booklet in ${paper}, and the Periodic Table on the back cover too.`
    : `In ${paper} you get the Periodic Table only, on the back cover. The Data Booklet isn’t handed out.`;
}

/** The paper a page is about (its address has the unit's code in it), and the book for its subject. */
export function fromAddress(path: string): { book?: BookId; paper?: string } {
  const code = /\bw(?:ph|ch|bi|ma|fm|me|st|dm)\d\d/i.exec(path.replace(/_/g, '-'))?.[0].toUpperCase();
  const named = /^\/(?:papers\/)?(physics|chemistry|biology|maths)(?:\/|$)/.exec(path)?.[1];
  const book = named && ({ physics: 'phys', chemistry: 'chem', biology: 'bio', maths: 'maths' } as const)[named as 'physics'];
  const paper = code && book && BOOKS[book].papers.some((p) => p.code === code) ? code : undefined;
  return { book: book || undefined, paper };
}
