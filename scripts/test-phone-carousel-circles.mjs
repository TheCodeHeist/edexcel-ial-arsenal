import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';

const { chromium, devices } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE || 'playwright');
const origin = new URL(process.env.ARSENAL_URL || 'http://127.0.0.1:4321').origin;
const evidence = process.env.ARSENAL_EVIDENCE_DIR;
if (evidence) mkdirSync(evidence, { recursive: true });

const labs = [
  // Choices use the option strip (a flat 24px edge as tall as the row); rows of tools keep the round arrow.
  ['Reaction', 'chemistry/kinetics-lab/#k'],
  ['Choose an acid, base or water', 'chemistry/acid-base-lab/#strength'],
  ['Choose a reaction', 'chemistry/energetics-lab/#calorimetry'],
  ['Machine', 'physics/particle-lab/#accel'],
  ['Graph canvas tools', 'maths/graph-lab/#2d'],
];
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_EXECUTABLE, args: ['--disable-webgl'] });
const labUrl = (route, next = true) => origin + (next ? '/' : '/') + route;
const near = (a, b, label) => assert.ok(Math.abs(a - b) < .25, `${label}: ${a} vs ${b}`);

async function open(theme = 'light', { width = 390, height = 844, desktop = false, next = true, rtl = false } = {}) {
  const page = await browser.newPage({
    ...(desktop ? {} : devices['iPhone 13']), viewport: { width, height }, screen: { width, height },
    colorScheme: theme, reducedMotion: 'reduce', serviceWorkers: 'block',
  });
  page.setDefaultTimeout(16000);
  page.setDefaultNavigationTimeout(45000);
  await page.route('**/*', r => new URL(r.request().url()).origin === origin ? r.continue() : r.abort());
  await page.addInitScript(({ theme, next, rtl }) => {
    localStorage.setItem('arsenal-mode', JSON.stringify(theme));
    if (rtl) document.documentElement.dir = 'rtl';
  }, { theme, next, rtl });
  return page;
}

async function scroll(list, ratio) {
  await list.evaluate((e, r) => {
    // Only the synthetic midpoint disables snapping; real taps use the native policy.
    e.style.scrollSnapType = r === .5 ? 'none' : '';
    e.scrollLeft = (getComputedStyle(e).direction === 'rtl' ? -1 : 1) * r * (e.scrollWidth - e.clientWidth);
  }, ratio);
}

async function metrics(list) {
  return list.evaluate(e => {
    const t = e.parentElement, r = e.getBoundingClientRect(), style = getComputedStyle(e);
    const items = [...e.children].filter(x => x.getBoundingClientRect().width > 0);
    const physical = node => {
      const b = node.getBoundingClientRect();
      return node.contains(document.elementFromPoint(b.x + b.width / 2, b.y + b.height / 2));
    };
    return {
      strip: t.hasAttribute('data-option-strip'), x: r.x, y: r.y, right: r.right, w: r.width, h: r.height, max: e.scrollWidth - e.clientWidth, sl: Math.abs(e.scrollLeft),
      mask: style.maskImage, rtl: style.direction === 'rtl', firstGap: items[0]?.getBoundingClientRect().left - r.left - parseFloat(style.paddingInlineStart),
      scrollport: [r.x, r.y, r.width, r.height, style.paddingInlineStart, style.paddingInlineEnd],
      firstHit: !!items[0] && physical(items[0]), lastHit: !!items.at(-1) && physical(items.at(-1)),
      arrows: [...t.querySelectorAll(':scope>.car-arrow')].map(a => {
        const b = a.getBoundingClientRect(), css = getComputedStyle(a), face = getComputedStyle(a, '::before');
        const pixel = document.createElement('canvas');
        pixel.width = 1; pixel.height = 1;
        const ctx = pixel.getContext('2d');
        ctx.fillStyle = face.backgroundColor; ctx.fillRect(0, 0, 1, 1);
        const outer = (size, one, two) => parseFloat(size) + (face.boxSizing === 'border-box' ? 0 : parseFloat(one) + parseFloat(two));
        return {
          alpha: ctx.getImageData(0, 0, 1, 1).data[3], x: b.x, y: b.y, w: b.width, h: b.height, hit: physical(a),
          visible: css.visibility === 'visible' && css.pointerEvents !== 'none', label: a.getAttribute('aria-label'),
          face: [outer(face.width, face.borderLeftWidth, face.borderRightWidth),
            outer(face.height, face.borderTopWidth, face.borderBottomWidth), face.borderRadius, face.backgroundImage], color: face.backgroundColor,
        };
      }),
    };
  });
}

