// Run against a dev server or compiled output with Playwright installed outside the repo.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const {chromium,devices}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE||'playwright');
const base=process.argv[2]||process.env.ARSENAL_URL||'http://127.0.0.1:4321';
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE,args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']});
const near=(a,b,tolerance=1.5)=>Math.abs(a-b)<=tolerance;
const rest=(p,open)=>p.waitForFunction(open=>{
  const n=document.querySelector('.ui-persistent');
  return n&&!n.hasAttribute('data-moving')&&(n.getBoundingClientRect().height>100)===open;
},open);
function sameBox(a,b){
  for(const key of ['x','y','width','height'])assert.ok(near(a[key],b[key]),'opening the drawer changed stage '+key+': '+a[key]+' → '+b[key]);
}
async function sceneReady(p){
 await p.waitForFunction(()=>[...window.acidGl].some(([context,r])=>r.draws>0&&r.canvas.isConnected&&r.canvas.clientWidth>0&&!context.isContextLost()),null,{timeout:28000});
}
async function run(layout,size,phone){
 const touch=phone?devices['iPhone 13']:{};
 const ctx=await browser.newContext({...touch,viewport:size,screen:size,deviceScaleFactor:1,serviceWorkers:'block'});
 try{
   await ctx.addInitScript(layout=>{
     localStorage.setItem('arsenal-layout',JSON.stringify(layout));
     window.acidGl=new Map();
     const get=HTMLCanvasElement.prototype.getContext;
     HTMLCanvasElement.prototype.getContext=function(type,...args){
       const c=get.call(this,type,...args);
       if(c&&/^webgl/.test(type)&&!window.acidGl.has(c))window.acidGl.set(c,{canvas:this,draws:0});
       return c;
     };
     for(const klass of [window.WebGLRenderingContext,window.WebGL2RenderingContext]){
       for(const name of ['drawArrays','drawElements','drawArraysInstanced','drawElementsInstanced']){
         if(!klass||!Object.hasOwn(klass.prototype,name))continue;
         const native=klass.prototype[name];
         klass.prototype[name]=function(...args){
           const r=window.acidGl.get(this), value=Reflect.apply(native,this,args);
           if(r)r.draws++;
           return value;
         };
       }
     }
   },layout);
   const p=await ctx.newPage();p.setDefaultTimeout(30000);
   const errors=[];p.on('pageerror',e=>errors.push(String(e)));
   const cdp=phone?await ctx.newCDPSession(p):null;
   if(phone&&size.width>size.height)await cdp.send('Emulation.setSafeAreaInsetsOverride',{insets:{top:0,bottom:21,left:39,right:13}});
   const path=layout==='next'?'/chemistry/acid-base-lab/#strength':'/chemistry/acid-base-lab/#strength';
   await p.goto(new URL(path,base).href,{waitUntil:'domcontentloaded'});
   await p.addStyleTag({content:'astro-dev-toolbar{display:none!important}'});
   const main=p.locator('main.ac-str:not([hidden])'), stage=main.locator('.stage');
   await stage.waitFor();await sceneReady(p);
   if(layout!=='next'||!phone){
     const aside=main.locator('aside.side');
     await aside.waitFor({state:'attached'});
     assert.equal(await p.locator('.ui-persistent-launcher').count(),0);
     if(phone){
       const legacy=p.locator('.app-deck-tab').filter({hasText:'Controls'});
       await legacy.tap();
       await aside.waitFor();
     }else await aside.waitFor();
     assert.ok(await aside.getByRole('heading',{name:'pH calculation',exact:true}).isVisible());
     console.log('PASS unchanged',layout,size.width,size.height);
     return;
   }
   // The page slides in by a few pixels; measure only once it has stopped.
   await p.evaluate(()=>Promise.allSettled(document.getAnimations().filter(a=>Number.isFinite(a.effect?.getComputedTiming().endTime)).map(a=>a.finished)));
   const launcher=p.locator('.ui-persistent-launcher'), sheet=p.locator('.ui-persistent');
   await launcher.waitFor();
   await p.waitForFunction(()=>document.querySelector('main.ac-str:not([hidden])')?.hasAttribute('data-app-workspace-manual')&&
     !Array.from(document.querySelectorAll('.app-deck-tab')).some(b=>b.offsetHeight>0));
   const canvas=await stage.locator('canvas').first().elementHandle(), before=await stage.boundingBox();
   const picker=stage.getByRole('group',{name:'Choose an acid, base or water',exact:true});
   const hcl=picker.getByRole('button',{name:'Hydrochloric acid',exact:true});
   await hcl.tap();assert.equal(await hcl.getAttribute('aria-pressed'),'true');
   await launcher.tap();await rest(p,true);
   const compact=await sheet.boundingBox();
   assert.ok(near(compact.height,Math.round(size.height*.5)+4),'remembered default compact height');
   sameBox(await stage.boundingBox(),before);
   const contents=sheet.getByRole('region',{name:'pH working and key facts',exact:true});
   const ph=contents.locator('dl.reads dd').first();
   assert.equal(await ph.textContent(),'1.00');
   const concentration=stage.getByRole('slider',{name:/^Concentration/});
   await concentration.evaluate(n=>n.focus({preventScroll:true}));
   await p.keyboard.press('ArrowRight');
   assert.notEqual(await ph.textContent(),'1.00','stage concentration updates drawer working live');
   const notch=sheet.locator('.ui-notch');
   const handle=await notch.boundingBox(),x=handle.x+handle.width/2,y=handle.y+handle.height/2;
   const initialNotchY=handle.y;
   assert.ok(await p.evaluate(([x,y])=>!!document.elementFromPoint(x,y)?.closest('.ui-notch'),[x,y]),'touch starts over the actual drag handle');
   await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x,y,id:1}]});
   for(const dy of [12,26,40,54,68]){
      await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x,y:y-dy,id:1}]});
      await p.waitForTimeout(18);
   }
   assert.equal(await sheet.getAttribute('data-dragging'),'','sheet recognizes trusted touch as drag');
   // A busy lab can paint the last touch a frame or two late.
   await p.waitForFunction(want=>Math.abs(document.querySelector('.ui-persistent .ui-notch').getBoundingClientRect().y-want)<3,initialNotchY-68,{timeout:3000}).catch(()=>{});
   const movingNotchY=(await notch.boundingBox()).y;
   assert.ok(near(movingNotchY,initialNotchY-68,3),`whole sheet follows the finger: starting notch y ${initialNotchY}, moving y ${movingNotchY}`);
   await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
   await rest(p,true);
   await notch.evaluate(n=>n.focus({preventScroll:true}));
   await p.keyboard.press('End');await rest(p,true);
   const expanded=(await sheet.boundingBox()).height;
   assert.ok(expanded>compact.height+70,'expanded stop is usable');
   sameBox(await stage.boundingBox(),before);
   assert.ok(await canvas.evaluate(e=>e.isConnected),'drawer remounted the 3D scene');
   await launcher.tap();await rest(p,false);
   const water=picker.getByRole('button',{name:/^Pure water/});
   await water.tap();assert.equal(await water.getAttribute('aria-pressed'),'true');
   const temperature=stage.getByRole('slider',{name:/^Temperature/});
   await temperature.evaluate(n=>n.focus({preventScroll:true}));
   await p.keyboard.press('ArrowRight');
   await launcher.tap();await rest(p,true);
   assert.ok(near((await sheet.boundingBox()).height,expanded),'drawer remembers the expanded stop');
   assert.match(await contents.innerText(),/Kw/);
   await notch.evaluate(n=>n.focus({preventScroll:true}));await p.keyboard.press('Escape');await rest(p,false);
   assert.equal(await launcher.evaluate(n=>document.activeElement===n),true,'Escape returns focus to the launcher');
   if(size.width===390){
     await p.reload({waitUntil:'domcontentloaded'});await p.addStyleTag({content:'astro-dev-toolbar{display:none!important}'});
     await launcher.tap();await rest(p,true);
     assert.ok(near((await sheet.boundingBox()).height,expanded),'remembered stop survives reload');
     // Keep this same open drawer while the actual viewport and asymmetric safe
     // area rotate, then ensure the measured stop and stored choice recover.
     await cdp.send('Emulation.setSafeAreaInsetsOverride',{insets:{top:0,bottom:21,left:39,right:13}});
     await p.setViewportSize({width:667,height:375});
     await p.waitForFunction(()=>{
       const box=document.querySelector('.ui-persistent')?.getBoundingClientRect();
       return innerWidth===667 && box && box.height>=285 && box.bottom<=351 && box.left>=38 && box.right<=630;
     });
     assert.equal(await launcher.getAttribute('aria-expanded'),'true','rotation retains open drawer');
     await cdp.send('Emulation.setSafeAreaInsetsOverride',{insets:{top:0,bottom:0,left:0,right:0}});
     await p.setViewportSize(size);
     await p.waitForFunction(expanded=>Math.abs(document.querySelector('.ui-persistent').getBoundingClientRect().height-expanded)<2,expanded);
     await launcher.tap();await rest(p,false);
     await p.locator('button.app-mode-pill').tap();
     const modes=p.getByRole('dialog',{name:/^Switch .* mode$/});
     await modes.getByRole('button',{name:'Buffers & blood',exact:true}).tap();await p.waitForURL('**/#buffers');
     await modes.waitFor({state:'hidden'});
     await launcher.tap();await rest(p,true);
     assert.ok(await sheet.getByRole('heading',{name:'Reservoir composition',exact:true}).isVisible(),'existing Buffers drawer survives');
     assert.ok(near((await sheet.boundingBox()).height,compact.height),'buffers does not inherit Strength height');
   }
   assert.deepEqual(errors,[]);
   console.log('PASS native Strength',size.width,size.height,Math.round(compact.height)+'→'+Math.round(expanded)+'px','live pH/3D, unchanged stage, real drag, memory and focus');
 }finally{await ctx.close();}
}
try{
 for(const [layout,w,h,phone] of [['next',390,844,true],['next',667,375,true],['next',1280,900,false]]){
   await run(layout,{width:w,height:h},phone);
 }
}finally{await browser.close();}
