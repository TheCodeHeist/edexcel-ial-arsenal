<script lang="ts">
  /* The inspector beside the Build board. With a part selected: its settings and what it is doing now
     (p.d., current, power, resistance). With a wire: the current in it. With nothing: every meter reading and
     how to use the board. */
  import Seg from '../../components/ui/Seg.svelte';
  import { KINDS, LAMPS, thermR, ldrR, type Control, type Part, type Props } from './parts';
  import type { Solution } from './solve';
  import type { Editor } from './editor.svelte';
  import type { Clock } from './transient.svelte';
  import Plot from './Plot.svelte';
  import { niceMax } from './lab';
  import { si, num, ohms, meter } from './format';

  let { ed, sol, clock = null, pins = $bindable([]), onpin }: { ed: Editor; sol: Solution; clock?: Clock | null; pins?: string[]; onpin?: () => void } = $props();
  /** Pin or unpin a channel ('<id>:v' or '<id>:i') on the oscilloscope; pinning opens it. */
  function pin(k: string) { const on = !pins.includes(k); pins = on ? [...pins, k] : pins.filter((x) => x !== k); if (on) onpin?.(); }

  /* the trace: the selected part's p.d. and current over the oscilloscope's timebase (only while time runs) */
  const scope = $derived.by(() => {
    if (!clock || !part) return null;
    const kv = part.id + ':v', ki = part.id + ':i';
    const tr = clock.trace.filter((s) => s.m[kv] !== undefined).map((s) => ({ t: s.t, v: s.m[kv], i: s.m[ki] }));
    if (tr.length < 2) return null;
    const t0 = Math.max(0, clock.t - clock.window), t1 = t0 + clock.window;
    const range = (xs: number[]): [number, number] => {
      const lo = Math.min(0, ...xs), hi = Math.max(0, ...xs);
      return [lo < 0 ? -niceMax(-lo) : 0, hi > 0 ? niceMax(hi) : lo < 0 ? 0 : 1];
    };
    const iv = tr.map((x) => x.i), peak = Math.max(...iv.map(Math.abs));
    const [k, unit] = peak > 0 && peak < 1e-4 ? [1e6, 'µA'] : peak < 0.1 ? [1000, 'mA'] : [1, 'A'];
    return {
      xr: [t0, t1] as [number, number],
      v: { yr: range(tr.map((x) => x.v)), pts: tr.map((x) => [x.t, x.v] as [number, number]) },
      i: { yr: range(iv.map((x) => x * k)), pts: tr.map((x) => [x.t, x.i * k] as [number, number]), unit },
    };
  });

  const part = $derived(ed.part);
  const wire = $derived(ed.wire);
  const R = $derived(part ? sol.parts[part.id] : null);
  const clean = (x: number) => (Math.abs(x) < 1e-6 ? 0 : x);

  /* log sliders run 0–1000 and snap to 2 significant figures */
  const toLog = (v: number, c: Control) => (1000 * Math.log(v / c.min!)) / Math.log(c.max! / c.min!);
  const fromLog = (t: number, c: Control) => Number((c.min! * Math.pow(c.max! / c.min!, t / 1000)).toPrecision(2));

  function shown(c: Control, v: number) {
    if (c.key === 'wiper') return Math.round(v * 100) + '%';
    if (c.key === 'R' || c.key === 'r') return ohms(v);
    if (c.key === 'lux') return num(v, 2) + ' lx';
    if (c.key === 'C') return si(v, 'F', 2);
    if (c.key === 'freq') return num(v, 2) + ' Hz';
    return num(v) + ' ' + c.unit;
  }
  function set(p: Part, k: keyof Props, v: Props[keyof Props]) { ed.setProp(p.id, k, v); }

  const rows = $derived.by((): [string, string][] => {
    if (!part || !R) return [];
    const P = part.p;
    switch (part.kind) {
      case 'cell': {
        const r = P.r ?? 0, I = clean(R.i);
        return [['Terminal p.d.', si(clean(R.v), 'V')], ['Current', si(I, 'A')], ['Lost volts (Ir)', si(clean(I * r), 'V')], ['Power to circuit', si(clean(R.p), 'W')]];
      }
      case 'ammeter': return [['Reading', meter(R.reading ?? 0, 'A')], ['p.d. across it', '0 V (ideal)']];
      case 'voltmeter': return [['Reading', meter(R.reading ?? 0, 'V')], ['Current through it', '0 A (ideal)']];
      case 'capacitor': return [['p.d.', si(clean(R.v), 'V')], ['Charge Q = CV', si(clean(R.q ?? 0), 'C')], ['Energy ½CV²', si(clean(R.energy ?? 0), 'J')], ['Current', si(clean(R.i), 'A')]];
      case 'ac': {
        const V0 = P.emf ?? 0, f = P.freq ?? 1;
        return [['e.m.f. now', si(clean(R.v), 'V')], ['Current now', si(clean(R.i), 'A')], ['Peak V₀', si(V0, 'V')], ['r.m.s. V₀/√2', si(V0 / Math.SQRT2, 'V')], ['Frequency', si(f, 'Hz')], ['Period 1/f', si(1 / f, 's')]];
      }
      case 'switch2': return [['Position', P.on ? 'A' : 'B'], ['Current', si(clean(R.i), 'A')]];
      case 'switch': return [['State', P.on ? 'Closed' : 'Open'], ['Current', si(clean(R.i), 'A')], ['p.d. across it', si(clean(R.v), 'V')]];
      default: {
        const out: [string, string][] = [['p.d.', si(clean(R.v), 'V')], ['Current', si(clean(R.i), 'A')], ['Power', si(clean(R.p), 'W')]];
        if (part.kind === 'thermistor') out.push(['Resistance', ohms(thermR(P.T ?? 20))]);
        else if (part.kind === 'ldr') out.push(['Resistance', ohms(ldrR(P.lux ?? 100))]);
        else if (part.kind === 'lamp' || part.kind === 'diode' || part.kind === 'led') out.push(['Resistance now (V/I)', Math.abs(R.i) < 1e-6 ? 'very large' : ohms(Math.abs(R.R ?? 0))]);
        if (part.kind === 'lamp') out.push(['Brightness', Math.round((R.bright ?? 0) * 100) + '% of rated power']);
        return out;
      }
    }
  });

  const meters = $derived(ed.c.parts.filter((p) => p.kind === 'ammeter' || p.kind === 'voltmeter'));
  const wireI = $derived(wire ? Math.max(0, ...(sol.flows[wire.id] ?? []).map((f) => Math.abs(f.i))) : 0);
