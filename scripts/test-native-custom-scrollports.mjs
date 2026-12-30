// Actual Contribution and Paper Explorer phone bodies; trusted device touch input.
// PLAYWRIGHT_MODULE=/path/to/playwright CHROMIUM_EXECUTABLE=/path/to/chrome
// node scripts/test-native-custom-scrollports.mjs http://127.0.0.1:4321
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
  for(const y of ys)for(const x of [r.left+4,r.right-4,r.left+8,r.right-8,r.left+r.width*.27,r.left+r.width*.5,r.left+r.width*.73]){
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

async function quick(page,root,body,notch,label){
 const client=await page.context().newCDPSession(page);
 try{
  await notch.press('Home');await wait(430);
  const start=await notchY(notch),state=await scroll(body);
  assert.equal(state.behavior,'none',label+' shared boundary style');
  await setScroll(body,'top');await wait(80);let xy=await point(body,48);assert.ok(xy,label+' visible top body');
  let anchor=null;
  await drag(client,xy,[24,36,48,26],async d=>{if(await root.getAttribute('data-dragging')===null){near(await notchY(notch),start,2);return;}anchor??=d-4;near(await notchY(notch),start+d-anchor,3);assert.ok((await scroll(body)).top<=1);});
  assert.notEqual(anchor,null,label+' actual top edge captured');near(await notchY(notch),start);
  await setScroll(body,'bottom');await wait(80);xy=await point(body,-48);assert.ok(xy,label+' visible bottom body');anchor=null;
  await drag(client,xy,[-24,-36,-48,-26],async d=>{if(await root.getAttribute('data-dragging')===null){near(await notchY(notch),start,2);return;}anchor??=d+4;near(await notchY(notch),start+d-anchor,3);const s=await scroll(body);assert.ok(s.top>=0&&s.top<=s.max+1);});
  assert.notEqual(anchor,null,label+' actual bottom edge captured');
  near(await notchY(notch),start);
  console.log('PASS custom sheet top/bottom',label,'same four-pixel capture and reverse');
 }finally{await client.detach();}
}
async function contribution(page,label){
 await page.goto(base+'/contribute/',{waitUntil:'domcontentloaded'});
 const card=page.locator('.contrib-card').filter({hasText:label}).first();
 await card.tap();
 const root=page.locator('#contribution-dialog[open]'),body=root.locator('[data-sheet-scroll]'),notch=root.locator('.ui-notch');
 await root.waitFor();await wait(430);
 assert.equal(await root.getAttribute('data-sheet'),'');
 assert.ok(await root.locator('[data-kinds] input:checked').count());
 return {root,body,notch};
}
try{
 for(const [width,height] of [[390,844],[667,375]].filter(v=>!process.env.WIDTH||v[0]===+process.env.WIDTH)){
  const page=await browser.newPage({...devices['iPhone 13'],viewport:{width,height},deviceScaleFactor:1,reducedMotion:'no-preference'});
  page.setDefaultTimeout(8500);const errors=[];page.on('pageerror',e=>errors.push(e.message));
  // No external services, submissions, or GitHub navigation.
  await page.route('**/*',r=>new URL(r.request().url()).origin===new URL(base).origin?r.continue():r.abort());
  if(!process.env.ONLY||process.env.ONLY==='contrib'){
   for(const name of ['Fix a mistake','Explain an MCQ','Share a video or notes','Write recall questions','Idea or problem']){
    const {root,body,notch}=await contribution(page,name);
    if(name==='Share a video or notes')await exercise(page,root,body,notch,'Contribution resource '+width,{requireLong:false,dismiss:false});
    else await quick(page,root,body,notch,'Contribution '+name+' '+width);
    await page.keyboard.press('Escape');await root.waitFor({state:'hidden'});await wait(430);
   }
  }
  if(!process.env.ONLY||process.env.ONLY==='contrib'||process.env.ONLY==='review'){
   // Exercise the actual second-stage local review, never the send/post action.
   const {root,body,notch}=await contribution(page,'Idea or problem');
   await notch.press('End');await wait(430);
   const form=root.locator('[data-kind=feedback]'),field=form.locator('textarea[name=details]');
   await form.locator('select[name=kind]').selectOption({label:'An idea'});
   await field.scrollIntoViewIfNeeded();await field.tap();assert.ok(await field.evaluate(e=>document.activeElement===e));
   const value='Local gesture regression only. '+Array(40).fill('A long answer stays readable without sending anything.').join(' ');
   await field.fill(value);assert.equal(await field.inputValue(),value);
   const y0=await notchY(notch),r=await field.boundingBox(),x=r.x+r.width/2,y=r.y+r.height*.65;
   const client=await page.context().newCDPSession(page);
   await drag(client,{x,y},[-24,-40]);await client.detach();near(await notchY(notch),y0,3);assert.equal(await field.inputValue(),value);
   const next=root.getByRole('button',{name:'Next: check it'});await next.scrollIntoViewIfNeeded();await next.tap();
   await root.locator('[data-result]').waitFor();await wait(430);
   await quick(page,root,body,notch,'Contribution check/review '+width);
   await notch.press('End');await wait(430);const edit=root.getByRole('button',{name:'Change something'});await edit.scrollIntoViewIfNeeded();await edit.tap();await form.waitFor();assert.equal(await field.inputValue(),value);
   await page.keyboard.press('Escape');await root.waitFor({state:'hidden'});await wait(430);
   console.log('PASS Contribution review/edit, input focus, textarea native swipe and values',width);
  }
  if(!process.env.ONLY||process.env.ONLY==='papers'){
   await page.goto(base+'/papers/physics/wph14_2024_06/',{waitUntil:'domcontentloaded'});
   const trigger=page.getByRole('button',{name:/Browse papers/});await trigger.tap();
   const root=page.locator('.px-panel[data-sheet]:popover-open'),notch=root.locator('.ui-notch');await root.waitFor();await wait(430);
   // The actual paper route opens on its current paper, not the unit list.
   for(const [step,selector] of [['paper','.px-papers'],['year','.px-years'],['unit','.px-units']]){
    const body=root.locator(selector);await body.waitFor();
    await quick(page,root,body,notch,'Paper Explorer '+step+' '+width);
    if(step!=='unit'){await notch.press('End');await wait(430);await root.locator('.px-back').tap();await wait(120);}
   }
   await notch.press('End');await wait(430);
   await root.locator('.px-units button').first().tap();await root.locator('.px-years').waitFor();
   await root.locator('.px-years button').first().tap();await root.locator('.px-papers').waitFor();
   await page.keyboard.press('Escape');await root.waitFor({state:'hidden'});
   console.log('PASS Paper Explorer unit/year/paper steps, row tap',width);
  }
  if(!process.env.ONLY||process.env.ONLY==='context'){
   await page.goto(base+'/papers/physics/wph14_2024_06/',{waitUntil:'domcontentloaded'});
   const suggest=page.locator('a[href*="/contribute/?do=correction"]').first();await suggest.tap();
   const root=page.locator('#contribution-dialog[open]'),body=root.locator('[data-sheet-scroll]'),notch=root.locator('.ui-notch');
   await root.waitFor();await wait(430);assert.ok(await root.locator('[data-known]:visible').count());
   await quick(page,root,body,notch,'contextual Suggest a fix '+width);
   await page.keyboard.press('Escape');await root.waitFor({state:'hidden'});
   console.log('PASS contextual paper correction keeps its preselected question',width);
  }
  assert.deepEqual(errors,[]);await page.close();
 }
 if(!process.env.ONLY||process.env.ONLY==='context'){
  const desktop=await browser.newPage({viewport:{width:1440,height:900},reducedMotion:'reduce'});
  await desktop.goto(base+'/contribute/',{waitUntil:'domcontentloaded'});
  await desktop.locator('.contrib-card').filter({hasText:'Fix a mistake'}).first().click();
  const dlg=desktop.locator('#contribution-dialog[open]');await dlg.waitFor();
  assert.equal(await dlg.getAttribute('data-sheet'),null);
  assert.equal(await dlg.locator('[data-sheet-scroll]').evaluate(el=>getComputedStyle(el).overscrollBehaviorY),'contain');
  await desktop.keyboard.press('Escape');await dlg.waitFor({state:'hidden'});await desktop.close();
  console.log('PASS desktop Contribution remains a regular card dialog');
 }
}finally{await browser.close();}
