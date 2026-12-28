<script lang="ts">
  /* A whole past paper's questions in a course lesson (PaperLesson.astro), one question at a time (owner, 2026-12-28):
     numbered pages over it to jump to any question, and the big Previous / Next under it, as on the paper page. The
     open question is kept in the address (#q3), so a link or a reload lands on it. A video shows as its thumbnail
     until it's played, and only then loads YouTube's player (youtube-nocookie.com); moving to another question stops
     it. A channel that films the whole paper in one video (or one per section) has it above the pages, and that one
     keeps playing while the student moves through the questions, so they can follow along. Everything about the
     videos (their labels, who made them) is worked out at build time and passed in. */
  import { onMount, tick } from 'svelte';
  import { Pagination, PaginationSteps } from '../ui/pagination';

  type Video = { yt: string; url: string; label: string; title: string; play: string };
  type Question = { number: number; marks: number; href: string; topics: string[]; videos: Video[] };
  let { questions, whole = [] }: { questions: Question[]; whole?: Video[] } = $props();

  let i = $state(0);
  let playing = $state<string>();
  let box = $state<HTMLElement>();
  const q = $derived(questions[i]);
  const name = (n?: number) => (n === undefined ? undefined : `Question ${questions[n].number}`);

  onMount(() => {
    const n = Number(/^#q(\d+)$/.exec(location.hash)?.[1]);
    const at = questions.findIndex((x) => x.number === n);
    if (at > 0) i = at;
  });

  async function go(to: number, scroll = false) {
    if (to < 0 || to >= questions.length || to === i) return;
    i = to;
    if (!whole.some((v) => v.yt === playing)) playing = undefined;
    history.replaceState(history.state, '', `#q${questions[to].number}`);
    await tick();
    if (scroll) box?.scrollIntoView({ block: 'start', behavior: 'smooth' });
  }
</script>

{#snippet videos(list: Video[])}
  <div class="pp-vids">
    {#each list as v (v.yt)}
      <figure class="pp-vid">
        <div class="res-embed res-yt">
          {#if playing === v.yt}
            <iframe src={`https://www.youtube-nocookie.com/embed/${v.yt}?autoplay=1&rel=0`} title={v.title}
              allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowfullscreen referrerpolicy="strict-origin-when-cross-origin"></iframe>
          {:else}
            <button type="button" class="res-play" aria-label={v.play} onclick={() => (playing = v.yt)}>
              <img src={`https://i.ytimg.com/vi/${v.yt}/hqdefault.jpg`} alt="" decoding="async" width="480" height="360" />
              <span class="res-play-icon" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M8 5.5v13l11-6.5Z" fill="currentColor" /></svg></span>
            </button>
          {/if}
        </div>
        <figcaption><a href={v.url} target="_blank" rel="noopener">{v.label}</a></figcaption>
      </figure>
    {/each}
  </div>
{/snippet}

{#if whole.length}
  <section class="pp-whole" aria-label="The whole paper">
    <p class="pp-h">The whole paper</p>
    {@render videos(whole)}
  </section>
{/if}

<div class="pp" bind:this={box}>
  <Pagination label="Questions" page={i + 1} pages={questions.length} onpage={(n) => go(n - 1)} />

  <section class="pp-q" aria-label={`Question ${q.number}`}>
    <p class="pp-h"><a href={q.href}>Question {q.number}</a><span class="pp-n">{q.marks} {q.marks === 1 ? 'mark' : 'marks'} · {i + 1} of {questions.length}</span></p>
    {#if q.topics.length}<p class="pp-on">{q.topics.join(' · ')}</p>{/if}
    {#if q.videos.length}
      {@render videos(q.videos)}
    {:else}
      <p class="pp-none">{whole.length ? `No video for just this question: ${whole.length === 1 ? 'the video' : 'the videos'} above ${whole.length === 1 ? 'works' : 'work'} through the whole paper.` : 'No video for this question yet.'}
        Its mark scheme is on <a href={q.href}>the paper's page</a>.</p>
    {/if}
  </section>

  <PaginationSteps label="Questions" prev={name(i > 0 ? i - 1 : undefined)} next={name(i < questions.length - 1 ? i + 1 : undefined)}
    onprev={() => go(i - 1, true)} onnext={() => go(i + 1, true)} />
</div>

<style>
  .pp{display:flex;flex-direction:column;gap:14px;scroll-margin-top:90px}
  .pp-whole{display:flex;flex-direction:column}
  .pp-whole .pp-vids{margin-top:8px}
  .pp-q{padding:16px 0;border-block:1px solid var(--hair)}
  .pp-h{display:flex;flex-wrap:wrap;align-items:baseline;justify-content:space-between;gap:4px 12px;margin:0;font-size:18px;font-weight:650}
  .pp-h a{color:var(--ink);text-decoration:none}
  .pp-h a:hover{color:var(--hue-ink);text-decoration:underline}
  .pp-n{font:600 11.5px/1.4 var(--f-mono);color:var(--muted)}
  .pp-on{margin:4px 0 0;font-size:13.5px;color:var(--muted)}
  .pp-vids{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(260px,100%),1fr));gap:12px;max-width:640px;margin:12px 0 0}
  .pp-vid{margin:0;min-width:0}
  .pp-vid .res-embed{margin:0;max-width:none}
  .pp-vid figcaption{margin:6px 0 0;font-size:13px}
  .pp-vid figcaption a{color:var(--hue-ink)}
  .pp-none{margin:10px 0 0;font-size:14px;color:var(--muted)}
  .pp-none a{color:var(--hue-ink)}
  .pp :global(.pq-pager){margin:0}
</style>
