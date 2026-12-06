<script lang="ts" module>
  export interface PScore {
    right: number;
    total: number;
    streak: number;
    best: number;
    by?: Record<string, [number, number]>;
  }
</script>

<script lang="ts">
  /* Practice: procedural Edexcel M1–M3 exam-style questions with schematic figures and topic links. */
  import TopicLinks from './TopicLinks.svelte';
  import {
    newQuestion, TOPICS, TOPIC_NAME, SPEC, TOPIC_SPEC_LINKS,
    type Question, type Topic,
  } from './practice';

  let { score, topic = $bindable('all'), hidden: off = false }: {
    score: PScore;
    topic?: Topic | 'all';
    hidden?: boolean;
  } = $props();

  const tally = (t: Topic | 'all'): [number, number] =>
    t === 'all' ? [score.right, score.total] : score.by?.[t] ?? [0, 0];

  let q = $state<Question>(newQuestion('all'));
  let picked = $state<string | null>(null);
  let lastTopic: Topic | 'all' = 'all';

  $effect(() => {
    if (topic !== lastTopic) {
      lastTopic = topic;
      next();
    }
  });

  function answer(o: string) {
    if (picked) return;
    picked = o;
    score.total++;
    const k = q.topic;
    const was = score.by?.[k] ?? [0, 0];
    const hit = o === q.answer;
    score.by = { ...(score.by ?? {}), [k]: [was[0] + (hit ? 1 : 0), was[1] + 1] };
    if (hit) {
      score.right++;
      score.streak++;
      score.best = Math.max(score.best, score.streak);
    } else {
      score.streak = 0;
    }
  }

  function next() {
    q = newQuestion(topic);
    picked = null;
  }

  const ok = $derived(picked === q.answer);
</script>

<main class="layout mc-practice" hidden={off}>
  <nav class="panel topics" aria-label="Practice topics">
    <div class="ph"><h2>Topics</h2></div>
    <label class="topicsel">
      <span class="sr">Topic</span>
      <select class="inp" bind:value={topic}>
        {#each TOPICS as [t, name] (t)}<option value={t}>{name}</option>{/each}
      </select>
    </label>
    <ul class="tlist">
      {#each TOPICS as [t, name] (t)}
        {@const [r, n] = tally(t)}
        <li>
          <button
            type="button"
            class="titem"
            aria-pressed={topic === t}
            onclick={() => { if (topic === t) next(); else topic = t; }}
          >
            <span class="tn">{name}</span>
            <span class="tm"><span>{SPEC[t]}</span>{#if n}<b>{r}/{n}</b>{/if}</span>
          </button>
        </li>
      {/each}
    </ul>
  </nav>

  <section class="panel qpanel" aria-label="Question">
    {#key q}
      <div class="qbody swap">
        <h4>{TOPIC_NAME[q.topic]}</h4>
        <p class="qprompt">{q.prompt}</p>
        <div class="opts">
          {#each q.options as o (o)}
            <button
              type="button"
              disabled={!!picked}
              class:right={!!picked && o === q.answer}
              class:wrong={picked === o && o !== q.answer}
              onclick={() => answer(o)}
            >{o}</button>
          {/each}
        </div>
        {#if picked}
          <div class="reveal">
            <p class="verdict {ok ? 'ok' : 'no'}">{ok ? 'Correct.' : `Not quite: it's ${q.answer}.`}</p>
            {#each q.working as w, i (i)}<div class="eq">{w}</div>{/each}
            <p class="why">{q.why}</p>
            <button class="btn primary big" type="button" onclick={next}>Next question</button>
          </div>
        {:else}
          <button class="btn" type="button" onclick={next}>Skip</button>
        {/if}
      </div>
    {/key}
  </section>

  <aside class="panel figure" aria-label="Figure & topic links">
    {#if q.figure?.kind === 'slope'}
      {@const f = q.figure}
      {@const rad = (f.theta * Math.PI) / 180}
      {@const topY = 160 - 210 * Math.tan(rad)}
      <svg class="mc-svg" viewBox="0 0 340 190" role="img" aria-label="Inclined plane sketch">
        <polygon class="surface" points={`50,160 280,160 280,${Math.max(25, topY).toFixed(1)}`} />
        <text class="tick-t" x="108" y="150">{f.theta}° · μ={f.mu}</text>
        <text class="tick-t" x="168" y="34" text-anchor="middle">{f.mass} kg {f.pull > 0 ? `(pull ${f.pull} N)` : ''}</text>
      </svg>
    {:else if q.figure?.kind === 'pulley'}
      {@const f = q.figure}
      <svg class="mc-svg" viewBox="0 0 340 190" role="img" aria-label="Pulley sketch">
        {#if f.setup === 'atwood'}
          <line class="axis" x1="110" y1="22" x2="230" y2="22" />
          <circle cx="170" cy="48" r="14" fill="var(--surf)" stroke="var(--ink)" stroke-width="2" />
          <line class="string" x1="156" y1="48" x2="156" y2="115" />
          <line class="string" x1="184" y1="48" x2="184" y2="128" />
          <rect class="block" x="140" y="115" width="32" height="24" rx="3" />
          <rect class="mass2" x="168" y="128" width="32" height="24" rx="3" />
          <text class="tick-t" x="128" y="132" text-anchor="end">{f.m1}kg</text>
          <text class="tick-t" x="210" y="144">{f.m2}kg</text>
        {:else}
          <rect class="surface" x="50" y="74" width="160" height="22" />
          <circle cx="216" cy="68" r="12" fill="var(--surf)" stroke="var(--ink)" stroke-width="2" />
          <line class="string" x1="115" y1="68" x2="216" y2="56" />
          <line class="string" x1="228" y1="68" x2="228" y2="128" />
          <rect class="block" x="85" y="50" width="34" height="24" rx="3" />
          <rect class="mass2" x="214" y="128" width="28" height="24" rx="3" />
          <text class="tick-t" x="102" y="42" text-anchor="middle">{f.m1}kg</text>
          <text class="tick-t" x="252" y="144">{f.m2}kg</text>
        {/if}
      </svg>
    {:else if q.figure?.kind === 'circle'}
      {@const f = q.figure}
      <svg class="mc-svg" viewBox="0 0 340 180" role="img" aria-label="Vertical circle sketch">
        <circle class="orbit" cx="170" cy="90" r="62" />
        <line x1="170" y1="90" x2="170" y2="152" stroke="var(--ink)" stroke-width={f.support === 'rod' ? 3.5 : 2} />
        <circle cx="170" cy="90" r="4" fill="var(--ink)" />
        <circle cx="170" cy="152" r="8" fill="var(--accent)" />
        <text class="tick-t" x="184" y="156">u ≥ √({f.uSqFactor}gr) ({f.support})</text>
      </svg>
    {:else if q.figure?.kind === 'table'}
      <div class="mx-wrap">
        <table class="mx">
          <thead><tr>{#each q.figure.head as h, i (i)}<th>{h}</th>{/each}</tr></thead>
          <tbody>
            {#each q.figure.rows as row, i (i)}
              <tr>{#each row as cell, j (j)}{#if j === 0}<th>{cell}</th>{:else}<td>{cell}</td>{/if}{/each}</tr>
            {/each}
          </tbody>
        </table>
      </div>
    {:else}
      <p class="why pad">Draw a clear force diagram (g = 9.8 m s⁻²) before choosing an option.</p>
    {/if}

    <TopicLinks items={TOPIC_SPEC_LINKS[q.topic]} />
  </aside>
</main>
