// Actual phone routes; trusted device touch input, not dispatched DOM events.
// PLAYWRIGHT_MODULE=/path/to/playwright CHROMIUM_EXECUTABLE=/path/to/chrome
// node scripts/test-drawer-scroll-edge.mjs http://127.0.0.1:4321
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const {chromium,devices}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE || 'playwright');
const base=process.argv[2] || process.env.ARSENAL_URL || 'http://127.0.0.1:4321';
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE,args:['--no-sandbox','--disable-webgl']});
const near=(actual,expected,t=2)=>assert.ok(Math.abs(actual-expected)<=t,`${actual} vs ${expected}`);
const wait=ms=>new Promise(r=>setTimeout(r,ms));
const protect='input,select,textarea,label,math-field,[contenteditable],[data-no-drag],[data-drag-handle],[role=slider],[role=application],canvas,.car-track';
async function point(body, direction, row=false){
 return body.evaluate((el,{direction,row,protect})=>{
  const r=el.getBoundingClientRect(), top=Math.max(r.top+8,10),bottom=Math.min(r.bottom-8,innerHeight-18);
  const ys=[];for(let y=top+12;y<bottom;y+=12)ys.push(y);
  if(direction<0)ys.reverse();
  for(const y of ys)for(const x of [r.left+r.width*.27,r.left+r.width*.5,r.left+r.width*.73,r.left+8,r.right-8]){
   if(y+direction<8||y+direction>innerHeight-8)continue;
   const target=document.elementFromPoint(x,y);
   if(!target||!el.contains(target)||target.closest(protect))continue;
   const ordinary=target.closest('button,a,[role=button]');
   if(row&&!ordinary)continue;
   if(target.closest('svg')&&!ordinary)continue;
   return {x:Math.round(x),y:Math.round(y),target:target.tagName};
  }
  return null;
 },{direction,row,protect});
}
const scroll=body=>body.evaluate(el=>({top:el.scrollTop,max:Math.max(0,el.scrollHeight-el.clientHeight),behavior:getComputedStyle(el).overscrollBehaviorY}));
const setScroll=(body,where)=>body.evaluate((el,where)=>{const max=Math.max(0,el.scrollHeight-el.clientHeight);el.scrollTop=where==='top'?0:where==='bottom'?max:where==='near-top'?Math.min(24,max/2):where==='near-bottom'?Math.max(0,max-Math.min(24,max/2)):max/2;},where);
const notchY=notch=>notch.evaluate(el=>el.getBoundingClientRect().y);
async function drag(client,xy,positions,onMove,end='touchEnd'){
 await client.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:xy.x,y:xy.y,id:1}]});
 for(const d of positions){await client.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:xy.x,y:xy.y+d,id:1}]});await wait(35);await onMove?.(d);}
 await wait(170);await client.send('Input.dispatchTouchEvent',{type:end,touchPoints:[]});await wait(430);
}
async function nativeScrollToEdge(page,client,body,notch,where){
 const startY=await notchY(notch),at=await scroll(body),dir=where==='top'?1:-1;
 if(at.max<35){await setScroll(body,where);return;}
 await setScroll(body,where==='top'?'near-top':'near-bottom');await wait(80);
 const xy=await point(body,dir*60);assert.ok(xy,'find real noninteractive scroll content');
 await drag(client,xy,[dir*15,dir*35,dir*60]);await wait(200);
 const result=await scroll(body);near(await notchY(notch),startY);
 assert.ok(where==='top'?result.top<2:result.max-result.top<2,JSON.stringify({where,result}));
}
async function exercise(page,root,body,notch,label,{row=false,requireLong=true,dismiss=false}={}){
 const client=await page.context().newCDPSession(page);
 try{
  await notch.press('Home');await wait(450);
  const compactY=await notchY(notch),initial=await scroll(body);
  assert.equal(initial.behavior,'none',label+' uses no body rubber-band');
  if(requireLong)assert.ok(initial.max>35,label+' actual scrollport must overflow at compact');
  // Away from either edge, the browser still owns normal scrolling.
  if(initial.max>100){
   await setScroll(body,'middle');await wait(70);
   const before=await scroll(body),xy=await point(body,-45);assert.ok(xy);
   await drag(client,xy,[-15,-30,-45]);
   const after=await scroll(body);assert.ok(after.top>before.top+8,label+' normal mid-content scroll');
   near(await notchY(notch),compactY);
  }
  // Native scroll takes us to the edge first. On the very next outward pull,
  // the sheet takes over, and reversing the same finger follows it back.
  await nativeScrollToEdge(page,client,body,notch,'top');
  let xy=await point(body,44,row);assert.ok(xy,label+' top edge target');
  await drag(client,xy,[24,32,44,12],async d=>{
   assert.equal(await root.getAttribute('data-dragging'),'');
   near(await notchY(notch),compactY+d-20,3);
   if(d===24)near(await notchY(notch),compactY+4,2);
   assert.ok((await scroll(body)).top<=1,label+' top content stays at edge');
  });
  near(await notchY(notch),compactY);
  // Interrupted capture settles without changing the user's saved stop.
  xy=await point(body,36,row);assert.ok(xy);
  await drag(client,xy,[24,36],async d=>near(await notchY(notch),compactY+d-20,3),'touchCancel');
  near(await notchY(notch),compactY);
  assert.equal(await root.getAttribute('data-dragging'),null);
  // The opposite edge raises the same actual shell, not the scroll body.
  await nativeScrollToEdge(page,client,body,notch,'bottom');
  xy=await point(body,-44,row);assert.ok(xy,label+' bottom edge target');
  await drag(client,xy,[-24,-32,-44,-12],async d=>{
   assert.equal(await root.getAttribute('data-dragging'),'');
   near(await notchY(notch),compactY+d+20,3);
   if(d===-24)near(await notchY(notch),compactY-4,2);
   const pos=await scroll(body);assert.ok(pos.top>=0&&pos.top<=pos.max+1,label+' no out-of-range body spring');
  });
  near(await notchY(notch),compactY);
  // Full height: resist within at most eight safe pixels, never stretch or
  // display the scrolling body outside its bounds, then settle back.
  await notch.press('End');await wait(450);const fullY=await notchY(notch);
  await notch.press('Home');await wait(450);await setScroll(body,'bottom');await wait(80);
  const expandDistance=Math.max(32,Math.round((compactY-fullY)*.75+20));
  xy=await point(body,-expandDistance);assert.ok(xy,label+' long bottom edge target');
  await drag(client,xy,[-24,-Math.max(26,Math.round(expandDistance*.55)),-expandDistance]);
  near(await notchY(notch),fullY,3);
  await setScroll(body,'bottom');await wait(80);
  xy=await point(body,-50);assert.ok(xy,label+' expanded bottom target');
  await drag(client,xy,[-24,-36,-50],async()=>{
   const y=await notchY(notch);assert.ok(y<=fullY+1&&y>=fullY-8.5,label+' bounded actual resistance');
   const pos=await scroll(body);assert.ok(pos.top>=0&&pos.top<=pos.max+1);
  });
  near(await notchY(notch),fullY);
  if(dismiss){
   await notch.press('Home');await wait(450);await setScroll(body,'top');await wait(80);
   const isPull=await root.evaluate(el=>el.classList.contains('group-shell'));
   const viewport=await page.evaluate(()=>innerHeight);
   const distance=Math.round(isPull?(viewport-compactY-64)*.78+20:(viewport-compactY+48)*.42+20);
   xy=await point(body,distance);
   if(xy)await drag(client,xy,[24,Math.max(26,Math.round(distance*.55)),distance]);
   else {
    // A regular sheet's header can leave too little on-screen body travel
    // for a slow long drag at compact; its actual quick edge flick still closes.
    const flick=48;xy=await point(body,flick);assert.ok(xy,label+' visible edge flick target');
    await client.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:xy.x,y:xy.y,id:1}]});
    await client.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:xy.x,y:xy.y+24,id:1}]});
    await client.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:xy.x,y:xy.y+flick,id:1}]});
    await client.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});await wait(450);
   }
   assert.ok(!(await root.isVisible()) || await root.getAttribute('inert')!==null,label+' actual edge swipe dismisses');
  }
  console.log('PASS edges',label,'native first scroll to edge, slop-bounded capture, outward top/bottom, reversal, cancellation, actual expand, safe full stop and middle scroll'+(dismiss?', actual dismiss':''));
 }finally{await client.detach();}
}
async function exerciseFull(page,root,body,notch,label){
 const client=await page.context().newCDPSession(page);
 try{
  await notch.press('End');await wait(450);
  const full=await notchY(notch),state=await scroll(body);
  assert.equal(state.behavior,'none');assert.ok(state.max>35);
  await setScroll(body,'middle');await wait(80);let xy=await point(body,-45);assert.ok(xy,label+' full body target');
  const before=await scroll(body);await drag(client,xy,[-15,-30,-45]);assert.ok((await scroll(body)).top>before.top+8);near(await notchY(notch),full);
  await nativeScrollToEdge(page,client,body,notch,'top');xy=await point(body,44);assert.ok(xy,label+' full top target');
  await drag(client,xy,[24,32,44,22],async d=>{near(await notchY(notch),full+d-20,3);assert.ok((await scroll(body)).top<=1)});
  near(await notchY(notch),full);
  xy=await point(body,36);assert.ok(xy);await drag(client,xy,[24,36],async d=>near(await notchY(notch),full+d-20,3),'touchCancel');near(await notchY(notch),full);
  await nativeScrollToEdge(page,client,body,notch,'bottom');xy=await point(body,-50);assert.ok(xy,label+' full bottom target');
  await drag(client,xy,[-24,-36,-50],async()=>{const y=await notchY(notch);assert.ok(y<=full+1&&y>=full-8.5);const pos=await scroll(body);assert.ok(pos.top>=0&&pos.top<=pos.max+1)});
  near(await notchY(notch),full);
  console.log('PASS edges',label,'full/default landscape body normal scroll, top handoff/reversal/cancel, bounded bottom resistance');
 }finally{await client.detach();}
}
async function openQuick(page,action){
 await page.locator('.app-more-btn').tap();
 const menu=page.locator('.app-quick-tools:popover-open');await menu.waitFor();
 await menu.getByRole('button',{name:action}).tap();
}
async function native(page,label,action,bodySelector,rootSelector){
 await page.goto(base+'/chemistry/kinetics-lab/#collide',{waitUntil:'domcontentloaded'});
 await openQuick(page,action);
 const root=page.locator(rootSelector),body=root.locator(bodySelector),notch=root.locator('.ui-notch');
 await root.waitFor();await wait(450);
 if(label.includes('Booklet')&&await page.evaluate(()=>innerHeight)<500)await exerciseFull(page,root,body,notch,label);
 else await exercise(page,root,body,notch,label,{dismiss:label.includes('Booklet')});
 if(await root.isVisible())await page.keyboard.press('Escape');await root.waitFor({state:'hidden'});await wait(400);
}
try{
 for(const [width,height] of [[390,844],[667,375]].filter(v=>!process.env.WIDTH||v[0]===+process.env.WIDTH)){
  const page=await browser.newPage({...devices['iPhone 13'],viewport:{width,height},deviceScaleFactor:1,reducedMotion:'no-preference'});
  await page.addInitScript(()=>localStorage.setItem('arsenal-layout','"next"'));const errors=[];page.on('pageerror',e=>errors.push(e.message));
  if(!process.env.ONLY||process.env.ONLY==='pull'){
   await page.goto(base+'/chemistry/kinetics-lab/#collide',{waitUntil:'domcontentloaded'});
   await page.locator('.group-rail').getByRole('button',{name:'Learn',exact:true}).tap();await wait(430);
   let root=page.locator('.group-shell'),body=root.locator('.group-pane:visible'),notch=root.locator('.ui-notch');
   await exercise(page,root,body,notch,'Kinetics Learn pull drawer '+width,{dismiss:true});
   if(await page.locator('.group-rail').getByRole('button',{name:'Learn',exact:true}).getAttribute('aria-expanded')==='true')await page.locator('.group-rail').getByRole('button',{name:'Learn',exact:true}).tap();await wait(430);
   await page.goto(base+'/chemistry/d-block-colour-bench/#explore',{waitUntil:'domcontentloaded'});
   const stock=page.locator('.group-rail').getByRole('button',{name:'Stock',exact:true});
   await stock.tap();await wait(430);
   root=page.locator('.group-shell');body=root.locator('.group-pane:visible');notch=root.locator('.ui-notch');
   await exercise(page,root,body,notch,'d-Block Stock ordinary button rows '+width,{row:true});
   // Moving a finger over a row must not cancel a genuine ordinary tap.
   await notch.press('Home');await wait(430);await setScroll(body,'top');
   const choice=body.locator('button.bottle[aria-pressed=false]').first(),chosen=await choice.innerText(),node=await choice.elementHandle();
   await choice.tap();await wait(430);if(await stock.getAttribute('aria-expanded')!=='true'){await stock.tap();await wait(430);}
   assert.equal(await node.getAttribute('aria-pressed'),'true');
   console.log('PASS ordinary Stock row trusted tap',width,chosen);
  }
  if(!process.env.ONLY||process.env.ONLY==='native'||process.env.ONLY==='settings')await native(page,'Settings responsive native sheet '+width,/Settings & Themes/,'[data-sheet-scroll]','.perf-pop[data-sheet]:popover-open');
  if(!process.env.ONLY||process.env.ONLY==='native'||process.env.ONLY==='booklet')await native(page,'Booklet modal bottom sheet '+width,/Formula & Data Booklet/,'.ui-dialog-body','dialog[open] .ui-dialog-box');
  if(!process.env.ONLY||process.env.ONLY==='native'||process.env.ONLY==='search'){
   await page.goto(base+'/chemistry/kinetics-lab/#collide',{waitUntil:'domcontentloaded'});
   await openQuick(page,/Quick Search/);const root=page.locator('dialog[open] .ui-dialog-box'),body=root.locator('[data-sheet-scroll]'),notch=root.locator('.ui-notch');await root.waitFor();
   const input=root.getByRole('combobox');await input.fill('physics');await notch.focus();await wait(600);
   await exercise(page,root,body,notch,'Search result list '+width,{requireLong:false});
   await page.keyboard.press('Escape');await wait(400);
  }
  assert.deepEqual(errors,[]);await page.close();
 }
 // Horizontal strips and an inner native slider keep their own gestures.
 if(!process.env.ONLY||process.env.ONLY==='controls'){
  const page=await browser.newPage({...devices['iPhone 13'],viewport:{width:320,height:568},deviceScaleFactor:1,reducedMotion:'no-preference'});
  await page.goto(base+'/chemistry/acid-base-lab/#titration',{waitUntil:'domcontentloaded'});
  const button=page.locator('.ui-persistent-launcher'),root=page.locator('.group-shell'),notch=root.locator('.ui-notch');
  await button.tap();await wait(430);
  const strip=root.locator('.car-track[data-option-strip] .car-list').first();await strip.waitFor();await strip.scrollIntoViewIfNeeded();await wait(110);
  const max=await strip.evaluate(e=>e.scrollWidth-e.clientWidth);
  assert.ok(max>5,'actual indicator choice strip overflows at 320px');
  const rect=await strip.boundingBox(),x=rect.x+rect.width*.65,y=rect.y+rect.height/2,start=await notchY(notch);
  const cdp=await page.context().newCDPSession(page);
  await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x,y,id:1}]});
  for(const dx of [24,50,90,120]){await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:x-dx,y,id:1}]});await wait(80);}
  await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});await wait(300);
  assert.ok(await strip.evaluate(e=>e.scrollLeft)>5);near(await notchY(notch),start);
  assert.equal(await button.getAttribute('aria-expanded'),'true');await cdp.detach();
  await page.goto(base+'/physics/fields-lab/#lorentz',{waitUntil:'domcontentloaded'});await button.tap();await wait(430);
  // Real form sliders are deliberately not claimed by the edge handoff.
  const slider=root.locator('input[type=range]:visible').first();await slider.waitFor();await slider.scrollIntoViewIfNeeded();
  const before=await slider.inputValue(),r=await slider.boundingBox(),sy=r.y+r.height/2,sx=r.x+r.width*.75,st=await notchY(notch);
  const client=await page.context().newCDPSession(page);
  await client.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:sx,y:sy,id:1}]});
  await client.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:r.x+r.width*.25,y:sy,id:1}]});
  await client.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});await wait(120);
  assert.notEqual(await slider.inputValue(),before);near(await notchY(notch),st);
  assert.equal(await button.getAttribute('aria-expanded'),'true');await client.detach();
  console.log('PASS native horizontal option strip and protected slider gestures');await page.close();
 }
}finally{await browser.close();}
