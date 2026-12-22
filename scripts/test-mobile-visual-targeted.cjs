const {chromium,devices}=require(process.env.PLAYWRIGHT_MODULE||'playwright'),assert=require('node:assert/strict'),fs=require('node:fs/promises');
const base=process.env.ARSENAL_URL||'http://127.0.0.1:4322',out=process.env.RENDER_OUTPUT||'/tmp/arsenal-visual-targeted';
const cases=[
 ['chemistry/kinetics-lab/#k','Constant',false],['chemistry/acid-base-lab/#burette','Indicator',false],['chemistry/acid-base-lab/#buffers',null,false],
 ['chemistry/energetics-lab/#hess','Route highlight',false],['chemistry/energetics-lab/#entropy','Phase',false],
 ['physics/circuit-builder/#build','Current arrows',false],['physics/circuit-builder/#capacitor','Resistor',false],['physics/projectile-lab/#target','You choose',false],
 ['physics/star-lab/#binary','Speed',false],['physics/waves-lab/#ripple','Pulses',false],
 ['maths/stats-lab/#tests','Tail',true],['maths/mechanics-lab/#inclined','Force direction',true],['maths/decision-lab/#dijkstra','Network',true]
];
(async()=>{await fs.mkdir(out,{recursive:true});const b=await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE,args:['--no-sandbox','--disable-webgl']});try{
for(const [w,h] of [[320,680],[390,844],[667,375]]){
 const p=await b.newPage({...devices['iPhone 13'],viewport:{width:w,height:h},deviceScaleFactor:1,reducedMotion:'reduce'});await p.addInitScript(()=>localStorage.setItem('arsenal-layout','"next"'));p.setDefaultTimeout(10000);
 for(const [path,label,drawer] of cases){
  await p.goto(base+'/'+path,{waitUntil:'domcontentloaded'});await p.locator('header.top h1').waitFor();await p.waitForTimeout(500);
  if(drawer){await p.locator('.drawer-persistent-dock:visible button').first().tap();await p.locator('.drawer-persistent-sheet.open').waitFor()}
  if(label){const seg=p.getByRole('group',{name:label,exact:true}).filter({visible:true}).first();await seg.waitFor();const info=await seg.evaluate(n=>{const sel=n.querySelector('button[aria-pressed="true"]'),ind=n.querySelector('.ind'),a=document.createElement('span');a.style.color='var(--ink)';n.append(a);const ink=getComputedStyle(a).color;a.remove();return{fill:getComputedStyle(ind||sel).backgroundColor,ink,w:n.getBoundingClientRect().width,h:n.getBoundingClientRect().height,scrollWidth:n.scrollWidth,client:n.clientWidth}});
  assert.equal(info.fill,info.ink,path+' '+label);assert.ok(info.scrollWidth<=info.client+2,path+' '+label+' overflow '+JSON.stringify(info));}
  const overflow=await p.evaluate(()=>document.documentElement.scrollWidth>innerWidth+2);assert.equal(overflow,false,path);
  if(w===320){if(label&&!drawer)await p.getByRole('group',{name:label,exact:true}).filter({visible:true}).first().scrollIntoViewIfNeeded();await p.screenshot({path:out+'/'+path.replaceAll('/','-').replace('#','')+'.png',scale:'css'});}
  console.log('PASS',w,h,path,label||'controls')
 }
 await p.close();
}
}finally{await b.close()}})().catch(e=>{console.error(e);process.exit(1)});
