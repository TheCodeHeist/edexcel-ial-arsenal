// ARSENAL_URL=http://localhost:4321 PLAYWRIGHT_MODULE=/path/to/playwright
// CHROMIUM_EXECUTABLE=/path/to/chrome node <this script>
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
const {chromium,devices}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE ?? 'playwright');
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE,args:['--no-sandbox']});
const base=(process.env.ARSENAL_URL ?? 'http://localhost:4321')+'/maths/decision-lab/';
const modes=["routes","cpa"];
try {
 for(const mode of modes){
  for(const [device,layout] of [[devices['iPhone 13'],'next'],[devices['iPhone 13'],'classic'],[devices['Desktop Chrome'],'next']]){
   const ctx=await browser.newContext({...device,reducedMotion:'reduce',serviceWorkers:'block'});
   await ctx.addInitScript(l=>localStorage.setItem('arsenal-layout',JSON.stringify(l)),layout);
   const page=await ctx.newPage();page.setDefaultTimeout(12000);
   const errors=[];page.on('pageerror',e=>errors.push(e.message));
   await page.goto(base+'#'+mode);
   const main=page.locator('main.layout.dec-two:not([hidden])'), stage=main.locator('.stage');
   const inline=main.locator(':scope>.side'), board=stage.locator('.dec-board');
   await board.waitFor();
   const shell=page.locator('.ui-persistent'),dock=shell.locator('.ui-persistent-launcher');
   const grip=shell.locator('.ui-notch'),setup=shell.locator('.side');
   const resultName=({trees:'Your working',dijkstra:'The rule',routes:'Degrees',cpa:'Results'})[mode];
   const boardNode=await board.elementHandle();
   if(layout==='classic'||!device.isMobile){
    assert.equal(await dock.count(),0);
    if(device.isMobile) await page.getByRole('tab',{name:'Controls',exact:true}).tap();
    await inline.getByRole('heading',{name:mode==='cpa'?'Project':'Network',exact:true}).waitFor();
    await inline.getByRole('heading',{name:resultName,exact:true}).waitFor();
    assert.deepEqual(errors,[]);
    console.log('PASS retained',mode,layout,device.isMobile?'phone':'desktop');
    await ctx.close();continue;
   }
   const open=async()=>{
    await dock.tap();
    await page.waitForFunction(()=>document.querySelector('.ui-persistent.open:not([data-moving])')?.offsetHeight>100);
   };
   const close=async()=>{await grip.press('Escape');assert.ok(await dock.evaluate(e=>e===document.activeElement));};
   const choose=async locator=>{
    const current=await locator.inputValue();
    const value=await locator.evaluate(e=>[...e.options].find(o=>!o.disabled&&o.value!==e.value).value);
    assert.notEqual(value,current);
    await locator.selectOption(value);
    assert.equal(await locator.inputValue(),value);
    return value;
   };
   const bounds=await board.boundingBox();
   await open();
   const low=await shell.evaluate(e=>e.offsetHeight);
   assert.deepEqual(await board.boundingBox(),bounds);
   assert.ok(await boardNode.evaluate(e=>e.isConnected));
   assert.equal(await page.locator('.app-deck-bar').count(),0);
   await inline.getByRole('heading',{name:resultName,exact:true}).waitFor();
   assert.equal(await setup.getByRole('heading',{name:resultName,exact:true}).count(),0);
   await close();

   if(mode==='routes'){
    await stage.getByRole('button',{name:'Run to the end'}).tap();
    await stage.locator('.pairs .tree').first().waitFor();
    await stage.getByRole('button',{name:/travelling salesman|TSP/i}).tap();
    const matrix=await stage.locator('table.mx').elementHandle();
    await inline.getByRole('heading',{name:'Best bounds'}).waitFor();
    const upper=inline.locator('.eq').first();
    const prior=await upper.innerText();
    await open();
    const start=await choose(setup.getByRole('combobox',{name:'Start at'}));
    const removed=await choose(setup.getByRole('combobox',{name:'Delete vertex'}));
    assert.notEqual(await upper.innerText(),prior);
    assert.ok((await upper.innerText()).startsWith(start+' →'));
    assert.equal((await stage.locator('table.mx tr.del th').innerText()).trim(),removed);
    assert.equal(await setup.getByRole('heading',{name:'Best bounds'}).count(),0);
    assert.ok(await matrix.evaluate(e=>e.isConnected));
    await close();
   }else{
    assert.equal((await inline.locator('dd').first().innerText()).trim(),'?');
    const story=await inline.locator('.why').first().innerText();
    await open();
    await choose(setup.getByRole('combobox',{name:'Project'}));
    assert.notEqual(await inline.locator('.why').first().innerText(),story);
    assert.equal((await inline.locator('dd').first().innerText()).trim(),'?');
    await close();
    await stage.getByRole('button',{name:'Run to the end'}).tap();
    assert.match(await inline.locator('dd').first().innerText(),/^[1-9]/);
    await stage.getByRole('button',{name:/cascade chart|gantt/i}).tap();
    await stage.getByRole('img',{name:'Cascade chart'}).waitFor();
    const time=stage.getByRole('slider',{name:/Time t/});
    const before=await time.inputValue();
    await time.press('ArrowLeft');assert.notEqual(await time.inputValue(),before);
    await stage.getByRole('button',{name:'Tables',exact:true}).tap();
    await stage.locator('table.mx').waitFor();
    assert.match(await stage.locator('table.mx thead').innerText(),/Total float/);
   }
   await open();
   await grip.press('End');
   const high=await shell.evaluate(e=>e.offsetHeight);assert.ok(high>low+50);
   await close();
   await page.reload();await open();
   await page.waitForFunction(h=>document.querySelector('.ui-persistent.open:not([data-moving])')?.offsetHeight===h,high);
   await page.goto(base+'#practice');await dock.waitFor({state:'detached'});
   assert.deepEqual(errors,[]);
   console.log('PASS',mode,'stationary chart, setup/inline results, working, focus, persistent stop, Practice');
   await ctx.close();
  }
 }
}finally{await browser.close();}
