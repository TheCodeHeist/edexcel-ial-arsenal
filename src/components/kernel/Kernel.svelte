<script lang="ts">
  /* Kernel, the AI helper: the floating bubble and the panel it opens. A right-hand sidebar on wide screens (the page
     makes room for it, so a past-paper question stays readable beside the chat), a full-screen sheet on phones.
     Every AI interaction on the site lands here: "Ask Kernel" on a question opens that question's chat.
     Mounted once per page (Base.astro, Sim.astro); state lives in src/lib/kernel/store.svelte.ts. */
  import { onMount, tick, untrack } from 'svelte';
  import '../../styles/kernel.css';
  import {
    kernel, initKernel, currentChat, closeKernel, openKernel, newChat, selectChat, deleteChat, undeleteChat, rememberHere, send, stop, retry,
    listenForAsks, allowanceSummary, refreshAccount, type KChat,
  } from '../../lib/kernel/store.svelte';
  import { getAI, onAI, keyReady, keyService, puterSignIn, transcribe, type Provider } from '../../lib/ai';
  import { handoffCover, handoffPrompt, listenForElsewhere } from '../../lib/kernel/handoff';
  import AskElsewhere from './AskElsewhere.svelte';
  import {
    getVoiceMode, hasLive, canRecord, markLiveBroken, record, toSpeech16k, toWav, isSilent, onDevice,
    MAX_SECONDS, WHISPER_MB, type Recording,
  } from '../../lib/kernel/voice';
  import { store } from '../../lib/util';
  import { getLayout, mapHrefToLayout } from '../../lib/layoutChoice';
  import { onScreen } from '../../lib/kernel/view';
  import KernelSettings from './KernelSettings.svelte';

  let render = $state<((s: string) => string) | null>(null);
  let provider = $state<Provider>('puter');
  let hasKey = $state(false);
  let keyName = $state('');
  let photo = $state<Blob | null>(null);
  let photoUrl = $state('');
  let signingIn = $state(false);
  let signInMsg = $state('');
  let scroller = $state<HTMLElement>();
  let input = $state<HTMLTextAreaElement>();
  let fileIn = $state<HTMLInputElement>();
  /* Voice typing. Two ways in, one mic button, and the student still presses send:
     - live: the browser's own dictation (Web Speech API) writes as you talk. Chrome, Edge, Safari, Android.
     - recorded: tap, speak, tap again; then the student's own Puter account or Gemini key transcribes it, or (the
       "On this device" setting) Whisper running in this browser. Any browser that can record, Firefox and Vivaldi too.
     The live way is used when the browser has it and the setting is Automatic. Recording code: lib/kernel/voice.ts. */
  type Rec = {
    lang: string; continuous: boolean; interimResults: boolean;
    onresult: ((e: { results: ArrayLike<{ isFinal: boolean; 0: { transcript: string } }> }) => void) | null;
    onerror: ((e: { error: string }) => void) | null;
    onend: (() => void) | null;
    start(): void; stop(): void; abort(): void;
  };
  let canTalk = $state(false);
  let listening = $state(false);    // the mic is on (live or recording)
  let transcribing = $state(false); // a recording is being turned into text
  let micMsg = $state('');          // a problem
  let micNote = $state('');         // what's happening
  let rec: Rec | null = null;
  let recording: Recording | null = null;
  let voiceRun = 0;                 // bumped on every start and send, so a late result for an old recording is dropped
  let transcribeAbort: AbortController | null = null;
  /* The voice-message bar shown in place of the text box while recording, and while that recording is transcribed:
     a timer and a waveform of the last few seconds, newest bar on the right. Not used for live dictation. */
  const BARS = 44;
  const flat = () => Array<number>(BARS).fill(0);
  let recBar = $state(false);
  let levels = $state<number[]>(flat());
  let recSecs = $state(0);
  const clock = (t: number) => `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`;
  function meter(r: Recording) {
    const t0 = performance.now();
    let last = 0;
    const step = (now: number) => {
      if (recording !== r) return;
      if (now - last >= 70) { last = now; levels = [...levels.slice(1 - BARS), r.level()]; recSecs = Math.floor((now - t0) / 1000); }
      requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }
  const MIC_ERR: Record<string, string> = {
    'not-allowed': 'Microphone access is blocked. Allow it in your browser’s site settings to use voice typing.',
    'service-not-allowed': 'Voice typing isn’t available in this browser.',
    'audio-capture': 'No microphone found.',
    network: 'You’re offline. Voice typing needs an internet connection in this browser.',
    'language-not-supported': 'Voice typing doesn’t support your language setting.',
  };
  const spaced = (d: string) => (d && !/\s$/.test(d) ? d + ' ' : d);

  function talk() {
    if (transcribing) return;
    if (listening) { stopTalk(); return; }
    micMsg = ''; micNote = '';
    if (getVoiceMode() === 'auto' && hasLive()) listen(); else startRecording();
  }
  /* Android browsers (Chrome, Vivaldi, Samsung…) misbehave in continuous mode: every phrase comes back as a growing
     pile of results ("what is", "what is an", "what is an algorithm"), and a word corrected mid-phrase can't be
     untangled from that. So on Android each session takes one utterance, which arrives once and already corrected,
     and the next session starts when it ends. Elsewhere one continuous session runs until the student stops it. */
  const ANDROID = typeof navigator !== 'undefined' && /Android/i.test(navigator.userAgent);
  function listen() {
    const W = window as unknown as { SpeechRecognition?: new () => Rec; webkitSpeechRecognition?: new () => Rec };
    const R = W.SpeechRecognition ?? W.webkitSpeechRecognition;
    if (!R) return;
    const base = spaced(kernel.draft);
    const r = new R();
    let again = ANDROID; // restart after this utterance, unless something says otherwise
    r.lang = navigator.language || 'en-GB';
    r.continuous = !ANDROID;
    r.interimResults = true;
    r.onresult = (e) => {
      // Within a session each result is a separate piece (or, on Android, the one utterance being revised).
      let text = '';
      if (ANDROID) text = e.results[e.results.length - 1]?.[0].transcript.trim() ?? '';
      else for (let i = 0; i < e.results.length; i++) text += e.results[i][0].transcript;
      kernel.draft = base + text.trim();
      tick().then(grow);
    };
    r.onerror = (e) => {
      if (e.error === 'network' && navigator.onLine) {
        /* Online but "network": a Chromium build without Google's speech service (Vivaldi, Brave, Opera, plain
           Chromium…). Its live dictation can never work, so remember that and record instead from now on. */
        markLiveBroken();
        again = false;
        if (canRecord()) {
          rec = null; // so this session's end doesn't switch the mic off under the recording
          startRecording('This browser can’t do live voice typing, so Kernel is recording you instead. Tap the mic again when you’re done.');
          return;
        } else { micMsg = 'Voice typing doesn’t work in this browser. Try Google Chrome, Edge or Safari.'; canTalk = false; }
      } else if (MIC_ERR[e.error]) micMsg = MIC_ERR[e.error];
      // Silence ends voice typing (no endless restart beeps); real errors stop it too.
      if (e.error !== 'aborted') again = false;
    };
    r.onend = () => {
      if (rec !== r) return; // stopped by the student, a send, or the panel closing
      if (again) { listen(); return; }
      rec = null; listening = false;
    };
    try { r.start(); rec = r; listening = true; }
    catch { rec = null; listening = false; micMsg = 'Couldn’t start voice typing. Try again.'; }
  }

  async function startRecording(note = '') {
    const my = ++voiceRun;
    listening = true;
    try {
      const r = await record(() => { micNote = `Recording stopped at ${MAX_SECONDS / 60} minutes.`; finishRecording(); });
      if (my !== voiceRun || !listening) { r.cancel(); return; } // stopped while the browser was asking for the mic
      recording = r;
      micNote = note;
      levels = flat(); recSecs = 0; recBar = true;
      meter(r);
    } catch (e) {
      if (my === voiceRun) { listening = false; micMsg = (e as Error).message; }
    }
  }
  async function finishRecording() {
    const r = recording;
    if (!r) return;
    recording = null; listening = false; transcribing = true;
    const my = voiceRun;
    const device = getVoiceMode() === 'device';
    micNote = '';
    const ctl = (transcribeAbort = new AbortController());
    try {
      const samples = await toSpeech16k(await r.stop());
      if (isSilent(samples)) { if (my === voiceRun) micNote = 'Didn’t hear anything. Tap the mic and try again.'; return; }
      const text = device
        ? await onDevice(samples, (f) => {
            if (my === voiceRun) micNote = f < 1 ? `Downloading the voice model (once, about ${WHISPER_MB} MB): ${Math.round(f * 100)}%` : '';
          })
        : await transcribe(toWav(samples), ctl.signal);
      if (my !== voiceRun) return;
      micNote = text ? '' : 'Didn’t catch that. Try again.';
      if (text) { kernel.draft = spaced(kernel.draft) + text; await tick(); grow(); }
    } catch (e) {
      if (my === voiceRun) { micNote = ''; micMsg = (e as Error).message; }
    } finally {
      if (my === voiceRun) { transcribing = false; recBar = false; }
    }
  }

  /** Stop the mic. A recording is then transcribed; with `drop` (sending the message) everything in flight is
      thrown away instead. */
  function stopTalk(drop = false) {
    if (drop) {
      voiceRun++;
      transcribeAbort?.abort();
      recording?.cancel(); recording = null;
      transcribing = false; recBar = false; micNote = '';
    } else if (recording) { finishRecording(); return; }
    else if (listening && !rec) voiceRun++; // still waiting for microphone permission
    listening = false;
    const r = rec;
    if (!r) return;
    rec = null;
    if (drop) { r.onresult = null; r.abort(); } else r.stop();
  }

  let stick = true; // keep scrolled to the bottom while an answer streams, unless the student scrolls up

  /* Resizing (wider screens): the window is pinned bottom-right, so it grows from its left and top edges. CSS caps it
     at the viewport (minus margins), so a saved size can never push it off a smaller screen. */
  const MIN_W = 320, MIN_H = 400, GAP_X = 40, GAP_Y = 112;
  const maxW = () => innerWidth - GAP_X, maxH = () => innerHeight - GAP_Y;
  let size = $state<{ w: number; h: number } | null>(store.get('kernel-size', null));
  let resizing = $state(false);
  let panel = $state<HTMLElement>();
  const maxed = $derived(!!size && size.w >= 9999);

  function startResize(e: PointerEvent, mode: 'x' | 'y' | 'xy') {
    if (e.button !== 0 || !panel) return;
    e.preventDefault();
    const r = panel.getBoundingClientRect();
    const sx = e.clientX, sy = e.clientY, sw = r.width, sh = r.height;
    const el = e.currentTarget as HTMLElement;
    el.setPointerCapture(e.pointerId);
    resizing = true;
    const move = (ev: PointerEvent) => {
      const w = mode === 'y' ? sw : Math.round(Math.min(maxW(), Math.max(MIN_W, sw + sx - ev.clientX)));
      const h = mode === 'x' ? sh : Math.round(Math.min(maxH(), Math.max(MIN_H, sh + sy - ev.clientY)));
      size = { w, h };
    };
    const up = () => {
      resizing = false;
      el.removeEventListener('pointermove', move);
      el.removeEventListener('pointerup', up);
      el.removeEventListener('pointercancel', up);
      store.set('kernel-size', size);
    };
    el.addEventListener('pointermove', move);
    el.addEventListener('pointerup', up);
    el.addEventListener('pointercancel', up);
  }
  /** Toggle between the largest the screen allows and the size before. 9999 = "as big as it fits" (CSS clamps it). */
  let before: { w: number; h: number } | null = null;
  function toggleMax() {
    if (maxed) { size = before; before = null; }
    else { before = size; size = { w: 9999, h: 9999 }; }
    store.set('kernel-size', size);
  }

  const chat = $derived(currentChat());
  const signedIn = $derived(kernel.user !== null && kernel.user !== undefined);
  const ready = $derived(provider === 'puter' ? signedIn : hasKey);
  const allowance = $derived(provider === 'puter' ? allowanceSummary(kernel.usage) : null);

  const SUGGEST_Q = ['Explain what this question is asking', 'Give me a hint to start', 'Show a full worked solution', 'How do I get full marks?'];
  const SUGGEST = ['What can you do?', 'Find me a June 2019 physics unit 1 question on moments', 'How do I balance a redox equation?', 'When do I use the chain rule?'];
  // with a question on screen, the first suggestions are about it
  const SUGGEST_PAGE = ['Explain the question on my screen', 'Give me a hint for this question', 'What’s in this paper?', 'What can you do?'];
  let onQuestion = $state(false);
  $effect(() => { if (kernel.open) { void chat?.id; onQuestion = !!onScreen(); } });

  $effect(() => {
    if (kernel.open && !render) import('../../lib/kernel/render').then((m) => (render = (s) => m.renderKernel(s, true)), () => {});
  });
  $effect(() => { document.documentElement.classList.toggle('kx-open', kernel.open); });
  // the redesign's phone bar has its own Kernel button, which shows the same "still answering" dot
  $effect(() => { document.documentElement.classList.toggle('kx-busy', kernel.busy && !kernel.open); });
  $effect(() => { if (!kernel.open || !ready) untrack(() => stopTalk()); });
  $effect(() => {
    // follow the stream (only while open: closed, measuring the panel would force a layout as every page loads)
    if (!kernel.open) return;
    void chat?.messages.at(-1)?.text; void chat?.id; void kernel.view;
    void kernel.busy; // "Continue in another AI" appears below the answer once it is finished
    if (stick && scroller) tick().then(() => scroller && (scroller.scrollTop = scroller.scrollHeight));
  });
  $effect(() => rememberHere(kernel.current, kernel.draft));
  // a draft brought over from the last page can be more than one line
  $effect(() => { if (kernel.open && input) untrack(grow); });
  $effect(() => {
    if (kernel.open && kernel.view === 'chat' && matchMedia('(min-width: 761px)').matches) tick().then(() => input?.focus());
  });

  function onScroll() {
    if (!scroller) return;
    stick = scroller.scrollHeight - scroller.scrollTop - scroller.clientHeight < 60;
  }

  function submit() {
    if (kernel.busy) { stop(); return; }
    const t = kernel.draft;
    if (!t.trim() && !photo) return;
    stopTalk(true);
    stick = true;
    send(t, photo);
    kernel.draft = '';
    clearPhoto();
    if (input) input.style.height = '';
  }
  function keydown(e: KeyboardEvent) {
    if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); submit(); }
  }
  function grow() {
    if (!input) return;
    input.style.height = 'auto';
    input.style.height = Math.min(input.scrollHeight, 160) + 'px';
  }
  function pick(e: Event) {
    const f = (e.target as HTMLInputElement).files?.[0];
    (e.target as HTMLInputElement).value = '';
    if (!f) return;
    clearPhoto();
    photo = f;
    photoUrl = URL.createObjectURL(f);
  }
  function clearPhoto() { if (photoUrl) URL.revokeObjectURL(photoUrl); photo = null; photoUrl = ''; }

  async function signIn() {
    signingIn = true; signInMsg = '';
    try { kernel.user = await puterSignIn(); refreshAccount(); } catch (e) { signInMsg = (e as Error).message; } finally { signingIn = false; }
  }

  const when = (t: number) => {
    const d = Date.now() - t;
    if (d < 6e4) return 'just now';
    if (d < 36e5) return `${Math.floor(d / 6e4)} min ago`;
    if (d < 864e5) return `${Math.floor(d / 36e5)} h ago`;
    return new Date(t).toLocaleDateString(undefined, { day: 'numeric', month: 'short' });
  };
  /* Kernel covers a phone's whole screen, so a link to a page here closes it, or the student would see nothing happen. */
  function onLink(e: MouseEvent) {
    const a = (e.target as Element).closest?.<HTMLAnchorElement>('.kx-md a[href]');
    if (!a || a.target || e.button || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
    if (matchMedia('(max-width:600px),(max-height:500px) and (pointer:coarse)').matches) closeKernel();
  }
  // a deleted chat can be brought back until the list is left
  let gone = $state.raw<KChat | null>(null);
  $effect(() => { if (kernel.view !== 'history' || !kernel.open) gone = null; });
  const past = $derived(kernel.chats.filter((c) => c.messages.length));
  const preview = (c: KChat) => c.messages.find((m) => m.role === 'user')?.text ?? (c.context ? 'Past-paper question' : 'Empty chat');

  onMount(() => {
    initKernel();
    canTalk = hasLive() || canRecord();
    provider = getAI().provider;
    hasKey = !!keyReady();
    keyName = keyService().name;
    const offAI = onAI((s) => { provider = s.provider; hasKey = !!keyReady(s); keyName = keyService(s).name; });
    const offAsk = listenForAsks();
    const offElse = listenForElsewhere();
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape' && kernel.open) closeKernel(); };
    document.addEventListener('keydown', esc);
    return () => { stopTalk(true); offAI(); offAsk(); offElse(); document.removeEventListener('keydown', esc); document.documentElement.classList.remove('kx-open'); };
  });
</script>

<!-- takes the chat, and anything being typed, to the student's own AI app -->
{#snippet elsewhere(c: KChat)}
  <AskElsewhere label="Continue in another AI" prompt={(as) => handoffPrompt(c, as, kernel.draft)} context={c.context} cover={c.context ? handoffCover(c.context) : ''} />
{/snippet}

{#snippet sparkle()}
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
    <path d="M12 3l1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9Z" /><path d="M19 15l.8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8Z" />
  </svg>
{/snippet}

<button type="button" class="kx-fab" class:open={kernel.open} aria-expanded={kernel.open} aria-controls="kernel-panel"
  aria-label={kernel.open ? 'Close Kernel' : 'Ask Kernel, the AI helper'} title={kernel.open ? 'Close' : 'Ask Kernel (beta)'}
  onclick={() => (kernel.open ? closeKernel() : openKernel())}>
  <span class="kx-fab-i chat">{@render sparkle()}</span>
  <span class="kx-fab-i x"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" aria-hidden="true"><path d="M6 9l6 6 6-6" /></svg></span>
  {#if kernel.busy && !kernel.open}<i class="kx-fab-dot" aria-hidden="true"></i>{/if}
</button>

<div id="kernel-panel" class="kx-panel" class:open={kernel.open} class:resizing role="dialog" aria-label="Kernel, the AI helper" inert={!kernel.open}
  bind:this={panel} style:--kx-w={size ? size.w + 'px' : null} style:--kx-h={size ? size.h + 'px' : null}>
  <!-- svelte-ignore a11y_no_static_element_interactions -->
  <div class="kx-grip x" onpointerdown={(e) => startResize(e, 'x')} ondblclick={toggleMax}></div>
  <!-- svelte-ignore a11y_no_static_element_interactions -->
  <div class="kx-grip y" onpointerdown={(e) => startResize(e, 'y')} ondblclick={toggleMax}></div>
  <!-- svelte-ignore a11y_no_static_element_interactions -->
  <div class="kx-grip xy" title="Drag to resize · double-click to maximise" onpointerdown={(e) => startResize(e, 'xy')} ondblclick={toggleMax}></div>
  <header class="kx-head">
    <div class="kx-title">
      <span class="kx-logo">{@render sparkle()}<i class="kx-online" class:off={!ready} aria-hidden="true"></i></span>
      <div>
        <b>Kernel <span class="kx-beta">Beta</span></b>
        <small>{kernel.view === 'history' ? 'Your chats' : kernel.view === 'settings' ? 'Settings' : !ready ? 'Sign in to start' : kernel.busy ? 'Typing…' : 'Your AI study buddy'}</small>
      </div>
    </div>
    <div class="kx-actions">
      <button type="button" class="kx-icon-btn" title="New chat" aria-label="New chat" onclick={() => newChat()}>
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14" /></svg>
      </button>
      <button type="button" class="kx-icon-btn" class:on={kernel.view === 'history'} title="Chat history" aria-label="Chat history" aria-pressed={kernel.view === 'history'}
        onclick={() => (kernel.view = kernel.view === 'history' ? 'chat' : 'history')}>
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 12a9 9 0 1 0 3-6.7L3 8" /><path d="M3 3v5h5M12 7v5l3 2" /></svg>
      </button>
      <button type="button" class="kx-icon-btn" class:on={kernel.view === 'settings'} title="Settings" aria-label="Kernel settings" aria-pressed={kernel.view === 'settings'}
        onclick={() => (kernel.view = kernel.view === 'settings' ? 'chat' : 'settings')}>
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 21v-7M4 10V3M12 21v-9M12 8V3M20 21v-5M20 12V3M1 14h6M9 8h6M17 16h6" /></svg>
      </button>
      <button type="button" class="kx-icon-btn kx-maxbtn" title={maxed ? 'Restore size' : 'Maximise'} aria-label={maxed ? 'Restore size' : 'Maximise'} aria-pressed={maxed} onclick={toggleMax}>
        {#if maxed}
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 14h6v6M20 10h-6V4M14 10l7-7M3 21l7-7" /></svg>
        {:else}
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 3h6v6M9 21H3v-6M21 3l-7 7M3 21l7-7" /></svg>
        {/if}
      </button>
      <button type="button" class="kx-icon-btn" title="Minimise" aria-label="Close Kernel" onclick={closeKernel}>
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><path d="M6 9l6 6 6-6" /></svg>
      </button>
    </div>
  </header>

  {#if allowance}
    <div class="kx-meter" title="Puter's free allowance is monthly and doesn't roll over">
      <div class="kx-bar" class:low={allowance.share < 0.15}><i style:width="{Math.round(allowance.share * 100)}%"></i></div>
      <span>
        <b>{Math.round(allowance.share * 100)}%</b> left this month
        {#if allowance.questions !== null} · ≈ {allowance.questions} question{allowance.questions === 1 ? '' : 's'} (≈ {allowance.perDay}/day){/if}
      </span>
    </div>
  {/if}

  {#if kernel.view === 'settings'}
    <div class="kx-body"><KernelSettings /></div>
  {:else if kernel.view === 'history'}
    <div class="kx-body">
      <div role="status">
        {#if gone}
          <div class="kx-undo"><span>Deleted “{gone.title}”</span>
            <button type="button" class="btn sm" onclick={() => { if (gone) undeleteChat(gone); gone = null; }}>Undo</button></div>
        {/if}
      </div>
      {#if past.length}
        <ul class="kx-history">
          {#each past as c (c.id)}
            <li class:current={c.id === kernel.current}>
              <button type="button" class="kx-hrow" onclick={() => selectChat(c.id)}>
                <b>{c.title}</b>
                <small>{c.context && c.title !== preview(c) ? preview(c) + ' · ' : ''}{when(c.at)}</small>
              </button>
              <button type="button" class="kx-icon-btn sm" aria-label={`Delete chat: ${c.title}`} title="Delete" onclick={() => (gone = deleteChat(c.id))}>
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3" /></svg>
              </button>
            </li>
          {/each}
        </ul>
      {:else}
        <p class="kx-empty">No chats yet. Ask Kernel something, or press <b>Ask Kernel</b> on any past-paper question.</p>
      {/if}
    </div>
  {:else}
    <!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
    <div class="kx-body kx-chat" bind:this={scroller} onscroll={onScroll} onclick={onLink}>
      {#if chat?.context}
        {@const cx = chat.context}
        <div class="kx-context">
          <div class="kx-ctx-head">
            <div><b>{cx.title}</b><small>{cx.subtitle ? cx.subtitle + ' · ' : ''}{cx.marks} mark{cx.marks === 1 ? '' : 's'}</small></div>
            <a class="kx-ctx-link" href={mapHrefToLayout(cx.href, getLayout())}>Open</a>
          </div>
          <div class="kx-crops">
            {#each cx.qp as u (u)}<img src={u} alt="" loading="lazy" decoding="async" />{/each}
          </div>
          <p class="kx-fine">Kernel can see this question and its official mark scheme.</p>
        </div>
      {/if}

      {#if provider === 'puter' && kernel.user === null}
        <div class="kx-gate">
          <p><b>Sign in to use Kernel.</b> It's free: Kernel runs on your own free Puter account, so the site never pays and never sees a key.</p>
          <button type="button" class="btn primary" disabled={signingIn} onclick={signIn}>{signingIn ? 'Opening…' : 'Sign in with Puter'}</button>
          {#if signInMsg}<p class="kx-msg bad" role="alert">{signInMsg}</p>{/if}
          <button type="button" class="kx-link" onclick={() => (kernel.view = 'settings')}>Or use your own free Gemini, OpenRouter or Groq key</button>
        </div>
      {:else if provider !== 'puter' && !ready}
        <div class="kx-gate">
          <p><b>{provider === 'gemini' ? 'Add your Gemini key' : keyName === 'Another address' ? 'Add your AI service’s address' : `Add your ${keyName} key`}</b> in settings to use Kernel.</p>
          <button type="button" class="btn primary" onclick={() => (kernel.view = 'settings')}>Open settings</button>
        </div>
      {/if}

      {#if !chat || chat.messages.length === 0}
        <div class="kx-hello">
          {#if !chat?.context}
            <p class="kx-hi"><b>Hi, I'm Kernel.</b> Ask me about anything in IAL Physics, Chemistry, Biology or Maths, or send a photo of a question or your working.</p>
          {/if}
          <div class="kx-suggest">
            {#each chat?.context ? SUGGEST_Q : onQuestion ? SUGGEST_PAGE : SUGGEST as sgt (sgt)}
              <button type="button" disabled={!ready || kernel.busy} onclick={() => { stick = true; send(sgt); }}>{sgt}</button>
            {/each}
          </div>
        </div>
      {:else}
        <ol class="kx-msgs" role="log" aria-live="polite" aria-relevant="additions" aria-busy={kernel.busy} aria-label="Kernel conversation">
          {#each chat.messages as m (m.id)}
            <li class="kx-msg-row {m.role}">
              {#if m.role === 'user'}
                <div class="kx-bubble">
                  {#if m.photo}<img class="kx-photo" src={m.photo} alt="Attached" />{/if}
                  <!-- a typed answer carried in from a paper has its maths in $...$: shown set out, as on the paper page -->
                  {#if render && /\$[^$]+\$/.test(m.text)}<div class="kx-md">{@html render(m.text)}</div>{:else}<p>{m.text}</p>{/if}
                </div>
              {:else}
                <div class="kx-answer">
                  {#if m.follow}<p class="kx-follow">Carried on in {m.follow}</p>{/if}
                  {#if m.tools?.length}
                    <ul class="kx-tools" aria-label="What Kernel did">
                      {#each m.tools as t, i (i)}<li>{t}</li>{/each}
                    </ul>
                  {/if}
                  {#if m.text}
                    {#if render}<div class="kx-md">{@html render(m.text)}</div>{:else}<p class="kx-plain">{m.text}</p>{/if}
                  {:else if !m.error}
                    <span class="kx-typing" aria-label="Kernel is thinking"><i></i><i></i><i></i></span>
                  {/if}
                  {#if m.error}
                    <p class="kx-msg bad" role="alert">{m.error}</p>
                    {#if m === chat.messages.at(-1)}
                      <button type="button" class="btn" onclick={retry}>Try again</button>
                      <div class="kx-handoff">
                        <p class="kx-fine">Have Claude, ChatGPT or Gemini? Carry on there with your own account:</p>
                        {@render elsewhere(chat)}
                      </div>
                    {/if}
                  {/if}
                </div>
              {/if}
            </li>
          {/each}
        </ol>
        {#if !kernel.busy && !chat.messages.at(-1)?.error}
          <div class="kx-continue">{@render elsewhere(chat)}</div>
        {/if}
      {/if}
    </div>

    <form class="kx-composer" onsubmit={(e) => { e.preventDefault(); submit(); }}>
      {#if photoUrl}
        <div class="kx-attach"><img src={photoUrl} alt="Your attachment" /><button type="button" aria-label="Remove photo" onclick={clearPhoto}>×</button></div>
      {/if}
      <div class="kx-inputrow">
        {#if recBar}
          <button type="button" class="kx-icon-btn kx-rec-bin" title="Discard recording" aria-label="Discard recording" onclick={() => stopTalk(true)}>
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 7h16M10 11v6M14 11v6M6 7l1 12a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2l1-12M9 7V4h6v3" /></svg>
          </button>
          <div class="kx-rec" class:done={transcribing} role="status" aria-label={transcribing ? 'Transcribing your recording' : `Recording, ${clock(recSecs)}`}>
            {#if transcribing}
              <span class="kx-rec-label">Transcribing…</span>
            {:else}
              <i class="kx-rec-dot" aria-hidden="true"></i><span class="kx-rec-time">{clock(recSecs)}</span>
            {/if}
            <span class="kx-wave" aria-hidden="true">{#each levels as l, i (i)}<i style:--l={l}></i>{/each}</span>
          </div>
        {:else}
        <button type="button" class="kx-icon-btn" title="Attach a photo" aria-label="Attach a photo" disabled={!ready} onclick={() => fileIn?.click()}>
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 8h3l2-3h6l2 3h3v11H4Z" /><circle cx="12" cy="13" r="3.5" /></svg>
        </button>
        <textarea
          bind:this={input}
          bind:value={kernel.draft}
          rows="1"
          placeholder={chat?.context ? 'Ask about this question…' : 'Ask Kernel anything…'}
          aria-label="Message Kernel"
          disabled={!ready}
          oninput={grow}
          onkeydown={keydown}
        ></textarea>
        {/if}
        {#if canTalk}
          {#if recBar}
            <button type="button" class="kx-icon-btn kx-mic kx-rec-done" class:busy={transcribing} disabled={transcribing} onclick={talk}
              aria-label="Done: transcribe the recording" title="Done: transcribe it">
              {#if transcribing}
                <span class="kx-spin" aria-hidden="true"></span>
              {:else}
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5" /></svg>
              {/if}
            </button>
          {:else}
            <button type="button" class="kx-icon-btn kx-mic" class:on={listening} disabled={!ready || transcribing} onclick={talk}
              aria-pressed={listening} aria-label={listening ? 'Stop voice typing' : 'Voice typing'}
              title={listening ? 'Listening… click to stop' : 'Voice typing'}>
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="9" y="3" width="6" height="11" rx="3" /><path d="M5 11a7 7 0 0 0 14 0M12 18v3" /></svg>
            </button>
          {/if}
        {/if}
        <button type="submit" class="kx-send" class:stop={kernel.busy} disabled={!ready || recBar || (!kernel.busy && !kernel.draft.trim() && !photo)}
          aria-label={kernel.busy ? 'Stop' : 'Send'} title={kernel.busy ? 'Stop' : 'Send'}>
          {#if kernel.busy}
            <svg viewBox="0 0 24 24" aria-hidden="true"><rect x="7" y="7" width="10" height="10" rx="2" fill="currentColor" /></svg>
          {:else}
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 19V5M5 12l7-7 7 7" /></svg>
          {/if}
        </button>
      </div>
      {#if micMsg}<p class="kx-fine kx-micmsg" role="alert">{micMsg}</p>
      {:else if micNote}<p class="kx-fine kx-micnote" role="status">{micNote}</p>{/if}
      <input bind:this={fileIn} type="file" accept="image/*" hidden onchange={pick} />
      <p class="kx-fine kx-disclaim">Kernel is in beta and can make mistakes. Check important answers against the mark scheme.</p>
    </form>
  {/if}
</div>
