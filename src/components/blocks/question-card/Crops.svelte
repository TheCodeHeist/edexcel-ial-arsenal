<script lang="ts">
  /* Crops of the printed page, at printed size. `alt` is the same words for each, or a function of its place. */
  import { cropAttrs, type CropLike } from './crop';

  let { crops, alt = '' }: { crops: CropLike[]; alt?: string | ((i: number) => string) } = $props();
</script>

{#each crops as c, i}<img class="crop" {...cropAttrs(c)} loading="lazy" decoding="async" alt={typeof alt === 'function' ? alt(i) : alt} />{/each}
