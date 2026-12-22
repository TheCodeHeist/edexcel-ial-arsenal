<script lang="ts">
  import type { Snippet } from 'svelte';
  import type { HTMLAttributes } from 'svelte/elements';
  import { focusTrap } from '../../../lib/a11y';

  let { ref = $bindable(), label, modal = false, active = true, portal = false, onDismiss, children, ...rest }:
    Omit<HTMLAttributes<HTMLDivElement>, 'children' | 'role' | 'aria-label'> & {
      ref?: HTMLDivElement; label: string; modal?: boolean; active?: boolean; portal?: boolean;
      onDismiss?: () => void; children: Snippet;
    } = $props();

  function mount(node: HTMLDivElement, move: boolean) {
    if (move) document.body.append(node);
    return { destroy: () => { if (move) node.remove(); } };
  }
  function manageFocus(node: HTMLDivElement, enabled: boolean) {
    let trap: ReturnType<typeof focusTrap> | undefined;
    function update(on: boolean) {
      if (on) trap ??= focusTrap(node, () => onDismiss?.());
      else { trap?.destroy(); trap = undefined; }
    }
    update(enabled);
    return { update, destroy() { trap?.destroy(); } };
  }
</script>

<div {...rest} bind:this={ref} use:mount={portal} use:manageFocus={modal && active}
  role="dialog" aria-label={label} aria-modal={modal && active || undefined} tabindex={modal ? -1 : undefined}
  inert={!active}>
  {@render children()}
</div>