</script>

<div class="insp">
  {#if part && R}
    {@const K = KINDS[part.kind]}
    {#key part.id}
      <div class="ins-head swap">
        <div><div class="ins-name">{part.name}</div><p class="ins-kind">{K.label}{part.kind === 'lamp' ? ` · ${LAMPS[part.p.rating ?? '6V'].label}` : ''}</p></div>
        <div class="ins-acts">
          <button class="btn" type="button" onclick={() => ed.rotate()} aria-label="Rotate 45° (R)">Rotate 45°</button>
          <button class="btn" type="button" onclick={() => ed.remove()} aria-label="Delete (Delete key)">Delete</button>

        </div>
      </div>
    {/key}
    <p class="why ins-note">{K.note}</p>
    <div class="pinrow" role="group" aria-label="Pin to the oscilloscope">
      {#if part.kind === 'ammeter' || part.kind === 'voltmeter'}
        {@const k = part.id + (part.kind === 'ammeter' ? ':i' : ':v')}
        <button class="btn" class:primary={pins.includes(k)} type="button" aria-pressed={pins.includes(k)} data-sim-toggle onclick={() => pin(k)}>{pins.includes(k) ? 'Pinned to scope' : 'Pin to scope'}</button>
      {:else}
        {#each [['v', 'voltage'], ['i', 'current']] as const as [q, word] (q)}
          {@const k = part.id + ':' + q}
          <button class="btn" class:primary={pins.includes(k)} type="button" aria-pressed={pins.includes(k)} data-sim-toggle onclick={() => pin(k)}
            title={pins.includes(k) ? `Unpin ${part.name}'s ${word}` : `Show ${part.name}'s ${word} on the oscilloscope`}>{pins.includes(k) ? `Pinned ${q.toUpperCase()}` : `Pin ${word}`}</button>
        {/each}
      {/if}
    </div>
    {#if R.short}<p class="warn">Short circuit: the terminals are joined by a path with almost no resistance, so a very large current flows.</p>{/if}

    {#each K.controls as c (c.key)}
      <div class="ctl">
        {#if c.type === 'range' || c.type === 'log'}
          {@const v = Number(part.p[c.key] ?? 0)}
          <label class="ctl-l" for="ctl-{part.id}-{c.key}"><span>{c.label}</span><b>{shown(c, v)}</b></label>
          {#if c.type === 'range'}
            <input id="ctl-{part.id}-{c.key}" class="slider" type="range" min={c.min} max={c.max} step={c.step} value={v}
              oninput={(e) => set(part, c.key, Number(e.currentTarget.value))} />
          {:else}
            <input id="ctl-{part.id}-{c.key}" class="slider" type="range" min="0" max="1000" step="1" value={toLog(Math.max(v, c.min!), c)}
              oninput={(e) => set(part, c.key, fromLog(Number(e.currentTarget.value), c))} />
          {/if}
        {:else if c.type === 'toggle'}
          <div class="ctl-l"><span>{c.label}</span></div>
          <Seg label={c.label} options={part.kind === 'switch2' ? [['on', 'A'], ['off', 'B']] : [['on', 'Closed'], ['off', 'Open']]} value={part.p.on ? 'on' : 'off'} onchange={(v) => set(part, 'on', v === 'on')} />
        {:else if c.type === 'select' && c.options}
          <div class="ctl-l"><span>{c.label}</span></div>
          <div class="chiprow" role="group" aria-label={c.label}>
            {#each c.options as [v, text] (v)}
              <button type="button" class="fchip" aria-pressed={String(part.p[c.key]) === v} onclick={() => set(part, c.key, v as never)}>{text}</button>
            {/each}
          </div>
        {/if}
      </div>
    {/each}

    <dl class="reads">
      {#each rows as [k, v] (k)}<div><dt>{k}</dt><dd>{v}</dd></div>{/each}
    </dl>
    {#if scope}
      <div class="scopes">
        <!-- a meter traces only what it measures: an ideal voltmeter carries no current, an ideal ammeter has no p.d. -->
        {#if part.kind !== 'ammeter'}<Plot h={210} xr={scope.xr} yr={scope.v.yr} xLabel="t / s" yLabel="V / V" curve={scope.v.pts} trace probe label="p.d. of {part.name} against time" />{/if}
        {#if part.kind !== 'voltmeter'}<Plot h={210} xr={scope.xr} yr={scope.i.yr} xLabel="t / s" yLabel="I / {scope.i.unit}" curve={scope.i.pts} trace probe label="current in {part.name} against time" />{/if}
      </div>
    {:else if clock && part}
      <p class="why">Press Play to trace {part.name}’s p.d. and current against time.</p>
    {/if}
  {:else if wire}
    <div class="ins-head swap">
      <div><div class="ins-name">Wire</div><p class="ins-kind">Connecting lead, zero resistance</p></div>
      <div class="ins-acts"><button class="btn" type="button" onclick={() => ed.remove()}>Delete</button></div>
    </div>
    <dl class="reads"><div><dt>Current</dt><dd>{si(clean(wireI), 'A')}</dd></div></dl>
  {:else}
    <div class="ins-head"><div><div class="ins-name">Circuit</div><p class="ins-kind">Nothing selected</p></div></div>
    {#if meters.length}
      <dl class="reads">
        {#each meters as m (m.id)}
          <div><dt>{m.name}</dt><dd>{meter(sol.parts[m.id]?.reading ?? 0, m.kind === 'ammeter' ? 'A' : 'V')}</dd></div>
        {/each}
      </dl>
    {/if}
    <ul class="tips">
      <li><b>Add</b> a part from the bin; it lands in a free spot.</li>
      <li><b>Wire</b> by dragging from a terminal (or any grid dot, with a mouse) to another point.</li>
      <li><b>Insert</b> a part into a wire by dropping it on the wire.</li>
      <li><b>Select</b> a part to change its value, rotate it (R) or delete it (Delete).</li>
      <li>Red rings mark terminals that are not connected to anything.</li>
    </ul>
  {/if}

  {#if ed.c.parts.length}
    <div class="ph plist-h"><h2>On the board</h2><span class="score">{ed.c.parts.length}</span></div>
    <div class="plist">
      {#each ed.c.parts as p (p.id)}
        <button type="button" class="fchip" aria-pressed={part?.id === p.id} onclick={() => ed.select(part?.id === p.id ? null : { t: 'part', id: p.id })}>{p.name}</button>
      {/each}
    </div>
  {/if}
</div>
