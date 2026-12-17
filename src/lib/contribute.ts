/* Community contributions: links that open one of the GitHub issue forms (.github/ISSUE_TEMPLATE/) with the
   paper, part, topic and page already filled in. GitHub prefills a form's input and textarea fields from query
   parameters named after their ids. The bot and the maintainers take it from there: see /contribute/ and
   CONTRIBUTING.md. No server of ours is involved. */

export const REPO = 'https://github.com/TheCodeHeist/edexcel-ial-arsenal';
export const SITE = 'https://ial-arsenal.thecodeheist.is-a.dev';

export const isContributionProduction = (origin: string) =>
  origin === SITE || origin === 'https://edexcel-ial-arsenal.vercel.app';

type Form = 'correction' | 'resource' | 'mcq-explanation' | 'recall' | 'feedback';

export function suggestUrl(form: Form, fields: Record<string, string | undefined> = {}, title?: string): string {
  const q = new URLSearchParams({ template: `${form}.yml` });
  if (title) q.set('title', title);
  for (const [k, v] of Object.entries(fields)) if (v) q.set(k, v);
  return `${REPO}/issues/new?${q}`;
}

/** A real paper id (not a mock's key), e.g. WPH11_2019_01 or WPH14_2025_10_A. */
export const isPaperId = (id: string) => /^W[A-Z]{2}\d{2}_\d{4}_\d{2}(_[A-Z])?$/.test(id);

export const subjectOfPaper = (id: string) =>
  (id.startsWith('WPH') ? 'physics' : id.startsWith('WCH') ? 'chemistry' : id.startsWith('WBI') ? 'biology' : 'maths');

export const paperPage = (id: string, q?: number | string) =>
  `${SITE}/papers/${subjectOfPaper(id)}/${id.toLowerCase()}/${q !== undefined ? `#q${q}` : ''}`;

export function fixUrl(paper: string, label: string, q: number | string) {
  return suggestUrl('correction', { paper, part: label, page: paperPage(paper, q) }, `Fix: ${paper} ${label}`);
}

export function explainUrl(paper: string, label: string) {
  return suggestUrl('mcq-explanation', { paper, part: label }, `MCQ explanation: ${paper} ${label}`);
}

export function resourceUrl(subject: string, point: string) {
  return suggestUrl('resource', { subject: subject[0].toUpperCase() + subject.slice(1), points: point }, 'Resource: ');
}

export function recallUrl(resource: string, title: string) {
  return suggestUrl('recall', { resource }, `Recall: ${title}`);
}

/** Who to thank for something a contributor added: {name, github?} as written by pipeline/contribute.py. */
export interface Credit { name: string; github?: string }
