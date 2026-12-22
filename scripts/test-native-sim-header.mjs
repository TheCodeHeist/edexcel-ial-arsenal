/* Chromium smoke on the actual Kinetics route; see design-system/ui/drawer.md. */
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { chromium, devices } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const base = process.env.ARSENAL_URL || 'http://localhost:4329';
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_EXECUTABLE, args: ['--no-sandbox','--disable-webgl'] });
const url = base + '/chemistry/kinetics-lab/#collide';

async function pageFor(choice, options = {}) {
  const p = await browser.newPage({ ...devices['iPhone 13'], ...options });
  p.setDefaultTimeout(8000);
  await p.addInitScript(choice => localStorage.setItem('arsenal-layout', JSON.stringify(choice)), choice);
  await p.goto(url,{waitUntil:'domcontentloaded'});
  await p.locator('header.top h1').waitFor();
  return p;
}
async function swipe(p, dialog, verify) {
  const box = dialog.locator('.ui-dialog-box'), grab = dialog.locator('.ui-notch');
  await grab.waitFor();
  await p.waitForFunction(() => !document.querySelector('dialog[open] .ui-dialog-box')?.getAnimations().some(a => a.playState === 'running'));
  const at = await grab.boundingBox();
  const c = await p.context().newCDPSession(p);
  const x = Math.round(at.x + at.width / 2), y = Math.round(at.y + at.height / 2);
  const yStart = (await box.boundingBox()).y;
  await c.send('Input.dispatchTouchEvent',{ type:'touchStart', touchPoints:[{x,y}] });
  await c.send('Input.dispatchTouchEvent',{ type:'touchMove', touchPoints:[{x,y:y+160}] });
  if (verify) {
    const yDrag = (await box.boundingBox()).y;
    assert.ok(yDrag > yStart + 110 && yDrag < yStart + 200, 'native notch tracks movement before release');
    const opacity = await dialog.evaluate(el => +getComputedStyle(el, '::before').opacity);
    assert.ok(opacity > 0 && opacity < 1, 'scrim follows the same drag');
  }
  for (let d=205; d<=385; d+=45) await c.send('Input.dispatchTouchEvent',{ type:'touchMove', touchPoints:[{x,y:y+d}] });
  await c.send('Input.dispatchTouchEvent',{ type:'touchEnd', touchPoints:[] });
  await dialog.waitFor({state:'hidden'});
}
try {
  const next = await pageFor('next');
  await next.waitForFunction(() => document.documentElement.dataset.labUi === 'flat' && document.documentElement.dataset.surface === 'phone');
  const more = next.locator('header .app-more-btn');
  const tools = next.getByRole('dialog',{name:'Tools and settings'});
  await more.tap();
  await tools.waitFor();
  await tools.locator('.ui-dialog-box').press('Escape');
  await tools.waitFor({state:'hidden'});
  const modeButton = next.locator('header .app-mode-pill');
  const modes = next.getByRole('dialog',{name:/switch.*mode/i});
  await modeButton.press('Enter');
  await modes.waitFor();
  assert.equal(await modes.getAttribute('data-sync-sheet-scrim'),'');
  assert.ok(await modes.locator('.ui-dialog-box').evaluate(el => {
    const reference = document.createElement('span');
    reference.style.boxShadow = 'var(--sheet-shadow)';
    el.append(reference);
    const expected = getComputedStyle(reference).boxShadow;
    reference.remove();
    return getComputedStyle(el).boxShadow === expected;
  }), 'Modes uses the standard shared sheet shadow');
  assert.equal(await modes.evaluate(el => el.matches(':modal')),true);
  await swipe(next,modes,true);
  assert.ok(await modeButton.evaluate(el => document.activeElement===el));

  await more.press('Enter'); await tools.waitFor();
  const search = next.getByRole('dialog',{name:'Search and control centre'});
  await tools.getByRole('button',{name:/Quick Search/}).tap();
  await search.waitFor();
  assert.equal(await next.locator('dialog[open]').count(),1);
  const input=search.getByPlaceholder('Search, or type what you want to do…');
  await input.tap();
  await input.fill('rates');
  assert.equal(await input.inputValue(),'rates');
  await input.press('Escape'); await input.press('Escape');
  await search.waitFor({state:'hidden'});
  assert.ok(await more.evaluate(el => document.activeElement===el));

  await more.press('Enter'); await tools.waitFor();
  await tools.getByRole('button',{name:/Ask Kernel AI/}).tap();
  const kernel=next.locator('#kernel-panel.open');
  await tools.waitFor({state:'hidden'});
  await kernel.waitFor();
  await kernel.getByRole('button',{name:/Close Kernel|Hide Kernel/}).tap();
  await kernel.waitFor({state:'hidden'});
  await next.close();

  const classic=await pageFor('classic',{reducedMotion:'reduce'});
  await classic.waitForFunction(() => document.documentElement.dataset.surface === 'phone');
  const classicModes=classic.getByRole('dialog',{name:/switch.*mode/i});
  await classic.locator('header .app-mode-pill').press('Enter');
  await classicModes.waitFor();
  assert.equal(await classicModes.getAttribute('data-sync-sheet-scrim'),null);
  await classicModes.locator('.ui-dialog-box').press('Escape');
  await classicModes.waitFor({state:'hidden'});
  await classic.locator('header .app-mode-pill').tap();
  await swipe(classic,classicModes,false);
  const classicTools=classic.getByRole('dialog',{name:'Tools and settings'});
  await classic.locator('header .app-more-btn').press('Enter');
  await swipe(classic,classicTools,false);
  await classic.close();

  const desktop=await pageFor('next',{...devices['Desktop Chrome'],viewport:{width:1280,height:800}});
  assert.ok(await desktop.locator('header .tabs').isVisible());
  assert.equal(await desktop.locator('header .app-mode-pill').isVisible(),false);
  assert.equal(await desktop.locator('header .app-more-btn').isVisible(),false);
  await desktop.close();
  console.log('PASS New Beta native drag + scrim, Search and Kernel first interaction, Classic drawer swipe + Escape, desktop tabs.');
} finally {
  await browser.close();
}
