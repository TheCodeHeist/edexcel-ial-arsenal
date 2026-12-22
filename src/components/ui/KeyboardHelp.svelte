<script lang="ts">
  import { Button } from './button';
  /* Keyboard shortcuts help modal, opened with ? (outside text inputs) or from Settings / Ctrl+K.
     Lists site-wide navigation keys, lab 3D/canvas controls, and past-paper shortcuts. */
  import { onMount } from 'svelte';
  import * as Dialog from './dialog';
  import { Kbd } from './kbd';

  let open = $state(false);
  let onSim = $state(false);

  function close() { open = false; }


  onMount(() => {
    onSim = document.body.classList.contains('sim');
    const onOpen = () => { open = true; };
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== '?' || e.ctrlKey || e.metaKey || e.altKey) return;
      const t = e.target as HTMLElement | null;
      if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable || t.tagName === 'MATH-FIELD')) return;
      e.preventDefault();
      open = !open;
    };
    window.addEventListener('arsenal-shortcuts', onOpen);
    document.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('arsenal-shortcuts', onOpen);
      document.removeEventListener('keydown', onKey);
    };
  });
</script>

<Dialog.Root bind:open>
  <Dialog.Content size="sm">
    <Dialog.Header title="Keyboard shortcuts" closeLabel="Close keyboard shortcuts" />
    <Dialog.Body>
      <section class="kb-sec">
        <h3>Site-wide</h3>
        <ul class="kb-list">
          <li><span>Search, or do anything</span><span class="kb-keys"><Kbd>Ctrl</Kbd><Kbd>K</Kbd> / <Kbd>⌘</Kbd><Kbd>K</Kbd></span></li>
          <li><span>In search: what else a result can do</span><span class="kb-keys"><Kbd>→</Kbd></span></li>
          <li><span>Formula &amp; Data Booklet</span><span class="kb-keys"><Kbd>Alt</Kbd><Kbd>B</Kbd></span></li>
          <li><span>Kernel, the AI helper</span><span class="kb-keys"><Kbd>Alt</Kbd><Kbd>K</Kbd></span></li>
          <li><span>Show / hide this help</span><span class="kb-keys"><Kbd>?</Kbd></span></li>
          <li><span>Close open dialog or panel</span><span class="kb-keys"><Kbd>Esc</Kbd></span></li>
          <li><span>Move between controls</span><span class="kb-keys"><Kbd>Tab</Kbd> / <Kbd>Shift</Kbd><Kbd>Tab</Kbd></span></li>
          <li><span>Skip to main content (at top of page)</span><span class="kb-keys"><Kbd>Tab</Kbd> then <Kbd>Enter</Kbd></span></li>
        </ul>
      </section>

      <section class="kb-sec">
        <h3>3D &amp; interactive labs{onSim ? ' (this page)' : ''}</h3>
        <ul class="kb-list">
          <li><span>Rotate 3D view (when canvas is focused)</span><span class="kb-keys"><Kbd>←</Kbd><Kbd>→</Kbd><Kbd>↑</Kbd><Kbd>↓</Kbd></span></li>
          <li><span>Zoom in / out in 3D view</span><span class="kb-keys"><Kbd>+</Kbd> / <Kbd>−</Kbd></span></li>
          <li><span>Reset 3D camera</span><span class="kb-keys"><Kbd>R</Kbd></span></li>
          <li><span>Move focused point or component</span><span class="kb-keys"><Kbd>←</Kbd><Kbd>→</Kbd><Kbd>↑</Kbd><Kbd>↓</Kbd></span></li>
        </ul>
      </section>

      <div class="kb-foot">
        <a href="/accessibility/">Accessibility statement</a>
        <Button onclick={() => { close(); setTimeout(() => window.dispatchEvent(new CustomEvent('arsenal-a11y')), 0); }}>Accessibility settings</Button>
      </div>
    </Dialog.Body>
  </Dialog.Content>
</Dialog.Root>
