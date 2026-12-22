// ARSENAL_URL=http://localhost:4388 PLAYWRIGHT_MODULE=/path/to/playwright
// CHROMIUM_EXECUTABLE=/path/to/chrome node scripts/test-mobile-distributions-controls.mjs
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const { chromium, devices } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE || 'playwright');
const base = process.env.ARSENAL_URL || 'http://localhost:4388';
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE,args:['--no-sandbox']});
try {
  for(const [layout,device] of [['next',devices['iPhone 13']],['classic',devices['iPhone 13']],['next',devices['Desktop Chrome']]]){
    const page=await browser.newPage({...device,reducedMotion:'reduce',serviceWorkers:'block'});
    page.setDefaultTimeout(20000);
    await page.route('**/*',r=>new URL(r.request().url()).origin===new URL(base).origin?r.continue():r.abort());
    await page.addInitScript(x=>localStorage.setItem('arsenal-layout',JSON.stringify(x)),layout);
    const errors=[];page.on('pageerror',e=>errors.push(e.message));
    await page.goto(base+'/maths/stats-lab/#dist',{waitUntil:'domcontentloaded'});
    const main=page.locator('main.st-two:not([hidden])'), stage=main.getByRole('region',{name:'Distribution visualiser'});
    const chart=stage.getByRole('img',{name:'Probability distribution plot'});
    const summary=stage.getByText(/Shaded probability/).first();
    const dock=page.locator('.ui-persistent'), launcher=dock.getByRole('button',{name:'Controls',exact:true});
    await chart.waitFor();
    const phoneBeta=layout==='next'&&device.isMobile;
    if(phoneBeta){
      assert.equal(await main.getAttribute('data-app-workspace-manual'),'');
      assert.equal(await main.locator('aside.side').count(),0);
      const stageRect=await chart.boundingBox(), before=await summary.innerText();
      const node=await chart.elementHandle();
      await launcher.press('Enter');
      const mean=dock.getByRole('spinbutton',{name:/Mean μ/}).first();await mean.focus();
      const raw=await mean.inputValue();
      await mean.press('ArrowUp');
      assert.notEqual(await mean.inputValue(),raw);
      await page.waitForFunction(before=>document.querySelector('main.st-two:not([hidden]) .stage')?.textContent.includes(before)===false,before);
      assert.notEqual(await summary.innerText(),before);
      assert.ok(await node.evaluate(el=>el.isConnected));
      assert.deepEqual(await chart.boundingBox(),stageRect);
      await page.evaluate(()=>{
        Object.defineProperty(window.visualViewport,'height',{configurable:true,value:window.innerHeight-280});
        window.visualViewport.dispatchEvent(new Event('resize'));
      });
      await page.waitForFunction(()=>parseFloat(getComputedStyle(document.querySelector('.ui-persistent-area')).getPropertyValue('--persistent-keyboard'))>200);
      assert.ok(await mean.evaluate(el=>document.activeElement===el));
      await mean.press('Escape');
      await launcher.waitFor();
      assert.ok(await launcher.evaluate(el=>document.activeElement===el));
      await page.evaluate(()=>{delete window.visualViewport.height;window.visualViewport.dispatchEvent(new Event('resize'));});
      await launcher.press('Enter');
      await dock.getByRole('button',{name:/make this panel taller/i}).press('End');
      await page.reload({waitUntil:'domcontentloaded'});
      await launcher.press('Enter');
      await page.waitForFunction(()=>document.querySelector('.ui-persistent').offsetHeight>innerHeight*.7);
    }else{
      assert.equal(await dock.count(),0);
      assert.equal(await main.getAttribute('data-app-workspace-manual'),null);
      assert.equal(await main.locator('aside.side').count(),1);
      assert.equal(await stage.getByRole('group',{name:'Distribution',exact:true}).count(),1);
    }
    await page.goto(base+'/maths/stats-lab/#practice',{waitUntil:'domcontentloaded'});
    await page.locator('main.practice:not([hidden])').waitFor();
    assert.equal(await dock.count(),0);
    assert.deepEqual(errors,[]);
    console.log('PASS Distribution',layout,device.isMobile?'phone':'desktop','focus, plot, live readout, Practice');
    await page.close();
  }
} finally { await browser.close(); }
