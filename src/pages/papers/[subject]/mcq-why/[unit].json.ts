/* Published MCQ explanations for a unit, keyed by `<paper>:<label>`, fetched lazily by MockPaper.svelte. */
import type { APIRoute } from 'astro';
import { PAPER_SUBJECTS } from '../../../../data/paperSubjects';
import { mcqUnits, mcqWhyForUnit } from '../../../../lib/papers/registry';
import type { Subject } from '../../../../lib/papers/types';

export function getStaticPaths() {
  const units = mcqUnits();
  return PAPER_SUBJECTS.flatMap((s) => s.units
    .filter((u) => units.has(u.code))
    .map((u) => ({ params: { subject: s.id, unit: u.code } })));
}

export const GET: APIRoute = ({ params }) =>
  new Response(JSON.stringify(mcqWhyForUnit(params.subject as Subject, params.unit!)), {
    headers: { 'Content-Type': 'application/json' },
  });
