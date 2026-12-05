/* A subject's question bank: every checked question, compact, for the bank page to filter and sort. */
import type { APIRoute } from 'astro';
import { PAPER_SUBJECTS } from '../../../../data/paperSubjects';
import { bank } from '../../../../lib/papers/bankData';
import type { Subject } from '../../../../lib/papers/types';

export function getStaticPaths() {
  return PAPER_SUBJECTS.map((s) => ({ params: { subject: s.id } }));
}

export const GET: APIRoute = ({ params }) =>
  new Response(JSON.stringify(bank(params.subject as Subject)), { headers: { 'Content-Type': 'application/json' } });
