const assert = require('node:assert/strict');
const { chromium, devices } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');

const base = process.argv[2] || process.env.BASE_URL || 'http://localhost:4321';
const plot = '.gl-ggb .EuclidianPanel canvas';
const stageTab = '.app-deck-tab[role="tab"]';

async function snapshot(page) {
  return page.evaluate(() => {
    const host = document.querySelector('.gl-ggb');
    const canvas = host.querySelector('.EuclidianPanel canvas');
    const stage = host.closest('.stage');
    const id = Object.keys(window).filter((key) => /^ggbApp_\d+$/.test(key)).at(-1);
    return {
      applet: id,
      hostHeight: host.clientHeight,
      plotHeight: canvas?.getBoundingClientRect().height ?? 0,
      stageHeight: stage.clientHeight,
      stageScrollHeight: stage.scrollHeight,
      pageOverflow: document.documentElement.scrollWidth > innerWidth + 1,
      labels: window[id]?.getAllObjectNames?.() ?? [],
      equations: [...document.querySelectorAll('.gl-expr')].map((row) =>
        row.textContent.trim().replace(/\s+/g, ' ')),
      saved: JSON.parse(localStorage.getItem('arsenal-graph-exprs-3d') || '{}'),
    };
  });
}

function expectFullPlot(state) {
  assert(state.hostHeight >= 320, `plot host collapsed: ${state.hostHeight}px`);
  assert(state.plotHeight >= state.hostHeight * 0.9, `plot clipped: ${state.plotHeight}/${state.hostHeight}px`);
  assert.equal(state.pageOverflow, false, 'page overflows horizontally');
}

async function openGraph(browser, { layout, mode, width, height, phone }) {
  const page = await browser.newPage({
    ...(phone ? devices['iPhone 13'] : {}),
    viewport: { width, height },
    deviceScaleFactor: 1,
  });
  page.setDefaultTimeout(12000);
  await page.addInitScript((chosenLayout) =>
    localStorage.setItem('arsenal-layout', JSON.stringify(chosenLayout)), layout);
  const url = new URL(`/maths/graph-lab/#${mode}`, base);
  await page.goto(url.href, { waitUntil: 'domcontentloaded' });
  await page.locator(plot).first().waitFor({ timeout: 25000 });
  await page.locator('.gl-overlay[role="status"]').waitFor({ state: 'hidden', timeout: 25000 });
  return page;
}

async function enterExpression(page, command, renderedText, label) {
  const input = page.getByRole('textbox', { name: 'New equation or GeoGebra command' });
  if (!(await input.isVisible())) {
    await page.getByRole('tab', { name: /^(?:Controls|Equations)$/ }).first().click();
  }
  await input.fill(command);
  await input.press('Enter');
  const row = page.locator('.gl-expr').filter({ hasText: renderedText }).first();
  await row.waitFor({ state: 'attached' });
  assert(!(await row.evaluate((node) => node.classList.contains('has-err'))), 'equation did not plot');
  await page.waitForFunction((name) => {
    const id = Object.keys(window).filter((key) => /^ggbApp_\d+$/.test(key)).at(-1);
    return window[id]?.exists?.(name);
  }, label);
}

async function testRotation(browser) {
  const page = await openGraph(browser, { layout: 'next', mode: '3d', width: 667, height: 375, phone: true });
  try {
    const cold = await snapshot(page);
    expectFullPlot(cold);
    assert(cold.stageScrollHeight > cold.stageHeight, 'short landscape stage needs vertical scroll');
    await enterExpression(page, 'A=(1,2,3)', '(1, 2, 3)', 'A');
    await page.waitForFunction(() =>
      JSON.parse(localStorage.getItem('arsenal-graph-exprs-3d') || '{}').items?.some((item) => item.cmd === 'A=(1,2,3)'));
    const plotted = await snapshot(page);
    await page.locator(stageTab).first().click();
    await page.waitForFunction(() => document.documentElement.dataset.appDeck === 'stage');
    const scroll = await page.locator('.gl-ggb').evaluate((host) => {
      const stage = host.closest('.stage');
      stage.scrollTop = stage.scrollHeight;
      return stage.scrollTop;
    });
    assert(scroll > 0, 'landscape stage cannot scroll to reveal the lower plot');
    for (const [width, height] of [[320, 680], [667, 375]]) {
      await page.setViewportSize({ width, height });
      // The provider resizes asynchronously; allow the one-shot recovery to start.
      await page.waitForTimeout(1100);
      await page.waitForFunction(() => {
        const host = document.querySelector('.gl-ggb');
        const canvas = host?.querySelector('.EuclidianPanel canvas');
        const id = Object.keys(window).filter((key) => /^ggbApp_\d+$/.test(key)).at(-1);
        return canvas?.getBoundingClientRect().height >= host.clientHeight * 0.9
          && window[id]?.exists?.('A') && !document.querySelector('.gl-overlay[role="status"]');
      }, null, { timeout: 20000 });
      const after = await snapshot(page);
      expectFullPlot(after);
      assert(after.stageHeight >= 170, 'Stage was still collapsed behind Controls');
      assert.deepEqual(after.labels, plotted.labels, 'live GeoGebra objects changed');
      assert.deepEqual(after.equations, plotted.equations, 'visible equations changed');
      assert.deepEqual(after.saved, plotted.saved, 'persisted expressions or window changed');
      console.log(`PASS 3D rotation ${width}×${height}: ${Math.round(after.plotHeight)}/${after.hostHeight}px, plotted objects retained`);
    }
  } finally {
    await page.close();
  }
}

async function main() {
  const browser = await chromium.launch({
    executablePath: process.env.CHROMIUM_PATH || undefined,
    args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
  });
  try {
    await testRotation(browser);
    const phone2d = await openGraph(browser, { layout: 'next', mode: '2d', width: 390, height: 844, phone: true });
    try {
      expectFullPlot(await snapshot(phone2d));
      await enterExpression(phone2d, 'g(x)=x^2+3', 'x² + 3', 'g');
      console.log('PASS phone New Beta 2D plot and equation entry');
    } finally {
      await phone2d.close();
    }
    const classic = await openGraph(browser, { layout: 'classic', mode: '3d', width: 390, height: 844, phone: true });
    try {
      assert.notEqual(await classic.locator('html').getAttribute('data-lab-ui'), 'flat');
      // Classic keeps the shared Stage/Controls workspace without the Beta sizing rule.
      assert.equal(await classic.locator(stageTab).first().getAttribute('aria-selected'), 'true');
      assert.equal(await classic.locator('.gl-stage-wrap').evaluate((host) =>
        getComputedStyle(host).minHeight), 'auto');
      assert((await snapshot(classic)).labels.length > 0, 'Classic Graph did not load');
      console.log('PASS Classic keeps its existing Graph view');
    } finally {
      await classic.close();
    }
    const desktop = await openGraph(browser, { layout: 'next', mode: '3d', width: 1280, height: 900, phone: false });
    try {
      assert.equal(await desktop.locator('html').getAttribute('data-surface'), 'desktop');
      expectFullPlot(await snapshot(desktop));
      await enterExpression(desktop, 'A=(1,2,3)', '(1, 2, 3)', 'A');
      console.log('PASS desktop retains inline 3D equation entry');
    } finally {
      await desktop.close();
    }
  } finally {
    await browser.close();
  }
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
