// Run against a served local/preview build, with Playwright installed separately:
// ARSENAL_URL=http://127.0.0.1:4321 PLAYWRIGHT_MODULE=/path/to/node_modules/playwright \
//   node scripts/test-phone-carousel-inventory.mjs [390 320 667]
// Optional: CHROMIUM_EXECUTABLE; ARSENAL_EVIDENCE_DIR for screenshots/JSON.
import fs from 'node:fs';
import os from 'node:os';
import { join } from 'node:path';
import { createRequire } from 'node:module';

const { chromium, devices } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE || 'playwright');
const origin = new URL(process.env.ARSENAL_URL || 'http://127.0.0.1:4321').origin;
const evidence = process.env.ARSENAL_EVIDENCE_DIR || fs.mkdtempSync(join(os.tmpdir(), 'arsenal-carousel-inventory-'));
const map = JSON.parse(fs.readFileSync(new URL('./fixtures/phone-carousel-routes.json', import.meta.url), 'utf8'));
const requestedWidths = process.argv.slice(2).map(Number);
const widths = requestedWidths.length ? requestedWidths : [390, 320, 667];
if (widths.some(w => ![390, 320, 667].includes(w))) throw new Error('Phone widths supported by the fixture: 390, 320, 667.');
const rows=(p,label)=>p.locator(label.startsWith('~')?`[data-carousel-lab]>.car-list[aria-label^=${JSON.stringify(label.slice(1))}]:visible`:`[data-carousel-lab]>.car-list[aria-label=${JSON.stringify(label)}]:visible,.picker[aria-label=${JSON.stringify(label)}]:visible`);
const rtrip=async(l,ratio)=>l.evaluate((e,v)=>{e.style.scrollSnapType=v===.5?'none':'';e.scrollLeft=v*(e.scrollWidth-e.clientWidth);},ratio);
const frames=p=>p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
const flags=(l)=>l.evaluate(e=>[e.parentElement.hasAttribute('data-prev'),e.parentElement.hasAttribute('data-next')]);
const probe=async(l)=>l.evaluate(e=>{
  const p=e.parentElement,r=e.getBoundingClientRect();
  const rect=a=>{const {x,y,width,height,right,bottom}=a.getBoundingClientRect();return {x,y,w:width,h:height,right,bottom};};
  const cs=getComputedStyle(e), rgba=s=>{const can=document.createElement('canvas');can.width=can.height=1;const ctx=can.getContext('2d');ctx.fillStyle=s;ctx.fillRect(0,0,1,1);return [...ctx.getImageData(0,0,1,1).data];};
  const blend=node=>{
   const can=document.createElement('canvas');can.width=can.height=1;const c=can.getContext('2d');
   c.globalCompositeOperation='destination-over';
   for(let n=node;n;n=n.parentElement){
    c.fillStyle=getComputedStyle(n).backgroundColor;c.fillRect(0,0,1,1);
    if(c.getImageData(0,0,1,1).data[3]===255)break;
   }
   return [...c.getImageData(0,0,1,1).data];
  };
  const hit=(target,x,y)=>target?.contains(document.elementFromPoint(x,y))||false;
  const physical=target=>{if(!target)return null;const b=rect(target);return {text:target.textContent.trim(),rect:b,hit:hit(target,b.x+b.w/2,b.y+b.h/2)};};
  const order=[...e.children].filter(x=>x instanceof HTMLElement&&x.getBoundingClientRect().width>0);
  const first=order[0],last=order.at(-1),controls=order.filter(x=>x.tagName==='BUTTON');
  const choices=controls.filter(x=>x.matches(':is(.chip,.fchip)[aria-pressed]:not(.right,.wrong,.tone,.outline,.t-redox,.t-ligand,.t-acidbase,.t-amph,.t-cond,[data-sim-toggle])'));
  const choiceCss=x=>{const c=getComputedStyle(x);return {pressed:x.getAttribute('aria-pressed'),text:x.textContent.trim(),classes:x.className,bg:rgba(c.backgroundColor),fg:rgba(c.color),accent:rgba(c.getPropertyValue('--accent').trim()),accentInk:rgba(c.getPropertyValue('--accent-ink').trim()),shape:c.getPropertyValue('corner-shape'),rad:c.borderRadius,height:x.getBoundingClientRect().height,padding:c.padding,font:c.fontFamily};};
  const arrows=[...p.querySelectorAll(':scope>.car-arrow')].map(a=>{
   const b=rect(a),s=getComputedStyle(a),g=getComputedStyle(a,'::before');
   return {rect:b,visible:s.display!=='none'&&s.visibility==='visible'&&s.pointerEvents!=='none',name:a.getAttribute('aria-label'),hit:hit(a,b.x+b.w/2,b.y+b.h/2),paint:rgba(g.backgroundColor),width:parseFloat(g.width)+(g.boxSizing==='border-box'?0:parseFloat(g.borderLeftWidth)+parseFloat(g.borderRightWidth)),height:parseFloat(g.height)+(g.boxSizing==='border-box'?0:parseFloat(g.borderTopWidth)+parseFloat(g.borderBottomWidth)),foreground:rgba(s.color),radius:g.borderRadius,shadow:s.boxShadow,border:s.borderWidth,gradient:g.backgroundImage,left:g.left,right:g.right,top:g.top,bottom:g.bottom};
  });
  const state=document.documentElement.dataset;
  return {label:e.getAttribute('aria-label'),class:e.className,stage:e.closest('.stage')?.getAttribute('aria-label')??null,area:e.closest('[role=dialog],dialog,.drawer-panel,.sheet')?.getAttribute('aria-label')??null,marked:p.hasAttribute('data-carousel-lab'),strip:p.hasAttribute('data-option-strip'),r:rect(e),parent:rect(p),surface:state.surface,layout:state.ui,max:e.scrollWidth-e.clientWidth,sl:e.scrollLeft,padding:cs.padding,inlinePad:parseFloat(cs.paddingInlineStart)||0,wrap:cs.flexWrap,mask:cs.maskImage,arrows,first:physical(first),last:physical(last),choices:choices.map(choiceCss),listbg:rgba(cs.backgroundColor),frame:rgba(cs.getPropertyValue('--frame').trim()),surfacePaint:blend(e),parentPaint:blend(p),controls:controls.length,childCount:order.length};
});
const flagsExpected=async(p,l,want)=>{
 const end=Date.now()+1000;
 do{const a=await flags(l);if(a.every((x,i)=>x===want[i]))return true;await frames(p);}while(Date.now()<end);
 return false;
};
const near=(a,b)=>Math.abs(a-b)<.2, eq=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
function contrast(a,b){const lum=a=>a.slice(0,3).map(x=>x/255).map(x=>x<=.04045?x/12.92:((x+.055)/1.055)**2.4).reduce((n,x,i)=>n+x*[.2126,.7152,.0722][i],0);return (Math.max(lum(a),lum(b))+.05)/(Math.min(lum(a),lum(b))+.05);}
async function audit(p,l,id,out){
 const issues=[], warnings=[];
 await l.evaluate(e=>e.scrollIntoView({block:'center',inline:'nearest'}));await frames(p);await rtrip(l,0);await frames(p);
 const s=await probe(l);
 s.issues=issues;s.warnings=warnings;
 s.tint=s.listbg[3]===255&&eq(s.listbg,s.frame)&&!eq(s.listbg,s.parentPaint);
 if(s.tint)issues.push('accidental shell-frame tint');
 if(!s.marked){
  if(s.tint)issues.push('unmarked fit or wrapped picker still paints frame');
  s.kind=s.max>2?'UNMARKED_OVERFLOW':'UNMARKED_FIT_OR_WRAP';
  await l.screenshot({path:`${out}/${id}-start.png`,scale:'css',timeout:5000}).catch(()=>null);
  return s;
 }
 if(s.surface!=='phone'||s.layout!=='flat'){issues.push('phone/layout gate inactive');return s;}
 const overflow=s.max>2;
 s.kind=s.choices.length?'OPTIONS':s.label.startsWith('Stages for')?'SEQUENCE':'ACTION';
 s.tint=s.listbg[3]===255&&eq(s.listbg,s.frame)&&!eq(s.listbg,s.parentPaint);
 if(s.tint)issues.push('accidental shell-frame tint');
 if(s.r.x<-.3||s.r.right>(p.viewportSize()?.width??390)+.3)issues.push('scrollport exceeds viewport');
 if(s.mask!=='none')issues.push('unexpected edge mask');
 if(s.first){const offset=s.first.rect.x-s.r.x-s.inlinePad;if(Math.abs(offset)>2)issues.push('initial first gap/dropped start '+offset.toFixed(2));}
 if(!await flagsExpected(p,l,[false,overflow]))issues.push('incorrect start flags');
 const paintCheck=x=>{
  for(const [i,a] of x.arrows.entries())if(a.visible){
   if(!(near(a.rect.x+(i===0?0:a.rect.w),i===0?x.r.x:x.r.right)&&near(a.rect.y+a.rect.h/2,x.r.y+x.r.h/2)&&near(a.rect.w,44)&&near(a.rect.h,x.strip?Math.max(44,x.r.h):44)))issues.push('arrow not aligned to actual scrollport');
   // A row of choices has the flat 24px edge, as tall as the row; a row of tools has the 32px circle.
   const [w,h,radius]=x.strip?[24,x.r.h,'0px']:[32,32,'50%'];
   if(!near(a.width,w)||!near(a.height,h)||a.radius!==radius||a.gradient!=='none'||a.paint[3]!==255)issues.push(`not an opaque ${x.strip?'option strip edge':'32px circle'}: ${a.width}x${a.height} ${a.radius} ${a.paint}`);
   if(contrast(a.foreground,a.paint)<3)issues.push('edge contrast <3:1');
   if(!a.hit)warnings.push('center arrow not directly hit');
  }
 };
 paintCheck(s);
 if(s.choices.some(c=>c.pressed==='true'&&(!eq(c.bg,c.accent)||!eq(c.fg,c.accentInk))))issues.push('selected option is not theme accent/ink');
 if(s.choices.some(c=>!c.font.includes('JetBrains Mono')||c.height<37.9||c.rad==='999px'))issues.push('plain option chip treatment drift');
 await l.screenshot({path:`${out}/${id}-start.png`,scale:'css',timeout:5000}).catch(()=>null);
 if(overflow){
  const b= (await probe(l)).arrows[1];
  if(b.hit){
   await p.touchscreen.tap(b.rect.x+b.rect.w/2,b.rect.y+b.rect.h/2);
   await frames(p);s.laterTapped=(await probe(l)).sl>2;
   if(!s.laterTapped)issues.push('trusted Later tap did not scroll');
  }
  await rtrip(l,.5);await frames(p);
  const m=await probe(l);
  // The shared controller ignores each edge’s 2px rounding tolerance.
  if(!await flagsExpected(p,l,[m.sl>2,m.sl<m.max-2]))issues.push('incorrect measured middle flags');
  paintCheck(m);
  await rtrip(l,1);await frames(p);
  if(!await flagsExpected(p,l,[true,false]))issues.push('incorrect end flags');
  const e=await probe(l);paintCheck(e);
  if(e.last&&!e.last.hit)warnings.push('final option center not directly hit');
  await l.screenshot({path:`${out}/${id}-end.png`,scale:'css',timeout:5000}).catch(()=>null);
  const a=(await probe(l)).arrows[0];
  if(a.hit){
   await p.touchscreen.tap(a.rect.x+a.rect.w/2,a.rect.y+a.rect.h/2);
   await frames(p);s.earlierTapped=(await probe(l)).sl<e.sl-2;
   if(!s.earlierTapped)issues.push('trusted Earlier tap did not scroll');
  }
  await rtrip(l,0);await frames(p);
  const back=await probe(l);
  if(!await flagsExpected(p,l,[false,true])||Math.abs(back.sl)>2)issues.push('did not return flush to start');
 }
 s.issues=[...new Set(issues)];s.warnings=[...new Set(warnings)];
 return s;
}
const esc=(s)=>s.replace(/[.*+?^$${}()|[\]\\]/g,'\\$&');
async function click(p,raw){
 const s=raw.slice(1),a=p.getByRole('button',{name:new RegExp(`^${esc(s)}(?:$| )`,'i')}).or(p.getByRole('tab',{name:new RegExp(`^${esc(s)}(?:$| )`,'i')})).first();
 await a.tap({timeout:5000});
 await frames(p);
}

