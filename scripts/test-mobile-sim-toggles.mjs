// Run against dev or exact compiled app. Set ARSENAL_URL and optional PLAYWRIGHT_MODULE / CHROMIUM_EXECUTABLE.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { mkdir } from 'node:fs/promises';

const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE || 'playwright');
const origin = process.env.ARSENAL_URL || 'http://127.0.0.1:4356';
const evidence = process.env.TOGGLE_EVIDENCE;
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_EXECUTABLE,
  args:['--enable-webgl','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'],
});
const iPhone = { viewport:{width:390,height:844}, isMobile:true, hasTouch:true, deviceScaleFactor:1 };
const routes = [
  ['chemistry/energetics-lab','calorimetry','Insulating lid'],
  ['chemistry/atoms-bonding-lab','orbitals','Axes'],
  ['chemistry/atoms-bonding-lab','shapes','Lone pairs'],
  ['chemistry/kinetics-lab','collide','Particles in the box','Learn'],
  ['chemistry/d-block-colour-bench','atlas','Self-test: (on|off)'],
  ['physics/fields-lab','electric','Equipotentials'],
  ['physics/particle-lab','detect','Sr-90'],
  ['physics/projectile-lab','launch','Aim line'],
  ['physics/waves-lab','ripple','Stroboscope'],
  ['physics/star-lab','hr','Names'],
  ['maths/stats-lab','corr','Regression'],
];
const variants = [
  ['next','light','catppuccin',iPhone], ['next','dark','tokyo',iPhone],
  ['classic','light','catppuccin',iPhone], ['next','dark','tokyo',{viewport:{width:1366,height:768}}],
  ['next','light','catppuccin',{ viewport:{width:820,height:1180}, isMobile:true, hasTouch:true, deviceScaleFactor:1 }],
  ['next','dark','tokyo',{ ...iPhone, viewport:{width:667,height:375} }],
];
function state(button) {
  return button.evaluate(el => {
    const cs = getComputedStyle(el);
    const probe = document.createElement('span');
    document.body.append(probe);
    const color = token => {
      probe.style.color = `var(${token})`;
      return getComputedStyle(probe).color;
    };
    const result = {
      pressed: el.getAttribute('aria-pressed'), background: cs.backgroundColor, foreground: cs.color,
      accent: color('--accent'), accentInk: color('--accent-ink'),
      surface: document.documentElement.dataset.surface, ui: document.documentElement.dataset.ui,
    };
    probe.remove();
    return result;
  });
}
if (evidence) await mkdir(evidence, {recursive:true});
try {
  for (const [layout, mode, palette, device] of variants) {
    const context = await browser.newContext({ ...device, reducedMotion:'reduce', serviceWorkers:'block' });
    await context.addInitScript(({ layout, mode, palette }) => {
      for (const [name,value] of Object.entries({ layout, mode, palette })) localStorage.setItem('arsenal-'+name, JSON.stringify(value));
    }, { layout, mode, palette });
    try {
      const page = await context.newPage();
      page.setDefaultTimeout(10000);
      const mainRun = layout === 'next' && device.viewport.width === 390;
      const subset = mainRun ? routes : routes.slice(0,1);
      for (const [route, pane, label, peer] of subset) {
        if (process.env.TOGGLE_TEST_MATCH && !new RegExp(process.env.TOGGLE_TEST_MATCH,'i').test(label)) continue;
        await page.goto(`${origin}/${route}/#${pane}`, {waitUntil:'domcontentloaded',timeout:45000});
        const byText = page.locator('button[data-sim-toggle]:not([inert] *)').filter({hasText:new RegExp('^'+label+'$','i')});
        await page.locator(pane === 'atlas' ? '.atlas-head:visible' : 'main.layout:visible').first().waitFor({timeout:22000});
        console.log('CHECK',layout,mode,device.viewport.width,route,pane,label);
        await page.addStyleTag({content:'astro-dev-toolbar{display:none!important}'});
        if (pane === 'collide') {
          await page.locator('.group-rail').getByRole('button',{name:'Controls',exact:true}).click();
          const family = page.locator('button.t-acidbase').filter({hasText:/Added · Ea/}).filter({visible:true}).first();
          await family.click();
          const paint = await family.evaluate(el => {
            const probe=document.createElement('span');
            probe.style.color='var(--acidbase)';
            el.append(probe);
            const result={ actual:getComputedStyle(el).backgroundColor, semantic:getComputedStyle(probe).color, marked:el.hasAttribute('data-sim-toggle') };
            probe.remove();
            return result;
          });
          assert.equal(paint.actual,paint.semantic);
          assert.equal(paint.marked,false);
        }
        if (pane === 'detect') await page.getByRole('button',{name:'Cloud chamber',exact:true}).click();
        const button = byText.filter({ visible: true }).first();
        if (!await button.isVisible()) {
          const drawer = peer ? page.locator('.group-rail').getByRole('button',{name:peer,exact:true}) : page.locator('.ui-persistent-launcher:visible').first();
          if (await drawer.isVisible()) await drawer.click();
        }
        await button.waitFor();
        const initial = await state(button);
        await button.click();
        const changed = await state(button);
        assert.notEqual(changed.pressed,initial.pressed,label);
        const on = initial.pressed === 'true' ? initial : changed;
        const off = initial.pressed === 'true' ? changed : initial;
        if (layout === 'next' && on.surface === 'phone') {
          assert.equal(on.ui,'flat');
          assert.equal(on.background,on.accent,label);
          assert.equal(on.foreground,on.accentInk,label);
          assert.notEqual(off.background,off.accent,label);
        } else {
          // The selector must not take effect outside the intended surface.
          const own = await button.evaluate(el => {
            const before = getComputedStyle(el).backgroundColor;
            el.removeAttribute('data-sim-toggle');
            const after = getComputedStyle(el).backgroundColor;
            el.setAttribute('data-sim-toggle','');
            return { before, after };
          });
          assert.equal(own.before,own.after,label);
        }
        assert.equal(await page.locator('.seg [data-sim-toggle]').count(),0);
        if (pane === 'detect') {
          const cosmic = page.getByRole('checkbox',{name:/Cosmic rays/});
          assert.equal(await cosmic.evaluate(el => getComputedStyle(el).accentColor), on.accent);
          const checked = await cosmic.isChecked();
          await cosmic.click();
          assert.equal(await cosmic.isChecked(), !checked);
        }
        if (evidence && ['Insulating lid','Stroboscope','Regression'].includes(label)) {
          if (changed.pressed === 'false') await button.click();
          await page.screenshot({path:`${evidence}/${label.toLowerCase().replaceAll(' ','-')}-${layout}-${mode}-${device.viewport.width}.png`});
        }
        console.log('PASS',layout,mode,palette,device.viewport.width,on.surface,route,pane,label,on.background,off.background);
      }
    } finally { await context.close(); }
  }
} finally { await browser.close(); }
