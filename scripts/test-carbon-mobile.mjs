import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const url = process.env.CARBON_URL || 'http://127.0.0.1:4332/chemistry/carbon-alchemy/';
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_EXECUTABLE, args: ['--no-sandbox','--disable-dev-shm-usage'] });
const origin = new URL(url).origin;
try {
 for (const viewport of [{width:390,height:844},{width:667,height:375},{width:320,height:667}]) {
   const context = await browser.newContext({ viewport, hasTouch:true, isMobile:true, deviceScaleFactor:1 });
   const p = await context.newPage();
   const errors=[]; p.on('pageerror',e=>errors.push(e.message));
   await p.addInitScript(()=>localStorage.setItem('arsenal-layout',JSON.stringify('next')));
   await p.route('**/*',r=>{const u=new URL(r.request().url());return u.origin===origin&&!u.pathname.startsWith('/_vercel/')?r.continue():r.abort()});
   await p.goto(url); const rail=p.locator('.carbon-dock .group-rail');
   const shell=p.locator('.carbon-dock .group-shell');
   const compound=rail.getByRole('button',{name:'Compounds'}), reagent=rail.getByRole('button',{name:'Reagents'});
   await compound.waitFor();
   const cdp=await context.newCDPSession(p);
   async function setOpen(btn, stop) { await btn.tap(); await p.waitForFunction(()=>document.querySelector('.carbon-dock .group-rail button[aria-expanded=true]')!==null); await p.waitForFunction(s=>document.querySelector('.carbon-dock .group-shell')?.dataset.realStop===s,stop); await p.waitForFunction(()=>!document.querySelector('.carbon-dock .group-shell').hasAttribute('data-moving')); await p.waitForTimeout(100); }
   async function closed(){await p.waitForFunction(()=>!document.querySelector('.carbon-dock .group-rail button[aria-expanded=true]'));await p.waitForTimeout(400);}
   async function touch(type,x,y){await cdp.send('Input.dispatchTouchEvent',{type,touchPoints:type==='touchEnd'||type==='touchCancel'?[]:[{x,y}]});}
   const initial=await p.locator('body *').count();
   await setOpen(compound,'expanded');
   const grip=await shell.locator('.ui-grab').boundingBox();
   const x=grip.x+grip.width/2, y=grip.y+grip.height/2;
   console.log({viewport,initial,grip});
   await touch('touchStart',x,y);await touch('touchMove',x,y+23);await p.waitForFunction(()=>document.querySelector('.carbon-dock .group-shell')?.hasAttribute('data-moving'));
   const expanded=(await shell.boundingBox()).height+23;const ch=Math.round(Math.min(Math.max(viewport.height<480?195:280,viewport.height*.54),viewport.height*.67,500));
   const shift=expanded-ch;
   for(const f of [.23,.39,.54,.69,.84]){await p.waitForTimeout(120);await touch('touchMove',x,y+shift*f)}
   await p.waitForTimeout(120);
   await touch('touchEnd');await p.waitForFunction(()=>document.querySelector('.carbon-dock .group-shell')?.dataset.realStop==='compact');
   await compound.tap();await closed();await setOpen(reagent,'expanded');await reagent.tap();await closed();await setOpen(compound,'compact');
   await p.keyboard.press('Escape');await closed();
   await p.reload();await compound.waitFor();await setOpen(compound,'compact');await compound.tap();await closed();
   // First material: tap adds to original Lab circle. Long press can be cancelled and restores compact drawer.
   await setOpen(compound,'compact');const card=shell.locator('.group-pane:not([hidden]) .cc[data-item]').first();await card.scrollIntoViewIfNeeded();const cb=await card.boundingBox();
   await touch('touchStart',cb.x+cb.width/2,cb.y+cb.height/2);await p.waitForTimeout(330);await p.locator('.ghost').waitFor();await touch('touchCancel');await p.waitForFunction(()=>!document.querySelector('.ghost'));await p.waitForFunction(()=>document.querySelector('.carbon-dock .group-rail button[aria-expanded=true]'));await p.waitForFunction(()=>document.querySelector('.carbon-dock .group-shell')?.dataset.realStop==='compact');
   await card.tap();await closed();assert.equal(await p.locator('.vessel:visible .slot.filled').count(),1);
   if(viewport.width===390){
     const slot=p.locator('.vessel:visible .slot[data-slot="1"]');await slot.scrollIntoViewIfNeeded();const sb=await slot.boundingBox();await setOpen(reagent,'expanded');const r=shell.locator('.group-pane:not([hidden]) .rgc').first();await r.scrollIntoViewIfNeeded();const rb=await r.boundingBox();const rx=rb.x+rb.width/2,ry=rb.y+rb.height/2,tx=sb.x+sb.width/2,ty=sb.y+sb.height/2;await touch('touchStart',rx,ry);await p.waitForTimeout(330);await p.locator('.ghost').waitFor();for(let i=1;i<=10;i++){await touch('touchMove',rx+(tx-rx)*i/10,ry+(ty-ry)*i/10);await p.waitForTimeout(25)}await touch('touchEnd');await closed();assert.equal(await p.locator('.vessel:visible .slot.filled').count(),2);
     const mode=p.getByRole('tablist',{name:'Mode'});await mode.getByRole('tab',{name:'Codex',exact:true}).tap();const search=p.getByRole('searchbox',{name:'Search reactions'});await search.fill('ethanol');await p.getByRole('button',{name:'Self-test: off'}).tap();const c=p.locator('.rxc').first();await c.tap();const choices=c.locator('.qz button');await choices.first().tap();const verdict=await c.locator('.verdict').innerText();await mode.getByRole('tab',{name:'Lab',exact:true}).tap();assert.equal(await p.locator('.rxc').count(),0);await mode.getByRole('tab',{name:'Codex',exact:true}).tap();assert.equal(await search.inputValue(),'ethanol');assert.equal(await c.locator('.verdict').innerText(),verdict);assert(await choices.first().isDisabled());
     await p.getByRole('button',{name:'Flowchart',exact:true}).tap();await p.locator('.flows').waitFor();await p.getByRole('button',{name:'Cards',exact:true}).tap();assert.equal(await c.locator('.verdict').innerText(),verdict);
     await c.locator('.qz').scrollIntoViewIfNeeded();const last=p.locator('.rxc').last();await last.scrollIntoViewIfNeeded();await p.waitForFunction(()=>document.querySelector('.rxgrid2 .rxc:last-child')?.classList.contains('painted'));
   }
   assert.deepEqual(errors,[]);console.log(JSON.stringify({viewport,initial,passed:true}));await context.close();
 }
} finally { await browser.close(); }
