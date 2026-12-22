const assert=require('node:assert/strict'),{chromium,devices}=require(process.env.PLAYWRIGHT_MODULE || 'playwright');
(async()=>{const b=await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE,args:['--no-sandbox','--remote-debugging-port=9332','--disable-webgl']});try{
for(const [route,modes] of [['projectile-lab',['launch','predict','target']],['waves-lab',['wave','ripple','standing','light','grating','echo','photon','practice']]]){
const p=await b.newPage({...devices['iPhone 13'],viewport:{width:390,height:844},reducedMotion:'reduce'});
p.on('pageerror',e=>console.warn(String(e)));await p.addInitScript(()=>localStorage.setItem('arsenal-layout','"next"'));
for(const hash of modes){
 await p.goto((process.env.ARSENAL_URL || 'http://localhost:4321')+'/physics/'+route+'/?smoke='+hash+'#'+hash,{waitUntil:'domcontentloaded'});
 await p.locator('header.top h1').waitFor();
 if(['predict','target','practice'].includes(hash)){assert.equal(await p.locator('.sim-standard-drawer').count(),0);console.log('PASS inline',hash);continue;}
 const main=p.locator('main[data-inline-sim-drawer]');
 await main.waitFor();const results=main.locator(':scope > .panel:not(.stage)').first();assert.ok(await results.isVisible(),hash+' results');
 const d=p.locator('.sim-standard-drawer');const controls=d.getByRole('button',{name:'Controls',exact:true}).first();await controls.tap();
 const sheet=d.locator('section.sheet.open');await sheet.waitFor();assert.equal(await d.locator('.side').count(),1);assert.ok(await results.isVisible());
 await controls.tap(); await sheet.waitFor({state:'hidden'});console.log('PASS drawer and inline results',hash);
 if(hash==='launch'){
   await controls.tap();
   await sheet.waitFor();
   const strip=sheet.locator('.option-strip').filter({has:p.getByRole('group',{name:'Launch examples'})});
   const group=strip.getByRole('group',{name:'Launch examples'});
   const left=strip.getByRole('button',{name:'Scroll left: Launch examples'}), right=strip.getByRole('button',{name:'Scroll right: Launch examples'});
   await right.waitFor();
   assert.equal(await left.isVisible(),false);
   assert.equal(await group.evaluate(el=>el.scrollLeft),0);
   await right.tap(); await left.waitFor(); assert.ok(await right.isVisible());
   await group.evaluate(el=>el.scrollLeft=el.scrollWidth);
   await right.waitFor({state:'hidden'}); assert.ok(await left.isVisible());
   await group.getByRole('button',{name:/Earth and Moon/}).tap();
   assert.equal(await main.locator('.shots .shot').count(),2);
   console.log('PASS Example strip arrows at start/middle/end and last preset applies');
   await p.getByRole('tab',{name:'Predict',exact:true}).tap();
   await p.waitForURL(/#predict$/);
   await d.waitFor({state:'detached'});
   console.log('PASS direct Projectile tab tap closes drawer and switches mode');
 }
}
await p.close();}
}finally{await b.close();}})().catch(e=>{console.error(e);process.exit(1);});
