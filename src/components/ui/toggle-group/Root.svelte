<script lang="ts" generics="T">
  /* Toggle Group (design-system/ui/toggle-group.md): pick one of a few. Two looks:
     - seg: the segmented control, a track with one pill that slides to the chosen item (Layout, Appearance, Per page);
     - chips: a row of Toggle chips after a small label (Filter by family).
     Items come from `options` ([value, label, short label for narrow screens?]) or as <ToggleGroup.Item>s, when an item
     holds more than words (a "Beta" badge). ArrowLeft/ArrowRight move between the items. Choosing the chosen one again
     does nothing. */
  import type { Snippet } from 'svelte';
  import { indicator } from '../../../lib/motion';
  import { setGroup } from './context.svelte';
  import Item from './Item.svelte';

  let { value = $bindable(), onValueChange, label, look = 'seg', density, slide: glide = true, heading = look === 'chips', options, class: cls = '', children }: {
    value: T;
    /** called after the value changed, with the press (a theme change starts its animation from it) */
    onValueChange?: (v: T, e: MouseEvent) => void;
    /** what the group chooses, for screen readers ("Appearance mode"); the chips look also shows it */
    label: string;
    look?: 'seg' | 'chips';
    /** Restore the compact lab track only on phone in the New Design. */
    density?: 'lab-compact';
    /** seg look: the pill slides between items (default). Off for a row that wraps or scrolls sideways, where a
        pill moving between lines would jump. */
    slide?: boolean;
    /** chips look: show `label` before the chips (default), or not */
    heading?: boolean;
    options?: readonly (readonly [T, string, string?])[];
    class?: string;
    children?: Snippet;
  } = $props();

  setGroup({
    get value() { return value; },
    get look() { return look; },
    select(v, e) {
      if (v === value) return;
      value = v as T;
      onValueChange?.(v as T, e);
    },
  });

  // the sliding pill is the seg look's
  const slide = (node: HTMLElement, on: boolean) => (on ? indicator(node) : undefined);

  function keys(e: KeyboardEvent) {
    if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(e.key)) return;
    const all = [...(e.currentTarget as HTMLElement).querySelectorAll<HTMLButtonElement>(':scope > button:not(:disabled)')];
    const i = all.indexOf(document.activeElement as HTMLButtonElement);
    if (i < 0) return;
    e.preventDefault();
    const to = e.key === 'Home' ? 0 : e.key === 'End' ? all.length - 1 : (i + (e.key === 'ArrowRight' ? 1 : -1) + all.length) % all.length;
    all[to].focus();
  }
</script>

<!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
<div class="{look === 'seg' ? 'seg' : 'frow'} {cls}" role="group" aria-label={label} data-density={look === 'seg' ? density : undefined} use:slide={look === 'seg' && glide} onkeydown={keys}>
  {#if look === 'chips' && heading}<b>{label}</b>{/if}
  {#if options}
    {#each options as [v, text, short] (v)}
      <Item value={v} label={short ? text : undefined}>{#if short}<span class="lg">{text}</span><span class="sm">{short}</span>{:else}{text}{/if}</Item>
    {/each}
  {/if}
  {@render children?.()}
</div>
