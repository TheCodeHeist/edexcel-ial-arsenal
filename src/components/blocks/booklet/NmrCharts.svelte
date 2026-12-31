<script lang="ts">
  /* The Data Booklet's two NMR charts (page 8), drawn from the coordinates in databooklet.ts so each box covers the
     same shifts as on paper. Wider than a phone, so they scroll sideways. Point at a chart and a line runs up from the scale with the shift it is at, lighting every box it
     crosses, the way a short ruler is used on the printed one. By touch, a tap puts the line down and it
     stays, and the knob on the scale drags it; a swipe anywhere else still scrolls. */
  import { CHEM_NMR, type NmrChart } from '../../../data/databooklet';

  // where each chart's line is, in the drawing's own units; null is no line
  let at = $state<(number | null)[]>(CHEM_NMR.map(() => null));
  let svgs = $state<SVGSVGElement[]>([]);
  const ppm = (c: NmrChart, x: number) => (c.zero - x) / c.per;
  const parts = (s: string) => s.split('*').map((text, i) => ({ text, bold: i % 2 === 1 }));
  const keepOn = (c: NmrChart, x: number) => Math.min(Math.max(x, c.from), c.to);
  function under(e: MouseEvent, n: number) {
    const box = svgs[n].getBoundingClientRect();
    return ((e.clientX - box.left) / box.width) * CHEM_NMR[n].w;
  }
  function point(e: MouseEvent, n: number) {
    const c = CHEM_NMR[n], x = under(e, n);
    at[n] = x >= c.from && x <= c.to ? x : null;
  }
  // a finger resting on the chart may be about to scroll it, so only a mouse or pen moves the line by hovering
  const hover = (e: PointerEvent, n: number) => { if (e.pointerType !== 'touch') point(e, n); };
  const leave = (e: PointerEvent, n: number) => { if (e.pointerType !== 'touch') at[n] = null; };

  let grab: number | null = null;   // how far from the line the knob was picked up, so it doesn't jump
  function hold(e: PointerEvent & { currentTarget: HTMLElement }, n: number) {
    const x = at[n] ?? middle(CHEM_NMR[n]);
    grab = x - under(e, n);
    at[n] = x;
    e.currentTarget.setPointerCapture(e.pointerId);
  }
  function drag(e: PointerEvent, n: number) { if (grab !== null) at[n] = keepOn(CHEM_NMR[n], under(e, n) + grab); }
  const middle = (c: NmrChart) => (c.from + c.to) / 2;
  // the arrow keys go by the last figure of the reading, or ten of them with Shift; left is a higher shift, as drawn
  function key(e: KeyboardEvent, n: number) {
    const by = { ArrowLeft: 1, ArrowUp: 1, ArrowRight: -1, ArrowDown: -1 }[e.key];
    if (e.key === 'Escape' && at[n] !== null) { e.stopPropagation(); e.preventDefault(); at[n] = null; return; }
    if (!by) return;
    e.preventDefault();
    const c = CHEM_NMR[n], unit = 10 ** c.dp;
    const v = (Math.round(ppm(c, at[n] ?? middle(c)) * unit) + by * (e.shiftKey ? 10 : 1)) / unit;
    at[n] = keepOn(c, c.zero - v * c.per);
  }
  const reading = (c: NmrChart, x: number) => `${ppm(c, x).toFixed(c.dp).replace('-', '−')} ppm`;
  // for a screen reader: each box as a range read off the drawing
  const words = (c: NmrChart) => c.boxes.map(([x1, , x2, , ...l]) =>
    `${l.filter((s) => s !== 'O' && s !== '‖').join(' ').replace(/\*/g, '')}: about ${ppm(c, x2).toFixed(c.dp)} to ${ppm(c, x1).toFixed(c.dp)}`);
</script>

{#each CHEM_NMR as c, n (c.nucleus)}
  {@const x = at[n]}
  <h5 class="bk-h">{c.nucleus} nuclear magnetic resonance chemical shifts relative to tetramethylsilane (TMS)</h5>
  <!-- svelte-ignore a11y_no_noninteractive_tabindex (it scrolls sideways, so the keyboard has to reach it) -->
  <div class="nmr-scroll" role="region" aria-label={`${c.nucleus} chemical shift chart`} tabindex="0">
    <div class="nmr-box">
    <!-- svelte-ignore a11y_no_static_element_interactions, a11y_click_events_have_key_events (the knob does the same from the keyboard) -->
    <svg class="nmr" bind:this={svgs[n]} viewBox={`0 ${c.top} ${c.w} ${c.h}`} aria-hidden="true" onpointermove={(e) => hover(e, n)} onclick={(e) => point(e, n)} onpointerleave={(e) => leave(e, n)}>
      {#each c.boxes as [x1, y1, x2, y2, ...lines]}
        {@const step = 26}
        {@const y0 = (y1 + y2) / 2 - ((lines.length - 1) * step) / 2 + 7}
        <rect class:met={x !== null && x >= x1 && x <= x2} x={x1} y={y1} width={x2 - x1} height={y2 - y1} />
        {#each lines as l, i}<text x={(x1 + x2) / 2} y={y0 + i * step}>{#each parts(l) as p}<tspan class:b={p.bold}>{p.text}</tspan>{/each}</text>{/each}
      {/each}
      {#each c.points as [px, y, name, value]}
        <text x={px} y={y + 7}>{name}</text>
        {#if value}<path d={`M${px} ${y + 17}v21`} /><text x={px} y={y + 59}>{value}</text>{/if}
      {/each}
      <path d={`M${c.from} ${c.axisY}H${c.to}`} />
      {#each c.ticks as v}
        <path d={`M${c.zero - v * c.per} ${c.axisY - 15}v15`} />
        <text class="ax" x={c.zero - v * c.per} y={c.axisY + 33}>{v.toFixed(c.dp).replace('-', '−')}</text>
      {/each}
      {#if n === 0}<text class="ax" x={(c.from + c.to) / 2} y={c.axisY + 80}>δ/ppm for TMS</text>{/if}
      {#if x !== null}
        <path class="rule" d={`M${x} ${c.top + 6}V${c.axisY}`} />
        <!-- beside the line, on whichever side has room; at both ends, since a small window may show only one -->
        {@const left = x > c.w - 130}
        {#each [c.top + 26, c.axisY - 24] as y}<text class={['ax rule-t', left && 'left']} x={x + (left ? -9 : 9)} {y}>{reading(c, x)}</text>{/each}
      {/if}
    </svg>
    <div class="nmr-knob" role="slider" tabindex="0" aria-label={`Chemical shift on the ${c.nucleus} chart`} aria-orientation="horizontal"
      aria-valuemin={ppm(c, c.to)} aria-valuemax={ppm(c, c.from)} aria-valuenow={Number(ppm(c, x ?? middle(c)).toFixed(c.dp))} aria-valuetext={reading(c, x ?? middle(c))}
      style:left={`${((x ?? middle(c)) / c.w) * 100}%`} style:top={`${((c.axisY - c.top) / c.h) * 100}%`}
      onpointerdown={(e) => hold(e, n)} onpointermove={(e) => drag(e, n)} onlostpointercapture={() => (grab = null)} onkeydown={(e) => key(e, n)}></div>
    </div>
  </div>
  <ul class="sr-only">{#each words(c) as w}<li>{w} ppm</li>{/each}{#each c.points as [, , name, value]}{#if value}<li>{name}: {value} ppm</li>{/if}{/each}</ul>
{/each}
