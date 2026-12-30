<script lang="ts">
  import { onMount, tick, untrack } from 'svelte';
  import { Button } from '../../ui/button';
  import { Icon } from '../../ui/icon';
  import * as ToggleGroup from '../../ui/toggle-group';
  import { Switch } from '../../ui/switch';
  import { store } from '../../../lib/util';
  import { watchNextPhone } from '../../../lib/watchNextPhone';
  import ModuleIcon from './ModuleIcon.svelte';
  import NavigationPageDots from './NavigationPageDots.svelte';
  import { defaults, normalize, routeSelection, movePage, removePage, addPage, pruneDraft, removeSlot, placeModule, railWidth, moduleLabel, NAV_KEY, MAX_PAGES, MAX_SLOTS, type DockPrefs, type DockModule, type DisplayMode, type DockSubject, type DockAction } from './model';
  import './navigation-dock.css';

  // A native app adapter may opt into the animated destination exit. The web
  // keeps the picker intact while a link loads, then swaps directly to its page.
  let { modules, subjects, initial, tab, animateDestinationExit = false }: {
    modules:DockModule[]; subjects:DockSubject[]; initial:string[]; tab?:string; animateDestinationExit?:boolean;
  } = $props();
  const choices = [['icons','Icons'],['text','Text'],['both','Both']] as const;
  const catalog = $derived(Object.fromEntries(modules.map(m=>[m.id,m])));
  const groups = $derived([...new Set(modules.map(m=>m.group))]);
  let prefs: DockPrefs = $state(defaults(untrack(()=>initial)));
  let phone = $state(false), editing = $state(false), editReady = $state(false), closingEditor = $state(false), managing = $state(false), ready = false;
  let editEnter:ReturnType<typeof setTimeout>|undefined;
  // A touched dialog can return focus from a text field with native :focus-visible.
  // Keep the actual opener focused; only a real keyboard interaction paints the dock ring.
  let keyboardInput = $state(true);
  let selected = $state(-1), notice = $state('');
  type Picker = 'tools'|'papers'|'courses';
  let picker=$state<Picker|null>(null), paintedPicker=$state<Picker|null>(null), pickerSubject=$state<string|null>(null), pickerOpener:HTMLElement|null=null;
  let pickerExit:ReturnType<typeof setTimeout>|undefined;
  let destinationSwap=$state(false);
  let pickerClose:HTMLElement|null=$state(null);
  const currentSubject=$derived(subjects.find(s=>s.id===pickerSubject));
  const pickerTitle=$derived(paintedPicker==='tools'?(currentSubject?currentSubject.name+' tools':'Tools'):paintedPicker==='papers'?'Past Papers':'Courses');
  const expanded=$derived(editing||picker!==null);
  let frame:HTMLElement, dock:HTMLElement, editor:HTMLElement=$state()!, done:HTMLElement|null=$state(null), top:HTMLElement=$state()!;
  let opener:HTMLElement|null=null, madeInert:{el:HTMLElement; prior:boolean}[]=[];
  let lastTap={id:'',at:0};
  let routeTab = untrack(()=>tab ?? '');
  let active = $state(untrack(()=>tab ?? ''));
  const ids = $derived(prefs.pages[prefs.page] ?? []);
  const slots = $derived(ids.map(id=>catalog[id]).filter(Boolean));
  const paged = $derived(prefs.dots && prefs.pages.length>1);
  const dotsVisible = $derived(paged && !expanded && !paintedPicker && !closingEditor);
  $effect(()=>{if(phone)document.body.toggleAttribute('data-nav-paged',paged);else document.body.removeAttribute('data-nav-paged');});
  const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches || document.documentElement.dataset.motion==='reduced';
  function save(next:DockPrefs=prefs) { prefs=next; if(ready) store.set(NAV_KEY,$state.snapshot(prefs)); }
  function routeActive() {
    const selected=routeSelection(prefs,modules,routeTab,location.pathname,location.hash,store.get('navigation-dock-route',''));
    active=selected.active;
    if(selected.prefs!==prefs)save(selected.prefs);
    if(store.get('navigation-dock-route','')!==selected.route)store.set('navigation-dock-route',selected.route);
  }
  onMount(()=>{
    prefs=normalize(store.get<unknown>(NAV_KEY,null),modules.map(m=>m.id),initial); ready=true; routeActive(); save();
    // The static rail remains visible until this actual island has its saved
    // layout, including the route's page/active module. Never animate from SSR defaults.
    const root=document.documentElement;
    if(root.hasAttribute('data-nav-boot'))void tick().then(()=>{
      if(!dock?.isConnected)return;
      dock.getBoundingClientRect();
      const first=document.querySelector<HTMLElement>('[data-nav-boot-rail]');
      const focused=first?.contains(document.activeElement)?document.activeElement?.getAttribute('aria-label'):null;
      if(first)first.hidden=true;
      root.removeAttribute('data-nav-boot');
      if(focused)[...dock.querySelectorAll<HTMLElement>('.nav-slot')].find(el=>el.getAttribute('aria-label')===focused)?.focus({preventScroll:true});
    });
    const stop=watchNextPhone(on=>{phone=on;if(!on&&editing)closeEditor();});
    const open=(e:Event)=>openEditor((e as CustomEvent<HTMLElement>).detail);
    window.addEventListener('arsenal-edit-navigation',open);
    const pointer=()=>{keyboardInput=false;};
    const inputKey=(e:KeyboardEvent)=>{if(['Tab','Enter',' ','Escape','ArrowLeft','ArrowRight','ArrowUp','ArrowDown','Home','End'].includes(e.key))keyboardInput=true;};
    window.addEventListener('pointerdown',pointer,true);
    window.addEventListener('keydown',inputKey,true);
    const keys=(e:KeyboardEvent)=>{
      if(picker&&e.key==='Escape'){e.preventDefault();closePicker();return;}
      if(!editing)return;
      if(e.key==='Escape'){e.preventDefault();closeEditor();}
      if(e.key==='Tab'){
        const all=[...(top?.querySelectorAll<HTMLElement>('button:not(:disabled),[href]')??[]),...(dock?.querySelectorAll<HTMLElement>('button:not(:disabled),[href]')??[])].filter(el=>el.getClientRects().length && !el.closest('[inert]'));
        if(!all.length)return;
        if(e.shiftKey&&document.activeElement===all[0]){e.preventDefault();all.at(-1)?.focus();}
        else if(!e.shiftKey&&document.activeElement===all.at(-1)){e.preventDefault();all[0].focus();}
      }
    };
    window.addEventListener('keydown',keys);
    const outside=(e:PointerEvent)=>{if(picker&&!dock?.contains(e.target as Node))closePicker(false);};
    document.addEventListener('pointerdown',outside);
    window.addEventListener('hashchange',routeActive);
    const routeSwap=(e:Event)=>{
      routeTab=(e as CustomEvent<string>).detail;
      if(editing)closeEditor();else if(animateDestinationExit)closePicker(false);else hidePickerAtRoute();
      cancelGesture();finishMotion();routeActive();
      document.body.toggleAttribute('data-nav-paged',phone&&paged);
    };
    window.addEventListener('arsenal-navigation-route',routeSwap);
    const touchMove=(e:TouchEvent)=>{if(lifting&&e.cancelable)e.preventDefault()};
    document.addEventListener('touchmove',touchMove,{passive:false});
    return ()=>{stop();window.removeEventListener('arsenal-edit-navigation',open);window.removeEventListener('keydown',keys);window.removeEventListener('pointerdown',pointer,true);window.removeEventListener('keydown',inputKey,true);document.removeEventListener('pointerdown',outside);window.removeEventListener('hashchange',routeActive);window.removeEventListener('arsenal-navigation-route',routeSwap);document.removeEventListener('touchmove',touchMove);delete document.body.dataset.navPaged;unshade();cancelGesture();finishMotion();clearTimeout(pickerExit);clearTimeout(editEnter);};
  });
  async function openEditor(from?:HTMLElement) {
    if(!phone||editing||!dock?.getClientRects().length||document.documentElement.hasAttribute('data-ex-open'))return;
    closePicker(false);clearTimeout(pickerExit);paintedPicker=null;pickerSubject=null;opener=from??document.activeElement as HTMLElement;
    editing=true;closingEditor=false;editReady=reduced();managing=false;selected=-1;
    clearTimeout(editEnter);if(!editReady)editEnter=setTimeout(()=>{editReady=true;},440);
    madeInert=[...document.querySelectorAll<HTMLElement>('.canvas,.contrib-banner,.skip')].map(el=>({el,prior:el.inert}));
    for(const {el} of madeInert)el.inert=true;
    document.body.dataset.navEditing='';
    await tick();done?.focus({preventScroll:true});
  }
  function unshade(){for(const {el,prior} of madeInert)el.inert=prior;madeInert=[];delete document.body.dataset.navEditing;}
  async function closeEditor(){clearTimeout(editEnter);editReady=false;closingEditor=!reduced();if(closingEditor)editEnter=setTimeout(()=>{closingEditor=false;},440);cancelGesture();finishMotion();save(pruneDraft(prefs,initial));editing=false;managing=false;selected=-1;unshade();await tick();opener?.focus({preventScroll:true});}
  function pick(id:string){
    const from=ids.indexOf(id);
    if(from>=0){selected=from;return;}
    if(selected<0&&ids.length>=MAX_SLOTS){notice='Select a shortcut to replace it first.';return;}
    save(placeModule(prefs,id,selected<0?ids.length:selected));selected=-1;
  }
  function remove(i:number){const next=removeSlot(prefs,i);if(next===prefs)notice='Keep at least one shortcut.';else save(next);selected=-1;lastTap.at=0;}
  function slotTap(i:number,id:string,keyboard=false){const now=Date.now();if(!keyboard&&lastTap.id===id&&now-lastTap.at<400){remove(i);return;}selected=i;lastTap={id,at:keyboard?0:now};}
  function newPage(){const next=addPage(prefs);if(next!==prefs){save(next);managing=false;selected=-1;}}
  function selectPage(i:number,fromManager=false){if(picker)closePicker(false);if(fromManager)managing=false;if(i===prefs.page||i<0||i>=prefs.pages.length)return;finishMotion();startMotion(i,i>prefs.page?1:-1);settleMotion(true);}
  function reorderPage(from:number,to:number){save(movePage(prefs,from,to));}
  // Page motion: freeze the painted current width at recognition, then track only movement after recognition.
  type Motion={from:string[];to:string[];index:number;dir:number;start:number;target:number;p:number;valid:boolean};
  let motion:Motion|null=$state(null),raf=0;
  function widthFor(count:number){return Math.min(frame?.clientWidth??320,railWidth(count,prefs.display));}
  function startMotion(i:number,dir:number){finishMotion();const valid=i>=0&&i<prefs.pages.length;const start=dock.getBoundingClientRect().width;motion={from:[...ids],to:valid?[...prefs.pages[i]]:[],index:valid?i:prefs.page,dir,start,target:expanded?start:valid?widthFor(prefs.pages[i].length):start,p:0,valid};}
  function finishMotion(){cancelAnimationFrame(raf);motion=null;}
  function settleMotion(commit:boolean){if(!motion)return;const m=motion,start=m.p,end=commit&&m.valid?1:0;if(end){selected=-1;lastTap.at=0;save({...prefs,page:m.index});}if(reduced()){finishMotion();return;}const at=performance.now();const draw=(t:number)=>{if(motion!==m)return;const u=Math.min(1,(t-at)/240);m.p=start+(end-start)*(1-(1-u)**3);if(u<1)raf=requestAnimationFrame(draw);else finishMotion();};raf=requestAnimationFrame(draw);}
  const paintedWidth=$derived.by(()=>{const m=motion;return m?m.start+(m.target-m.start)*m.p:null;});
  const slideDistance=$derived.by(()=>{const m=motion;return m?(m.start+m.target)/2:0;});
  // One gesture per pointer: quick horizontal swipe, deliberate hold for editing, or a plain tap.
  type Gesture={id:number;kind:'slot'|'module'|'page';index:number;module?:string;x:number;y:number;target:HTMLElement;at:number;origin:number;swiping:boolean;held:boolean;moved:boolean;timer?:ReturnType<typeof setTimeout>};
  let gesture:Gesture|null=null, lifting=$state(false), pressing=$state(false), ghost=$state<{kind:'page'|'module';id?:string;page?:number;x:number;y:number;width:number;offsetX?:number;offsetY?:number}|null>(null), dropIndex=$state(-1), dropRemove=$state(false), sourcePage=$state(-1), suppressClick=false;
  function down(e:PointerEvent,kind:Gesture['kind'],index:number,id?:string){if(e.button!==0)return;cancelGesture();finishMotion();suppressClick=false;const target=e.currentTarget as HTMLElement;const g:Gesture={id:e.pointerId,kind,index,module:id,x:e.clientX,y:e.clientY,target,at:performance.now(),origin:0,swiping:false,held:false,moved:false};gesture=g;if(!editing)return;pressing=true;g.timer=setTimeout(()=>{if(gesture!==g||g.moved)return;g.held=true;lifting=true;sourcePage=kind==='page'?index:-1;const r=target.closest<HTMLElement>('.nav-page-preview')?.getBoundingClientRect()??target.getBoundingClientRect();ghost={kind:kind==='page'?'page':'module',id,page:index,x:kind==='page'?r.x:e.clientX,y:kind==='page'?r.y:e.clientY,width:kind==='page'?r.width:110,offsetX:kind==='page'?e.clientX-r.x:0,offsetY:kind==='page'?e.clientY-r.y:0};try{target.setPointerCapture(e.pointerId);}catch{}},220);}
  function move(e:PointerEvent){const g=gesture;if(!g||g.id!==e.pointerId)return;const dx=e.clientX-g.x,dy=e.clientY-g.y;
    if(Math.hypot(dx,dy)>8){g.moved=true;clearTimeout(g.timer);}
    if(g.held){if(ghost){ghost.x=e.clientX-(ghost.offsetX??0);ghost.y=e.clientY-(ghost.offsetY??0);}
      if(g.kind==='page'){
        const rows=[...editor.querySelectorAll<HTMLElement>('[data-page-row]')];const er=editor.getBoundingClientRect();dropIndex=rows.length&&e.clientX>=er.left&&e.clientX<=er.right&&e.clientY>=er.top&&e.clientY<=er.bottom?rows.reduce((best,r,i)=>Math.abs(r.getBoundingClientRect().y+r.offsetHeight/2-e.clientY)<Math.abs(rows[best].getBoundingClientRect().y+rows[best].offsetHeight/2-e.clientY)?i:best,0):-1;
        const r=editor.getBoundingClientRect();if(e.clientY>r.bottom-24)editor.scrollTop+=8;else if(e.clientY<r.top+24)editor.scrollTop-=8;
      }else{
        const hit=document.elementFromPoint(e.clientX,e.clientY)?.closest<HTMLElement>('[data-nav-slot]');
        dropIndex=hit?Number(hit.dataset.navSlot):-1;
        const r=dock.querySelector('.nav-rail-viewport')!.getBoundingClientRect();
        dropRemove=g.kind==='slot'&&!hit&&(e.clientY<r.top-12||e.clientY>r.bottom+12||e.clientX<r.left-12||e.clientX>r.right+12);
      }return;}
    if(picker||g.kind!=='slot'||Math.abs(dy)>Math.abs(dx)*.8&&!g.swiping)return;
    if(!g.swiping){if(Math.abs(dx)<10)return;g.swiping=true;g.origin=dx;try{g.target.setPointerCapture(e.pointerId);}catch{}}
    const delta=dx-g.origin,dir=delta===0?(dx<0?1:-1):delta<0?1:-1;
    if(!motion||motion.dir!==dir)startMotion(prefs.page+dir,dir);
    if(motion)motion.p=Math.min(1,Math.abs(delta)/((motion.start+motion.target)/2))*(motion.valid?1:.15);
  }
  function up(e:PointerEvent){const g=gesture;if(!g||g.id!==e.pointerId)return;const dx=e.clientX-g.x;const wasSwipe=g.swiping,wasHeld=g.held,drop=dropIndex,removeOut=dropRemove;clearTimeout(g.timer);cancelGesture();
    if(wasSwipe){suppressClick=true;if(motion)settleMotion(motion.valid&&(motion.p>.27||Math.abs(dx)>(motion.start+motion.target)*.18||(Math.abs(dx)/Math.max(performance.now()-g.at,1)>.45&&Math.abs(dx)>30)));return;}
    if(wasHeld){suppressClick=true;if(g.kind==='page'&&drop>=0)reorderPage(g.index,drop);else if(removeOut)remove(g.index);else if(drop>=0&&g.module)save(placeModule(prefs,g.module,drop));return;}
    if(g.moved){suppressClick=true;return;}
    if(editing&&g.module){suppressClick=true;if(g.kind==='slot')slotTap(g.index,g.module);else pick(g.module);}
  }
  function cancelGesture(){if(gesture)clearTimeout(gesture.timer);gesture=null;lifting=false;pressing=false;ghost=null;dropIndex=-1;dropRemove=false;sourcePage=-1;}
  function cancelled(){cancelGesture();if(motion)settleMotion(false);}
  function clickLink(e:MouseEvent){if(suppressClick){e.preventDefault();suppressClick=false;}else if(picker)destinationClick(e);}
  function destinationClick(e:MouseEvent){
    if(e.defaultPrevented||e.button!==0||e.metaKey||e.ctrlKey||e.shiftKey||e.altKey)return;
    const url=new URL((e.currentTarget as HTMLAnchorElement).href,location.href);
    const samePage=url.origin===location.origin&&url.pathname===location.pathname&&url.search===location.search;
    if(animateDestinationExit)void closePicker(samePage);
    // Same-page links never trigger a soft-navigation swap. Dismiss instantly
    // and return focus, rather than leaving a no-op selection open.
    else if(samePage)void hidePickerAtRoute(true);
  }
  async function activate(m:DockModule,e:MouseEvent){
    if(suppressClick){e.preventDefault();suppressClick=false;return;}
    if(m.action==='search'||m.action==='booklet'){
      closePicker(false);(e.currentTarget as HTMLElement).focus({preventScroll:true});
      window.dispatchEvent(m.action==='search'?new CustomEvent('arsenal-cmd'):new CustomEvent('arsenal-booklet',{detail:'open'}));return;
    }
    if(!m.action)return;
    if(picker===m.action){closePicker();return;}
    finishMotion();clearTimeout(pickerExit);pickerOpener=e.currentTarget as HTMLElement;picker=paintedPicker=m.action;pickerSubject=null;
    await tick();pickerClose?.focus({preventScroll:true});
  }
  // The rail can change into its editing controls only once the real drawer
  // transition finishes; a timer is just a fallback if the transition is canceled.
  function dockSettled(e:TransitionEvent){
    if(e.target!==dock||e.propertyName!=='height')return;
    if(editing&&!editReady){clearTimeout(editEnter);editReady=true;}
    if(!editing&&closingEditor){clearTimeout(editEnter);closingEditor=false;}
    if(!picker&&paintedPicker){clearTimeout(pickerExit);paintedPicker=null;pickerSubject=null;}
  }
  async function hidePickerAtRoute(restore=false){
    if(!paintedPicker)return;
    // A web route commit is not a drawer dismissal: no second motion track.
    // Real navigation already moves focus to the new page; only a same-page
    // choice returns it to the opener.
    const from=pickerOpener;
    clearTimeout(pickerExit);destinationSwap=true;
    picker=null;paintedPicker=null;pickerSubject=null;pickerOpener=null;
    await tick();
    // Apply the settled geometry with transitions disabled before rearming
    // ordinary picker motion (including an immediate reopen).
    dock?.getBoundingClientRect();
    destinationSwap=false;
    if(restore)from?.focus({preventScroll:true});
  }
  async function closePicker(restore=true){
    if(!picker)return;
    picker=null;
    // Like the persistent drawer, keep the outgoing surface painted but inert
    // until the closing geometry has settled. A fresh open cancels this exit.
    clearTimeout(pickerExit);
    const finish=()=>{paintedPicker=null;pickerSubject=null;};
    if(reduced())finish();else pickerExit=setTimeout(finish,440);
    await tick();if(restore)pickerOpener?.focus({preventScroll:true});
  }
  async function toolsSubject(s:DockSubject){pickerSubject=s.id;await tick();(dock.querySelector<HTMLElement>('.nav-picker-list a')??dock.querySelector<HTMLElement>('[aria-label="Back to subjects"]'))?.focus({preventScroll:true});}
  async function backToSubjects(){pickerSubject=null;await tick();dock.querySelector<HTMLElement>('.nav-picker-subjects button')?.focus({preventScroll:true});}
  function keyboardPage(e:KeyboardEvent){if(e.key==='ArrowLeft'||e.key==='ArrowRight'){e.preventDefault();selectPage(prefs.page+(e.key==='ArrowLeft'?-1:1));}}
