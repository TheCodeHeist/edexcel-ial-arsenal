<script lang="ts">
  /* Where a student picks the exams they're sitting, for the home page's tracker (ExamTracker.svelte). One session at a
     time, one fold per subject. Each tick is saved as it's made, so there's nothing to lose by closing it.
     Start times are optional and the student's own: Pearson sets them country by country and a school can move them by
     half an hour, so the site can't know them. */
  import { untrack } from 'svelte';
  import * as Dialog from '../ui/dialog';
  import * as ToggleGroup from '../ui/toggle-group';
  import { Badge } from '../ui/badge';
  import { Button, buttonClass } from '../ui/button';
  import { Checkbox } from '../ui/checkbox';
  import { Collapsible } from '../ui/collapsible';
  import { Input } from '../ui/input';
  import { NEXT_SUBJECTS } from '../../data/paperSubjects';
  import { START_TIMES_URL } from '../../data/examDates';
  import { EXAMS, dayLabel, daysUntil, examsIn, openSeries, view, type Exam, type Saved, type Session } from '../../lib/exams';

  let { open = $bindable(false), saved, now, onsave }: { open?: boolean; saved: Saved; now: Date; onsave: (next: Saved) => void } = $props();

  const series = $derived(openSeries(now));
  // start on the session the student is already in, else the next one
  let chosen = $state(untrack(() => view(saved, now).series?.id ?? ''));
  const s = $derived(series.find((x) => x.id === chosen) ?? series[0]);

  const picked = $derived(new Set(saved.picked));
  // an exam that has been and gone is only listed if it was picked, so it can be taken off
  const groups = $derived(s ? NEXT_SUBJECTS.map((subject) => ({
    subject, exams: examsIn(s).filter((e) => e.subject.id === subject.id && (picked.has(e.id) || daysUntil(e.date, now) >= 0)),
  })).filter((g) => g.exams.length) : []);
  const inSession = $derived(groups.reduce((n, g) => n + g.exams.filter((e) => picked.has(e.id)).length, 0));
  // the subjects already in use are open each time the window opens or the session changes; after that the folds are the student's
  let folds = new Set<string>();
  const startOpen = $derived.by(() => {
    const id = s?.id;
    if (open) folds = untrack(() => new Set(EXAMS.filter((e) => e.series === id && picked.has(e.id)).map((e) => e.subject.id)));
    return folds;
  });

  const toggle = (e: Exam, on: boolean) => {
    cleared = null;
    onsave({ ...saved, picked: on ? [...saved.picked, e.id] : saved.picked.filter((id) => id !== e.id) });
  };

  /* Clear turns into its own Undo until the next tick. Not a toast: this window is modal, so nothing outside it can be pressed. */
  let cleared = $state.raw<{ id: string; picked: string[] } | null>(null);
  const undo = $derived(!inSession && cleared?.id === s?.id ? cleared : null);
  function clear() {
    cleared = { id: s.id, picked: saved.picked };
    onsave({ ...saved, picked: saved.picked.filter((id) => !id.startsWith(`${s.id}:`)) });
  }
  function putBack() {
    if (undo) onsave({ ...saved, picked: undo.picked });
    cleared = null;
  }
  function setTime(session: Session, value: string) {
    const mine = { ...saved.times[s.id] };
    if (value) mine[session] = value; else delete mine[session];
    onsave({ ...saved, times: { ...saved.times, [s.id]: mine } });
  }
  const count = (exams: Exam[]) => exams.filter((e) => picked.has(e.id)).length;
  const span = (exams: Exam[]) => (exams.length > 1 ? `${exams.length} exams, ${dayLabel(exams[0].date)} to ${dayLabel(exams.at(-1)!.date)}` : dayLabel(exams[0].date));
</script>

