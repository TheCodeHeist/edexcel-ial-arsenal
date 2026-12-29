// Run against a compiled/site preview with optional local Playwright installation.
// ARSENAL_URL=http://127.0.0.1:4321 PLAYWRIGHT_MODULE=/path/to/playwright node scripts/test-phone-landscape-stage-width.mjs
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
const {chromium,devices}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE??'playwright');
const base=process.env.ARSENAL_URL??'http://127.0.0.1:4321';
const routes=[
 ['chemistry','atoms-bonding-lab','shapes'],['chemistry','energetics-lab','bonds'],
 ['chemistry','acid-base-lab','strength'],['physics','particle-lab','accel'],
 ['physics','star-lab','life'],['physics','waves-lab','standing'],
 ['chemistry','kinetics-lab','collide'],['physics','fields-lab','electric']
];
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE,
 args:['--no-sandbox','--enable-webgl','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
try{
 for(const [subject,tool,mode] of routes){
  for(const [width,height] of [[667,375],[390,844]]){
   const page=await browser.newPage({...devices['iPhone 13'],viewport:{width,height},deviceScaleFactor:1,
    reducedMotion:'reduce',serviceWorkers:'block'});
   try{
    await page.route('**/*',r=>new URL(r.request().url()).origin===new URL(base).origin?r.continue():r.abort());
    await page.addInitScript(()=>localStorage.setItem('arsenal-layout','"next"'));
    await page.goto(new URL('/next/'+subject+'/'+tool+'/#'+mode,base).href,{waitUntil:'domcontentloaded'});
    // Electric opens in its interactive 2D sandbox; the test exercises the
    // real mode toggle before measuring the shared 3D frame.
    if(tool==='fields-lab')await page.getByRole('button',{name:'2D Sandbox',exact:true}).tap();
    const frame=page.locator('main.layout:not([hidden]) .spacebox .space:visible').first();
    await frame.waitFor();await page.evaluate(()=>document.fonts.ready);
    const view=await frame.boundingBox(), parent=await frame.locator('..').boundingBox();
    assert.ok(view.width<=parent.width+1 && view.x+view.width<=width+1,JSON.stringify(view));
    if(width>height)assert.ok(view.width>=parent.width-2 && view.height>=230,JSON.stringify({view,parent}));
    const canvas=frame.locator('canvas:visible').first();await canvas.waitFor();
    const zoom=frame.getByRole('button',{name:'Zoom in',exact:true});
    await zoom.scrollIntoViewIfNeeded();await zoom.tap();
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),width);
    console.log('PASS phone stage width and reachable zoom',tool,mode,width,height,Math.round(view.width),Math.round(view.height));
   }finally{await page.close()}
  }
 }
}finally{await browser.close()}
