// ARSENAL_URL=http://localhost:4386 PLAYWRIGHT_MODULE=/path/to/playwright
// CHROMIUM_EXECUTABLE=/path/to/chrome node scripts/test-mobile-fields-setup-drawers.mjs
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const { chromium, devices } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE || 'playwright');
const browser = await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE,args:['--no-sandbox','--disable-webgl']});
const base=process.env.ARSENAL_URL || 'http://localhost:4386';
const cases=[
  ['electric','.fl-elec',null,'Field controls','Probe x','Readings and facts'],
  ['electric','.fl-elec',/Parallel plates/,'Field controls','Potential difference','Readings and facts'],
  ['magnetic','.fl-mag',/Magnet sandbox/,'Selected magnet controls',null,'Key facts'],
  ['magnetic','.fl-mag',/F = BIL/,'Motor controls','Flux density','Key facts'],
  ['magnetic','.fl-mag',/^Wire$/,null,null,'Key facts'],
  ['magnetic','.fl-mag',/^Solenoid$/,null,null,'Key facts'],
  ['induction','.fl-ind',/Magnet & coil/,'Coil controls','Number of turns','Key facts'],
  ['induction','.fl-ind',/AC generator/,'Coil controls','Magnetic flux density','Key facts'],
  ['induction','.fl-ind',/Eddy tubes/,null,null,'Key facts'],
  ['gravity','.fl-grav',null,'Orbital readings',null,null],   // its radius slider stays on the stage
  ['practice',null,null,null,null,null],
];
try{
  for(const [layout,mobile] of [['next',true],['next',false]]){
    const p=await browser.newPage({...(mobile?devices['iPhone 13']:devices['Desktop Chrome']),reducedMotion:'reduce'});
    p.setDefaultTimeout(22000);
    await p.route('**/*',r=>new URL(r.request().url()).origin===new URL(base).origin?r.continue():r.abort());
    const errors=[];p.on('pageerror',e=>errors.push(e.message));
    for(const [slug,cls,variant,region,slider,result] of cases){
      await p.goto(base+'/physics/fields-lab/?case='+encodeURIComponent(String(variant))+'#'+slug,{waitUntil:'domcontentloaded'});
      await p.locator('h1:visible').first().waitFor();
      const drawer=p.locator('.ui-persistent');
      if(!cls){assert.equal(await drawer.count(),0);continue;}
      const main=p.locator('main'+cls+':not([hidden])');await main.waitFor();
      if(variant)await main.getByRole('button',{name:variant}).first().press('Enter');
      const mounted=layout==='next'&&mobile&&region;
      if(mounted){
        await drawer.waitFor();
        assert.equal(await main.getAttribute('data-app-workspace-manual'),'');
        const output=result&&main.getByRole('region',{name:result,exact:true});
        if(output)assert.ok(await output.isVisible());
        const before=await main.locator('.stage').boundingBox();
        await p.locator('.ui-persistent-rail').getByRole('button',{name:'Controls',exact:true}).press('Enter');
        const setup=drawer.getByRole('region',{name:region,exact:true});await setup.waitFor();
        if(slider){
          const input=setup.getByRole('slider',{name:new RegExp(slider,'i')}).first();
          const val=await input.inputValue();
          await input.press('ArrowRight');assert.notEqual(await input.inputValue(),val);
        }
        if(output)assert.ok(await output.isVisible());
        assert.deepEqual(await main.locator('.stage').boundingBox(),before);
        const notch=drawer.getByRole('button',{name:/make this panel taller/i});
        await notch.press('End');
        await p.waitForFunction(()=>document.querySelector('.ui-persistent').offsetHeight>innerHeight*.7);
      }else{
        assert.equal(await drawer.count(),0);
        assert.equal(await main.getAttribute('data-app-workspace-manual'),null);
        if(region)assert.ok(await main.getByRole('region',{name:region,exact:true,includeHidden:true}).count());
      }
      console.log('PASS',layout,mobile?'phone':'desktop',slug,String(variant||'default'));
    }
    assert.deepEqual(errors,[]);await p.close();
  }
}finally{await browser.close();}
