// WebGL-enabled phone rendering sweep. No physical Safari/device claim.
const { chromium, devices } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const fs = require('node:fs/promises');
const base = process.env.ARSENAL_URL || 'http://127.0.0.1:4323';
const output = process.env.RENDER_OUTPUT || '/tmp/arsenal-webgl-sweep';
const cases = [
 ['chemistry','d-block-colour-bench',['explore','predict','unknown','atlas']],
 ['chemistry','carbon-alchemy',['lab','synthesis','identify','codex']],
 ['chemistry','kinetics-lab',['collide','catalyst','measure','orders','cp','mech','equil','k','industry']],
 ['chemistry','atoms-bonding-lab',['shapes','orbitals','ie','lattices','imf','massspec']],
 ['chemistry','acid-base-lab',['strength','titration','burette','buffers','salts']],
 ['chemistry','energetics-lab',['calorimetry','hess','bonds','bornhaber','entropy']],
 ['physics','circuit-builder',['build','predict','iv','emf','capacitor']],
 ['physics','projectile-lab',['launch','predict','target']],
 ['physics','waves-lab',['wave','ripple','standing','light','grating','echo','photon']],
 ['physics','fields-lab',['electric','magnetic','lorentz','induction','gravity']],
 ['physics','particle-lab',['accel','detect','nucleus','table','reactions','matter']],
 ['physics','star-lab',['life','hr','binary','distance','fate']],
 ['maths','mechanics-lab',['inclined','pulleys','moments','collisions','com','circle','elastic']],
 ['maths','stats-lab',['dist','tests','corr','data','prob','clt']],
 ['maths','decision-lab',['sort','bins','trees','dijkstra','routes','cpa','lp']],
 ['maths','graph-lab',['2d','3d']]
];
(async()=>{
 await fs.mkdir(output,{recursive:true});
 const b=await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE,args:['--no-sandbox','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
 const requiredGL={
    'kinetics-lab':cases.find(c=>c[1]==='kinetics-lab')[2],
    'atoms-bonding-lab':['shapes','orbitals','lattices','imf','massspec'],
    'acid-base-lab':['strength','burette','buffers'],
    'energetics-lab':['calorimetry','bonds','bornhaber','entropy'],
    'waves-lab':cases.find(c=>c[1]==='waves-lab')[2],
    'fields-lab':['gravity'],'particle-lab':['accel','detect','nucleus','matter'],
    'star-lab':['life','binary'],'graph-lab':['3d']
 };
 const drewGL=state=>state.canv.some(c=>c.contexts.some(k=>k.type.startsWith('webgl')&&k.ok&&!k.lost&&k.draws>0));
 const records=[]; const sleep=ms=>new Promise(r=>setTimeout(r,ms));
 try {
  for (const [subject,tool,modes] of cases) {
   const p=await b.newPage({...devices['iPhone 13'],viewport:{width:390,height:844},deviceScaleFactor:1,reducedMotion:'reduce'});
   await p.addInitScript(()=>{
    localStorage.setItem('arsenal-layout','"next"');
    window.__render=[];
    const old=HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext=function(...a){
      const c=old.apply(this,a);
      if(!window.__render.some(x=>x.canvas===this&&x.type===a[0]))window.__render.push({canvas:this,ctx:c,type:a[0],draws:0});
      return c;
    };
    for(const klass of [window.WebGLRenderingContext,window.WebGL2RenderingContext,window.CanvasRenderingContext2D]){
      if(!klass)continue;
      const methods=klass===window.CanvasRenderingContext2D?['fillRect','stroke','fill','drawImage']:['drawArrays','drawElements','drawArraysInstanced','drawElementsInstanced'];
      for(const key of methods){
       const orig=klass.prototype[key];if(typeof orig!=='function')continue;
       klass.prototype[key]=function(...a){const rec=window.__render.find(r=>r.ctx===this);if(rec)rec.draws++;return orig.apply(this,a)};
      }
    }
   });
   let errors=[];
   p.on('pageerror',e=>errors.push(String(e)));
   p.on('console',m=>{if(m.type()==='error'&&!/^Failed to load resource/.test(m.text()))errors.push(m.text().slice(0,300))});
   for(let i=0;i<modes.length;i++){
    const mode=modes[i]; errors=[];
    try{
     const start=Date.now();
     if(i===0)await p.goto(`${base}/${subject}/${tool}/#${mode}`,{waitUntil:'domcontentloaded',timeout:25000});
     else await p.evaluate(m=>{location.hash=m},mode);
     await p.locator('header.top h1').waitFor({timeout:15000});
     // Wait for visible content and, where present, the lazy scene to actually draw.
     let state;
     for(let n=0;n<18;n++){
      state=await p.evaluate(()=>{
       const visible=n=>{const r=n.getBoundingClientRect();return r.width>1&&r.height>1&&!n.closest('[hidden]')};
       const canv=[...document.querySelectorAll('canvas')].filter(visible);
       return {route:location.hash,header:document.querySelector('header.top h1')?.textContent,mode:document.querySelector('.app-mode-pill')?.textContent?.trim(),overflow:document.documentElement.scrollWidth>innerWidth+2,
         stage:[...document.querySelectorAll('main:not([hidden])>.stage,.panel.stage')].find(visible)?.getBoundingClientRect().toJSON(),
         canv:canv.map(c=>({w:c.width,h:c.height,r:c.getBoundingClientRect().toJSON(),contexts:window.__render.filter(x=>x.canvas===c).map(x=>({type:x.type,ok:!!x.ctx,lost:x.ctx?.isContextLost?.()??false,draws:x.draws}))})),
         nogl:[...document.querySelectorAll('.nogl')].filter(visible).map(n=>n.textContent),iframes:[...document.querySelectorAll('iframe')].filter(visible).length,
         ggb:document.querySelector('.gl-overlay')?.textContent?.trim().slice(0,120)};
      });
      if(n>=2 && (!(requiredGL[tool]||[]).includes(mode)||drewGL(state)) && !state.nogl.length && state.canv.every(c=>c.contexts.length===0||c.contexts.some(k=>k.ok&&k.draws>0&&!k.lost)))break;
      await sleep(250);
     }
     const issues=[];
     if((requiredGL[tool]||[]).includes(mode)&&!drewGL(state))issues.push('expected WebGL viewer did not draw');
     if(state.nogl.length)issues.push('WebGL fallback visible');
     if(state.overflow)issues.push('page overflow');
     for(const c of state.canv)if(c.contexts.some(k=>k.type.startsWith('webgl'))&&!c.contexts.some(k=>k.ok&&!k.lost&&k.draws>0))issues.push('canvas did not draw');
     if(errors.length)issues.push('errors: '+errors.slice(0,3).join(' | '));
     const rec={tool,modeId:mode,ms:Date.now()-start,issues,...state};records.push(rec);
     await p.screenshot({path:`${output}/${tool}-${mode}.png`,scale:'css',timeout:12000}).catch(e=>issues.push('screenshot: '+String(e)));
     console.log(issues.length?'REVIEW':'PASS',tool,mode,'canvas',state.canv.length,'draws',state.canv.flatMap(c=>c.contexts).map(k=>k.draws).join(','),issues.join('; '));
    }catch(e){console.log('FAIL',tool,mode,String(e));records.push({tool,mode,issues:[String(e)]})}
   }
   await p.close();
  }
 }finally{await b.close();await fs.writeFile(output+'/report.json',JSON.stringify(records,null,2))}
 const review=records.filter(r=>r.issues.length).length; console.log('TOTAL',records.length,'review',review); if(review)process.exitCode=1;
})().catch(e=>{console.error(e);process.exit(1)});
