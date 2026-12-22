// GeoGebra must actually occupy the visible stage, not merely create a WebGL canvas.
const assert=require('node:assert/strict');
const {chromium,devices}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const base=process.env.ARSENAL_URL||'http://127.0.0.1:4323';
(async()=>{const b=await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE,args:['--no-sandbox','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
try{for(const [w,h,mode] of [[320,680,'3d'],[390,844,'3d'],[667,375,'3d'],[320,680,'2d']]){
 const p=await b.newPage({...devices['iPhone 13'],viewport:{width:w,height:h},deviceScaleFactor:1,reducedMotion:'reduce'});p.setDefaultTimeout(22000);await p.addInitScript(()=>localStorage.setItem('arsenal-layout','"next"'));
 await p.goto(base+'/maths/graph-lab/#'+mode,{waitUntil:'domcontentloaded'});
 await p.locator('.gl-ggb .EuclidianPanel canvas').first().waitFor();
 await p.locator('.gl-overlay[role=status]').waitFor({state:'hidden'});
 await p.waitForFunction(()=>{const host=document.querySelector('.gl-ggb');return host&&[...host.querySelectorAll('.EuclidianPanel canvas')].some(c=>c.getBoundingClientRect().height>=host.getBoundingClientRect().height*.75)},null,{timeout:15000});
 const sizes=await p.evaluate(()=>{const host=document.querySelector('.gl-ggb');const height=host.getBoundingClientRect().height;return{height,canvases:[...host.querySelectorAll('.EuclidianPanel canvas')].map(c=>c.getBoundingClientRect().height)}});
 const dock=p.locator('.sim-workspace-layer .dock button').first();await dock.tap();const sheet=p.locator('#sim-workspace-sheet');await sheet.waitFor();const input=sheet.getByRole('textbox',{name:'New equation or GeoGebra command'});await input.fill(mode==='3d'?'A=(1,2,3)':'f(x)=x²+3');await input.press('Enter');
 await p.waitForFunction(m=>[...document.querySelectorAll('.gl-expr')].some(x=>x.textContent.includes(m==='3d'?'A':'f(x)')&&!x.classList.contains('has-err')),mode,{timeout:10000});
 assert.equal(await p.locator('.gl-expr.has-err').count(),0);
 await sheet.getByRole('button',{name:'Done',exact:true}).tap();await sheet.waitFor({state:'hidden'});
 assert.ok(Math.max(...sizes.canvases)<=sizes.height+2,'plot must not be clipped by its host');
 if(w===667&&mode==='3d'){
   const readModel=()=>p.evaluate(()=>{
     const key=Object.keys(window).filter(k=>/^ggbApp_\d+$/.test(k)&&typeof window[k]?.getAllObjectNames==='function').sort((a,b)=>Number(a.split('_')[1])-Number(b.split('_')[1])).at(-1);
     return {names:key?window[key].getAllObjectNames():[],items:JSON.stringify(JSON.parse(localStorage.getItem('arsenal-graph-exprs-3d')||'{}').items||[])};
   });
   const before=await readModel();
   assert.ok(before.names.includes('A'),'inserted point must exist in real engine');
   for(const [rw,rh] of [[320,680],[667,375]]){
     await p.setViewportSize({width:rw,height:rh});
     await p.waitForFunction(()=>{const host=document.querySelector('.gl-ggb'),h=host?.getBoundingClientRect().height||0;
        return h>=300&&[...host.querySelectorAll('.EuclidianPanel canvas')].some(c=>{const x=c.getBoundingClientRect().height;return x>=h*.95&&x<=h+2})},null,{timeout:15000});
     await p.waitForFunction(()=>{const keys=Object.keys(window).filter(k=>/^ggbApp_\d+$/.test(k)&&typeof window[k]?.getAllObjectNames==='function').sort((a,b)=>Number(a.split('_')[1])-Number(b.split('_')[1]));return keys.length&&window[keys.at(-1)].getAllObjectNames().includes('A')},null,{timeout:15000});
     const after=await readModel();assert.deepEqual(after.names.slice().sort(),before.names.slice().sort(),'live GeoGebra objects must survive rotation');assert.equal(after.items,before.items,'saved expressions must survive rotation');
     console.log('PASS rotation',rw,rh,'preserved live objects and saved items');
   }
 }
 console.log('PASS',w,h,mode,sizes,'equation accepted');
 await p.close();
}}finally{await b.close()}})().catch(e=>{console.error(e);process.exit(1)});
