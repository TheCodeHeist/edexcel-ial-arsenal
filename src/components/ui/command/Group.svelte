<script lang="ts">
  /* A small heading over the rows that follow it ("Papers", "Settings"). Rows stay direct children of the List, so
     ↑ ↓ run straight through the groups. */
  let { heading }: { heading: string } = $props();
</script>

<p class="cmd-group" role="presentation">{heading}</p>
