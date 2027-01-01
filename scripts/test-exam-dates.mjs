/* The home page's exam tracker (src/lib/exams.ts, src/data/examDates.ts): that the dates are well formed and cover only
   the site's units, and that the countdown is right on the days that matter: weeks before, two papers on one day, the day
   itself with and without a start time, after the last exam, and results day.
   Everything after the timetable runs once per time zone below, since students sit these exams from Lima to Kuala
   Lumpur. No browser and no network; `pnpm run build` runs it first: node scripts/test-exam-dates.mjs */
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { registerHooks } from 'node:module';

const ZONES = ['UTC', 'Asia/Dhaka', 'America/Lima', 'Africa/Cairo', 'Pacific/Auckland'];

// Node reads the site's TypeScript itself; it only needs telling that './data' means './data.ts'
registerHooks({
  resolve(name, context, next) {
    const file = /^\.\.?\//.test(name) && !/\.\w+$/.test(name) ? new URL(`${name}.ts`, context.parentURL) : null;
    return next(file && existsSync(file) ? file.href : name, context);
  },
});
const saves = new Map();
globalThis.localStorage = { getItem: (k) => saves.get(k) ?? null, setItem: (k, v) => saves.set(k, v) };
const X = await import('../src/lib/exams.ts');
const { EXAM_SERIES } = await import('../src/data/examDates.ts');
const { PAPER_SUBJECTS } = await import('../src/data/paperSubjects.ts');

/** a moment on the student's own clock */
const at = (date, time = '09:30') => new Date(`${date}T${time}:00`);
const ids = (exams) => exams.map((e) => e.code);
const see = (codes, now, times = {}, series = 'jan-2027') => X.view({ picked: codes.map((c) => (c.includes(':') ? c : `${series}:${c}`)), times }, now);

/** a school whose January afternoon exams start at noon */
const pm = { 'jan-2027': { afternoon: '12:00' } };

/* ---------- the timetable ---------- */

