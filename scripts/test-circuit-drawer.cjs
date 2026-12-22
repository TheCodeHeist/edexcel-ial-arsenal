// Run against this branch's running Astro dev server or deployment:
// PLAYWRIGHT_MODULE=/path/to/node_modules/playwright node scripts/test-circuit-drawer.cjs http://localhost:4321
//
// Install Playwright and its Chromium in a separate workspace (not a site dependency):
// npm install playwright && npx playwright install chromium
// Optionally set CHROMIUM_EXECUTABLE to use an existing Chromium binary.
// The test blocks off-site requests and uses isolated browser/device contexts.
// Physical drag, cancellation and Escape use trusted Chromium input, not DOM event mocks.
const { chromium, devices } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const assert = require('node:assert/strict');
const base = new URL(process.argv[2] || process.env.BASE_URL || 'http://localhost:4321');
async function metric(l) { return await l.evaluate(e => { const r = e.getBoundingClientRect(); return [r.x, r.y, r.width, r.height]; }); }
const pause = ms => new Promise(r => setTimeout(r, ms));
async function scope(b, layout, width, height, mobile = true) {
    const size = { width, height }, c = await b.newContext({ ...mobile ? devices['iPhone 13'] : {}, viewport: size, screen: size, reducedMotion: 'reduce' });
    await c.addInitScript(v => localStorage.setItem('arsenal-layout', JSON.stringify(v)), layout);
    await c.route('**/*', r => new URL(r.request().url()).origin === base.origin ? r.continue() : r.abort());
    const p = await c.newPage();
    await p.goto(new URL('/physics/circuit-builder/#build', base).href, { waitUntil: 'domcontentloaded' });
    await p.locator('header.top h1').waitFor({ timeout: 35000 });
    await p.evaluate(() => document.fonts.ready);
    await p.addStyleTag({ content: "astro-dev-toolbar{display:none!important}" });
    return { p, c };
}
async function groupHeight(shell) {
    return await shell.evaluate(e => e.getBoundingClientRect().height);
}
async function actionOn(l) { await l.tap({ timeout: 10000 }); }
(async () => {
    const b = await chromium.launch({ executablePath: process.env.CHROMIUM_EXECUTABLE });
    try {
        for (const [w, h] of [[390, 844], [667, 375]]) {
            const { p, c } = await scope(b, 'next', w, h), main = p.locator('main.build:visible');
            const group = p.locator('.ui-persistent-group'), rail = group.getByRole('group', { name: 'Circuit panels', exact: true });
            const parts = rail.getByRole('button', { name: 'Parts', exact: true }), inspector = rail.getByRole('button', { name: 'Inspector', exact: true }), shell = group.locator('.group-shell');
            const content = group.locator('.group-pane:not([hidden])'), board = main.locator('svg.board'), label = main.locator('.stage-head .label-chip span');
            await rail.waitFor();
            assert.equal(await rail.locator('button').count(), 2);
            const status = p.locator('.statusbar');
            assert.equal(await status.count(), 0, 'New Beta phone Build does not render a duplicate status line');
            assert.equal(await p.locator('.app-deck-bar').count(), 0);
            assert.equal(await main.locator(':scope > .tray,:scope > .inspector').count(), 0);
            const boardNode = await board.elementHandle(), boardBox = await metric(board), dockBox = await metric(rail);
            await actionOn(parts);
            await p.waitForFunction(() => document.querySelector('.group-shell')?.getBoundingClientRect().height > 110);
            assert.deepEqual(await metric(board), boardBox);
            assert.deepEqual(await metric(rail), dockBox);
            assert.match(await parts.getAttribute('aria-controls'), /.+/);
            assert.equal(await inspector.getAttribute('aria-expanded'), 'false');
            const partsSmall = await groupHeight(shell);
            assert.ok(partsSmall >= h * .45 && partsSmall < h * .57, String(partsSmall));
            const part = content.locator('.pbtn').first();
            await part.waitFor();
            const n = () => label.innerText().then(s => parseInt(s, 10));
            const atStart = await n();
            await actionOn(part);
            assert.equal(await n(), atStart + 1);
            assert.equal(await parts.getAttribute('aria-expanded'), 'false');
            await actionOn(parts);
            const notch = shell.getByRole('button', { name: /Make this panel/ });
            await actionOn(notch);
            await p.waitForFunction(h => document.querySelector('.group-shell')?.getBoundingClientRect().height > h * .8, h);
            const tall = await groupHeight(shell);
            const partsScroll = await content.evaluate(e => { e.scrollTop = 120; return e.scrollTop; });
            assert.ok(partsScroll > 0, 'actual Parts scrollable');
            await p.waitForTimeout(40);
            await actionOn(inspector);
            await p.waitForFunction(h => document.querySelector('.group-shell')?.getBoundingClientRect().height < h * .57, h);
            let pane = content.locator('.circuit-drawer-inspector');
            await pane.waitFor();
            const selected = pane.locator('.plist button').first();
            await actionOn(selected);
            await pane.locator('.ins-name').waitFor();
            assert.equal(await inspector.getAttribute('aria-expanded'), 'true');
            assert.deepEqual(await metric(board), boardBox, 'inspection only does not move the board');
            await actionOn(parts);
            await p.waitForFunction(h => document.querySelector('.group-shell')?.getBoundingClientRect().height > h * .8, h);
            assert.ok(Math.abs(await groupHeight(shell) - tall) < 2);
            assert.equal(await content.evaluate(e => e.scrollTop), partsScroll);
            assert.ok(await board.evaluate((e, before) => e === before, boardNode), 'drawer leaves the same board mounted');
            assert.deepEqual(await metric(board), boardBox);
            await content.evaluate(e => e.scrollTop = 0);
            await pause(70);
            const client = await c.newCDPSession(p);
            async function heldDrop(where) {
                const [x, y, bw, bh] = await metric(part), sx = Math.round(x + bw / 2), sy = Math.round(y + bh / 2);
                assert.equal(await p.evaluate(({ x, y }) => !!document.elementFromPoint(x, y)?.closest('.pbtn'), { x: sx, y: sy }), true);
                const item = await part.elementHandle();
                const onDown = (await part.evaluateHandle(e => { const state = { id: 0 }; e.addEventListener('pointerdown', event => { state.id = event.pointerId; }, { once: true }); return state; }));
                await client.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: sx, y: sy }] });
                await group.evaluate(async (e) => { for (let i = 0; i < 35 && !e.classList.contains('holding'); i++)
                    await new Promise(r => setTimeout(r, 18)); if (!e.classList.contains('holding'))
                    throw Error('No suspension'); });
                assert.ok(await item.evaluate((e, s) => e.isConnected && e.hasPointerCapture(s.id), onDown), 'capture remains on actual mounted part');
                assert.deepEqual(await metric(board), boardBox, 'drawer suspension never resizes or reparents stage');
                if (where === 'cancel')
                    await client.send('Input.dispatchTouchEvent', { type: 'touchCancel', touchPoints: [] });
                else {
                    let end = { x: 8, y: 15 };
                    if (where === 'board') {
                        const [left, top, width, height] = await metric(board);
                        end = { x: Math.round(left + width * .25), y: Math.round(Math.min(h - 80, top + height * .35)) };
                        assert.equal(await p.evaluate(({ x, y }) => !!document.elementFromPoint(x, y)?.closest('.board-box .board'), end), true);
                    }
                    for (let i = 1; i <= 6; i++) {
                        await client.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: Math.round(sx + (end.x - sx) * i / 6), y: Math.round(sy + (end.y - sy) * i / 6) }] });
                        await pause(15);
                    }
                    await client.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
                }
                await p.waitForFunction(() => !document.querySelector('.ui-persistent-group')?.classList.contains('holding'));
            }
            const beforeDrop = await n();
            await heldDrop('cancel');
            assert.equal(await n(), beforeDrop);
            assert.equal(await parts.getAttribute('aria-expanded'), 'true');
            assert.ok(Math.abs(await groupHeight(shell) - tall) < 2);
            await pause(130);
            await heldDrop('invalid');
            assert.equal(await n(), beforeDrop);
            assert.equal(await parts.getAttribute('aria-expanded'), 'true');
            await pause(130);
            await heldDrop('board');
            assert.equal(await n(), beforeDrop + 1);
            assert.equal(await parts.getAttribute('aria-expanded'), 'false');
            assert.deepEqual(await metric(board), boardBox);
            await actionOn(parts);
            await p.waitForFunction(h => document.querySelector('.group-shell')?.getBoundingClientRect().height > h * .8, h);
            await part.scrollIntoViewIfNeeded();
            const beforeAbort = await n(), [qx, qy, qw, qh] = await metric(part), mx = Math.round(qx + qw / 2), my = Math.round(qy + qh / 2);
            assert.equal(await p.evaluate(({ x, y }) => !!document.elementFromPoint(x, y)?.closest('.pbtn'), { x: mx, y: my }), true, 'source receives mouse down after repro reopening');
            await p.mouse.move(mx, my);
            await p.mouse.down();
            await p.mouse.move(mx + 11, my);
            await group.locator('.pbtn').first().evaluate(async (e) => { for (let i = 0; i < 10 && !e.closest('.ui-persistent-group').classList.contains('holding'); i++)
                await new Promise(requestAnimationFrame); if (!e.closest('.ui-persistent-group').classList.contains('holding'))
                throw Error('No mouse hold'); });
            await p.keyboard.press('Escape');
            await p.waitForFunction(() => !document.querySelector('.ui-persistent-group').classList.contains('holding'));
            assert.equal(await parts.getAttribute('aria-expanded'), 'true');
            await pause(170);
            await p.mouse.move(mx, my);
            await p.mouse.up();
            await pause(30);
            assert.equal(await n(), beforeAbort, 'delayed mouse release after Escape inserts nothing');
            await actionOn(notch); // Step down from the expanded stop before the independent swipe.
            await shell.evaluate(async (node, height) => {
                for (let frame = 0; frame < 60; frame++) {
                    if (!node.hasAttribute('data-moving') && Math.abs(node.getBoundingClientRect().height - height) < 2) return;
                    await new Promise(requestAnimationFrame);
                }
                throw Error('Parts did not finish its compact opening');
            }, partsSmall);
            const [nx, ny, nw, nh] = await metric(notch), gripX = Math.round(nx + nw / 2), gripY = Math.round(ny + nh / 2);
            const hit = await p.evaluate(({ x, y }) => document.elementFromPoint(x, y)?.closest('button')?.getAttribute('aria-label'), { x: gripX, y: gripY });
            assert.match(hit || '', /Make this panel/, 'the actual notch is hit-tested while compact');
            await client.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: gripX, y: gripY }] });
            for (let i = 1; i <= 9; i++) {
                await client.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: gripX, y: Math.round(gripY + (22 - gripY) * i / 9) }] });
                await pause(18);
            }
            await client.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
            await p.waitForFunction(h => {
                const node = document.querySelector('.group-shell');
                return node && !node.hasAttribute('data-moving') && node.getBoundingClientRect().height > h * .8;
            }, h, { timeout: 5000 });
            assert.deepEqual(await metric(board), boardBox, 'trusted notch swipe leaves stage geometry unchanged');
            console.log('PASS separate trusted notch swipe');
            await client.detach();
            await notch.focus();
            await p.keyboard.press('Escape');
            await p.waitForFunction(() => !document.querySelector('.group-rail button[aria-expanded="true"]'));
            for (const [name, hash] of [['Predict', 'predict'], ['I–V Lab', 'iv']]) {
                await actionOn(p.getByRole('tab', { name, exact: true }));
                await p.waitForURL('**/#' + hash);
                assert.equal(await status.count(), 1, name + ' keeps the original status line');
                assert.equal(await status.locator('.sb-l b').textContent(), name);
                assert.equal(await group.count(), 0);
            }
            await actionOn(p.getByRole('tab', { name: 'Build', exact: true }));
            await p.waitForURL('**/#build');
            await rail.waitFor();
            assert.equal(await status.count(), 0);
            console.log('PASS Escape cancels mouse drag and delayed release');
            console.log('PASS tap + inspect/scroll + snap memory + cancellation/invalid + native valid drop', w, h, { partsSmall, tall });
            await c.close();
        }
        for (const [layout, w, h, mobile] of [['classic', 390, 844, true], ['next', 1280, 900, false]]) {
            const { p, c } = await scope(b, layout, w, h, mobile);
            assert.equal(await p.locator('.ui-persistent-group').count(), 0);
            assert.equal(await p.locator('.statusbar').count(), 1, 'legacy Build still renders the status line');
            assert.equal(await p.locator('main.build:visible > .tray').count(), 1);
            assert.equal(await p.locator('main.build:visible > .inspector').count(), 1);
            assert.equal(await p.locator('.app-deck-bar').count(), mobile ? 1 : 0);
            console.log('PASS unchanged legacy stage', layout, w);
            await c.close();
        }
    }
    finally {
        await b.close();
    }
})().catch(e => { console.error(e); process.exitCode = 1; });