async function state(page, list, pattern) {
  await page.waitForFunction(({ label, pattern }) => {
    const e = [...document.querySelectorAll('[data-carousel-lab]>.car-list')].find(e => e.getAttribute('aria-label') === label && e.clientWidth);
    if (!e) return false;
    return [e.parentElement.hasAttribute('data-prev'), e.parentElement.hasAttribute('data-next')].every((x, i) => x === pattern[i]);
  }, { label: await list.getAttribute('aria-label'), pattern });
  const d = await metrics(list);
  assert.equal(d.mask, 'none');
  assert.deepEqual(d.arrows.map(a => a.visible), pattern);
  for (const [i, a] of d.arrows.entries()) {
    if (!a.visible) { assert.equal(a.hit, false); continue; }
    near(a.w, 44, 'touch width');
    near(a.h, d.strip ? Math.max(44, d.h) : 44, 'touch height');
    near(a.y + a.h / 2, d.y + d.h / 2, 'vertical scrollport center');
    const left = (i === 0) !== d.rtl;
    near(a.x + (left ? 0 : 44), left ? d.x : d.right, 'actual scrollport edge');
    if (d.strip) near(a.face[1], d.h, 'strip as tall as the row');
    assert.deepEqual(a.face, d.strip ? [24, a.face[1], '0px', 'none'] : [32, 32, '50%', 'none']);
    assert.equal(a.alpha, 255);
    assert.match(a.label, i === 0 ? /^Earlier / : /^Later /);
    assert.equal(a.hit, true);
  }
  return d;
}

async function run([label, route], theme, options = {}, fit = false) {
  const page = await open(theme, options);
  try {
    await page.goto(labUrl(route), { waitUntil: 'domcontentloaded' });
    const list = page.locator(`[data-carousel-lab]>.car-list[aria-label=${JSON.stringify(label)}]:visible`).first();
    await list.waitFor();
    await list.evaluate(e => e.scrollIntoView({ block: 'center', inline: 'nearest' }));
    await scroll(list, 0);
    const start = await state(page, list, [false, !fit]);
    assert.equal(start.max <= 2, fit);
    if (!start.rtl) near(start.firstGap, 0, 'no leading gutter');
    assert.equal(start.firstHit, true);
    if (evidence) await list.screenshot({ path: join(evidence, `circle-${route.split('#')[1]}-${theme}-${options.width || 390}${options.rtl ? '-rtl' : ''}.png`), scale: 'css' });
    if (fit) { assert.equal(start.lastHit, true); return; }
    const press = async (i, before) => {
      const a = (await metrics(list)).arrows[i];
      await page.touchscreen.tap(a.x + a.w / 2, a.y + a.h / 2);
      await page.waitForFunction(({ label, i, before }) => {
        const e = [...document.querySelectorAll('[data-carousel-lab]>.car-list')].find(e => e.getAttribute('aria-label') === label && e.clientWidth);
        return e && (Math.abs(e.scrollLeft) - before) * (i === 1 ? 1 : -1) > 2;
      }, { label, i, before });
    };
    await press(1, start.sl);
    await scroll(list, .5);
    const middle = await state(page, list, [true, true]);
    assert.deepEqual(middle.scrollport, start.scrollport);
    await scroll(list, 1);
    const end = await state(page, list, [true, false]);
    assert.deepEqual(end.scrollport, start.scrollport);
    assert.equal(end.lastHit, true);
    await press(0, end.sl);
    await scroll(list, 0);
    const back = await state(page, list, [false, true]);
    assert.deepEqual(back.scrollport, start.scrollport);
    assert.equal(back.firstHit, true);
    if (!back.rtl) near(back.firstGap, 0, 'returns flush');
    console.log('PASS arrow touch, alignment and ends', label, theme, options.width || 390, options.rtl ? 'RTL' : 'LTR');
  } finally { await page.close(); }
}

try {
  for (const theme of ['light', 'dark']) for (const lab of labs) await run(lab, theme);
  await run(labs[2], 'light', { rtl: true });
  await run(labs[3], 'dark', { width: 667, height: 375 }, true);
  const rotated = await open('dark');
  try {
    await rotated.goto(labUrl(labs[3][1]), { waitUntil: 'domcontentloaded' });
    const list = rotated.locator('[data-carousel-lab]>.car-list[aria-label="Machine"]:visible');
    await list.waitFor();await list.evaluate(e => e.scrollIntoView({ block: 'center' }));
    await state(rotated, list, [false, true]);
    await rotated.setViewportSize({ width: 667, height: 375 });
    await state(rotated, list, [false, false]);
    await rotated.setViewportSize({ width: 390, height: 844 });
    await list.evaluate(e => e.scrollIntoView({ block: 'center' }));
    await state(rotated, list, [false, true]);
  } finally { await rotated.close(); }
  for (const options of [{ width: 820, height: 1180 }, { width: 1220, height: 900, desktop: true }]) {
    const p = await open('light', options);
    try {
      await p.goto(labUrl(labs[2][1], options.next !== false), { waitUntil: 'domcontentloaded' });
      const list = p.locator('[data-carousel-lab]>.car-list[aria-label="Choose a reaction"]:visible');
      await list.waitFor();
      assert.equal(await list.evaluate(e => getComputedStyle(e.parentElement).display), 'contents');
      assert.equal(await list.evaluate(e => getComputedStyle(e.parentElement.querySelector('.car-arrow')).display), 'none');
    } finally { await p.close(); }
  }
  console.log('PASS fit, same-page rotation, tablet and desktop');
} finally { await browser.close(); }
