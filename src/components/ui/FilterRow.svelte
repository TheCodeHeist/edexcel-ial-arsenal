<script lang="ts" generics="T extends string">
  /* Kept for the labs (on hold): a labelled row of chips where one is chosen is <ToggleGroup.Root look="chips">
     now (ui/toggle-group). New code uses that; this only passes through to it. Options are [value, label, family
     class?, title?]; the family class (t-redox, t-ligand …) colours the chosen chip. */
  import * as ToggleGroup from './toggle-group';
  let { label, options, value = $bindable(), onchange }: {
    label: string; options: readonly (readonly [T, string, string?, string?])[]; value: T; onchange?: (v: T) => void;
  } = $props();
</script>

<ToggleGroup.Root look="chips" bind:value {label} onValueChange={(v) => onchange?.(v)}>
  {#each options as [v, text, cls, title] (v)}
    <ToggleGroup.Item value={v} class={cls} {title}>{text}</ToggleGroup.Item>
  {/each}
</ToggleGroup.Root>
