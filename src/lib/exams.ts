/* The exam tracker's sums: which exams a student follows, what comes next and how long is left
   (src/components/exams/, dates in src/data/examDates.ts). Plain TypeScript with the time passed in, so
   scripts/test-exam-dates.mjs can try any day of the year.

   Time zones: an exam is on the date Pearson prints, wherever it's sat, so a date here is a plain calendar day and is
   never converted. "Days left" counts from today's date on the student's own clock. Start times are the student's own
   (from their school), in their local time too.

   What a student picks stays in their browser: arsenal-exams, { picked: ['jan-2027:WBI14'], times: { 'jan-2027':
   { morning: '09:00' } } }. It is in the backup file like everything else saved here. */
import { EXAM_SERIES, type ExamSeries } from '../data/examDates';
import { PAPER_SUBJECTS, type PaperSubject } from '../data/paperSubjects';
import { store } from './util';

export type Session = 'morning' | 'afternoon';
export interface Exam {
  id: string;        // 'jan-2027:WBI14'
  series: string;
  code: string;
  name: string;      // 'Biology Unit 4', 'Maths P3'
  badge: string;
  title: string;
  subject: PaperSubject;
  date: string;      // YYYY-MM-DD
  session: Session;
  minutes: number;
}
export interface Saved {
  picked: string[];
  times: Record<string, Partial<Record<Session, string>>>;
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const pad = (n: number) => String(n).padStart(2, '0');

/* ---------- days ---------- */

/** days since 1970 for a calendar date: whole numbers, so a clock change can't make a day 23 hours long */
const dayNumber = (iso: string) => { const [y, m, d] = iso.split('-').map(Number); return Date.UTC(y, m - 1, d) / 864e5; };
/** today's date on the student's clock */
export const today = (now: Date) => `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
export const daysUntil = (iso: string, now: Date) => dayNumber(iso) - dayNumber(today(now));
/** '2027-01-18' → 'Mon 18 Jan' (toLocaleDateString is slow on its first call: src/lib/fmt.ts) */
export function dayLabel(iso: string, year = false) {
  const [y, m, d] = iso.split('-').map(Number);
  return `${DAYS[new Date(Date.UTC(y, m - 1, d)).getUTCDay()]} ${d} ${MONTHS[m - 1]}${year ? ` ${y}` : ''}`;
}
/** 105 → '1 h 45 min' */
export function length(minutes: number) {
  const h = Math.floor(minutes / 60), m = minutes % 60;
  return [h && `${h} h`, m && `${m} min`].filter(Boolean).join(' ') || '0 min';
}

/* ---------- the timetable ---------- */

/** What's wrong with examDates.ts, in words for whoever edited it. The home page stops the build on any of these. */
export function examDateProblems(all: readonly ExamSeries[] = EXAM_SERIES): string[] {
  const bad: string[] = [];
  const ids = new Set<string>();
  for (const s of all) {
    if (ids.has(s.id)) bad.push(`${s.name}: the id "${s.id}" is used twice`);
    ids.add(s.id);
    const codes = new Set<string>();
    let last = '';
    for (const [day, session, code, len] of s.exams) {
      const at = `${s.name}, "${day}", ${code}`;
      const date = readDay(day, s.year);
      if (!date) { bad.push(`${at}: write the day like "Mon 18 Jan"`); continue; }
      if (dayLabel(date) !== day) bad.push(`${at}: that date is a ${dayLabel(date).slice(0, 3)} in ${s.year}`);
      if (date < last) bad.push(`${at}: the exams should be in date order`);
      last = date;
      if (session !== 'morning' && session !== 'afternoon') bad.push(`${at}: "${session}" should be morning or afternoon`);
      if (!unitOf(code)) bad.push(`${at}: the site has no unit with that code`);
      if (!readLength(len)) bad.push(`${at}: write the length like "1h 30m"`);
      if (codes.has(code)) bad.push(`${at}: this paper is listed twice`);
      codes.add(code);
    }
    if (!s.exams.length) bad.push(`${s.name}: no exams listed`);
    for (const d of [s.results, s.checked]) if (d !== undefined && !/^\d{4}-\d\d-\d\d$/.test(d)) bad.push(`${s.name}: write "${d}" as YYYY-MM-DD`);
    if (s.results && s.results <= last) bad.push(`${s.name}: results can't come before the last exam`);
  }
  return bad;
}

function readDay(day: string, year: number): string | null {
  const m = /^[A-Z][a-z]{2} (\d{1,2}) ([A-Z][a-z]{2})$/.exec(day);
  const month = m ? MONTHS.indexOf(m[2]) : -1;
  if (!m || month < 0) return null;
  const d = new Date(Date.UTC(year, month, Number(m[1])));
  return d.getUTCMonth() === month ? `${year}-${pad(month + 1)}-${pad(Number(m[1]))}` : null;
}
function readLength(len: string): number {
  const m = /^(\d)h (\d\d)m$/.exec(len);
  return m ? Number(m[1]) * 60 + Number(m[2]) : 0;
}
function unitOf(code: string) {
  for (const subject of PAPER_SUBJECTS) {
    const unit = subject.units.find((u) => u.code === code);
    if (unit) return { subject, unit };
  }
  return null;
}

