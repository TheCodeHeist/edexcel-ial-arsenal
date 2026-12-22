<script lang="ts">
  import * as Drawer from '../../src/components/ui/drawer';
  let open = $state(false), snap = $state(0), remembered = $state(0), manualCount = $state(0), stage = $state(0), dismissible = $state(true);
</script>
<button type="button" onclick={() => stage++}>Stage action</button>
<button type="button" aria-pressed={!dismissible} onclick={() => (dismissible = false)}>Require Done</button>
<output aria-label="Stage count">{stage}</output>
<output aria-label="Snap state">{snap}:{remembered}:{manualCount}</output>
<Drawer.Persistent title="Controls" {dismissible} bind:open bind:snap initialSnap={() => remembered}
  snapPoints={['260px', '640px']} onSnap={(index) => { remembered = index; manualCount++; }}>
  <label>Number <input type="number" /></label>
  <button type="button">Another field</button>
</Drawer.Persistent>
