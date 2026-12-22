// Intent-aware report of visible controls in each route; geometry candidates need visual review.
const {chromium,devices}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const fs=require('node:fs/promises');
const base=process.env.ARSENAL_URL||'http://127.0.0.1:4322';
const cases=[
 ['chemistry','d-block-colour-bench',['explore','predict','unknown','atlas']],
 ['chemistry','carbon-alchemy',['lab','synthesis','identify','codex']],
 ['chemistry','kinetics-lab',['collide','catalyst','measure','orders','cp','mech','equil','k','industry','practice']],
 ['chemistry','atoms-bonding-lab',['shapes','orbitals','ie','lattices','imf','massspec','practice']],
 ['chemistry','acid-base-lab',['strength','titration','burette','buffers','salts','practice']],
 ['chemistry','energetics-lab',['calorimetry','hess','bonds','bornhaber','entropy','practice']],
 ['physics','circuit-builder',['build','predict','iv','emf','capacitor']],
 ['physics','projectile-lab',['launch','predict','target']],
 ['physics','waves-lab',['wave','ripple','standing','light','grating','echo','photon','practice']],
 ['physics','fields-lab',['electric','magnetic','lorentz','induction','gravity','practice']],
 ['physics','particle-lab',['accel','detect','nucleus','table','reactions','matter','practice']],
 ['physics','star-lab',['life','hr','binary','distance','fate','practice']],
 ['maths','mechanics-lab',['inclined','pulleys','moments','collisions','com','circle','elastic','practice']],
 ['maths','stats-lab',['dist','tests','corr','data','prob','clt','practice']],
 ['maths','decision-lab',['sort','bins','trees','dijkstra','routes','cpa','lp','practice']],
 ['maths','graph-lab',['2d','3d']]
];
(async()=>{const b=await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE,args:['--no-sandbox','--disable-webgl']});const records=[];
try{for(const [subject,tool,modes] of cases.filter(c=>!process.env.TOOL_FILTER||process.env.TOOL_FILTER===c[1])){const p=await b.newPage({...devices['iPhone 13'],viewport:{width:320,height:680},deviceScaleFactor:1,reducedMotion:'reduce'});await p.addInitScript(()=>localStorage.setItem('arsenal-layout','"next"'));p.setDefaultTimeout(7000);
for(let i=0;i<modes.length;i++){const mode=modes[i];const rec={tool,mode};try{
if(i===0)await p.goto(`${base}/${subject}/${tool}/#${mode}`,{waitUntil:'domcontentloaded',timeout:18000});
else await p.evaluate(m=>location.hash=m,mode);
await p.locator('header.top h1').waitFor();await p.waitForTimeout(600);
const inspect=()=>p.evaluate(()=>{
 const vis=n=>{const r=n.getBoundingClientRect(),cs=getComputedStyle(n);return r.width>0&&r.height>0&&cs.visibility!=='hidden'&&!n.closest('[hidden],[inert],.sheet:not(.open)')};
 const rect=n=>{const r=n.getBoundingClientRect();return{x:Math.round(r.x),y:Math.round(r.y),w:Math.round(r.width),h:Math.round(r.height),cx:Math.round(r.x+r.width/2)}};
 const color=v=>{const d=document.createElement('span');d.style.color=v;document.body.append(d);const c=getComputedStyle(d).color;d.remove();return c};
 const ink=color('var(--ink)'),accent=color('var(--accent)'),bg=color('var(--bg)'),accentInk=color('var(--accent-ink)');
 const segs=[...document.querySelectorAll('.layout:not(.practice) .seg,.sheet.open .seg')].filter(vis).map(n=>{
   const ind=n.querySelector(':scope > .ind'),sel=n.querySelector(':scope > button[aria-pressed="true"]'),pr=n.parentElement;
   const sr=rect(n),rr=rect(pr),pstyle=getComputedStyle(pr);
   const bs=[...n.querySelectorAll(':scope > button')].filter(vis).map(x=>({text:x.textContent.trim(),...rect(x)}));
   const fill=ind&&getComputedStyle(ind).opacity!=='0'?getComputedStyle(ind).backgroundColor:sel?getComputedStyle(sel).backgroundColor:null;
   return{label:n.getAttribute('aria-label'),container:pr.className,rect:sr,parent:rr,centerOffset:sr.cx-rr.cx,groupChildren:[...pr.children].filter(vis).length,parentDisplay:pstyle.display,justify:pstyle.justifyContent,fill,selectedText:sel?getComputedStyle(sel).color:null,neutral:fill===ink,ink,bg,accent,accentInk,buttons:bs,overflow:n.scrollWidth>n.clientWidth+2};
 });
 const toggles=[...document.querySelectorAll('.layout:not(.practice) button.btn[aria-pressed],.sheet.open button.btn[aria-pressed]')].filter(vis).map(n=>({label:n.textContent.trim(),on:n.getAttribute('aria-pressed')==='true',background:getComputedStyle(n).backgroundColor,accent}));
 const stageGroups=[...document.querySelectorAll('.layout:not(.practice)>.stage .playbar,.layout:not(.practice)>.stage .stage-tools,.layout:not(.practice)>.stage .btns')].filter(vis).map(n=>{
    const r=rect(n),children=[...n.children].filter(x=>vis(x)&&x.matches('button,.seg,.chiprow,.stage-tools,.ctl,.scrub,span,.option-strip')).map(x=>({label:(x.getAttribute('aria-label')||x.textContent).trim().slice(0,70),type:x.className,...rect(x)}));const rows=[];
    for(const x of children){let row=rows.find(a=>Math.abs(a[0].y-x.y)<6);if(!row){row=[];rows.push(row)}row.push(x)}
    return{class:n.className,parent:n.parentElement.className,rect:r,justify:getComputedStyle(n).justifyContent,rows:rows.map(a=>({labels:a.map(x=>x.label),offset:Math.round((Math.min(...a.map(x=>x.x))+Math.max(...a.map(x=>x.x+x.w)))/2-r.cx),width:Math.max(...a.map(x=>x.x+x.w))-Math.min(...a.map(x=>x.x))})),children};
 });
 return {route:location.hash,mode:document.querySelector('.app-mode-pill')?.textContent.trim(),overflow:document.documentElement.scrollWidth>innerWidth+2,segs,toggles,stageGroups};
});
rec.base=await inspect();
const dock=p.locator('.drawer-persistent-dock:visible button,.sim-workspace-layer .dock:visible button').first();
if(await dock.isVisible()){try{await dock.tap({timeout:2500});await p.locator('.sheet.open:visible').first().waitFor({timeout:3000});await p.waitForTimeout(350);rec.open=await inspect();const done=p.locator('.sheet.open:visible').getByRole('button',{name:'Done',exact:true}).first();if(await done.isVisible())await done.tap({timeout:2500});else await dock.tap({timeout:2500});await p.locator('.sheet.open:visible').first().waitFor({state:'hidden',timeout:3000});await p.waitForTimeout(150)}catch(e){rec.drawerError=String(e).slice(0,300)}}
records.push(rec);console.log('MODE',tool,mode,'actual',rec.base.route,'segments',rec.base.segs.length,rec.open?.segs.length??0,'toggle',rec.base.toggles.length,rec.open?.toggles.length??0,'overflow',rec.base.overflow,rec.drawerError||'');
}catch(e){rec.error=String(e);records.push(rec);console.log('ERROR',tool,mode,rec.error)}}
await p.close()}}
finally{await b.close();await fs.writeFile(process.env.AUDIT_REPORT||'/tmp/arsenal-visual-consistency.json',JSON.stringify(records,null,2))}
})().catch(e=>{console.error(e);process.exit(1)});
