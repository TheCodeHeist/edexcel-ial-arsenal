// Verify cold-load overlay colors and shared row sizing in the review preview.
const assert=require('node:assert/strict');
const {chromium,devices}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const base=process.env.ARSENAL_URL||'http://127.0.0.1:4323';
const routes=['/chemistry/acid-base-lab/#strength','/physics/particle-lab/#accel','/chemistry/kinetics-lab/#k','/chemistry/energetics-lab/#calorimetry','/chemistry/atoms-bonding-lab/#orbitals'];
(async()=>{const b=await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE,args:['--no-sandbox','--disable-webgl']});
try{for(const route of routes){const p=await b.newPage({...devices['iPhone 13'],viewport:{width:390,height:844},deviceScaleFactor:1,reducedMotion:'reduce'});await p.addInitScript(()=>localStorage.setItem('arsenal-layout','"next"'));await p.goto(base+route,{waitUntil:'domcontentloaded'});
await p.locator('.option-strip .picker:visible').first().waitFor({timeout:15000});
const read=()=>p.evaluate(()=>{const n=[...document.querySelectorAll('.option-strip')].find(x=>x.getBoundingClientRect().width>0&&!x.closest('[hidden]')),q=n.querySelector('.picker'),e=n.querySelector('.edge-after'),c=q.querySelector('button');let el=q,bg='';while(el){let color=getComputedStyle(el).backgroundColor;if(color!=='transparent'&&color!=='rgba(0, 0, 0, 0)'){bg=color;break}el=el.parentElement}return{bg,edge:e?getComputedStyle(e,'::before').backgroundColor:null,height:q.getBoundingClientRect().height,chip:c?.getBoundingClientRect().height,modeTop:document.querySelector('header.top .app-mode-pill')?.getBoundingClientRect().top,pillBottom:document.querySelector('.drawer-persistent-dock')?.getBoundingClientRect().bottom,viewport:innerHeight}});
for(const theme of ['initial','dark','light']){if(theme!=='initial')await p.evaluate(t=>document.documentElement.dataset.mode=t,theme);await p.waitForTimeout(900);
const r=await read();assert.ok(r.height>=39.5,route+' '+JSON.stringify(r));if(r.edge)assert.equal(r.edge,r.bg,route+' '+theme);if(r.pillBottom!==undefined)assert.ok(Math.abs(r.viewport-r.pillBottom-8)<1.5);if(route.includes('acid-base'))assert.ok(r.modeTop<80);console.log('PASS',route,theme,r);}await p.close();}
}finally{await b.close()}})().catch(e=>{console.error(e);process.exit(1)});
