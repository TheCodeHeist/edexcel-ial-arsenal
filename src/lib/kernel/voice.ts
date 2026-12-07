/* Voice typing for Kernel, the parts that aren't the browser's live dictation (that lives in Kernel.svelte):
   - record(): the microphone, in any browser that can record (all modern ones, Firefox and Vivaldi included).
   - toSpeech16k() / toWav(): the recording as 16 kHz mono, which both transcribers below want.
   - onDevice(): Whisper running in this browser (a Web Worker), for the "On this device" setting. Its library comes
     from a CDN and its model from Hugging Face, once, then the browser caches both; nothing is added to the site.
   The other transcriber, the student's own Puter account or Gemini key, is transcribe() in ../ai. */

import { store } from '../util';

/** 'auto': live dictation where the browser has it, else record and let the student's AI transcribe.
    'device': always record and transcribe with Whisper in this browser. */
export type VoiceMode = 'auto' | 'device';
export const getVoiceMode = (): VoiceMode => (store.get<string>('kernel-voice', 'auto') === 'device' ? 'device' : 'auto');
export const setVoiceMode = (m: VoiceMode) => store.set('kernel-voice', m);

/** Browsers that expose live dictation but can't actually do it (Chromium builds without Google's speech service)
    are remembered by user agent, so an update that adds the service brings live dictation back. */
export const liveBroken = () => typeof navigator !== 'undefined' && store.get('kernel-voice-broken', '') === navigator.userAgent;
export const markLiveBroken = () => store.set('kernel-voice-broken', navigator.userAgent);
export const hasLive = () => typeof window !== 'undefined' && ('SpeechRecognition' in window || 'webkitSpeechRecognition' in window) && !liveBroken();
export const canRecord = () => typeof window !== 'undefined' && typeof MediaRecorder !== 'undefined' && !!navigator.mediaDevices?.getUserMedia;

/* ---------- recording ---------- */

export const MAX_SECONDS = 120;
export interface Recording {
  /** Stop and get the audio. */
  stop(): Promise<Blob>;
  /** Stop and throw the audio away. */
  cancel(): void;
  /** How loud the microphone is right now, 0–1 (for the waveform while recording). */
  level(): number;
}

/** Starts recording. Rejects with a student-readable Error if the microphone is blocked or missing. `onLimit` fires
    if the recording reaches MAX_SECONDS, which stops it (the caller then calls stop() to collect it). */
export async function record(onLimit?: () => void): Promise<Recording> {
  let stream: MediaStream;
  try {
    stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, channelCount: 1 } });
  } catch (e) {
    const n = (e as { name?: string })?.name;
    if (n === 'NotAllowedError' || n === 'SecurityError') throw new Error('Microphone access is blocked. Allow it in your browser’s site settings to use voice typing.');
    if (n === 'NotFoundError' || n === 'OverconstrainedError') throw new Error('No microphone found.');
    throw new Error('Couldn’t open the microphone. Try again.');
  }
  const rec = new MediaRecorder(stream);
  const chunks: Blob[] = [];
  rec.ondataavailable = (e) => { if (e.data.size) chunks.push(e.data); };
  const done = new Promise<Blob>((res) => { rec.onstop = () => res(new Blob(chunks, { type: rec.mimeType || chunks[0]?.type || 'audio/webm' })); });
  // A meter for the waveform. Optional: if the browser won't give one, recording works without it.
  let meter: { ctx: AudioContext; an: AnalyserNode; buf: Float32Array<ArrayBuffer> } | null = null;
  try {
    const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (AC) {
      const ctx = new AC();
      const an = ctx.createAnalyser();
      an.fftSize = 1024;
      ctx.createMediaStreamSource(stream).connect(an);
      ctx.resume().catch(() => {});
      meter = { ctx, an, buf: new Float32Array(an.fftSize) };
    }
  } catch { meter = null; }
  const release = () => { stream.getTracks().forEach((t) => t.stop()); meter?.ctx.close().catch(() => {}); meter = null; };
  const limit = setTimeout(() => { if (rec.state === 'recording') { rec.stop(); onLimit?.(); } }, MAX_SECONDS * 1000);
  rec.start();
  return {
    async stop() {
      clearTimeout(limit);
      if (rec.state === 'recording') rec.stop();
      const b = await done;
      release();
      return b;
    },
    level() {
      if (!meter) return 0;
      meter.an.getFloatTimeDomainData(meter.buf);
      let s = 0;
      for (const v of meter.buf) s += v * v;
      // RMS, square-rooted again so quiet speech still moves the bars
      return Math.min(1, Math.sqrt(Math.sqrt(s / meter.buf.length)) * 1.6);
    },
    cancel() {
      clearTimeout(limit);
      rec.ondataavailable = null;
      if (rec.state === 'recording') rec.stop();
      release();
    },
  };
}