const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_EXECUTABLE, args: ['--disable-webgl'] });
let failures = 0;
try {
 for (const width of widths) {
  const height = width === 320 ? 568 : width === 667 ? 375 : 844;
  const configs = width === 390 ? map.all : map.narrow;
  const out = join(evidence, String(width));
  fs.mkdirSync(out, { recursive: true });
  const report = [];
  for (const theme of ['light','dark']) {
   const context = await browser.newContext({
    ...devices['iPhone 13'], viewport: { width, height }, screen: { width, height },
    colorScheme: theme, reducedMotion:'reduce', serviceWorkers:'block',
   });
   let safeArea = false;
   try {
    const p = await context.newPage();
    p.setDefaultTimeout(10000);
    if (width === 667) {
     const c = await context.newCDPSession(p);
     try {
      await c.send('Emulation.setSafeAreaInsetsOverride', { insets: { top:5,left:59,right:17,bottom:21 } });
      safeArea = true;
     } catch (e) {
      console.warn('Chromium safe-area override unavailable:', e.message);
     } finally { await c.detach(); }
    }
    await p.route('**/*', r => new URL(r.request().url()).origin === origin ? r.continue() : r.abort());
    await p.addInitScript(theme => {
     localStorage.setItem('arsenal-mode', JSON.stringify(theme));
    }, theme);
    for (const [route,...steps] of configs) {
     let g = 0;
     try {
      await p.goto(origin+'/'+route,{waitUntil:'domcontentloaded',timeout:55000});
      await p.waitForFunction(() => document.documentElement.dataset.ui==='flat' && document.documentElement.dataset.surface==='phone');
      await p.evaluate(() => document.fonts.ready);
      await frames(p);
      for (const group of steps) for (const name of group) {
       if (name.startsWith('-')) {
        const dock = p.locator('.ui-persistent.open .ui-persistent-launcher:visible').first();
        if (await dock.count()) await dock.tap({timeout:5000});
        else await p.keyboard.press('Escape');
        await frames(p);
        continue;
       }
       if (name.startsWith('+')) {
        try { await click(p,name); }
        catch (e) {
         failures++;
         report.push({route,theme,error:'SETUP '+name,info:e.message.split('\n')[0]});
         console.log('SETUP',width,theme,route,name,e.message.split('\n')[0]);
        }
        continue;
       }
       const found = rows(p,name);
       await found.first().waitFor({timeout:6000}).catch(() => {});
       const instances = await found.all();
       if (!instances.length) {
        failures++;
        report.push({route,theme,label:name,error:'NOT_VISIBLE',mode:p.url().split('#')[1]});
        console.log('MISS',width,theme,route,name);
        continue;
       }
       for (const l of instances) {
        const id = `${theme}-${route.replace(/\W+/g,'-')}-${++g}`;
        try {
         const entry = {route,theme,id,...await audit(p,l,id,out)};
         report.push(entry);
         if (entry.issues.length || entry.warnings.length) failures++;
         if (entry.marked && entry.max>2 && !(entry.laterTapped&&entry.earlierTapped)) failures++;
         console.log('AUDIT',width,theme,route,entry.label,entry.kind,'overflow',entry.max,entry.issues.join('|'),entry.warnings.join('|'));
        } catch (e) {
         failures++;
         report.push({route,theme,label:name,error:'CASE',info:e.message.split('\n')[0]});
         console.log('CASE',width,theme,route,name,e.message.split('\n')[0]);
        }
       }
      }
     } catch(e) {
      failures++;
      report.push({route,theme,error:'PAGE',info:e.message.split('\n')[0]});
      console.log('PAGE',width,theme,route,e.message.split('\n')[0]);
     }
     fs.writeFileSync(join(out,'report.json'),JSON.stringify(report,null,2));
    }
    const marked = report.filter(e => e.theme===theme && e.marked);
    const overflow = marked.filter(e => e.max>2);
    const expected = width===390 ? 52 : 12;
    if (marked.length!==expected) failures++;
    console.log('SUMMARY',width,theme,'marked',marked.length,'expected',expected,'overflow',overflow.length,
     'trusted Later',overflow.filter(e => e.laterTapped).length,'trusted Earlier',overflow.filter(e => e.earlierTapped).length,
     'asymmetric safe area',safeArea?'tested':'not requested or unavailable');
   } finally { await context.close(); }
  }
 }
} finally { await browser.close(); }
console.log('Audit evidence:',evidence,'unresolved checks:',failures);
if (failures) process.exitCode=1;
