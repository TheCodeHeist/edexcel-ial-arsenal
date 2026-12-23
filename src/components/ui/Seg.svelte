<script lang="ts" generics="T extends string">
  /* Kept for the labs, which use it 69 times and are on hold: a segmented control is <ToggleGroup.Root> now
     (ui/toggle-group, design-system/ui/toggle-group.md). New code uses that; this only passes through to it.
     <Seg label="Layout" options={[['cards','Cards'],['flow','Flowchart']]} bind:value={layout} /> */
  import * as ToggleGroup from './toggle-group';
  let { options, value = $bindable(), label, onchange, cls = '' }: {
    options: readonly (readonly [T, string, string?])[]; value: T; label: string; onchange?: (v: T) => void; cls?: string;
  } = $props();
</script>

<ToggleGroup.Root density="lab-compact" bind:value {label} {options} class={cls} onValueChange={(v) => onchange?.(v)} />