/* ---------- audio format ---------- */

const RATE = 16000;

/** Decodes a recording to 16 kHz mono samples. Resampling is done here rather than by a 16 kHz AudioContext, which
    not every browser allows; averaging each output sample's span doubles as the low-pass filter. */
export async function toSpeech16k(audio: Blob): Promise<Float32Array> {
  const W = window as unknown as { OfflineAudioContext?: typeof OfflineAudioContext; webkitOfflineAudioContext?: typeof OfflineAudioContext };
  const OAC = W.OfflineAudioContext ?? W.webkitOfflineAudioContext;
  if (!OAC) throw new Error('This browser can’t read audio recordings.');
  let buf: AudioBuffer;
  try { buf = await new OAC(1, 1, 44100).decodeAudioData(await audio.arrayBuffer()); }
  catch { throw new Error('Couldn’t read the recording. Try again.'); }
  const n = buf.length, ch = buf.numberOfChannels;
  const mono = new Float32Array(n);
  for (let c = 0; c < ch; c++) { const d = buf.getChannelData(c); for (let i = 0; i < n; i++) mono[i] += d[i] / ch; }
  const r = buf.sampleRate / RATE;
  if (r <= 1) return mono;
  const out = new Float32Array(Math.floor(n / r));
  for (let i = 0; i < out.length; i++) {
    const a = Math.floor(i * r), b = Math.min(n, Math.floor((i + 1) * r));
    let s = 0;
    for (let j = a; j < b; j++) s += mono[j];
    out[i] = s / Math.max(1, b - a);
  }
  return out;
}

