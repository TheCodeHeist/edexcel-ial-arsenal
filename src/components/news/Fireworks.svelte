<script lang="ts">
  /* Fireworks over the dimmed page, around the New Year window and never on it. They are drawn like the ones in the
     2027 drawing: thin lines and dots, set out by compass, in the site's own colours.
     A short show of about ten seconds, then the canvas is empty and nothing runs any more. It never starts for a student
     who asked for less motion, does less work on a weak device, and gives up if the device can't keep pace. At most
     two small bursts begin in any second and none of them fills in or flashes. Closing the window ends it. */
  import { onMount } from 'svelte';
  import { getPerf, isReducedMotion } from '../../lib/perf';

  const RISE = 750, BURST = 1900;
  /** When each one goes up, in ms after the window opens. */
  const SHOW = [500, 1500, 2400, 3500, 4300, 5400, 6300, 7200, 7750, 8300];
  const COLOURS = ['--accent', '--amph', '--ligand', '--redox', '--cond', '--acidbase'];

  type Firework = { at: number; x: number; y: number; fromX: number; fromY: number; r: number; rays: number; turn: number; colour: string };
  let canvas: HTMLCanvasElement;

  onMount(() => {
    const el = canvas, context = el.getContext('2d');
    const box = el.closest('dialog')?.querySelector('.ui-dialog-box');
    if (!context || !box || isReducedMotion() || matchMedia('(forced-colors: active)').matches) return;
    const pen = context, win = box;
    const perf = getPerf();
    const weak = perf.autoTuned || perf.preset === 'eco';
    const times = weak ? SHOW.filter((_, i) => i % 2 === 0) : SHOW;
    const gap = weak || perf.fps === 30 ? 30 : 0;   // the least time between two drawings
    const style = getComputedStyle(el);
    const colours = COLOURS.map((c) => style.getPropertyValue(c).trim()).filter(Boolean);
    let w = 0, h = 0, frame = 0, next = 0, clock = 0, last = 0, drawn = 0, slow = 0;
    let sky: Firework[] = [];

    const size = () => {
      w = innerWidth; h = innerHeight;
      const scale = Math.min(weak ? 1 : 2, devicePixelRatio || 1, Math.sqrt(4e6 / (w * h)));   // 4 million pixels at most
      el.width = Math.round(w * scale); el.height = Math.round(h * scale);
      pen.setTransform(scale, 0, 0, scale, 0, 0);
      pen.lineCap = 'round';
    };

    /** A place beside, above or below the window, away from the last one. None if the window fills the screen. */
    function launch(i: number) {
      const b = win.getBoundingClientRect(), before = sky.at(-1), edge = 44, clear = 22;
      let spot: [number, number] | undefined, far = -1;
      for (let n = 0; n < 24; n++) {
        const x = edge + Math.random() * (w - 2 * edge), y = edge + Math.random() * (h * .8 - edge);
        if (x > b.left - clear && x < b.right + clear && y > b.top - clear && y < b.bottom + clear) continue;
        const d = before ? Math.hypot(x - before.x, y - before.y) : 0;
        if (d > far) { far = d; spot = [x, y]; }
      }
      if (!spot) return;
      const [x, y] = spot, r = Math.min(105, Math.max(46, Math.min(w, h) * .11)) * (.75 + Math.random() * .4);
      sky.push({ at: clock, x, y, fromX: x + (Math.random() - .5) * 70, fromY: h + 10, r, rays: 2 * Math.round(6 + Math.random() * 3),
        turn: Math.random() * Math.PI, colour: colours[i % colours.length] });
    }

    const dot = (x: number, y: number, r: number) => { pen.beginPath(); pen.arc(x, y, r, 0, 7); pen.fill(); };
    function draw(f: Firework) {
      const t = clock - f.at;
      pen.strokeStyle = pen.fillStyle = f.colour;
      if (t < RISE) {   // the way up: a dashed line behind a dot
        const p = 1 - (1 - t / RISE) ** 2, tail = Math.max(0, p - .28);
        const at = (k: number): [number, number] => [f.fromX + (f.x - f.fromX) * k, f.fromY + (f.y - f.fromY) * k];
        pen.globalAlpha = .7; pen.lineWidth = 1.2; pen.setLineDash([5, 5]);
        pen.beginPath(); pen.moveTo(...at(tail)); pen.lineTo(...at(p)); pen.stroke();
        dot(...at(p), 2.2);
        return;
      }
      const q = (t - RISE) / BURST, open = 1 - (1 - Math.min(1, q / .55)) ** 3, drop = q * q * f.r * .22;
      const fade = Math.min(1, q / .08) * (q < .5 ? 1 : 1 - (q - .5) / .5);
      pen.globalAlpha = fade * .45; pen.lineWidth = 1; pen.setLineDash([3, 4]);
      pen.beginPath(); pen.arc(f.x, f.y + drop, f.r * open, 0, 7); pen.stroke();
      pen.globalAlpha = fade * .9; pen.lineWidth = 1.4; pen.setLineDash([]);
      pen.beginPath();
      for (let i = 0; i < f.rays; i++) {
        const a = f.turn + i * 2 * Math.PI / f.rays, reach = f.r * open * (i % 2 ? .6 : 1), x = Math.cos(a), y = Math.sin(a);
        pen.moveTo(f.x + x * reach * (.25 + .5 * q), f.y + drop + y * reach * (.25 + .5 * q));
        pen.lineTo(f.x + x * reach, f.y + drop + y * reach);
      }
      pen.stroke();
      for (let i = 0; i < f.rays; i++) {
        const a = f.turn + i * 2 * Math.PI / f.rays, reach = f.r * open * (i % 2 ? .6 : 1);
        dot(f.x + Math.cos(a) * reach, f.y + drop + Math.sin(a) * reach, i % 2 ? 1.5 : 2.4);
      }
    }

    function stop() {
      cancelAnimationFrame(frame);
      removeEventListener('resize', size);
      el.width = el.height = 0;   // gives its memory back
    }

    function tick(now: number) {
      const step = last ? now - last : 0;
      last = now;
      clock += Math.min(step, 100);   // a tab left and come back to carries on where it was
      if (step > 70 && step < 1000) { if (++slow > 12) return stop(); }
      if (now - drawn >= gap) {
        drawn = now;
        while (next < times.length && clock >= times[next]) launch(next++);
        sky = sky.filter((f) => clock - f.at < RISE + BURST);
        pen.clearRect(0, 0, w, h);
        sky.forEach(draw);
        if (next === times.length && !sky.length) return stop();
      }
      frame = requestAnimationFrame(tick);
    }

    size();
    addEventListener('resize', size);
    frame = requestAnimationFrame(tick);
    return stop;
  });
</script>

<canvas bind:this={canvas}></canvas>

<style>
  canvas{display:block;width:100%;height:100%}
</style>
