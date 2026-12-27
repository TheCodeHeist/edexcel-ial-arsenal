<script lang="ts">
  /* A box for a lesson's own words (Markdown, with maths between dollar signs) and, beside it or under it, how it will
     look to students. The preview uses the same renderer as the course pages (lessonText.ts), loaded the first time
     the box is shown, so the builder page stays light until someone writes. */
  import { Textarea } from '../../ui/textarea';

  let { value = $bindable(''), label, rows = 8, placeholder = '', inline = false }: {
    value?: string;
    label: string;
    rows?: number;
    placeholder?: string;
    /** one line (a quiz question or option): no paragraphs */
    inline?: boolean;
  } = $props();

  let render = $state<((s: string) => string) | null>(null);
  $effect(() => {
    import('../../../lib/papers/lessonText').then((m) => { render = inline ? m.renderLessonLine : m.renderLessonText; });
  });
  const html = $derived(render && value?.trim() ? render(value) : '');
  const hasMaths = $derived(/[$*_#]/.test(value ?? ''));
</script>

<label class="wf">
  <span class="wf-l">{label}</span>
  <Textarea bind:value {rows} {placeholder} />
</label>
{#if html && (!inline || hasMaths)}
  <div class="wf-p"><span class="wf-c">How it looks</span>{@html html}</div>
{/if}

<style>
  .wf{display:flex;flex-direction:column;gap:6px}
  .wf-l{font-size:13.5px;font-weight:600}
  .wf-p{margin-top:6px;padding:10px 12px;border:1px dashed var(--hair);border-radius:var(--r-md);font-size:14.5px;line-height:1.6;overflow-x:auto}
  .wf-c{display:block;margin-bottom:4px;font:600 10.5px/1.3 var(--f-mono);letter-spacing:.08em;text-transform:uppercase;color:var(--muted)}
  .wf-p :global(p){margin:0 0 .7em}
  .wf-p :global(p:last-child){margin:0}
</style>