/** 16-bit PCM WAV: a format every speech service accepts (browsers record WebM/Ogg/MP4, which some don't). */
export function toWav(samples: Float32Array, rate = RATE): Blob {
  const v = new DataView(new ArrayBuffer(44 + samples.length * 2));
  const str = (o: number, s: string) => { for (let i = 0; i < s.length; i++) v.setUint8(o + i, s.charCodeAt(i)); };
  str(0, 'RIFF'); v.setUint32(4, 36 + samples.length * 2, true); str(8, 'WAVE');
  str(12, 'fmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
  v.setUint32(24, rate, true); v.setUint32(28, rate * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true);
  str(36, 'data'); v.setUint32(40, samples.length * 2, true);
  for (let i = 0; i < samples.length; i++) v.setInt16(44 + i * 2, Math.max(-1, Math.min(1, samples[i])) * 0x7fff, true);
  return new Blob([v.buffer], { type: 'audio/wav' });
}

/** True if there's nothing but silence (Whisper invents text for silence, and the AI would waste an allowance). */
export function isSilent(samples: Float32Array) {
  let peak = 0;
  for (let i = 0; i < samples.length; i++) { const a = Math.abs(samples[i]); if (a > peak) peak = a; }
  return samples.length < RATE / 4 || peak < 0.015;
}

/* ---------- Whisper in this browser ---------- */

/* transformers.js runs the model with ONNX Runtime (WebAssembly). Pinned versions; the library fetches ONNX Runtime
   from the same CDN, and the model files from Hugging Face. whisper-base, 8-bit: about 80 MB, multilingual, good
   enough for a sentence or two of A-level vocabulary on a laptop or a recent phone. */
const TRANSFORMERS = 'https://cdn.jsdelivr.net/npm/@huggingface/transformers@4.3.1/dist/transformers.min.js';
export const WHISPER_MODEL = 'onnx-community/whisper-base';
export const WHISPER_MB = 80;

/* The worker is a module built from this string, so it needs no bundler support and adds no file to the site. */
const WORKER = `
let asr = null;
const files = {};
self.onmessage = async (e) => {
  const { id, audio, language } = e.data;
  try {
    if (!asr) asr = (async () => {
      const t = await import(${JSON.stringify(TRANSFORMERS)});
      t.env.allowLocalModels = false;
      return t.pipeline('automatic-speech-recognition', ${JSON.stringify(WHISPER_MODEL)}, {
        dtype: 'q8', device: 'wasm',
        progress_callback: (p) => {
          if (p.status !== 'progress' || !p.total) return;
          files[p.file] = [p.loaded, p.total];
          let l = 0, t = 0; for (const k in files) { l += files[k][0]; t += files[k][1]; }
          self.postMessage({ id, type: 'progress', loaded: l, total: t });
        },
      });
    })().catch((err) => { asr = null; throw err; });
    const run = await asr;
    if (!audio) { self.postMessage({ id, type: 'done', text: '' }); return; }
    const opts = { task: 'transcribe', chunk_length_s: 30, stride_length_s: 5 };
    if (language) opts.language = language;
    const out = await run(audio, opts);
    self.postMessage({ id, type: 'done', text: (Array.isArray(out) ? out[0] : out)?.text ?? '' });
  } catch (err) {
    self.postMessage({ id, type: 'error', message: String((err && err.message) || err) });
  }
};`;

let worker: Worker | null = null;
let seq = 0;
const pending = new Map<number, { res: (t: string) => void; rej: (e: Error) => void; progress?: (f: number) => void }>();

function getWorker() {
  if (worker) return worker;
  const url = URL.createObjectURL(new Blob([WORKER], { type: 'text/javascript' }));
  worker = new Worker(url, { type: 'module' });
  worker.onmessage = (e: MessageEvent<{ id: number; type: string; text?: string; message?: string; loaded?: number; total?: number }>) => {
    const d = e.data, p = pending.get(d.id);
    if (!p) return;
    if (d.type === 'progress') p.progress?.(d.total ? d.loaded! / d.total : 0);
    else { pending.delete(d.id); d.type === 'done' ? p.res((d.text ?? '').trim()) : p.rej(whisperError(d.message ?? '')); }
  };
  worker.onerror = () => {
    for (const p of pending.values()) p.rej(whisperError('worker'));
    pending.clear();
    worker?.terminate(); worker = null;
  };
  return worker;
}

function whisperError(m: string) {
  if (/fetch|network|load|import|worker/i.test(m)) return new Error('Couldn’t download the voice model. Check your connection (an ad-blocker can also block it) and try again.');
  return new Error(`On-device voice typing failed: ${m || 'unknown error'}.`);
}

/** Transcribes with Whisper in this browser. The first call downloads the model (`onProgress` gets 0–1). Passing no
    audio just downloads and loads it. */
export function onDevice(audio: Float32Array | null, onProgress?: (fraction: number) => void): Promise<string> {
  const id = ++seq;
  const w = getWorker();
  // English browsers get English; others let Whisper detect it (forcing, say, Bangla on English speech is worse).
  const language = /^en\b/i.test(navigator.language || 'en') ? 'en' : null;
  return new Promise<string>((res, rej) => {
    pending.set(id, { res, rej, progress: onProgress });
    w.postMessage({ id, audio, language }, audio ? [audio.buffer] : []);
  });
}

/** Whether the model is already in the browser's cache (so the settings can say "downloaded"). */
export async function deviceModelCached(): Promise<boolean> {
  try {
    if (!('caches' in window)) return false;
    const c = await caches.open('transformers-cache');
    const keys = await c.keys();
    return keys.some((r) => r.url.includes(WHISPER_MODEL) && /decoder_model_merged/.test(r.url));
  } catch { return false; }
}
