/* One unit's insights (lib/papers/insights.ts), fetched when a student picks the unit. */
import type { APIRoute } from 'astro';
import { PAPER_SUBJECTS } from '../../../../data/paperSubjects';
import { unitInsights, insightUnits } from '../../../../lib/papers/insightsData';
import type { Subject } from '../../../../lib/papers/types';

export function getStaticPaths() {
  return PAPER_SUBJECTS.flatMap((s) => insightUnits(s.id).map((u) => ({ params: { subject: s.id, unit: u.code } })));
}

export const GET: APIRoute = ({ params }) =>
  new Response(JSON.stringify(unitInsights(params.subject as Subject, params.unit!)), { headers: { 'Content-Type': 'application/json' } });
