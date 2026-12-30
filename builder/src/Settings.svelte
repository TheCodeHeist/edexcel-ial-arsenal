<script lang="ts">
  /* The studio's Settings: who the writer is (the name their work is credited to by default), light or dark, and moving
     drafts between devices. There are no accounts, so it all lives in this browser. */
  import { onMount } from 'svelte';
  import { Button } from '../../src/components/ui/button';
  import { Card } from '../../src/components/ui/card';
  import { Input } from '../../src/components/ui/input';
  import * as ToggleGroup from '../../src/components/ui/toggle-group';
  import { getTheme, onTheme, setTheme, type Mode } from '../../src/lib/theme';
  import type { Credit } from '../../src/lib/contribute';

  let { you = $bindable(), onfile }: { you: Credit; onfile: (f: File) => void } = $props();
  let picker = $state<HTMLInputElement | null>(null);
  const MODES: [Mode, string][] = [['auto', 'Auto'], ['light', 'Light'], ['dark', 'Dark']];
  let mode = $state<Mode>(getTheme().mode);
  onMount(() => onTheme((t) => (mode = t.mode)));
</script>

<div class="cms-body">
  <header class="cms-head"><h1>Settings</h1></header>
  <Card class="set">
    <h2>You</h2>
    <p class="hint">Your work is credited to this name when you send it, unless you choose otherwise then.</p>
    <div class="grid">
      <label class="f"><span>Your name</span><Input bind:value={you.name} autocomplete="name" placeholder="As you'd like to be credited" /></label>
      <label class="f"><span>GitHub username (optional)</span><Input bind:value={you.github} autocomplete="off" placeholder="So the credit links to you" /></label>
    </div>
  </Card>
  <Card class="set">
    <h2>Appearance</h2>
    <p class="hint">Auto follows your phone or computer.</p>
    <div><ToggleGroup.Root label="Appearance mode" value={mode} options={MODES} onValueChange={(m, e) => setTheme({ mode: m }, e)} /></div>
  </Card>
  <Card class="set">
    <h2>Drafts on another device</h2>
    <p class="hint">Drafts are kept in this browser only. To carry one to another device or browser, open it and press
      Save to a file, then open that file here on the other one.</p>
    <div>
      <Button onclick={() => picker?.click()}>Open a draft file</Button>
      <input bind:this={picker} type="file" accept=".json,application/json" hidden
        onchange={(e) => { const f = e.currentTarget.files?.[0]; if (f) onfile(f); e.currentTarget.value = ''; }} />
    </div>
  </Card>
</div>

<style>
  .cms-body{max-width:760px;padding:24px 28px 60px;display:flex;flex-direction:column;gap:16px}
  .cms-head h1{margin:0;font-family:var(--f-display);font-size:28px}
  :global(.set){display:flex;flex-direction:column;gap:10px;padding:18px}
  h2{margin:0;font-size:16px}
  .hint{margin:0;font-size:13.5px;line-height:1.5;color:var(--muted)}
  .grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(min(240px,100%),1fr));gap:10px}
  .f{display:flex;flex-direction:column;gap:6px}
  .f>span{font-size:13px;font-weight:600}
</style>