</script>

{#snippet moduleFace(m:DockModule, show:DisplayMode)}
  {#if show!=='text'}<ModuleIcon path={m.icon}/>{/if}
  {#if show!=='icons'}<span>{m.short}</span>{/if}
{/snippet}
{#snippet visualRail(list:string[],w:number,offset:number)}
  <div class="nav-visual-rail" style:width={Math.max(0,w-2)+'px'} style:transform={'translateX(calc(-50% + '+offset+'px))'} aria-hidden="true" inert>
    {#each list as id}{@const m=catalog[id]}{#if m}<span class="nav-slot" class:chosen={!editing&&active===id} class:edit-slot={editing}>{@render moduleFace(m,editing?'both':prefs.display)}</span>{/if}{/each}
    {#if editing&&list.length<MAX_SLOTS}<span class="nav-slot edit-slot add-slot"><Icon name="plus"/></span>{/if}
  </div>
{/snippet}

{#if phone}
  <div class="nav-edit-shade" class:active={editing} aria-hidden="true"></div>
  <section class="nav-edit-top" class:active={editing} inert={!editing} bind:this={top} aria-label="Navigation display">
    <div class="nav-top-line"><small class="nav-display-label">Show in navigation</small><Switch checked={prefs.dots} onCheckedChange={dots=>save({...prefs,dots})}>Page dots</Switch></div>
    <small>{prefs.pages.length<2?'Page dots appear for two or more pages.':prefs.dots?'Preview: dots above the navigation.':'Preview: dots hidden; swipe to change pages.'}</small>
    <ToggleGroup.Root label="Show in navigation" value={prefs.display} options={choices} onValueChange={display=>save({...prefs,display})}/>
  </section>
{/if}
<div class="nav-dock-frame" class:editing class:paged class:destination-swap={destinationSwap} bind:this={frame} data-nav-dock data-nav-route-tab={tab??''}>
  <nav class="nav-dock app-tabbar" aria-label="App navigation" bind:this={dock} data-display={prefs.display} class:editing class:choosing={picker!==null} class:pressing class:lifting class:swiping={!!motion} class:edit-ready={editReady} class:pointer-input={!keyboardInput} ontransitionend={dockSettled}
    style:--nav-painted-width={(paintedWidth??railWidth(ids.length,prefs.display))+'px'}
    style:--nav-rest-width={railWidth(ids.length,prefs.display)+'px'}
    style:width={paintedWidth!==null?paintedWidth+'px':expanded?'min(100%,420px)':`min(100%, ${railWidth(ids.length,prefs.display)}px)`}>
    <div class="nav-rail-viewport" class:swiping={!!motion}>
      <!-- svelte-ignore a11y_no_noninteractive_element_interactions (Left/Right navigate the pages while the group or a shortcut has focus.) -->
      <div class="nav-rail" role="group" tabindex="0" inert={editing&&!editReady} aria-label={'Navigation page '+(prefs.page+1)+' of '+prefs.pages.length} onkeydown={keyboardPage}>
        {#each slots as m,i (m.id)}
          {#if editing&&editReady}
            <button type="button" class="nav-slot edit-slot" class:picked={selected===i} class:drop={dropIndex===i&&!dropRemove} aria-label={moduleLabel(m)} aria-pressed={selected===i} data-nav-slot={i}
              onpointerdown={e=>down(e,'slot',i,m.id)} onpointermove={move} onpointerup={up} onpointercancel={cancelled}
              onclick={e=>{if(e.detail===0)slotTap(i,m.id,true)}} onkeydown={e=>{if(e.key==='Delete'){e.preventDefault();remove(i)}}}>
              {@render moduleFace(m,'both')}
            </button>
          {:else if m.href}
            <a class="nav-slot" class:chosen={active===m.id} href={m.href} aria-label={moduleLabel(m,prefs.display)} aria-current={active===m.id?'page':undefined}
              onpointerdown={e=>down(e,'slot',i,m.id)} onpointermove={move} onpointerup={up} onpointercancel={cancelled} onclick={clickLink}>
              {@render moduleFace(m,prefs.display)}
            </a>
          {:else}
            <button type="button" class="nav-slot" class:chosen={active===m.id||picker===m.action} aria-label={moduleLabel(m,prefs.display)}
              aria-haspopup={m.action==='search'||m.action==='booklet'?'dialog':undefined}
              aria-expanded={m.action==='tools'||m.action==='papers'||m.action==='courses'?picker===m.action:undefined}
              onpointerdown={e=>down(e,'slot',i,m.id)} onpointermove={move} onpointerup={up} onpointercancel={cancelled} onclick={e=>activate(m,e)}>
              {@render moduleFace(m,prefs.display)}
            </button>
          {/if}
        {/each}
        {#if editing&&editReady&&slots.length<MAX_SLOTS}<button class="nav-slot edit-slot add-slot" class:drop={dropIndex===slots.length} data-nav-slot={slots.length} aria-label="Add a shortcut" onclick={()=>selected=-1}><Icon name="plus"/></button>{/if}
      </div>
      {#if motion}
        {@render visualRail(motion.from,motion.start,-motion.dir*slideDistance*motion.p)}
        {#if motion.valid}{@render visualRail(motion.to,motion.target,motion.dir*slideDistance*(1-motion.p))}{/if}
      {/if}
    </div>
    <div class="nav-panel-viewport">
    {#if paintedPicker}
      <section class="nav-picker" aria-label={pickerTitle} inert={!picker} aria-hidden={!picker}>
        <div class="nav-editor-head">
          {#if currentSubject}<Button size="sm" class="nav-icon-btn" aria-label="Back to subjects" onclick={backToSubjects}><Icon name="chevron-left"/></Button>{/if}
          <h2>{pickerTitle}</h2>
          <Button variant="primary" class="nav-done" bind:ref={pickerClose} onclick={()=>closePicker()}>Done</Button>
        </div>
        {#if paintedPicker==='tools'&&currentSubject}
          <div class="nav-picker-list">
            {#each currentSubject.tools as tool}<Button class="nav-picker-choice nav-lab-choice" href={tool.href} onclick={destinationClick}><span>{tool.title}</span><Icon name="chevron-right"/></Button>{/each}
            {#if !currentSubject.tools.length}<p class="nav-hint">No labs are available for this subject yet.</p>{/if}
          </div>
        {:else}
          <small class="nav-picker-hint">Choose a subject</small>
          <div class="nav-picker-subjects">
            {#each subjects as s}
              {#if paintedPicker==='tools'}
                <Button class="nav-picker-choice nav-subject-choice" onclick={()=>toolsSubject(s)}><ModuleIcon path={s.icon}/><span>{s.name}</span></Button>
              {:else}
                <Button class="nav-picker-choice nav-subject-choice" href={paintedPicker==='papers'?s.papersHref:s.coursesHref} onclick={destinationClick}><ModuleIcon path={s.icon}/><span>{s.name}</span></Button>
              {/if}
            {/each}
          </div>
        {/if}
      </section>
    {:else if editing}
      <section class="nav-editor" bind:this={editor} aria-label="Edit navigation">
        <div class="nav-editor-head"><h2>Your navigation</h2><div class="nav-slot-actions">
          {#if selected>=0}
          <Button size="sm" class="nav-icon-btn" aria-label="Move selected shortcut left" disabled={selected===0} onclick={()=>{save(placeModule(prefs,ids[selected],selected-1));selected--;}}><Icon name="chevron-left"/></Button>
          <Button size="sm" class="nav-icon-btn" aria-label="Move selected shortcut right" disabled={selected===ids.length-1} onclick={()=>{save(placeModule(prefs,ids[selected],selected+1));selected++;}}><Icon name="chevron-right"/></Button>
          <Button size="sm" class="nav-icon-btn" aria-label="Remove selected shortcut" onclick={()=>remove(selected)}><Icon name="trash"/></Button>
          {/if}
          <Button variant="primary" class="nav-done" bind:ref={done} onclick={closeEditor}>Done</Button>
        </div></div>
        <p class="nav-hint">Tap a shortcut to replace it, twice to remove it. Hold and drag to reorder or pull it out.</p>
        <div class="nav-page-head"><small>Page {prefs.page+1} of {prefs.pages.length}</small>
          {#if prefs.pages.length>1}<div class="nav-edit-pager" role="group" aria-label="Select navigation page">
            <Button size="sm" class="nav-icon-btn" aria-label="Previous page" disabled={prefs.page===0} onclick={()=>selectPage(prefs.page-1)}><Icon name="chevron-left"/></Button>
            <NavigationPageDots count={prefs.pages.length} current={prefs.page} labelPrefix="Edit page" onSelect={selectPage}/>
            <Button size="sm" class="nav-icon-btn" aria-label="Next page" disabled={prefs.page===prefs.pages.length-1} onclick={()=>selectPage(prefs.page+1)}><Icon name="chevron-right"/></Button>
          </div>{/if}
        </div>
        <Button size="sm" class="nav-edit-pages" aria-expanded={managing} onclick={()=>managing=!managing}>{managing?'Back to shortcuts':'Edit pages'}</Button>
        {#if managing}
          <div class="nav-page-list" aria-label="Manage navigation pages">
            <small>Hold and drag pages to reorder</small>
            {#each prefs.pages as pg,i}
              <div class="nav-page-preview" class:current={prefs.page===i} class:source={sourcePage===i} class:before={sourcePage>i&&dropIndex===i} class:after={sourcePage>=0&&sourcePage<i&&dropIndex===i} data-page-row={i}>
                <Button class="nav-icon-btn nav-page-handle" aria-label={'Reorder page '+(i+1)+'; hold and drag or use up/down'} onpointerdown={(e:PointerEvent)=>down(e,'page',i)} onpointermove={move} onpointerup={up} onpointercancel={cancelled} onkeydown={(e:KeyboardEvent)=>{if(e.key==='ArrowUp'||e.key==='ArrowDown'){e.preventDefault();reorderPage(i,i+(e.key==='ArrowUp'?-1:1));}}}><Icon name="grip"/></Button>
                <button class="nav-preview-select" aria-label={'Edit page '+(i+1)+': '+pg.map(id=>catalog[id]?.name).join(', ')} onclick={()=>selectPage(i,true)}>
                  <strong>Page {i+1}{i===prefs.page?' · Current':''}</strong>
                  <span class="nav-preview-icons">{#each pg as id}{@const m=catalog[id]}{#if m}<span><ModuleIcon path={m.icon} size={15}/><small>{m.short}</small></span>{/if}{/each}{#if !pg.length}Empty page{/if}</span>
                </button>
                <Button class="nav-icon-btn" aria-label={'Remove page '+(i+1)} disabled={!prefs.pages.some((other,j)=>j!==i&&other.length)} onclick={()=>{save(removePage(prefs,i));selected=-1;}}><Icon name="trash"/></Button>
              </div>
            {/each}
            <Button class="nav-add-page" disabled={prefs.pages.length>=MAX_PAGES||prefs.pages.some(p=>!p.length)} onclick={newPage}><Icon name="plus"/> Add page</Button>
            {#if prefs.pages.length>=MAX_PAGES}<small>Maximum {MAX_PAGES} pages</small>{:else if prefs.pages.some(p=>!p.length)}<small>Add a shortcut to the empty page first.</small>{/if}
          </div>
        {:else}
          <div class="nav-modules" aria-label="Available modules">
            {#each groups as group}<small>{group}</small><div class="nav-module-grid">
              {#each modules.filter(m=>m.group===group) as m (m.id)}
                <button class="nav-module" class:assigned={prefs.pages.some(pg=>pg.includes(m.id))} aria-label={m.name} aria-pressed={ids.includes(m.id)}
                  onpointerdown={e=>down(e,'module',-1,m.id)} onpointermove={move} onpointerup={up} onpointercancel={cancelled} onclick={e=>{if(e.detail===0)pick(m.id)}}>
                  <ModuleIcon path={m.icon} size={22}/><span>{m.name}</span>
                </button>
              {/each}
            </div>{/each}
          </div>
        {/if}
        <span class="sr" aria-live="polite">{notice}</span>
      </section>
    {/if}
    </div>
  </nav>
  {#if prefs.pages.length>1}<div class="nav-pagination" class:visible={dotsVisible} inert={!dotsVisible} aria-hidden={!dotsVisible} role="group" aria-label="Navigation pages">
    <NavigationPageDots count={prefs.pages.length} current={prefs.page} onSelect={selectPage}/>
  </div>{/if}
</div>
{#if ghost}
  <div class="nav-ghost" class:page-ghost={ghost.kind==='page'} class:remove={dropRemove} style:left={ghost.x+'px'} style:top={ghost.y+'px'} style:width={ghost.width+'px'} aria-hidden="true">
    {#if ghost.kind==='module'&&ghost.id}<ModuleIcon path={catalog[ghost.id].icon}/>{catalog[ghost.id].short}
    {:else if ghost.page!==undefined}<strong>Page {ghost.page+1}</strong><span class="nav-preview-icons">{#each prefs.pages[ghost.page]??[] as id}<ModuleIcon path={catalog[id].icon} size={18}/>{/each}</span>{/if}
  </div>
{/if}
