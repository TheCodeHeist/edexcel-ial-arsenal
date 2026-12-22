// Run against this branch's running Astro dev server or deployment:
// PLAYWRIGHT_MODULE=/path/to/node_modules/playwright node scripts/test-graph-drawer.cjs http://localhost:4321
//
// Install Playwright and its Chromium in a separate workspace (not a site dependency):
// npm install playwright && npx playwright install chromium
// Optionally set CHROMIUM_EXECUTABLE to use an existing Chromium binary.
// GeoGebra assets must be reachable. GRAPH_ORBIT=1 adds the optional WebGL
// real 3D orbit and device-rotation suite. This can be slow on software WebGL.
// These are trusted Chromium touch inputs, not actual iPhone Safari.
const assert = require('node:assert/strict');
const { chromium, devices } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const base = process.argv[2] || process.env.BASE_URL || 'http://localhost:4321';
const plot = '.gl-ggb .EuclidianPanel canvas';
const pause = ms => new Promise(r => setTimeout(r, ms));
async function open(b, mode, layout, width, height, mobile = true) {
    const size = { width, height };
    const c = await b.newContext({ ...mobile ? devices['iPhone 13'] : {}, viewport: size, screen: size, deviceScaleFactor: 1, ignoreHTTPSErrors: true, reducedMotion: 'reduce' });
    await c.addInitScript(v => localStorage.setItem('arsenal-layout', JSON.stringify(v)), layout);
    const p = await c.newPage();
    p.setDefaultTimeout(14000);
    p.on('pageerror', e => console.log('PAGE', String(e)));
    await p.goto(new URL('/maths/graph-lab/#' + mode, base).href, { waitUntil: 'domcontentloaded' });
    await p.locator('header.top h1').waitFor();
    await p.addStyleTag({ content: 'astro-dev-toolbar{display:none!important}' });
    await engineReady(p);
    return { p, c };
}
async function engineReady(p) {
    await p.locator(plot).first().waitFor({ state: 'attached', timeout: 35000 });
    await p.locator('.gl-overlay[role="status"]').waitFor({ state: 'hidden', timeout: 30000 });
    await p.waitForFunction(() => { const id = Object.keys(window).filter(k => /^ggbApp_\d+$/.test(k)).at(-1); return window[id]?.getAllObjectNames?.().length; }, null, { timeout: 30000 });
}
const snapshot = p => p.evaluate(() => {
    const host = document.querySelector('.gl-ggb'), stage = host.closest('.stage'), api = window[Object.keys(window).filter(k => /^ggbApp_\d+$/.test(k)).at(-1)], r = host.getBoundingClientRect();
    return { host: [r.x, r.y, r.width, r.height], plot: Math.max(...[...host.querySelectorAll('.EuclidianPanel canvas')].map(c => c.getBoundingClientRect().height)), labels: api.getAllObjectNames(), viewport: api.getXML?.().match(/<coordSystem\s+[^>]*>/g)?.join(' '), stageScroll: stage.scrollHeight - stage.clientHeight, overflow: document.documentElement.scrollWidth - innerWidth };
});
const tap = l => l.tap({ timeout: 10000 });
async function enter(p, cmd, label) {
    const input = p.getByRole('textbox', { name: 'New equation or GeoGebra command', exact: true });
    await input.fill(cmd);
    await input.press('Enter');
    await p.waitForFunction(name => { const id = Object.keys(window).filter(k => /^ggbApp_\d+$/.test(k)).at(-1); return window[id]?.exists?.(name); }, label, { timeout: 15000 });
}
async function drag(p, elem, xEnd, yEnd) {
    const client = await p.context().newCDPSession(p), r = await elem.boundingBox(), x = Math.round(r.x + r.width / 2), y = Math.round(r.y + r.height / 2);
    await client.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
    for (let i = 1; i <= 9; i++) {
        await client.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: Math.round(x + (xEnd - x) * i / 9), y: Math.round(y + (yEnd - y) * i / 9) }] });
        await pause(18);
    }
    await client.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await client.detach();
}
async function expectHeight(p, expanded, viewportHeight) {
    await p.waitForFunction(({ expanded, viewportHeight }) => { const h = document.querySelector('.ui-persistent').getBoundingClientRect().height; return expanded ? h > viewportHeight * .80 : (h > viewportHeight * .43 && h < viewportHeight * .62); }, { expanded, viewportHeight }, { timeout: 8000 });
    return await p.locator('.ui-persistent').evaluate(e => e.getBoundingClientRect().height);
}
(async () => {
    const b = await chromium.launch({ executablePath: process.env.CHROMIUM_EXECUTABLE, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
    try {
        {
            const { p, c } = await open(b, '2d', 'next', 390, 844);
            const launcher = p.locator('.ui-persistent-launcher'), canvas = p.locator(plot).first(), node = await canvas.elementHandle();
            const cold = await snapshot(p);
            assert.ok(cold.plot > 0 && cold.overflow <= 1, JSON.stringify(cold));
            assert.equal(await p.locator('.app-deck-bar').count(), 0);
            assert.equal(await p.locator('.statusbar').count(), 0, 'phone Beta Graph must not render a duplicate status line');
            assert.equal(await launcher.textContent(), 'Equations');
            await tap(launcher);
            const compact = await expectHeight(p, false, 844);
            assert.deepEqual((await snapshot(p)).host, cold.host);
            const notch = p.locator('.ui-persistent .ui-notch');
            await drag(p, notch, 195, 27);
            const tall = await expectHeight(p, true, 844);
            assert.deepEqual((await snapshot(p)).host, cold.host);
            await enter(p, 'g(x)=x^2+3', 'g');
            await tap(p.getByRole('tab', { name: 'Presets', exact: true }));
            await tap(p.locator('.ui-persistent').getByRole('button', { name: 'Functions', exact: true }));
            const guide = p.getByRole('dialog', { name: 'GeoGebra functions and commands guide' });
            await guide.waitFor();
            await guide.getByRole('searchbox', { name: 'Search GeoGebra functions' }).fill('sine');
            const card = guide.locator('.gl-gcard').first();
            await card.waitFor();
            const snippet = await card.locator('.gl-gex').innerText();
            assert.ok(snippet.trim().length > 1);
            await tap(card.getByRole('button', { name: 'Insert', exact: true }));
            await guide.waitFor({ state: 'hidden' });
            const input = p.getByRole('textbox', { name: 'New equation or GeoGebra command', exact: true });
            assert.equal(await input.inputValue(), snippet);
            await input.evaluate(async (e) => { for (let i = 0; i < 40 && e !== document.activeElement; i++)
                await new Promise(requestAnimationFrame); if (e !== document.activeElement)
                throw Error('Guide insert did not focus equation input'); });
            assert.equal(await input.evaluate(e => e.selectionStart), snippet.length);
            await tap(p.getByRole('tab', { name: 'Test', exact: true }));
            await tap(p.getByRole('button', { name: 'Check equation', exact: true }));
            await p.locator('.gl-results .gl-rsum').waitFor();
            await tap(p.getByRole('tab', { name: 'Inspect', exact: true }));
            await tap(p.getByRole('tab', { name: 'Equations', exact: true }));
            assert.equal(await input.inputValue(), snippet);
            await tap(launcher);
            assert.equal(await launcher.getAttribute('aria-expanded'), 'false');
            await tap(launcher);
            assert.ok(Math.abs(await expectHeight(p, true, 844) - tall) < 2);
            assert.ok(await p.locator(plot).first().evaluate((e, before) => e === before, node), 'drawer leaves the same plot canvas mounted');
            assert.deepEqual((await snapshot(p)).host, cold.host);
            await p.reload({ waitUntil: 'domcontentloaded' });
            await p.addStyleTag({ content: 'astro-dev-toolbar{display:none!important}' });
            await engineReady(p);
            await tap(launcher);
            assert.ok(Math.abs(await expectHeight(p, true, 844) - tall) < 2, 'expanded stop survives reload');
            await notch.press('Home');
            await expectHeight(p, false, 844);
            await tap(p.getByRole('tab', { name: '3D Grapher', exact: true }));
            await p.waitForURL('**/#3d');
            await p.locator('.gl-stage-3d').waitFor();
            await p.waitForFunction(() => document.querySelector('.ui-persistent-launcher')?.getAttribute('aria-expanded') === 'false');
            await engineReady(p);
            assert.equal(await p.locator('.statusbar').count(), 0);
            console.log('PASS native notch and remembered stop; real 2D expression, guide modal→input focus, Test results, same canvas', compact, tall, JSON.stringify(cold.host));
            await c.close();
        }
        if (process.env.GRAPH_ORBIT === '1') {
            const { p, c } = await open(b, '3d', 'next', 667, 375);
            const launcher = p.locator('.ui-persistent-launcher'), cold = await snapshot(p), node = await p.locator(plot).first().elementHandle();
            assert.ok(cold.plot > 0 && cold.stageScroll > 0 && cold.overflow <= 1, JSON.stringify(cold));
            await tap(launcher);
            await expectHeight(p, false, 375);
            await enter(p, 'A=(1,2,3)', 'A');
            assert.ok(await p.locator(plot).first().evaluate((e, before) => e === before, node), 'drawer leaves the same plot canvas mounted');
            assert.deepEqual((await snapshot(p)).host, cold.host);
            await tap(launcher);
            await p.locator('.gl-ggb').evaluate(e => e.closest('.stage').scrollTop = e.closest('.stage').scrollHeight);
            const before = await snapshot(p);
            assert.ok(before.labels.includes('A'));
            const clip = p.locator('.gl-ggb');
            const visible = await clip.evaluate(e => { const r = e.getBoundingClientRect(), stage = e.closest('.stage').getBoundingClientRect(); return { x: Math.round(r.x + r.width / 2), y: Math.round((Math.max(stage.top, r.top) + Math.min(stage.bottom, r.bottom)) / 2) }; });
            const hit = await p.evaluate(({ x, y }) => !!document.elementFromPoint(x, y)?.closest('.gl-ggb'), visible);
            assert.ok(hit, '3D plot pointer-reachable');
            const beforeFrame = await p.screenshot({ timeout: 12000 });
            const client = await c.newCDPSession(p);
            await client.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [visible] });
            for (let i = 1; i <= 10; i++) {
                await client.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: visible.x + i * 8, y: visible.y + i * 3 }] });
                await pause(28);
            }
            await client.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
            await pause(340);
            await client.detach();
            const afterDrag = await snapshot(p);
            const afterFrame = await p.screenshot({ timeout: 12000 });
            assert.ok(before.viewport !== afterDrag.viewport || !beforeFrame.equals(afterFrame), 'actual orbit changes WebGL frame or camera XML');
            for (const [width, height] of [[320, 680], [667, 375]]) {
                await p.setViewportSize({ width, height });
                // The provider may rebind its canvas asynchronously on orientation change.
                await pause(1100);
                const stable = await p.waitForFunction(async expected => {
                    const read = () => {
                        const host = document.querySelector('.gl-ggb');
                        const canvas = host?.querySelector('.EuclidianPanel canvas');
                        const id = Object.keys(window).filter(k => /^ggbApp_\d+$/.test(k)).at(-1);
                        const labels = window[id]?.getAllObjectNames?.();
                        const plot = canvas?.getBoundingClientRect().height ?? 0;
                        if (plot <= 0 || JSON.stringify(labels) !== JSON.stringify(expected) ||
                            document.querySelector('.gl-overlay[role="status"]')) return null;
                        return { labels, plot, height: host.clientHeight, overflow: document.documentElement.scrollWidth - innerWidth };
                    };
                    // A resizing applet can briefly report objects before rebinding.
                    for (let i = 0; i < 8; i++) {
                        if (!read()) return null;
                        await new Promise(requestAnimationFrame);
                    }
                    return read();
                }, before.labels, { polling: 150, timeout: 25000 });
                const after = await stable.jsonValue();
                assert.deepEqual(after.labels, before.labels);
                assert.ok(after.plot > 0 && after.overflow <= 1, JSON.stringify(after));
                console.log('PASS 3D viewport rotation and plotted object', width, height, Math.round(after.plot), after.height);
            }
            await c.close();
        }
        if (process.env.GRAPH_ORBIT !== '1') console.log('INFO 3D orbit/rotation optional: set GRAPH_ORBIT=1');
        for (const [layout, width, height, mobile] of [['classic', 390, 844, true], ['next', 1280, 900, false]]) {
            const { p, c } = await open(b, '2d', layout, width, height, mobile);
            assert.equal(await p.locator('.ui-persistent-launcher').count(), 0);
            assert.equal(await p.locator('.layout.gl-two > .side').count(), 1);
            assert.equal(await p.locator('.statusbar').count(), 1, 'Classic and desktop keep their status line');
            assert.equal(await p.locator('.app-deck-bar').count(), mobile ? 1 : 0);
            if (!mobile)
                await enter(p, 'g(x)=x^2+3', 'g');
            console.log('PASS unchanged inline/legacy scope', layout, width);
            await c.close();
        }
    }
    finally {
        await b.close();
    }
})().catch(e => { console.error(e); process.exitCode = 1; });
