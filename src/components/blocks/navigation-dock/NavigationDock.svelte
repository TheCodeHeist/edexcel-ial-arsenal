<script lang="ts">
  import { onMount, tick, untrack } from 'svelte';
  import { Button } from '../../ui/button';
  import { Icon } from '../../ui/icon';
  import * as ToggleGroup from '../../ui/toggle-group';
  import { Switch } from '../../ui/switch';
  import { store } from '../../../lib/util';
  import { watchNextPhone } from '../../../lib/watchNextPhone';
  import ModuleIcon from './ModuleIcon.svelte';
  import { defaults, normalize, movePage, removePage, addPage, pruneDraft, removeSlot, placeModule, NAV_KEY, MAX_PAGES, MAX_SLOTS, type DockPrefs, type DockModule, type DisplayMode, type DockSubject, type DockAction } from './model';
  import './navigation-dock.css';

  let { modules, subjects, initial, tab, pathname }: { modules:DockModule[]; subjects:DockSubject[]; initial:string[]; tab?:string; pathname:string } = $props();
  const choices = [['icons','Icons'],['text','Text'],['both','Both']] as const;
  const catalog = $derived(Object.fromEntries(modules.map(m=>[m.id,m])));
  const groups = $derived([...new Set(modules.map(m=>m.group))]);
  let prefs: DockPrefs = $state(defaults(untrack(()=>initial)));
  let phone = $state(false), editing = $state(false), managing = $state(false), ready = false;
  let selected = $state(-1), notice = $state('');
  let picker=$state<'tools'|'papers'|'courses'|null>(null), pickerSubject=$state<string|null>(null), pickerOpener:HTMLElement|null=null;
  let pickerClose:HTMLElement|null=$state(null);
  const currentSubject=$derived(subjects.find(s=>s.id===pickerSubject));
  const pickerTitle=$derived(picker==='tools'?(currentSubject?currentSubject.name+' tools':'Tools'):picker==='papers'?'Past Papers':'Courses');
  const expanded=$derived(editing||picker!==null);
  let frame:HTMLElement, dock:HTMLElement, editor:HTMLElement=$state()!, done:HTMLElement|null=$state(null), top:HTMLElement=$state()!;
  let opener:HTMLElement|null=null, madeInert:{el:HTMLElement; prior:boolean}[]=[];
  let lastTap={id:'',at:0};
  let active = $state(untrack(()=>tab ?? ''));
  const ids = $derived(prefs.pages[prefs.page] ?? []);
  const slots = $derived(ids.map(id=>catalog[id]).filter(Boolean));
  const paged = $derived(prefs.dots && prefs.pages.length>1);
  $effect(()=>{if(phone)document.body.toggleAttribute('data-nav-paged',paged);else document.body.removeAttribute('data-nav-paged');});
  const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches || document.documentElement.dataset.motion==='reduced';
  function save(next:DockPrefs=prefs) { prefs=next; if(ready) store.set(NAV_KEY,$state.snapshot(prefs)); }
  function routeActive() {
    const exact = modules.find(m=>m.href===pathname+location.hash || m.href===pathname && !location.hash);
    const category=/\/papers(?:\/|$)/.test(pathname)?'papers':/\/courses(?:\/|$)/.test(pathname)?'courses':tab ?? '';
    const wanted=exact?.id??category;active=prefs.pages.some(pg=>pg.includes(wanted))?wanted:tab??wanted;
    const route=pathname+location.hash;
    if(store.get('navigation-dock-route','')!==route){const i=prefs.pages.findIndex(pg=>pg.includes(active));if(i>=0)save({...prefs,page:i});store.set('navigation-dock-route',route);}
  }
  onMount(()=>{
    prefs=normalize(store.get<unknown>(NAV_KEY,null),modules.map(m=>m.id),initial); ready=true; routeActive(); save();
    const stop=watchNextPhone(on=>{phone=on;if(!on&&editing)closeEditor();});
    const open=(e:Event)=>openEditor((e as CustomEvent<HTMLElement>).detail);
    window.addEventListener('arsenal-edit-navigation',open);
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
    const touchMove=(e:TouchEvent)=>{if(lifting&&e.cancelable)e.preventDefault()};
    document.addEventListener('touchmove',touchMove,{passive:false});
    return ()=>{stop();window.removeEventListener('arsenal-edit-navigation',open);window.removeEventListener('keydown',keys);document.removeEventListener('pointerdown',outside);window.removeEventListener('hashchange',routeActive);document.removeEventListener('touchmove',touchMove);delete document.body.dataset.navPaged;unshade();cancelGesture();finishMotion();};
  });
  async function openEditor(from?:HTMLElement) {
    if(!phone||editing||!dock?.getClientRects().length||document.documentElement.hasAttribute('data-ex-open'))return;
    closePicker(false);opener=from??document.activeElement as HTMLElement;
    editing=true; managing=false;selected=-1;
    madeInert=[...document.querySelectorAll<HTMLElement>('.canvas,.contrib-banner,.skip')].map(el=>({el,prior:el.inert}));
    for(const {el} of madeInert)el.inert=true;
    document.body.dataset.navEditing='';
    await tick();done?.focus({preventScroll:true});
  }
  function unshade(){for(const {el,prior} of madeInert)el.inert=prior;madeInert=[];delete document.body.dataset.navEditing;}
  async function closeEditor(){cancelGesture();finishMotion();save(pruneDraft(prefs,initial));editing=false;managing=false;selected=-1;unshade();await tick();opener?.focus({preventScroll:true});}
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
  function widthFor(count:number){return Math.min(frame?.clientWidth??320,Math.max(1,count)*(prefs.display==='icons'?44:62)+(Math.max(1,count)-1)*3+10);}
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
        dropIndex=hit?Number(hit.dataset.navSlot):-1;const r=dock.getBoundingClientRect();dropRemove=g.kind==='slot'&&(e.clientY<r.top||e.clientX<r.left||e.clientX>r.right);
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
  function clickLink(e:MouseEvent){if(suppressClick){e.preventDefault();suppressClick=false;}else if(picker)closePicker(false);}
  async function activate(m:DockModule,e:MouseEvent){
    if(suppressClick){e.preventDefault();suppressClick=false;return;}
    if(m.action==='search'||m.action==='booklet'){
      closePicker(false);(e.currentTarget as HTMLElement).focus({preventScroll:true});
      window.dispatchEvent(m.action==='search'?new CustomEvent('arsenal-cmd'):new CustomEvent('arsenal-booklet',{detail:'open'}));return;
    }
    if(!m.action)return;
    if(picker===m.action){closePicker();return;}
    finishMotion();pickerOpener=e.currentTarget as HTMLElement;picker=m.action;pickerSubject=null;
    await tick();pickerClose?.focus({preventScroll:true});
  }
  async function closePicker(restore=true){if(!picker)return;picker=null;pickerSubject=null;await tick();if(restore)pickerOpener?.focus({preventScroll:true});}
  async function toolsSubject(s:DockSubject){pickerSubject=s.id;await tick();(dock.querySelector<HTMLElement>('.nav-picker-list a')??dock.querySelector<HTMLElement>('[aria-label="Back to subjects"]'))?.focus({preventScroll:true});}
  async function backToSubjects(){pickerSubject=null;await tick();dock.querySelector<HTMLElement>('.nav-picker-subjects button')?.focus({preventScroll:true});}
  function keyboardPage(e:KeyboardEvent){if(e.key==='ArrowLeft'||e.key==='ArrowRight'){e.preventDefault();selectPage(prefs.page+(e.key==='ArrowLeft'?-1:1));}}
