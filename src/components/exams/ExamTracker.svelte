<script lang="ts">
  /* The home page's exam tracker: the papers a student picked, how long until the next one, and what comes after it.
     Until they pick any it is one quiet line that asks. The dates are in src/data/examDates.ts and the sums in
     src/lib/exams.ts; what they picked never leaves the browser.

     The server renders the invitation, so a new student's page doesn't jump. For a student who has picked, the boot
     script sets data-exams on <html> before the first paint, which hides the invitation and keeps room for the card.
     The picker is only downloaded when it's first opened. */
  import { onMount } from 'svelte';
  import { Alert } from '../ui/alert';
  import { Badge } from '../ui/badge';
  import { Button } from '../ui/button';
  import { Card } from '../ui/card';
  import { Collapsible } from '../ui/collapsible';
  import { Icon } from '../ui/icon';
  import { SectionHeader } from '../blocks/section-header';
  import { countdown, dayLabel, length, openSeries, readSaved, shortCountdown, view, writeSaved, type Exam, type Saved } from '../../lib/exams';

  const SHOWN = 5;   // rows of "After that" before the rest fold away

  let ready = $state(false);
  let now = $state(new Date());
  let saved = $state.raw<Saved>({ picked: [], times: {} });
  const v = $derived(view(saved, now));
  const open = $derived(openSeries(now));
  const following = $derived(v.total > 0);

  let Picker = $state.raw<typeof import('./ExamPicker.svelte').default | null>(null);
  let picking = $state(false);
  async function pick() {
    Picker ??= (await import('./ExamPicker.svelte')).default;
    picking = true;
  }
  function save(next: Saved) { saved = next; writeSaved(next); mark(); }
  const mark = () => document.documentElement.toggleAttribute('data-exams', view(saved, now).total > 0);

  onMount(() => {
    const read = () => { now = new Date(); saved = readSaved(); mark(); };
    read();
    ready = true;
    /* the clock moves on every half minute, and at once when a tab left open overnight is looked at again */
    const tick = () => { if (!document.hidden) now = new Date(); };
    const timer = setInterval(tick, 30_000);
    const other = (e: StorageEvent) => { if (e.key === 'arsenal-exams') read(); };
    document.addEventListener('visibilitychange', tick);
    addEventListener('storage', other);
    return () => { clearInterval(timer); document.removeEventListener('visibilitychange', tick); removeEventListener('storage', other); };
  });

  const clock = (e: Exam) => saved.times[e.series]?.[e.session];
  const names = $derived(open.map((s) => s.name.replace(` ${s.year}`, '').replace('Summer', 'summer')));
  const list = (w: string[]) => (w.length > 1 ? `${w.slice(0, -1).join(', ')} and ${w.at(-1)}` : w[0]);
</script>