<Dialog.Root bind:open>
  <Dialog.Content size="md" class="xp">
    <Dialog.Header eyebrow="Saved in this browser only" title="Pick your exams" />
    <Dialog.Body>
      {#if s}
        {#if series.length > 1}
          <ToggleGroup.Root label="Exam session" options={series.map((x) => [x.id, x.name, x.short] as const)} value={s.id} onValueChange={(id) => (chosen = id)} class="xp-series" />
        {/if}
        {#key s.id}
          <div class="xp-subjects">
            {#each groups as { subject, exams } (subject.id)}
              <div style={`--hue:var(${subject.hue})`}>
                <Collapsible variant="box" open={startOpen.has(subject.id)}>
                  {#snippet trigger()}
                    <span class="xp-sub"><b>{subject.name}</b><small>{span(exams)}</small></span>
                    {#if count(exams)}<Badge tone="hue">{count(exams)} picked</Badge>{/if}
                  {/snippet}
                  <ul>
                    {#each exams as e (e.id)}
                      <li>
                        <Checkbox class="xp-row" bind:checked={() => picked.has(e.id), (on) => toggle(e, on)}>
                          <span class="xp-tx"><b>{subject.id === 'maths' ? e.badge : `Unit ${e.badge}`}</b> {e.title}</span>
                          <span class="xp-day">{dayLabel(e.date)}, {e.session}</span>
                        </Checkbox>
                      </li>
                    {/each}
                  </ul>
                </Collapsible>
              </div>
            {/each}
          </div>
          <Collapsible title="Add your start times (optional)" open={untrack(() => Object.keys(saved.times[s.id] ?? {}).length > 0)} class="xp-times">
            <p>Your school or exam centre tells you these. <a href={START_TIMES_URL} target="_blank" rel="noopener">Pearson sets them by country</a>, and a school can start up to 30 minutes either side.</p>
            <div class="xp-fields">
              {#each ['morning', 'afternoon'] as const as session}
                <label><span>{session === 'morning' ? 'Morning' : 'Afternoon'} exams</span>
                  <Input type="time" value={saved.times[s.id]?.[session] ?? ''} onchange={(e) => setTime(session, e.currentTarget.value)} /></label>
              {/each}
            </div>
          </Collapsible>
        {/key}
        <p class="xp-src">Dates are from <a href={s.timetable} target="_blank" rel="noopener">Pearson's final {s.name} timetable</a>. Confirm them with your school or exam centre.</p>
      {/if}
    </Dialog.Body>
    <Dialog.Footer>
      <span class="xp-n" role="status">{inSession ? `${inSession} picked` : undo ? 'Cleared' : 'Nothing picked yet'}</span>
      <span class="xp-acts">
        {#if inSession || undo}<Button onclick={undo ? putBack : clear}>{undo ? 'Undo' : 'Clear'}</Button>{/if}
        <Dialog.Close class={buttonClass({ variant: 'primary', class: 'xp-done' })}>Done</Dialog.Close>
      </span>
    </Dialog.Footer>
  </Dialog.Content>
</Dialog.Root>

<style>
  :global(.xp .xp-series){margin-bottom:14px}
  .xp-subjects{display:flex;flex-direction:column;gap:10px}
  .xp-sub{display:flex;flex:1;flex-direction:column;min-width:0}
  .xp-sub small{font-size:12.5px;font-weight:500;color:var(--muted)}
  ul{margin:0;padding:4px 14px 8px;list-style:none}
  li+li{border-top:1px solid var(--hair)}
  ul :global(.xp-row){display:flex;align-items:center;min-height:44px;padding:8px 0;box-sizing:border-box}
  ul :global(.xp-row > span){display:flex;flex-wrap:wrap;flex:1;align-items:baseline;justify-content:space-between;gap:0 14px;min-width:0}
  .xp-tx{flex:1 1 220px;min-width:0;font-size:14px}
  .xp-day{flex:none;font:500 12.5px/1.4 var(--f-mono);color:var(--muted)}
  :global(:root[data-surface="phone"]) .xp-day{flex:1 1 100%}   /* under the name on every row, so they line up */
  :global(.xp .xp-times){margin-top:14px;font-size:14px}
  :global(.xp .xp-times) p{margin:4px 0 10px;font-size:13.5px;line-height:1.5;color:var(--muted)}
  .xp-fields{display:flex;flex-wrap:wrap;gap:10px 16px}
  .xp-fields label{display:flex;flex-direction:column;gap:4px;flex:0 1 170px;font-size:13px;font-weight:600}
  .xp-src{margin:16px 0 0;font-size:12.5px;line-height:1.5;color:var(--muted)}
  p a{color:var(--accent)}
  .xp-n{font-size:13.5px;font-weight:600}
  .xp-acts{display:flex;gap:8px}
  /* a phone's sheet closes with a swipe or a tap outside, so it has no Done (design-system/ui/dialog.md) */
  :global(:root[data-surface="phone"] .xp .xp-done){display:none}
</style>