</script>

{#snippet moduleFace(m:DockModule, show:DisplayMode)}
  {#if show!=='text'}<ModuleIcon path={m.icon}/>{/if}
  {#if show!=='icons'}<span>{m.short}</span>{/if}
{/snippet}
{#snippet visualRail(list:string[],w:number,offset:number)}
  <div class="nav-visual-rail" style:width={w+'px'} style:transform={'translateX(calc(-50% + '+offset+'px))'} aria-hidden="true" inert>
    {#each list as id}{@const m=catalog[id]}{#if m}<span class="nav-slot" class:chosen={!editing&&active===id} class:edit-slot={editing}>{@render moduleFace(m,editing?'both':prefs.display)}</span>{/if}{/each}
    {#if editing&&list.length<MAX_SLOTS}<span class="nav-slot edit-slot add-slot"><Icon name="plus"/></span>{/if}
  </div>
{/snippet}

{#if phone}
  <div class="nav-edit-shade" class:active={editing} aria-hidden="true"></div>
  <section class="nav-edit-top" class:active={editing} inert={!editing} bind:this={top} aria-label="Navigation display">
    <div class="nav-top-line"><small class="nav-display-label">Show in navigation</small><Switch checked={prefs.dots} onCheckedChange={dots=>save({...prefs,dots})}>Page dots</Switch></div>
    <small>{prefs.pages.length<2?'Page dots appear for two or more pages.':prefs.dots?'Preview: dots below the navigation.':'Preview: dots hidden; swipe to change pages.'}</small>
    <ToggleGroup.Root label="Show in navigation" value={prefs.display} options={choices} onValueChange={display=>save({...prefs,display})}/>
  </section>
{/if}
<div class="nav-dock-frame" class:editing class:paged bind:this={frame} data-nav-dock>
  <nav class="nav-dock app-tabbar" aria-label="App navigation" bind:this={dock} data-display={prefs.display} class:editing class:choosing={picker!==null} class:pressing class:lifting class:swiping={!!motion}
    style:width={paintedWidth!==null?paintedWidth+'px':expanded?'min(100%,420px)':`min(100%, ${Math.max(1,ids.length)*(prefs.display==='icons'?44:62)+(Math.max(1,ids.length)-1)*3+10}px)`}>
    <div class="nav-rail-viewport" class:swiping={!!motion}>
      <!-- svelte-ignore a11y_no_noninteractive_element_interactions (Left/Right navigate the pages while the group or a shortcut has focus.) -->
      <div class="nav-rail" role="group" tabindex="0" aria-label={'Navigation page '+(prefs.page+1)+' of '+prefs.pages.length} onkeydown={keyboardPage}>
        {#each slots as m,i (m.id)}
          {#if editing}
            <button type="button" class="nav-slot edit-slot" class:picked={selected===i} class:drop={dropIndex===i&&!dropRemove} aria-label={m.name} aria-pressed={selected===i} data-nav-slot={i}
              onpointerdown={e=>down(e,'slot',i,m.id)} onpointermove={move} onpointerup={up} onpointercancel={cancelled}
              onclick={e=>{if(e.detail===0)slotTap(i,m.id,true)}} onkeydown={e=>{if(e.key==='Delete'){e.preventDefault();remove(i)}}}>
              {@render moduleFace(m,'both')}
            </button>
          {:else if m.href}
            <a class="nav-slot" class:chosen={active===m.id} href={m.href} aria-label={m.name} aria-current={active===m.id?'page':undefined}
              onpointerdown={e=>down(e,'slot',i,m.id)} onpointermove={move} onpointerup={up} onpointercancel={cancelled} onclick={clickLink}>
              {@render moduleFace(m,prefs.display)}
            </a>
          {:else}
            <button type="button" class="nav-slot" class:chosen={active===m.id||picker===m.action} aria-label={m.name}
              aria-haspopup={m.action==='search'||m.action==='booklet'?'dialog':undefined}
              aria-expanded={m.action==='tools'||m.action==='papers'||m.action==='courses'?picker===m.action:undefined}
              onpointerdown={e=>down(e,'slot',i,m.id)} onpointermove={move} onpointerup={up} onpointercancel={cancelled} onclick={e=>activate(m,e)}>
              {@render moduleFace(m,prefs.display)}
            </button>
          {/if}
        {/each}
        {#if editing&&slots.length<MAX_SLOTS}<button class="nav-slot edit-slot add-slot" class:drop={dropIndex===slots.length} data-nav-slot={slots.length} aria-label="Add a shortcut" onclick={()=>selected=-1}><Icon name="plus"/></button>{/if}
      </div>
      {#if motion}
        {@render visualRail(motion.from,motion.start,-motion.dir*slideDistance*motion.p)}
        {#if motion.valid}{@render visualRail(motion.to,motion.target,motion.dir*slideDistance*(1-motion.p))}{/if}
      {/if}
    </div>
    {#if picker}
      <section class="nav-picker" aria-label={pickerTitle}>
        <div class="nav-editor-head">
          {#if currentSubject}<Button size="sm" class="nav-icon-btn" aria-label="Back to subjects" onclick={backToSubjects}><Icon name="chevron-left"/></Button>{/if}
          <h2>{pickerTitle}</h2>
          <Button variant="primary" class="nav-done" bind:ref={pickerClose} onclick={()=>closePicker()}>Done</Button>
        </div>
        {#if picker==='tools'&&currentSubject}
          <div class="nav-picker-list">
            {#each currentSubject.tools as tool}<Button href={tool.href} onclick={()=>closePicker(false)}>{tool.title}<Icon name="chevron-right"/></Button>{/each}
            {#if !currentSubject.tools.length}<p class="nav-hint">No labs are available for this subject yet.</p>{/if}
          </div>
        {:else}
          <small class="nav-picker-hint">Choose a subject</small>
          <div class="nav-picker-subjects">
            {#each subjects as s}
              {#if picker==='tools'}
                <Button onclick={()=>toolsSubject(s)}><ModuleIcon path={s.icon}/>{s.name}</Button>
              {:else}
                <Button href={picker==='papers'?s.papersHref:s.coursesHref} onclick={()=>closePicker(false)}><ModuleIcon path={s.icon}/>{s.name}</Button>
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
            {#each prefs.pages as _,i}<button class="nav-dot" aria-label={'Edit page '+(i+1)} aria-current={prefs.page===i} onclick={()=>selectPage(i)}><i></i></button>{/each}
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
            {#if prefs.pages.length>=MAX_PAGES}<small>Maximum 3 pages</small>{:else if prefs.pages.some(p=>!p.length)}<small>Add a shortcut to the empty page first.</small>{/if}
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
  </nav>
  {#if prefs.pages.length>1}<div class="nav-pagination" class:visible={paged} inert={expanded||!paged} aria-hidden={expanded||!paged} role="group" aria-label="Navigation pages">
    {#each prefs.pages as _,i}<button class="nav-dot" aria-label={'Page '+(i+1)} aria-current={prefs.page===i} onclick={()=>selectPage(i)}><i></i></button>{/each}
  </div>{/if}
</div>
{#if ghost}
  <div class="nav-ghost" class:page-ghost={ghost.kind==='page'} class:remove={dropRemove} style:left={ghost.x+'px'} style:top={ghost.y+'px'} style:width={ghost.width+'px'} aria-hidden="true">
    {#if ghost.kind==='module'&&ghost.id}<ModuleIcon path={catalog[ghost.id].icon}/>{catalog[ghost.id].short}
    {:else if ghost.page!==undefined}<strong>Page {ghost.page+1}</strong><span class="nav-preview-icons">{#each prefs.pages[ghost.page]??[] as id}<ModuleIcon path={catalog[id].icon} size={18}/>{/each}</span>{/if}
  </div>
{/if}