{#snippet row(e: Exam)}
  <li>
    <a class="ex-row" href={`/papers/${e.subject.id}/#${e.code}`} style={`--hue:var(${e.subject.hue})`} title={`${e.title}: open its past papers`}>
      <span class="ex-date">{dayLabel(e.date)}</span>
      <span class="ex-name"><b>{e.name}</b> <small>{e.session === 'morning' ? 'Morning' : 'Afternoon'}{#if clock(e)}, {clock(e)}{/if}</small>
        {#if v.clashes.has(e.id)}<Badge tone="warn" title="Another paper you take is in the same session">Same session</Badge>{/if}</span>
      <span class="ex-left">{shortCountdown(e, now)}</span>
    </a>
  </li>
{/snippet}

{#if following}
  <section class="sec ex" aria-labelledby="exams-h">
    <SectionHeader id="exams-h" title="Your exams">
      {v.series!.name} · {v.done ? `${v.done} of ${v.total} done` : `${v.total} ${v.total === 1 ? 'exam' : 'exams'}`}
      {#snippet actions()}<Button onclick={pick}>{v.next.length ? 'Change exams' : 'Pick your next exams'}</Button>{/snippet}
    </SectionHeader>

    <Card class="ex-card">
      <div class="ex-cols" class:one={!v.later.length}>
        {#if v.next.length}
          {@const c = countdown(v.next[0], saved.times, now)}
          <div class="ex-next" style={`--hue:var(${v.next[0].subject.hue})`}>
            <div>
              <p class="ex-k">{v.next.length > 1 ? 'Next exams' : 'Next exam'}</p>
              <p class="ex-big"><b class:word={!/^\d/.test(c.big)}>{c.big}</b>{#if c.small}<span>{c.small}</span>{/if}</p>
              <p class="ex-when">{dayLabel(v.next[0].date, true)}</p>
            </div>
            <div>
              <ul class="ex-papers">
                {#each v.next as e (e.id)}
                  <li style={`--hue:var(${e.subject.hue})`}>
                    <span class="ex-b" aria-hidden="true">{e.badge}</span>
                    <div>
                      <b>{e.name}</b>
                      <small>{e.title}</small>
                      <small>{e.session === 'morning' ? 'Morning' : 'Afternoon'}{#if clock(e)}, {clock(e)}{/if} · {length(e.minutes)}</small>
                      <span class="ex-links"><a href={`/papers/${e.subject.id}/#${e.code}`} aria-label={`${e.name} past papers`}>Past papers</a>
                        <a href={`/papers/${e.subject.id}/topics/#${e.code}`} aria-label={`${e.name} practice by topic`}>Practice by topic</a></span>
                    </div>
                  </li>
                {/each}
              </ul>
              {#if v.next.some((e) => v.clashes.has(e.id))}
                <Alert>Two of your papers are in the same session. Ask your exams officer when you'll sit each one.</Alert>
              {/if}
            </div>
          </div>
        {:else}
          {@const r = v.results[0]}
          <div class="ex-next ex-over">
            <p class="ex-k">All done</p>
            {#if r}
              <p class="ex-big"><b class:word={r.days < 2}>{r.days > 1 ? r.days : r.days ? 'Tomorrow' : 'Today'}</b><span>{r.days > 1 ? 'days to results' : 'is results day'}</span></p>
              <p class="ex-when">{dayLabel(r.date, true)}</p>
            {:else}
              <p class="ex-big"><b class="word">Finished</b></p>
            {/if}
            <p class="ex-note">Every exam you picked is behind you. Well done.</p>
          </div>
        {/if}

        {#if v.later.length}
          <div class="ex-later">
            <p class="ex-k">After that</p>
            <ul>{#each v.later.slice(0, v.later.length > SHOWN + 1 ? SHOWN : undefined) as e (e.id)}{@render row(e)}{/each}</ul>
            {#if v.later.length > SHOWN + 1}
              <Collapsible title={`${v.later.length - SHOWN} more`}>
                <ul>{#each v.later.slice(SHOWN) as e (e.id)}{@render row(e)}{/each}</ul>
              </Collapsible>
            {/if}
          </div>
        {/if}
      </div>
      {#if v.next.length}
        {#each v.results as r (r.series.id)}
          <p class="ex-results"><b>{r.series.name} results</b> {dayLabel(r.date, true)}{#if r.days > 1}, in {r.days} days{:else if r.days}, tomorrow{:else}, today{/if}</p>
        {/each}
      {/if}
      <p class="ex-src">Dates are from <a href={v.series!.timetable} target="_blank" rel="noopener">Pearson's final timetable</a>, checked {dayLabel(v.series!.checked, true).slice(4)}.
        Start times differ by country and school, so confirm yours with your school or exam centre.</p>
    </Card>
  </section>
{:else if open.length || !ready}
  <section class="sec ex ex-ask" aria-labelledby="exams-h">
    <Card class="ex-invite">
      <span class="ex-ic" aria-hidden="true"><Icon name="calendar" /></span>
      <div>
        <h2 id="exams-h">When are your exams?</h2>
        <p>Pick your papers and see how long you have left{#if names.length}: {list(names)} {open.at(-1)!.year}{/if}.</p>
      </div>
      <Button class="ex-pick" onclick={pick}>Pick your exams</Button>
    </Card>
  </section>
{/if}

{#if Picker}<Picker bind:open={picking} {saved} {now} onsave={save} />{/if}

<style>
  /* the invitation: one calm row */
  .ex :global(.ex-invite){display:flex;flex-wrap:wrap;align-items:center;gap:12px 16px;padding:16px 18px;border-radius:var(--r-lg)}
  .ex :global(.ex-invite > div){flex:1 1 240px;min-width:0}
  .ex-ic{display:grid;place-items:center;flex:none;width:42px;height:42px;border-radius:var(--r-md);background:var(--accent-soft);color:var(--accent)}
  .ex-ic :global(svg){width:21px;height:21px}
  .ex-ask h2{margin:0;font-size:20px;line-height:1.2}
  .ex-ask p{margin:4px 0 0;font-size:14px;color:var(--muted)}
  /* a student who has picked sees their card, never the invitation first: keep about the card's height until it's drawn */
  :global(:root[data-exams]) .ex-ask{min-height:330px;visibility:hidden}

  .ex :global(.ex-card){padding:0;border-radius:var(--r-lg)}
  .ex-cols{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1.15fr)}
  .ex-cols.one{grid-template-columns:minmax(0,1fr)}
  .ex-next,.ex-later{min-width:0;padding:20px}
  .ex-later{border-left:1px solid var(--hair)}
  /* nothing after the next exam day: its papers take the empty half instead of leaving it blank */
  .one .ex-next:not(.ex-over){display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1.15fr);gap:0 20px}
  .one .ex-papers{margin-top:0!important}
  .ex-k{margin:0;font:600 11px/1.3 var(--f-mono);letter-spacing:.12em;text-transform:uppercase;color:var(--muted)}
  .ex-big{display:flex;flex-wrap:wrap;align-items:baseline;gap:0 10px;margin:10px 0 0;color:var(--hue-ink,var(--ink))}
  .ex-big b{font:700 calc(64px*var(--th))/1 var(--f-display);letter-spacing:-.03em;font-variant-numeric:lining-nums}
  .ex-big b.word{font-size:calc(44px*var(--th));letter-spacing:-.02em;line-height:1.1}
  .ex-big span{font-size:16px;font-weight:600;color:var(--ink)}
  .ex-when{margin:6px 0 0;font-size:15px;font-weight:600}
  .ex-note{margin:12px 0 0;font-size:14px;color:var(--muted)}
  .ex ul{display:flex;flex-direction:column;margin:0;padding:0;list-style:none}
  .ex-papers{gap:14px;margin-top:16px!important}
  .ex-papers li{display:flex;gap:12px}
  .ex-papers li > div{display:flex;flex-direction:column;gap:2px;min-width:0}
  .ex-papers b{font-size:15.5px}
  .ex small{font-size:13px;line-height:1.45;color:var(--muted)}
  .ex-b{display:grid;place-items:center;flex:none;min-width:34px;height:34px;padding:0 6px;box-sizing:border-box;border-radius:var(--r-sm);
    background:color-mix(in srgb,var(--hue) 13%,transparent);color:var(--hue-ink);font:700 13px/1 var(--f-mono)}
  .ex-links{display:flex;flex-wrap:wrap;gap:4px 16px;margin-top:4px;font-size:13.5px;font-weight:600}
  .ex-links a{color:var(--accent);text-underline-offset:3px}
  .ex-next :global(.ui-notice){margin:14px 0 0}

  .ex-later ul{margin-top:8px}
  .ex-row{display:grid;grid-template-columns:84px minmax(0,1fr) auto;align-items:center;gap:10px;min-height:44px;margin:0 -10px;padding:6px 10px;box-sizing:border-box;
    border-radius:var(--r-sm);color:var(--ink);text-decoration:none;font-size:14px}
  .ex-row:focus-visible{outline:2px solid var(--accent);outline-offset:-2px}
  @media (hover:hover){ .ex-row:hover{background:var(--wash)} }
  .ex-date{font:600 12.5px/1.3 var(--f-mono);color:var(--hue-ink)}
  .ex-name{display:flex;flex-wrap:wrap;align-items:center;gap:0 8px}
  .ex-left{font-weight:600;font-variant-numeric:tabular-nums;white-space:nowrap}
  .ex-later :global(.ui-collapsible){margin-top:4px;font-size:14px}

  .ex-results,.ex-src{margin:0;padding:12px 20px;border-top:1px solid var(--hair);font-size:14px}
  .ex-src{font-size:12.5px;line-height:1.55;color:var(--muted)}
  .ex-src a{color:inherit;text-underline-offset:2px}

  /* one column where two would squeeze: a phone, or a page narrowed by the docked booklet */
  :global(:root[data-surface="phone"]) :is(.ex-cols,.one .ex-next:not(.ex-over)),:global(:root[data-booklet-docked]) :is(.ex-cols,.one .ex-next:not(.ex-over)){grid-template-columns:minmax(0,1fr)}
  :global(:root[data-surface="phone"]) .one .ex-papers,:global(:root[data-booklet-docked]) .one .ex-papers{margin-top:16px!important}
  :global(:root[data-surface="phone"]) .ex-later,:global(:root[data-booklet-docked]) .ex-later{border-left:0;border-top:1px solid var(--hair)}
  :global(:root[data-surface="phone"]) :is(.ex-next,.ex-later){padding:16px}
  :global(:root[data-surface="phone"]) :is(.ex-results,.ex-src){padding-inline:16px}
  :global(:root[data-surface="phone"]) .ex-links a{display:inline-flex;align-items:center;min-height:36px}
  :global(:root[data-surface="phone"][data-exams]) .ex-ask{min-height:520px}
  :global(:root[data-surface="phone"] .ex-ask .ex-pick){width:100%}
</style>
