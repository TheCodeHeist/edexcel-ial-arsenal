// Burette and Salts now use shared persistent Controls, not the older native modal.
// Run against the compiled site with Playwright installed outside the repo.
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
const {chromium,devices}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE||'playwright');
const base=process.argv[2]||process.env.ARSENAL_URL||'http://127.0.0.1:4321';
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE,args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
const modes=[['burette','ac-bur','Titres table'],['salts','ac-salts','Definitions & exam rules']];
const near=(a,b,t=3)=>Math.abs(a-b)<=t;
const goto=(p,mode)=>p.goto(new URL('/chemistry/acid-base-lab/#'+mode,base).href,{waitUntil:'domcontentloaded'});
const sameBox=(a,b)=>{for(const k of ['x','y','width','height'])assert.ok(near(a[k],b[k]),'stage changed '+k)};
try{
 for(const viewport of [{width:390,height:844},{width:667,height:375}]){
  const ctx=await browser.newContext({...devices['iPhone 13'],viewport,deviceScaleFactor:1,serviceWorkers:'block',reducedMotion:'reduce'});
  try{
   for(const [mode,cls,heading] of modes){
    const p=await ctx.newPage();p.setDefaultTimeout(20000);
    const errors=[];p.on('pageerror',e=>errors.push(String(e)));
    const cdp=await ctx.newCDPSession(p);
    if(viewport.width>viewport.height)await cdp.send('Emulation.setSafeAreaInsetsOverride',{insets:{left:39,right:13,bottom:21,top:0}});
    await goto(p,mode);
    const main=p.locator('main.'+cls+':not([hidden])'),stage=main.locator('.stage');
    const launch=p.locator('.ui-persistent-launcher:visible'),shell=p.locator('.ui-persistent:visible');
    await launch.waitFor();await stage.waitFor();
    assert.equal(await launch.count(),1);assert.equal(await main.getAttribute('data-app-workspace-manual'),'');
    assert.equal(await main.locator(':scope > .side').count(),0);
    const panel=shell.locator('.ui-persistent-panel'),notch=shell.locator('.ui-notch');
    if(mode==='burette'){
     await stage.locator('canvas').first().waitFor();
     await stage.getByRole('button',{name:/^\+0.10 cm/}).tap();
     await stage.getByRole('button',{name:'Record titre'}).tap();
    }else{
     const salt=stage.getByRole('button',{name:'Ammonium chloride',exact:true});
     await salt.tap();assert.equal(await salt.getAttribute('aria-pressed'),'true');
     assert.ok(await stage.getByText('5.3',{exact:true}).isVisible());
    }
    await p.evaluate(()=>document.fonts.ready);
    const before=await stage.boundingBox();
    const stageNode=await stage.elementHandle();
    const wait=async open=>{await p.waitForFunction(open=>{const e=document.querySelector('.ui-persistent');return e&&!e.hasAttribute('data-moving')&&e.classList.contains('open')===open},open);await p.waitForTimeout(120);};
    await launch.tap();await wait(true);
    const compact=await shell.boundingBox();
    assert.equal(await launch.innerText(),'Controls');
    await panel.getByRole('heading',{name:heading,exact:true}).waitFor();
    assert.equal(await p.locator('dialog:modal').count(),0);
    sameBox(before,await stage.boundingBox());
    if(mode==='burette')assert.equal(await panel.getByRole('cell',{name:'0.10',exact:true}).count(),1);
    const b=await notch.boundingBox(),x=b.x+b.width/2,y=b.y+b.height/2;
    const dy=-Math.min(55,Math.round(y-15));
    await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x,y,id:1}]});
    for(let j=1;j<=8;j++){await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x,y:y+dy*j/8,id:1}]});await p.waitForTimeout(20);}
    await p.waitForFunction(want=>Math.abs(document.querySelector('.ui-persistent .ui-notch').getBoundingClientRect().y-want)<4,b.y+dy);
    assert.equal(await shell.getAttribute('data-dragging'),'');
    await p.waitForTimeout(150);await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
    await wait(true);
    await notch.focus();await notch.press('End');await wait(true);
    const expanded=await shell.boundingBox();
    assert.ok(expanded.height>compact.height+50);
    sameBox(before,await stage.boundingBox());
    assert.ok(await stageNode.evaluate(e=>e.isConnected));
    await launch.tap();await wait(false);assert.equal(await launch.getAttribute('aria-expanded'),'false');
    assert.equal(await launch.evaluate(e=>e.matches(':focus-visible')),false,'touch Done must not paint keyboard ring');
    await launch.tap();await wait(true);assert.ok(near((await shell.boundingBox()).height,expanded.height),JSON.stringify({mode,viewport,compact,expanded,actual:await shell.boundingBox()}));
    await notch.focus();await notch.press('Home');await wait(true);assert.ok(near((await shell.boundingBox()).height,compact.height),JSON.stringify({mode,viewport,compact,expanded,actual:await shell.boundingBox()}));
    await notch.press('End');await wait(true);await notch.press('Escape');await wait(false);
    assert.equal(await launch.evaluate(e=>document.activeElement===e),true);
    await p.reload({waitUntil:'domcontentloaded'});await launch.waitFor();await launch.tap();await wait(true);
    assert.ok(near((await shell.boundingBox()).height,expanded.height),'expanded stop survives reload');
    await notch.focus();await notch.press('Home');await wait(true);
    const target=await p.evaluate(()=>{const y=document.querySelector('.ui-persistent').getBoundingClientRect().top;// Well clear of the panel: Chrome moves a finger's tap to a button within a few pixels of it, here the grip.
     for(let j=Math.floor(y)-32;j>90;j-=8) {const e=document.elementFromPoint(24,j);if(e&&!e.closest('button,input,select,a,.ui-persistent'))return [24,j];}return null;});
    assert.ok(target,'find non-interactive exposed stage');await p.touchscreen.tap(...target);await wait(false);
    await launch.tap();await wait(true);await p.evaluate(()=>location.hash='buffers');await p.waitForURL('**/#buffers');
    await p.locator('main.layout:not([hidden])').first().waitFor();
    await p.waitForFunction(cls=>!document.querySelector('.sim-controls-content.'+cls),cls);
    assert.equal(await p.locator('.ui-persistent-launcher[aria-expanded=true]').count(),0);
    assert.equal(await p.locator('dialog:modal,html.ui-locked').count(),0);
    assert.deepEqual(errors,[]);
    console.log('PASS persistent',mode,viewport.width,viewport.height,'trusted drag, stage, data, memory, backdrop-free outside tap, focus and mode change');
    await p.close();
   }
  }finally{await ctx.close()}
 }
 for(const [label,viewport,device] of [['tablet',{width:820,height:1180},devices['iPad (gen 7)']],['desktop',{width:1280,height:900},{}]]){
  const ctx=await browser.newContext({...device,viewport,serviceWorkers:'block'});
  try{for(const [mode,cls,heading] of modes){
   const p=await ctx.newPage();await goto(p,mode);
   const aside=p.locator('main.'+cls+':not([hidden]) > aside.side');
   await aside.getByRole('heading',{name:heading,exact:true}).waitFor();
   assert.equal(await p.locator('.ui-persistent-launcher:visible').count(),0);
   console.log('PASS unchanged inline',mode,label);await p.close();
  }}finally{await ctx.close()}
 }
}finally{await browser.close()}
