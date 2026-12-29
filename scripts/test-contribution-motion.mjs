import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import ts from 'typescript';
const source=await readFile(new URL('../src/lib/contributionMotion.ts',import.meta.url),'utf8');
const {outputText}=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.ESNext,target:ts.ScriptTarget.ES2022}});
const {cardMorph,createContributionMotion}=await import('data:text/javascript;base64,'+Buffer.from(outputText).toString('base64'));
let checks=0;
function check(ok,label){assert.ok(ok,label);checks++;}
const rect=(x,y,width,height)=>({x,y,width,height,left:x,top:y,right:x+width,bottom:y+height});
const card=rect(40,100,240,160), modal=rect(200,50,600,800), viewport={width:1000,height:900};
const morph=cardMorph(card,modal,viewport);
check(morph.transform==='translate(-160px, 50px)'&&morph.clipPath==='inset(0px 360px 640px 0px round 14px)','exact geometry without scale');
check(cardMorph(modal,modal,viewport).clipPath==='inset(0px 0px 0px 0px round 14px)','same dimensions');
for(const from of [rect(-300,0,100,50),rect(0,950,100,50),rect(0,0,0,50),rect(NaN,0,100,50),rect(0,0,601,50),rect(0,0,100,801)])check(cardMorph(from,modal,viewport)===null,'invalid or oversized source');
check(cardMorph(card,rect(0,0,0,50),viewport)===null,'invalid destination');
check(cardMorph(card,modal,{width:0,height:900})===null,'invalid viewport');
function mock(){
 const events={},animations=[],properties=new Map(),attributes=new Map();
 let pendingClose=0;
 const view={innerWidth:1000,innerHeight:900,CSS:{supports:()=>true},matchMedia:q=>({matches:q.includes('reduced-motion')?view.rm:q.includes('coarse')?view.coarse:false}),rm:false,coarse:false};
 const doc={defaultView:view,documentElement:{dataset:{}}};
 function animate(frames,opts){const a={el:this,frames,opts,onfinish:null,oncancel:null,cancel(){this.cancelled=true},finish(){this.onfinish?.()}};animations.push(a);return a;}
 const el=(r)=>({hidden:false,animate,getBoundingClientRect:()=>r});
 const body={...el(rect(220,100,560,700)),scrollTop:80},title={...el(rect(260,70,200,30)),textContent:'default'},icon={...el(rect(220,70,25,25)),replaceChildren(){this.copied=false},append(){this.copied=true}},dismiss=el(rect(740,60,44,44));
 const dataKey=k=>k.slice(5).replace(/-([a-z])/g,(_,c)=>c.toUpperCase());
 const dialog={...el(modal),ownerDocument:doc,open:false,inert:false,dataset:{},
  hasAttribute(k){return k.startsWith('data-')?Object.hasOwn(this.dataset,dataKey(k)):attributes.has(k)},
  setAttribute(k,v){if(k.startsWith('data-'))this.dataset[dataKey(k)]=String(v);else attributes.set(k,String(v))},
  getAttribute(k){return k.startsWith('data-')?this.dataset[dataKey(k)]??null:attributes.get(k)??null},
  removeAttribute(k){if(k.startsWith('data-'))delete this.dataset[dataKey(k)];else attributes.delete(k)},
  style:{setProperty:(k,v)=>properties.set(k,v),removeProperty:k=>properties.delete(k)},querySelector:s=>s==='.correction-body'?body:s==='[data-dialog-icon]'?icon:s==='[data-dialog-title]'?title:dismiss,showModal(){this.open=true},close(){if(!this.open)return;this.open=false;pendingClose++},addEventListener(n,f){events[n]=f}};
 const trigger={...el(card),isConnected:true,classList:{contains:()=>true},querySelector:s=>s==='b'?{...el(rect(56,145,150,22)),textContent:'Explain an MCQ'}:{...el(rect(56,116,25,25)),cloneNode:()=>({})}};
 const focus={n:0,focus(){this.n++}};
 view.getComputedStyle=(element,pseudo)=>({transform:'none',opacity:'1',clipPath:'none',borderTopLeftRadius:'14px',borderTopRightRadius:'14px',borderBottomLeftRadius:'0px',borderBottomRightRadius:'0px',...element.painted,...(pseudo?{opacity:'.5'}:{})});
 return {dialog,trigger,focus,animations,events,body,title,icon,dismiss,view,doc,properties,flushClose(){while(pendingClose){pendingClose--;events.close?.()}}};
}
const m=mock(),controller=createContributionMotion(m.dialog);
controller.open(m.trigger,m.focus);
check(m.dialog.open&&m.focus.n===1&&m.body.scrollTop===0,'open and focus');
check(m.title.textContent==='Explain an MCQ'&&m.icon.copied,'icon and title');
check(m.animations.length===5&&m.dialog.dataset.contribMotion==='opening','all opening effects');
check(m.animations.every(a=>a.opts.duration===420),'opening timing');
check(m.animations[0].frames[0].clipPath===morph.clipPath,'shell clip');
const shellFrames=m.animations[0].frames;
check(shellFrames[1].offset===.85&&shellFrames[1].clipPath.endsWith('round 14px)'),'rounded through 85 percent of expansion geometry');
check(shellFrames[2].clipPath==='inset(0px 0px 0px 0px round 14px 14px 0px 0px)','phone sheet squares bottom only at completion');
check(Math.abs(parseFloat(shellFrames[1].clipPath.split(' ')[1])-54)<1e-9,'near-final clip width follows translation');
check(m.animations[1].frames[0].transform==='translate(-4px, -4px)'&&m.animations[2].frames[0].transform==='translate(-44px, 25px)','header follows card positions');
check(m.animations.every(a=>a.frames.every(f=>!f.transform?.includes('scale'))),'no scaled form or heading');
m.animations[0].finish();check(!m.dialog.dataset.contribMotion&&m.dialog.open&&m.animations.every(a=>a.cancelled),'opening cleanup');
controller.close();check(m.dialog.open&&m.dialog.dataset.contribMotion==='closing','close waits');
check(m.animations.slice(5).every(a=>a.opts.duration===250),'closing timing');
check(m.animations[5].frames[1].opacity===.92&&m.animations[6].frames[1].offset===.32,'shell persists while form fades');
controller.close();check(m.animations.length===10,'double close');
m.animations[5].finish();m.flushClose();check(!m.dialog.open&&!m.dialog.dataset.contribMotion,'closing cleanup');
m.view.rm=true;controller.open(m.trigger,m.focus);check(m.animations.length===10&&m.dialog.open,'reduced open');
controller.close();m.flushClose();check(!m.dialog.open&&m.animations.length===10,'reduced close');
m.view.rm=false;m.view.coarse=true;const prev=m.focus.n;controller.open(m.trigger,m.focus);check(m.focus.n===prev,'touch focus preserved');
let prevented=false;m.events.cancel({preventDefault(){prevented=true}});check(prevented&&m.dialog.open&&m.dialog.dataset.contribMotion==='closing','escape');
m.animations[15].finish();m.flushClose();check(!m.dialog.open,'escape close');
const outsideTest=mock(), outsideMotion=createContributionMotion(outsideTest.dialog);
outsideMotion.open(outsideTest.trigger);outsideTest.animations[0].finish();
const outsideEvent={target:outsideTest.dialog,clientX:0,clientY:0,isPrimary:true,button:0};
outsideTest.events.pointerdown({...outsideEvent,clientX:300,clientY:300});outsideTest.events.click(outsideEvent);
check(!outsideTest.dialog.dataset.contribMotion,'inside-start drag does not dismiss');
outsideTest.events.pointerdown(outsideEvent);outsideTest.events.click(outsideEvent);
check(outsideTest.dialog.dataset.contribMotion==='closing','backdrop click animates dismissal');outsideTest.animations[5].finish();outsideTest.flushClose();
const interrupted=mock(),rapid=createContributionMotion(interrupted.dialog);
rapid.open(interrupted.trigger,interrupted.focus);
interrupted.dialog.painted={transform:'matrix(1, 0, 0, 1, -40, 12)',opacity:'.8',clipPath:'inset(0px 90px 100px 0px round 14px)'};
interrupted.body.painted={opacity:'.4',transform:'matrix(1, 0, 0, 1, 0, 4)'};
rapid.close();
check(interrupted.animations.slice(0,5).every(a=>a.cancelled),'cancel opening effects');
check(interrupted.animations[5].frames[0].transform===interrupted.dialog.painted.transform&&interrupted.animations[5].frames[0].clipPath===interrupted.dialog.painted.clipPath,'resume painted shell');
check(interrupted.animations[6].frames[0].opacity==='.4'&&interrupted.properties.get('--contrib-backdrop-from')==='.5','resume form and backdrop');
check(interrupted.animations[5].frames[1].opacity===.8,'no opacity jump');
interrupted.animations[5].finish();interrupted.flushClose();check(!interrupted.dialog.open&&!interrupted.properties.size,'interrupted close cleanup');
const desktop=mock();desktop.dialog.painted={borderBottomLeftRadius:'20px',borderBottomRightRadius:'20px'};
const desktopMotion=createContributionMotion(desktop.dialog);desktopMotion.open(desktop.trigger);
check(desktop.animations[0].frames[2].clipPath.endsWith('round 14px 14px 20px 20px)'),'desktop retains its final rounded corners');
desktop.animations[0].finish();desktopMotion.close();desktop.animations[5].finish();desktop.flushClose();
const fallback=mock(),simple=createContributionMotion(fallback.dialog);fallback.view.CSS.supports=()=>false;
simple.open(fallback.trigger);check(fallback.animations.length===2&&!fallback.animations[0].frames[0].clipPath,'unsupported clip fallback');
fallback.animations[0].finish();fallback.trigger.isConnected=false;simple.close();fallback.animations[2].finish();fallback.flushClose();check(!fallback.dialog.open,'detached trigger closes');
const departed=mock(), departing=createContributionMotion(departed.dialog);
departing.open(departed.trigger);
departing.dispose();departed.flushClose();
check(!departed.dialog.open&&!departed.dialog.dataset.contribMotion&&departed.animations.every(a=>a.cancelled),'navigation abort cleans up open dialog and effects');
const lite=mock();lite.doc.documentElement.dataset.lite='';
const lowPower=createContributionMotion(lite.dialog);
lowPower.open(lite.trigger);
check(lite.dialog.open&&!lite.animations.length,'lightweight mode skips modal motion');
lowPower.dispose();lite.flushClose();
check(!lite.dialog.open,'dispose closes lightweight dialog');
// Phone native-sheet path: exit paint may outlive the native modal. A queued
// close event (or an old animation finishing after a reopen) must not tear down
// the new sheet or restore interaction to the exiting form.
const mobile=mock(), sheets=[];
mobile.doc.documentElement.dataset.surface='phone';
mobile.doc.documentElement.dataset.ui='flat';
function fakeSheet(dlg,box,dismiss){
 check(dlg===mobile.dialog&&box===dlg,'native sheet owns the form itself');
 const s={enters:0,exits:0,destroys:0,dismiss,enter(){this.enters++},exit(){this.exits++;return new Promise(resolve=>{this.resolve=resolve})},destroy(){this.destroys++}};
 sheets.push(s);return s;
}
const touchMotion=createContributionMotion(mobile.dialog,{sheet:fakeSheet});
const isExiting=()=>!mobile.dialog.open&&mobile.dialog.hasAttribute('data-exit-visual')&&mobile.dialog.inert&&mobile.dialog.getAttribute('aria-hidden')==='true';
const interactive=()=>mobile.dialog.open&&!mobile.dialog.hasAttribute('data-exit-visual')&&!mobile.dialog.inert&&!mobile.dialog.hasAttribute('aria-hidden');
touchMotion.open(mobile.trigger,mobile.focus);
check(interactive()&&sheets[0].enters===1&&mobile.focus.n===0,'phone enters native sheet without focusing field');
touchMotion.close();
check(isExiting()&&sheets[0].exits===1&&sheets[0].destroys===0,'early native close with inert exit paint');
mobile.flushClose();
check(isExiting()&&sheets[0].destroys===0,'queued close leaves exit animation intact');
touchMotion.close();
check(sheets[0].exits===1,'second close during exit is ignored');
sheets[0].resolve();await Promise.resolve();
check(!mobile.dialog.open&&!mobile.dialog.inert&&!mobile.dialog.hasAttribute('data-exit-visual')&&!mobile.dialog.hasAttribute('aria-hidden')&&sheets[0].destroys===1,'settled exit removes presentation attributes');
touchMotion.open(mobile.trigger);touchMotion.close();
check(isExiting(),'second exit starts');
touchMotion.open(mobile.trigger);
check(interactive()&&sheets[1].destroys===1&&sheets[2].enters===1,'rapid reopen disposes old exit and enters fresh sheet');
mobile.flushClose();
sheets[1].resolve();await Promise.resolve();
check(interactive()&&sheets[2].destroys===0,'stale native close and old exit completion cannot close reopened form');
sheets[2].dismiss();
check(isExiting()&&sheets[2].exits===1,'native drag dismissal uses same early-close lifecycle');
touchMotion.dispose();
check(!mobile.dialog.open&&!mobile.dialog.inert&&!mobile.dialog.hasAttribute('data-exit-visual')&&sheets[2].destroys===1,'navigation during exit cleans up');
mobile.flushClose();sheets[2].resolve();await Promise.resolve();
check(!mobile.dialog.open&&sheets[2].destroys===1,'late exit cannot undo disposal');
console.log('PASS: '+checks+' contribution motion geometry and lifecycle checks');
