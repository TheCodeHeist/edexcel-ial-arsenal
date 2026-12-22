/* Local dev server: set ARSENAL_URL, and PLAYWRIGHT_MODULE and CHROMIUM_EXECUTABLE if Playwright is installed outside this checkout. Set ARSENAL_DRAWER_CASES=waves or star for a single lab. */
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { chromium, devices } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const base = process.env.ARSENAL_URL || 'http://localhost:4383';
const browser = await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE,args:['--no-sandbox','--disable-webgl']});
const rows = [
  ['waves-lab','wave','.bench','Graphs','Amplitude'],
  ['waves-lab','ripple','.ripple','The probe','Dipper frequency'],
  ['waves-lab','light','.wv-light','Will total internal reflection occur','White light','checkbox'],
  ['waves-lab','standing','.wv-standing','Working','Signal generator'],
  ['waves-lab','grating','.wv-grating','Working','Lines per mm'],
  ['waves-lab','echo','.wv-echo','Working','Pulse duration'],
  ['waves-lab','photon','.photon','Light and metal','Intensity'],
  ['star-lab','life','.life','Readings','Mass'],
];
try {
  for (const [layout,width,mobile] of [['next',390,true],['classic',390,true],['next',1280,false]]) {
    const page=await browser.newPage({...(mobile?devices['iPhone 13']:{}),viewport:{width,height:844},reducedMotion:'reduce'});
    page.setDefaultTimeout(12000);
    await page.route('**/*',r=>new URL(r.request().url()).origin===new URL(base).origin?r.continue():r.abort());
    await page.addInitScript(layout=>localStorage.setItem('arsenal-layout',JSON.stringify(layout)),layout);
    const errors=[];
    page.on('pageerror',error=>errors.push(error.message));
    for (const [route,hash,view,result,control,role='slider'] of rows.filter(r=>!process.env.ARSENAL_DRAWER_CASES || r[0].startsWith(process.env.ARSENAL_DRAWER_CASES))) {
      await page.goto(base+'/physics/'+route+'/#'+hash,{waitUntil:'domcontentloaded'});
      const main=page.locator('main'+view+':not([hidden])');
      await main.waitFor();
      const beta=layout==='next'&&mobile;
      const drawer=page.locator('.ui-persistent');
      const range=main.locator(':scope > .side').getByRole(role,{name:new RegExp(control,'i'),includeHidden:true}).first();
      if (beta) {
        await drawer.waitFor();
        assert.equal(await main.getAttribute('data-app-workspace-manual'),'');
        const inline=main.getByRole('region',{name:new RegExp(result,'i')}).first();
        assert.ok(await inline.isVisible());
        assert.equal(await range.count(),0);
        const stage=main.locator('.stage').first(), stageRect=await stage.boundingBox();
        const launcher=drawer.getByRole('button',{name:'Controls',exact:true});
        await launcher.press('Enter');
        const drawerRange=drawer.getByRole(role,{name:new RegExp(control,'i')}).first();
        await drawerRange.waitFor();
        if (role==='checkbox') {
          const previous=await drawerRange.isChecked();
          await drawerRange.press('Space');
          assert.notEqual(await drawerRange.isChecked(),previous);
        } else {
          const previous=await drawerRange.inputValue();
          await drawerRange.press('ArrowRight');
          assert.notEqual(await drawerRange.inputValue(),previous);
        }
        assert.ok(await inline.isVisible());
        assert.deepEqual(await stage.boundingBox(),stageRect);
        const notch=drawer.getByRole('button',{name:/make this panel taller/i});
        await notch.press('End');
        await page.waitForFunction(()=>document.querySelector('.ui-persistent').offsetHeight > innerHeight*.7);
        await notch.press('Escape');
        await launcher.press('Enter');
        await page.waitForFunction(()=>document.querySelector('.ui-persistent').offsetHeight > innerHeight*.7);
        await page.reload({waitUntil:'domcontentloaded'});
        await launcher.press('Enter');
        await page.waitForFunction(()=>document.querySelector('.ui-persistent').offsetHeight > innerHeight*.7);
      } else {
        assert.equal(await drawer.count(),0);
        assert.equal(await main.getAttribute('data-app-workspace-manual'),null);
        assert.ok(await range.count() > 0);
      }
      console.log('PASS',layout,mobile?'phone':'desktop',route,hash);
    }
    for(const route of ['waves-lab','star-lab']){
      await page.goto(base+'/physics/'+route+'/#practice',{waitUntil:'domcontentloaded'});
      await page.locator('header.top h1').waitFor();
      assert.equal(await page.locator('.ui-persistent').count(),0);
    }
    assert.deepEqual(errors,[]);
    await page.close();
  }
} finally { await browser.close(); }
