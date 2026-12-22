// With the local Astro dev server running: node scripts/test-mobile-stats-mechanics.cjs
// Optional: ARSENAL_BASE_URL, PLAYWRIGHT_MODULE, CHROMIUM_PATH, and CDP_PORT.
// Needs Playwright with its Chromium binary (or CHROMIUM_PATH); only exercises UI via the selected URL.
const assert=require('node:assert/strict');
const {chromium,devices}=require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const base=new URL('/maths/',process.env.ARSENAL_BASE_URL || 'http://127.0.0.1:4321').href;
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const boxes=awaitable=>awaitable.evaluate(e=>{const r=e.getBoundingClientRect();return [r.x,r.y,r.width,r.height];});
const equalBox=(a,b,m)=>assert.ok(a.every((x,i)=>Math.abs(x-b[i])<1),m+': '+a+' vs '+b);
const tap=(l)=>l.tap({timeout:5500});
const tests={
 stats:['dist','tests','corr','data','prob','clt','practice'],
 mechanics:['inclined','pulleys','moments','collisions','com','circle','elastic','practice']
};
async function tab(page,name){
 await tap(page.locator('header.top .app-mode-pill'));
 const picker=page.locator('.beta-mode-sheet:not(.mode-leaving)');
 await picker.waitFor();await sleep(410);
 await tap(picker.getByRole('button',{name,exact:true}));
 await picker.waitFor({state:'hidden'});await sleep(410);
}
(async()=>{
 const b=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:['--no-sandbox',...(process.env.CDP_PORT?["--remote-debugging-port="+process.env.CDP_PORT]:[]),'--disable-webgl']});
 try {
 const errs=[];
 for(const [lab, modes] of Object.entries(tests)){
  const p=await b.newPage({...devices['iPhone 13'],viewport:{width:390,height:844},reducedMotion:'reduce'});
  p.on('pageerror',e=>errs.push(String(e)));
  await p.addInitScript(()=>{localStorage.setItem('arsenal-layout','"next"');});
  let first=true;
  for(const hash of modes){
   await p.goto(base+lab+'-lab/?tab='+hash+'#'+hash,{waitUntil:'domcontentloaded'});
   await p.locator('header.top h1').waitFor({timeout:20000});
   const d=p.locator('.sim-standard-drawer');
   if(hash==='practice'){
    await p.locator('main:is(.st-practice,.mc-practice):visible').waitFor();
    assert.equal(await d.count(),0);console.log('PASS original Practice',lab);continue;
   }
   const main=p.locator(`main.${lab==='stats'?'st':'mc'}-mobile-beta:visible`);
   await main.waitFor();
   assert.equal(await d.count(),1);
   assert.equal(await main.locator(':scope > .side').count(),0);
   const stage=main.locator(':scope > .stage');
   const svg=stage.locator('svg.st-svg,svg.mc-svg').first(), node=await svg.elementHandle(), original=await boxes(svg);
   assert.ok(original[2]>250,'visible stage '+hash);
   const center=await stage.locator('.stage-tools').evaluate(e=>[e.getBoundingClientRect().x+e.offsetWidth/2,e.parentElement.getBoundingClientRect().x+e.parentElement.offsetWidth/2,getComputedStyle(e).justifyContent]);
   assert.ok(Math.abs(center[0]-center[1])<2 && center[2]==='center','centered controls '+hash+': '+center);
   const launch=d.getByRole('button',{name:'Controls',exact:true});
   assert.ok(Math.abs((await boxes(launch))[0]+(await boxes(launch))[2]/2-195)<1,'centered launcher');
   await tap(launch);
   const sheet=d.locator('section.sheet.open');
   await sheet.waitFor();
   assert.equal(await sheet.locator('aside.side').count(),1);
   assert.ok(await node.evaluate(e=>e.isConnected));
   equalBox(original,await boxes(svg),'stage stayed still on open '+hash);
   const grip=sheet.getByRole('button',{name:'Expand drawer'});
   if(first){
    const client=await p.context().newCDPSession(p);
    const [bx,by,w,h]=await boxes(grip),x=Math.round(bx+w/2),y=Math.round(by+h/2);
    await client.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x,y}]});
    for(let i=1;i<=8;i++){await client.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x,y:Math.round(y-i*(y-18)/8)}]});await sleep(14);}
    await client.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
    assert.equal(await sheet.getAttribute('data-snap'),'expanded','native handle swipe');
    const input=sheet.locator('input[type=range],input[type=number]').first();
    const before=await input.inputValue();
    if(lab==='stats'){
     assert.equal(await input.getAttribute('type'),'number');
     const edited=before==='58'?'57':'58'; await input.fill(edited); await input.press('Tab'); assert.equal(await input.inputValue(),edited);
    } else {
     const [x,y,w,h]=await boxes(input);await p.touchscreen.tap(x+w*.67,y+h/2);
     assert.notEqual(await input.inputValue(),before,'native angle slider changes');
    }
    const val=await input.inputValue();
    await tap(d.getByRole('button',{name:'Controls',exact:true}));await sheet.waitFor({state:'hidden'});
    await tap(launch);await sheet.waitFor();
    assert.equal(await sheet.getAttribute('data-snap'),'expanded');
    assert.equal(await input.inputValue(),val,'input retained across re-open');
    equalBox(original,await boxes(svg),'stage stayed still after drag/reopen '+hash);
    const target=lab==='stats'?'Correlation':'Pulleys';
    await tab(p,target);
    assert.equal(await sheet.count(),0,'mode picker dismissed preceding drawer');
    await p.waitForURL(lab==='stats'?/\#corr$/:/\#pulleys$/);
    assert.equal(await d.count(),1);
    assert.deepEqual(errs,[]);
    console.log('PASS trusted swipe, input, snap and top picker handoff',lab);
    first=false;
   } else {
    await tap(d.getByRole('button',{name:'Controls',exact:true}));
    await sheet.waitFor({state:'hidden'});
   }
   console.log('PASS native launcher/controls and unchanged stage',lab,hash);
  }
  await p.close();
 }
 for(const [layout,surface,viewport,touch] of [['next','phone',{width:667,height:375},true],['classic','phone',{width:390,height:844},true],['next','tablet',{width:834,height:1194},true],['next','desktop',{width:1280,height:900},false]]){
   const p=await b.newPage({...touch?devices['iPhone 13']:{},viewport,screen:viewport,reducedMotion:'reduce'});
   await p.addInitScript(v=>localStorage.setItem('arsenal-layout',JSON.stringify(v)),layout);
   for(const lab of Object.keys(tests)){
    await p.goto(base+lab+'-lab/?scope='+layout+surface,{waitUntil:'domcontentloaded'});
    await p.locator('header.top h1').waitFor({timeout:20000});
    assert.equal(await p.locator('html').getAttribute('data-surface'),surface);
    const phone=layout==='next'&&surface==='phone';
    if(phone) {
     const d=p.locator('.sim-standard-drawer');await tap(d.getByRole('button',{name:'Controls',exact:true}));
     const sheet=d.locator('section.sheet.open');await sheet.waitFor();const r=await boxes(sheet);
     assert.ok(r[0]>=0&&r[0]+r[2]<=667&&r[1]>=0&&r[1]<220,'short landscape drawer fits: '+r);
     await tap(d.getByRole('button',{name:'Controls',exact:true}));
    } else {
     assert.equal(await p.locator('.sim-standard-drawer').count(),0);
     assert.equal(await p.locator('main:visible > aside.side').count(),1);
    }
    console.log('PASS scope',lab,layout,surface,viewport.width);
   }
   await p.close();
 }
 assert.deepEqual(errs,[]);
 }finally{await b.close();}
})().catch(e=>{console.error(e);process.exit(1);});
