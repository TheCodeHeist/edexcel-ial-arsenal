<script lang="ts">
  /* Choosing what to be quizzed on: subject, unit, topic, how many. Starts on the paper or subject that's open, or else
     on a unit from "About me". */
  import { Button } from '../ui/button';
  import { NativeSelect } from '../ui/native-select';
  import { onMount } from 'svelte';
  import { PAPER_SUBJECTS } from '../../data/paperSubjects';
  import { kernel, startQuiz } from '../../lib/kernel/store.svelte';
  import { quizTopics, QUIZ_SIZES } from '../../lib/kernel/quiz';
  import { onScreen, openPaper, classicPath } from '../../lib/kernel/view';
  import { getLayout, mapHrefToLayout } from '../../lib/layoutChoice';
  import { alertClass } from '../ui/alert';

  // maths papers and the practical units (3 and 6) have no multiple-choice questions
  const SUBJECTS = PAPER_SUBJECTS.filter((s) => s.id !== 'maths').map((s) => ({ id: s.id, name: s.name, units: s.units.filter((u) => /^W(PH|CH|BI)1[1245]$/.test(u.code)) }));
  const has = (code?: string) => SUBJECTS.some((s) => s.units.some((u) => u.code === code));

  let subject = $state('physics');
  let unit = $state('WPH11');
  let topic = $state('');
  let n = $state(QUIZ_SIZES[0]);
  let topics = $state.raw<{ id: string; short: string; n: number }[]>([]);
  let busy = $state(false);
  let msg = $state('');
  const units = $derived(SUBJECTS.find((s) => s.id === subject)?.units ?? []);

  function choose(code: string) {
    subject = SUBJECTS.find((s) => s.units.some((u) => u.code === code))!.id;
    unit = code; topic = ''; topics = []; msg = '';
    quizTopics(subject, code).then((t) => { if (unit === code) topics = t; }, (e) => { if (unit === code) msg = (e as Error).message; });
  }
  async function start() {
    busy = true; msg = '';
    const t = topics.find((x) => x.id === topic);
    try { await startQuiz({ subject, unit, n, ...(t ? { topics: [t.id], topic: t.short } : {}) }); }
    catch (e) { msg = (e as Error).message; }
    finally { busy = false; }
  }
  onMount(() => {
    const here = classicPath().split('/').find((x) => SUBJECTS.some((s) => s.id === x));
    const open = (openPaper() ?? onScreen()?.paper)?.slice(0, 5);
    const mine = kernel.me.units.filter(has);
    choose(has(open) ? open! : mine.find((u) => !here || SUBJECTS.find((s) => s.id === here)?.units.some((x) => x.code === u)) ?? SUBJECTS.find((s) => s.id === here)?.units[0].code ?? mine[0] ?? 'WPH11');
  });
</script>

<form class="kx-settings" onsubmit={(e) => { e.preventDefault(); start(); }}>
  <section>
    <h3 class="kx-h">Quiz me</h3>
    <p class="kx-fine">Real multiple-choice questions from past papers, marked with Pearson's own answers. It uses none of your AI allowance.</p>
  </section>
  <section>
    <label class="kx-field"><span>Subject</span>
      <NativeSelect value={subject} onchange={(e) => choose(SUBJECTS.find((s) => s.id === e.currentTarget.value)!.units[0].code)}>{#each SUBJECTS as s (s.id)}<option value={s.id}>{s.name}</option>{/each}</NativeSelect></label>
    <label class="kx-field"><span>Unit</span>
      <NativeSelect value={unit} onchange={(e) => choose(e.currentTarget.value)}>{#each units as u (u.code)}<option value={u.code}>{u.code} · {u.title}</option>{/each}</NativeSelect></label>
    <label class="kx-field"><span>Topic</span>
      <NativeSelect bind:value={topic} disabled={!topics.length}><option value="">Any topic</option>{#each topics as t (t.id)}<option value={t.id}>{t.short} ({t.n})</option>{/each}</NativeSelect></label>
    <label class="kx-field"><span>Questions</span>
      <NativeSelect bind:value={n}>{#each QUIZ_SIZES as k (k)}<option value={k}>{k}</option>{/each}</NativeSelect></label>
  </section>
  {#if msg}<p class={alertClass({ tone: 'bad', variant: 'inline' })} role="alert">{msg}</p>{/if}
  <div class="kx-row">
    <Button variant="primary" type="submit" disabled={busy}>{busy ? 'Getting questions…' : 'Start'}</Button>
    <Button onclick={() => (kernel.view = 'chat')}>Cancel</Button>
  </div>
  <p class="kx-fine">Maths papers, and units 3 and 6, have no multiple choice. For those, <a href={mapHrefToLayout('/papers/maths/mock/', getLayout())}>make a mock paper</a>.</p>
</form>
