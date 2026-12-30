// ARSENAL_URL=http://127.0.0.1:4321 PLAYWRIGHT_MODULE=/path/to/playwright
// CHROMIUM_EXECUTABLE=/path/to/chrome node scripts/test-mobile-drawer-grab-row.mjs
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
const {chromium,devices}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE ?? 'playwright');
const base=process.env.ARSENAL_URL ?? 'http://127.0.0.1:4321';
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE,args:['--no-sandbox','--disable-webgl']});
const cases=[
 ['chemistry/atoms-bonding-lab/#shapes','Controls','.ui-persistent-panel'],
 ['physics/circuit-builder/#build','Parts','.group-panel'],
 ['chemistry/energetics-lab/#hess','Hess','.ui-dialog[open] .ui-dialog-box'],
];
const near=(got,want)=>assert.ok(Math.abs(got-want)<3,`expected ${want}, got ${got}`);
try{
 for(const [width,height] of [[390,844],[667,375]]){
  for(const [path,name,selector] of cases){
   const ctx=await browser.newContext({...devices['iPhone 13'],viewport:{width,height},reducedMotion:'reduce'});
   const p=await ctx.newPage();p.setDefaultTimeout(10000);
   await p.goto(base+'/'+path,{waitUntil:'domcontentloaded'});
   await p.getByRole('button',{name,exact:true}).filter({visible:true}).first().tap();
   const sheet=p.locator(selector+':visible').first();
   const handle=sheet.locator('.ui-grab:visible').first(), notch=handle.getByRole('button');
   await handle.waitFor();
   const top=async()=> (await sheet.boundingBox()).y;
   const settle=()=>p.waitForTimeout(340);
   await settle();
   const first=await top();
   const tap=async side=>{
    const r=await handle.boundingBox(), n=await notch.boundingBox();
    near(r.height,36); near(n.width,r.width);
    const bar=await notch.locator('i').boundingBox(); near(bar.width,40); near(bar.height,4);
    const x=side==='left'?r.x+18:r.x+r.width-18,y=r.y+30;
    assert.equal(await notch.evaluate((e,[x,y])=>e.contains(document.elementFromPoint(x,y)),[x,y]),true);
    await p.touchscreen.tap(x,y); await settle();
   };
   await tap('left');const second=await top();
   // Content-fit native sheets may have short but distinct stops in landscape.
   // Still require measurable movement, then verify the exact stop and return below.
   assert.ok(Math.abs(second-first)>50,`${path}: snap positions ${first} and ${second}`);
   console.log('SNAPS',width,height,path,first,second);
   await tap('right');near(await top(),first);
   await notch.focus(); await notch.press('Enter');await settle(); near(await top(),second);
   await notch.press('Enter');await settle();near(await top(),first);
   const c=await ctx.newCDPSession(p);
   const swipe=async(x,y,dy,check)=>{
    await c.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x,y}]});
    for(let i=1;i<=10;i++)await c.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x,y:y+dy*i/10}]});
    await check();
    await c.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});await settle();
   };
   // Stay clear of native scroll while dragging, and avoid dismissing at the lowest stop.
   const compact=Math.max(first,second);
   for(const side of ['left','right']){
    if(Math.abs((await top())-compact)>3){await notch.press('Enter');await settle();}
    near(await top(),compact);
    const r=await handle.boundingBox(), x=side==='left'?r.x+18:r.x+r.width-18;
    await swipe(x,r.y+30,-50,async()=>assert.ok((await top())<compact-30,path+' '+side));
   }
   const body=sheet.locator('.ui-persistent-body, .group-content, .group-pane, .ui-dialog-body').filter({visible:true}).first();
   const r=await body.boundingBox(), y=r.y+Math.min(14,r.height/4), x=r.x+r.width/2;
   assert.equal(await p.evaluate(([x,y])=>!!document.elementFromPoint(x,y)?.closest('[data-drag-handle]'),[x,y]),false);
   // The content is at its top edge, so a pull down takes the sheet with it, less the few pixels it takes to
   // tell a pull from a tap. It's too short to close it: let go and it rests at a stop (on a
   // sideways phone the two stops are close enough for this to reach the lower one).
   const rest=await top();
   await swipe(x,y,35,async()=>{const moved=(await top())-rest;assert.ok(moved>-3&&moved<=36,path+': body pull moved the sheet '+moved);});
   const end=await top();assert.ok(Math.min(Math.abs(end-first),Math.abs(end-second))<3,`${path}: rests at ${end}, not at ${first} or ${second}`);
   console.log('PASS',width,height,path,'left/right tap and drag, Enter, short pull on the content rests at a stop');
   await ctx.close();
  }
 }
 // A phone uses the drawer; wider screens keep the panel inline.
 for(const [width,height,phone] of [[390,844,true],[850,1024,false],[1280,850,false]]){
  const p=await browser.newPage({...phone?devices['iPhone 13']:{},viewport:{width,height}});
  await p.goto(base+'/chemistry/atoms-bonding-lab/#shapes',{waitUntil:'domcontentloaded'});
  await p.locator('main.layout:not([hidden]) .stage').first().waitFor();
  const launcher=p.locator('.ui-persistent-launcher:visible');
  if(phone){
   await launcher.waitFor();await launcher.tap();
   await p.locator('.ui-persistent-panel .ui-grab:visible').waitFor();
  }else{
   assert.equal(await launcher.count(),0);
   assert.equal(await p.locator('.ui-persistent-panel .ui-grab:visible').count(),0);
  }
  console.log('PASS canonical',width,height,phone?'phone ignores old Classic preference':'inline');
  await p.close();
 }
}finally{await browser.close();}
