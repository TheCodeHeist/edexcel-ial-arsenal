<script lang="ts">
  import { onMount, onDestroy } from 'svelte';
  import * as Dialog from '../ui/dialog';
  import { Button, buttonClass } from '../ui/button';
  import { Checkbox } from '../ui/checkbox';
  import { NativeSelect } from '../ui/native-select';
  import { Progress } from '../ui/progress';
  import { Alert } from '../ui/alert';
  import { Collapsible } from '../ui/collapsible';
  import { prepareBatch, selection, type BatchResult, type DownloadKind, type DownloadPaper } from '../../lib/papers/batchDownload';

  let { unit, papers }: { unit: string; papers: DownloadPaper[] } = $props();
  const years = $derived([...new Set(papers.map(p => p.year))].sort());
  let start = $state('');
  let end = $state('');
  const from = $derived(start || years[0] || '');
  const to = $derived(end || years.at(-1) || '');
  let kind = $state<DownloadKind>('both');
  let variants = $state(true);
  let open = $state(false);
  let ready = $state(false);
  onMount(() => { ready = true; });
  let running = $state(false);
  let result = $state<BatchResult | null>(null);
  let objectUrl = $state('');
  let count = $state(0);
  let current = $state('');
  let failure = $state('');
  let controller: AbortController | undefined;
  const picked = $derived(selection(papers, from, to, kind, variants));

  function clearResult() {
    result = null;
    failure = '';
    if (objectUrl) {
      const old = objectUrl;
      objectUrl = '';
      // Safari can start reading the Blob after the Save click returns.
      setTimeout(() => URL.revokeObjectURL(old), 30000);
    }
  }

  function closed() {
    controller?.abort();
    clearResult();
  }
  onDestroy(closed);

  function change() { clearResult(); }
  function startChanged() {
    if (from > to) end = from;
    change();
  }
  function endChanged() {
    if (to < from) start = to;
    change();
  }

  async function prepare() {
    if (running || !picked.files.length) return;
    clearResult();
    const token = new AbortController();
    controller = token;
    const { files, missing } = picked;
    running = true;
    count = 0;
    current = '';
    try {
      const res = await prepareBatch(files, missing, token.signal, (done, total, file) => {
        count = done;
        current = file.label;
      });
      if (token.signal.aborted) return;
      result = res;
      if (res.archive) objectUrl = URL.createObjectURL(res.archive);
    } catch (err) {
      if (!token.signal.aborted) failure = 'The ZIP could not be made. Open the original PDF links below.';
    } finally {
      if (controller === token) {
        controller = undefined;
        running = false;
      }
    }
  }
</script>