assert.deepEqual(X.examDateProblems(), []);
const bad = (over) => X.examDateProblems([{ id: 'x', name: 'Test', short: 'T', year: 2027, timetable: '', checked: '2027-01-01', exams: [['Mon 18 Jan', 'morning', 'WBI14', '1h 45m']], ...over }]);
assert.deepEqual(bad({}), []);
assert.match(bad({ exams: [['Tue 18 Jan', 'morning', 'WBI14', '1h 45m']] })[0], /is a Mon in 2027/);
assert.match(bad({ exams: [['Mon 18 Jan', 'morning', 'WEC11', '1h 45m']] })[0], /no unit with that code/);
assert.match(bad({ exams: [['Mon 18 Jan', 'noon', 'WBI14', '1h 45m']] })[0], /morning or afternoon/);
assert.match(bad({ exams: [['18 January', 'morning', 'WBI14', '1h 45m']] })[0], /write the day like/);
assert.match(bad({ exams: [['Mon 18 Jan', 'morning', 'WBI14', '105']] })[0], /write the length like/);
assert.match(bad({ results: '2027-01-10' })[0], /results can't come before/);
// every unit the site has today is in January and summer, and no pre-2019 unit is anywhere
const current = PAPER_SUBJECTS.flatMap((s) => s.units.map((u) => u.code)).filter((c) => !['WDM01', 'WMA01', 'WMA02'].includes(c)).sort();
for (const id of ['jan-2027', 'summer-2027']) assert.deepEqual(ids(X.examsIn(X.seriesOf(id))).sort(), current, id);
assert.deepEqual(current.filter((c) => !ids(X.examsIn(X.seriesOf('oct-2027'))).includes(c)), ['WDM11', 'WFM01', 'WFM02', 'WFM03', 'WME03', 'WST03']);

for (const zone of ZONES) { process.env.TZ = zone; countdown(); saving(); }
console.log(`exam dates: ${X.EXAMS.length} exams, and the countdown is right in ${ZONES.length} time zones.`);

function countdown() {
  const none = see([], at('2027-01-02'));
  assert.equal(none.total, 0);
  assert.equal(none.series, null);

  // one exam, from two weeks out to the day after; the number only changes at midnight
  const one = (date, time, times) => X.countdown(see(['WMA13'], at(date, time)).next[0], times ?? {}, at(date, time));
  assert.deepEqual(one('2027-01-01', '00:01'), { big: '14', small: 'days to go' });
  assert.deepEqual(one('2027-01-01', '23:59'), { big: '14', small: 'days to go' });
  assert.equal(one('2027-01-14').big, 'Tomorrow');
  assert.deepEqual(one('2027-01-15', '23:00'), { big: 'Today', small: '' });
  assert.equal(see(['WMA13'], at('2027-01-16')).next.length, 0);

  // with the school's start time, the day itself counts down, and the exam is over once its 90 minutes have run
  assert.equal(one('2027-01-15', '09:45', pm).small, 'starts in 2 h 15 min');
  assert.equal(one('2027-01-15', '12:10', pm).big, 'Now');
  assert.equal(see(['WMA13'], at('2027-01-15', '13:29'), pm).next.length, 1);
  assert.equal(see(['WMA13'], at('2027-01-15', '13:30'), pm).next.length, 0);

  // two on one day: together, morning first, and a clash only when the session is the same
  const day = see(['WME02', 'WBI16', 'WFM02', 'WBI15'], at('2027-01-10'));
  assert.deepEqual(ids(day.next), ['WBI15', 'WFM02', 'WME02']);
  assert.deepEqual([...day.clashes], ['jan-2027:WBI15', 'jan-2027:WFM02']);
  assert.deepEqual(ids(day.later), ['WBI16']);
  // the morning one leaves as soon as it's over, when its start time is known
  assert.deepEqual(ids(see(['WME02', 'WBI15'], at('2027-01-20', '11:00'), { 'jan-2027': { morning: '09:00' } }).next), ['WME02']);

  // done counts are for the session the student is in, not one they've also picked for later
  const mid = see(['WBI11', 'WBI14', 'summer-2027:WMA14'], at('2027-01-12'));
  assert.deepEqual([mid.done, mid.total, mid.series.id], [1, 2, 'jan-2027']);

  // all sat: waiting for results, up to and including the day, then gone
  const over = see(['WBI14'], at('2027-02-01'));
  assert.deepEqual([over.next.length, over.total, over.results[0].date, over.results[0].days], [0, 1, '2027-03-04', 31]);
  assert.equal(see(['WBI14'], at('2027-03-04')).results[0].days, 0);
  assert.equal(see(['WBI14'], at('2027-03-05')).total, 0);
  // with summer picked too, January's results still show while summer counts down
  const both = see(['WBI14', 'summer-2027:WBI15'], at('2027-02-01'));
  assert.deepEqual([ids(both.next), both.results.map((r) => r.series.id)], [['WBI15'], ['jan-2027']]);
  // a clock change between now and the exam doesn't lose a day
  assert.equal(X.daysUntil('2027-05-26', at('2027-03-01', '00:30')), 86);
  // October's results date isn't published: the session goes quiet after 90 days
  assert.deepEqual([see(['oct-2027:WBI16'], at('2027-12-01')).results, see(['oct-2027:WBI16'], at('2027-12-01')).total], [[], 1]);
  assert.equal(see(['oct-2027:WBI16'], at('2028-02-15')).total, 0);

  assert.deepEqual(X.openSeries(at('2027-01-25')).map((s) => s.id), EXAM_SERIES.map((s) => s.id));
  assert.deepEqual(X.openSeries(at('2027-01-26')).map((s) => s.id), ['summer-2027', 'oct-2027']);
  assert.deepEqual(X.openSeries(at('2027-11-03')), []);
}

/** what's saved in the browser, and what a broken save does */
function saving() {
  saves.clear();
  assert.deepEqual(X.readSaved(), { picked: [], times: {} });
  X.writeSaved({ picked: ['jan-2027:WBI14'], times: pm });
  assert.deepEqual(X.readSaved(), { picked: ['jan-2027:WBI14'], times: pm });
  // a damaged save, or a paper that's no longer listed, is dropped rather than breaking the page
  for (const junk of ['null', '[]', '{"picked":"x"}', '{"picked":["nope:WBI14",3],"times":{"jan-2027":{"morning":"25:00"},"x":null}}', '{'])
    { saves.set('arsenal-exams', junk); assert.deepEqual(X.readSaved().picked, [], junk); assert.equal(X.readSaved().times['jan-2027']?.morning, undefined); }
}