/** every exam of a session, in date order */
export const examsIn = (s: ExamSeries): Exam[] => s.exams.flatMap(([day, session, code, len]) => {
  const found = unitOf(code), date = readDay(day, s.year);
  if (!found || !date) return [];
  const { subject, unit } = found;
  const name = subject.id === 'maths' ? `Maths ${unit.badge}` : `${subject.name} Unit ${unit.badge}`;
  return [{ id: `${s.id}:${code}`, series: s.id, code, name, badge: unit.badge, title: unit.title, subject, date, session, minutes: readLength(len) }];
});
export const EXAMS: readonly Exam[] = EXAM_SERIES.flatMap(examsIn);
export const seriesOf = (id: string) => EXAM_SERIES.find((s) => s.id === id)!;
/** the sessions that still have an exam to come */
export const openSeries = (now: Date) => EXAM_SERIES.filter((s) => examsIn(s).some((e) => daysUntil(e.date, now) >= 0));

/* ---------- what a student follows ---------- */

export function readSaved(): Saved {
  const v = store.get<Partial<Saved> | null>('exams', null);
  const known = new Set(EXAMS.map((e) => e.id));
  const times: Saved['times'] = {};
  if (v?.times && typeof v.times === 'object') {
    for (const [id, t] of Object.entries(v.times)) {
      if (!t || typeof t !== 'object') continue;
      times[id] = { ...(isTime(t.morning) && { morning: t.morning }), ...(isTime(t.afternoon) && { afternoon: t.afternoon }) };
    }
  }
  return { picked: Array.isArray(v?.picked) ? [...new Set(v.picked)].filter((id) => known.has(id)) : [], times };
}
export const writeSaved = (s: Saved) => store.set('exams', s);
const isTime = (t: unknown): t is string => typeof t === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(t);

/** minutes until an exam starts, on the student's clock; null with no start time set */
function minutesUntil(e: Exam, times: Saved['times'], now: Date): number | null {
  const t = times[e.series]?.[e.session];
  if (!t) return null;
  const [y, m, d] = e.date.split('-').map(Number), [hh, mm] = t.split(':').map(Number);
  return Math.ceil((new Date(y, m - 1, d, hh, mm).getTime() - now.getTime()) / 6e4);
}

/** Over: the day has passed, or today's exam has started and run its time (only known with a start time). */
export function isOver(e: Exam, times: Saved['times'], now: Date) {
  const days = daysUntil(e.date, now);
  if (days !== 0) return days < 0;
  const left = minutesUntil(e, times, now);
  return left !== null && left <= -e.minutes;
}

/** How long is left, as a big figure and the words beside it. */
export function countdown(e: Exam, times: Saved['times'], now: Date): { big: string; small: string } {
  const days = daysUntil(e.date, now);
  if (days > 1) return { big: String(days), small: 'days to go' };
  if (days === 1) return { big: 'Tomorrow', small: '' };
  const left = minutesUntil(e, times, now);
  if (left === null) return { big: 'Today', small: '' };
  if (left > 0) return { big: 'Today', small: `starts in ${length(left)}` };
  return { big: 'Now', small: 'good luck!' };
}
/** the same for a row of the list: '17 days', 'Tomorrow', 'Today' */
export function shortCountdown(e: Exam, now: Date) {
  const days = daysUntil(e.date, now);
  return days > 1 ? `${days} days` : days === 1 ? 'Tomorrow' : 'Today';
}

export interface View {
  /** the exams on the next exam day, earliest first */
  next: Exam[];
  /** everything after that day */
  later: Exam[];
  /** papers still to sit that are in the same session as another one the student takes */
  clashes: Set<string>;
  /** the session the next exam is in, or the last one sat: the counts are for it alone, not for one months away */
  series: ExamSeries | null;
  done: number;
  total: number;
  /** sessions whose exams are all behind the student, with the day their results come */
  results: { series: ExamSeries; date: string; days: number }[];
}

/** Everything the home page's card shows, for one moment. A session drops out the day after its results come, or,
    while Pearson hasn't said when that is, 90 days after its last exam. */
export function view(saved: Saved, now: Date): View {
  const mine = EXAMS.filter((e) => saved.picked.includes(e.id)).filter((e) => {
    const s = seriesOf(e.series);
    return s.results ? daysUntil(s.results, now) >= 0 : daysUntil(examsIn(s).at(-1)!.date, now) >= -90;
  }).sort((a, b) => a.date.localeCompare(b.date) || b.session.localeCompare(a.session));   // 'morning' before 'afternoon'
  const left = mine.filter((e) => !isOver(e, saved.times, now));
  const sameSession = (a: Exam, b: Exam) => a !== b && a.date === b.date && a.session === b.session;
  const series = left.length ? seriesOf(left[0].series) : mine.length ? seriesOf(mine.at(-1)!.series) : null;
  const inSeries = mine.filter((e) => e.series === series?.id);
  const sat = EXAM_SERIES.filter((s) => mine.some((e) => e.series === s.id) && !left.some((e) => e.series === s.id));
  return {
    next: left.filter((e) => e.date === left[0].date),
    later: left.filter((e) => e.date !== left[0].date),
    clashes: new Set(left.filter((e) => left.some((o) => sameSession(e, o))).map((e) => e.id)),
    series,
    done: inSeries.filter((e) => !left.includes(e)).length,
    total: inSeries.length,
    results: sat.flatMap((s) => (s.results ? [{ series: s, date: s.results, days: daysUntil(s.results, now) }] : [])),
  };
}