<Dialog.Root bind:open onOpenChange={(value) => { if (!value) closed(); }}>
  <Dialog.Trigger class={buttonClass({ size: 'sm' })} aria-label={`Batch download ${unit}`} disabled={!ready}>Batch download</Dialog.Trigger>
  <Dialog.Content size="md" align="center" snap={1}>
    <Dialog.Header title="Batch download" eyebrow={unit} />
    <Dialog.Body>
      <Dialog.Description>Choose a range of years and what to download. Papers are fetched from their original sources, not stored on Arsenal.</Dialog.Description>
      <div class="options">
        <label>From
          <NativeSelect aria-label="From year" value={start} onchange={(e) => { start = e.currentTarget.value; startChanged(); }} disabled={running}>
            <option value="">Earliest ({years[0]})</option>
            {#each years as year}<option value={year}>{year}</option>{/each}
          </NativeSelect>
        </label>
        <label>To
          <NativeSelect aria-label="To year" value={end} onchange={(e) => { end = e.currentTarget.value; endChanged(); }} disabled={running}>
            <option value="">Latest ({years.at(-1)})</option>
            {#each years as year}<option value={year}>{year}</option>{/each}
          </NativeSelect>
        </label>
        <label class="kind">Files
          <NativeSelect aria-label="File type" value={kind} onchange={(e) => { kind = e.currentTarget.value as DownloadKind; change(); }} disabled={running}>
            <option value="both">Question papers + mark schemes</option>
            <option value="qp">Question papers only</option>
            <option value="ms">Mark schemes only</option>
          </NativeSelect>
        </label>
      </div>
      {#if papers.some(p => p.variant)}
        <Checkbox bind:checked={variants} onchange={change} disabled={running}>Include alternative papers (A/R)</Checkbox>
      {/if}
      <p class="summary" aria-live="polite">{picked.files.length} PDFs · {picked.papers} papers</p>
      {#if picked.missing.length}
        <Alert tone="info" title={`${picked.missing.length} mark scheme${picked.missing.length === 1 ? '' : 's'} unavailable`}>{picked.missing.join(', ')}.</Alert>
      {/if}
      {#if picked.files.length}
        <p class="help">ZIPs are limited to 120 MB. Some archives may block batch downloads; you can always open their original links below.</p>
      {:else}
        <p class="help">No PDFs match this selection. Try a different year or file type.</p>
      {/if}
      {#if running}
        <div class="status" role="status">
          <Progress value={count / Math.max(picked.files.length, 1)} label="Preparing ZIP" class="batch-progress" />
          <span>{count} of {picked.files.length} checked · {current}</span>
        </div>
      {:else if result}
        {#if result.skipped.length}
          <Alert title={result.archive ? 'Partial ZIP' : 'ZIP unavailable'}>{result.saved.length} of {picked.files.length} PDFs included. Open the {result.skipped.length} remaining original links below, or try a smaller year range.</Alert>
        {:else}
          <Alert tone="good" title="ZIP ready">{result.saved.length} PDFs, sorted into year folders. Save it below.</Alert>
        {/if}
      {:else if failure}
        <Alert>{failure}</Alert>
      {/if}
      {#if picked.files.length && !running}
        <Collapsible class="batch-links" open={!!result?.skipped.length}
          title={`${result?.skipped.length ? 'Remaining original links' : 'View original PDF links'} (${result?.skipped.length || picked.files.length})`}>
          <ul class="links">
            {#each (result?.skipped.length ? result.skipped : picked.files) as file (file.path)}
              <li><a href={file.url} target="_blank" rel="noopener noreferrer">{file.label}</a><span>{file.provider}</span></li>
            {/each}
          </ul>
        </Collapsible>
      {/if}
    </Dialog.Body>
    <Dialog.Footer>
      <Dialog.Close class={buttonClass()}>{running ? 'Cancel' : 'Close'}</Dialog.Close>
      {#if objectUrl}
        <Button variant="primary" href={objectUrl} download={`${unit}-${from}-${to}.zip`}>Save{result?.skipped.length ? ' partial' : ''} ZIP</Button>
      {:else}
        <Button variant="primary" disabled={running || !picked.files.length} onclick={prepare}>{running ? 'Preparing…' : result ? 'Retry ZIP' : 'Prepare ZIP'}</Button>
      {/if}
    </Dialog.Footer>
  </Dialog.Content>
</Dialog.Root>

<style>
  .options { display:grid; grid-template-columns:repeat(2,minmax(0,1fr)); gap:12px; margin:16px 0; }
  .options label { display:grid; gap:6px; color:var(--muted); font-size:13px; }
  .options .kind { grid-column:1/-1; }
  .options :global(.ui-select), .options :global(select) { width:100%; min-width:0; }
  .summary { margin:16px 0 8px; font-weight:600; }
  .help { margin:12px 0; color:var(--muted); font-size:13px; }
  .status { display:grid; gap:8px; color:var(--muted); font-size:13px; }
  .status :global(.batch-progress) { width:100%; }
  :global(.batch-links) { margin-top:14px; }
  .links { padding:0; list-style:none; margin:8px 0 0; }
  .links li { padding:9px 0; border-bottom:1px solid var(--line); display:flex; flex-wrap:wrap; align-items:baseline; justify-content:space-between; gap:4px 12px; }
  .links a { color:var(--accent); text-decoration:underline; text-underline-offset:3px; }
  .links span { color:var(--muted); font-size:12px; }
</style>
