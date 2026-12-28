/* Original PDF downloads, not new mock papers. The browser requests each archive's published URL only after the
   student presses Prepare ZIP. No proxy, cached copy or service worker is needed. If a source doesn't allow the
   browser to read its file, the original link remains available. */
export interface DownloadSource {
  url: string;
  provider: string;
}

export interface DownloadPaper {
  year: string;
  month: '01' | '06' | '10';
  variant?: string;
  qp: DownloadSource;
  ms?: DownloadSource;
}

export type DownloadKind = 'both' | 'qp' | 'ms';
export interface DownloadFile extends DownloadSource {
  path: string;
  label: string;
}

export const MAX_BATCH_BYTES = 120 * 1024 * 1024;
const MAX_FILE_BYTES = 24 * 1024 * 1024;
const MONTHS = { '01': 'Jan', '06': 'Jun', '10': 'Oct' } as const;

export function selection(papers: DownloadPaper[], from: string, to: string, kind: DownloadKind, variants: boolean) {
  const selected = papers.filter(p => p.year >= from && p.year <= to && (variants || !p.variant))
    .sort((a, b) => a.year.localeCompare(b.year) || a.month.localeCompare(b.month) || (a.variant ?? '').localeCompare(b.variant ?? ''));
  const files: DownloadFile[] = [];
  const missing: string[] = [];
  for (const p of selected) {
    const date = `${MONTHS[p.month]} ${p.year}${p.variant ? ` (${p.variant})` : ''}`;
    if (kind !== 'ms') files.push({ ...p.qp, path: `${p.year}/${date} QP.pdf`, label: `${date} · QP` });
    if (kind !== 'qp') {
      if (p.ms) files.push({ ...p.ms, path: `${p.year}/${date} MS.pdf`, label: `${date} · MS` });
      else missing.push(date);
    }
  }
  return { files, missing, papers: selected.length };
}

interface ZipEntry { name: string; bytes: Uint8Array<ArrayBuffer> }
const encoder = new TextEncoder();
const crcTable = Uint32Array.from({ length: 256 }, (_, n) => {
  for (let i = 0; i < 8; i++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1;
  return n >>> 0;
});

function crc32(bytes: Uint8Array) {
  let crc = 0xffffffff;
  for (const b of bytes) crc = (crc >>> 8) ^ crcTable[(crc ^ b) & 255];
  return (crc ^ 0xffffffff) >>> 0;
}

/* PDFs already contain compressed streams. Store their exact bytes in a standard ZIP without recompressing
   them or adding a dependency. The download cap keeps all offsets within the classic ZIP format on phones. */
export function zip(entries: ZipEntry[]): Blob {
  const parts: BlobPart[] = [];
  const central: BlobPart[] = [];
  let offset = 0;
  let centralBytes = 0;
  for (const { name, bytes } of entries) {
    const nameBytes = encoder.encode(name);
    const crc = crc32(bytes);
    const local = new Uint8Array(30);
    const l = new DataView(local.buffer);
    l.setUint32(0, 0x04034b50, true);
    l.setUint16(4, 20, true);
    l.setUint16(6, 0x800, true); // UTF-8 names, stored entries
    l.setUint16(12, 0x21, true); // 1980-01-01, since this isn't a new PDF
    l.setUint32(14, crc, true);
    l.setUint32(18, bytes.length, true);
    l.setUint32(22, bytes.length, true);
    l.setUint16(26, nameBytes.length, true);
    parts.push(local, nameBytes, bytes);

    const index = new Uint8Array(46);
    const c = new DataView(index.buffer);
    c.setUint32(0, 0x02014b50, true);
    c.setUint16(4, 20, true);
    c.setUint16(6, 20, true);
    c.setUint16(8, 0x800, true);
    c.setUint16(14, 0x21, true);
    c.setUint32(16, crc, true);
    c.setUint32(20, bytes.length, true);
    c.setUint32(24, bytes.length, true);
    c.setUint16(28, nameBytes.length, true);
    c.setUint32(42, offset, true);
    central.push(index, nameBytes);
    centralBytes += index.length + nameBytes.length;
    offset += local.length + nameBytes.length + bytes.length;
  }
  const end = new Uint8Array(22);
  const e = new DataView(end.buffer);
  e.setUint32(0, 0x06054b50, true);
  e.setUint16(8, entries.length, true);
  e.setUint16(10, entries.length, true);
  e.setUint32(12, centralBytes, true);
  e.setUint32(16, offset, true);
  return new Blob([...parts, ...central, end], { type: 'application/zip' });
}

class SourceBlocked extends Error {}

async function readPdf(url: string, signal: AbortSignal, remaining: number): Promise<Uint8Array<ArrayBuffer>> {
  const address = new URL(url);
  if (address.protocol !== 'https:' || address.username || address.password) throw new Error('Unsafe link');
  // No credentials, referrer, retries or parallel requests to the third-party archive.
  const deadline = new AbortController();
  const cancel = () => deadline.abort();
  signal.addEventListener('abort', cancel, { once: true });
  const timer = setTimeout(cancel, 20000);
  if (signal.aborted) cancel();
  try {
    const response = await fetch(address, { signal: deadline.signal, credentials: 'omit', referrerPolicy: 'no-referrer' });
    if ([401, 403, 429].includes(response.status)) {
      await response.body?.cancel();
      throw new SourceBlocked('Archive declined the request');
    }
    if (!response.ok || !response.body) throw new Error('Unavailable');
    const limit = Math.min(remaining, MAX_FILE_BYTES);
    if (Number(response.headers.get('content-length')) > limit) {
      await response.body.cancel();
      throw new Error('File too large for this batch');
    }
    const reader = response.body.getReader();
    const chunks: Uint8Array[] = [];
    let length = 0;
    try {
      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        length += value.byteLength;
        if (length > limit) throw new Error('File too large for this batch');
        chunks.push(value);
      }
    } finally {
      await reader.cancel().catch(() => undefined);
    }
    const bytes = new Uint8Array(length);
    let offset = 0;
    for (const chunk of chunks) {
      bytes.set(chunk, offset);
      offset += chunk.byteLength;
    }
    // A login page or error response must not become a file labelled as an exam paper.
    if (new TextDecoder().decode(bytes.subarray(0, 5)) !== '%PDF-') throw new Error('Not a PDF');
    return bytes;
  } finally {
    clearTimeout(timer);
    signal.removeEventListener('abort', cancel);
  }
}

export interface BatchResult {
  archive: Blob | null;
  saved: DownloadFile[];
  skipped: DownloadFile[];
}

export async function prepareBatch(files: DownloadFile[], missing: string[], signal: AbortSignal,
  progress: (done: number, total: number, file: DownloadFile) => void): Promise<BatchResult> {
  const entries: ZipEntry[] = [];
  const saved: DownloadFile[] = [];
  const skipped: DownloadFile[] = [];
  const blockedOrigins = new Set<string>();
  let size = 0;
  for (const [index, file] of files.entries()) {
    if (signal.aborted) throw new DOMException('Cancelled', 'AbortError');
    progress(index, files.length, file);
    try {
      const origin = new URL(file.url).origin;
      if (size >= MAX_BATCH_BYTES || blockedOrigins.has(origin)) {
        skipped.push(file);
        continue;
      }
      const bytes = await readPdf(file.url, signal, MAX_BATCH_BYTES - size);
      entries.push({ name: file.path, bytes });
      saved.push(file);
      size += bytes.length;
    } catch (err) {
      if (signal.aborted) throw new DOMException('Cancelled', 'AbortError');
      // Don't keep requesting an archive that blocks, rate-limits or times out on requests from the site.
      if (err instanceof TypeError || err instanceof SourceBlocked || (err instanceof DOMException && err.name === 'AbortError')) {
        blockedOrigins.add(new URL(file.url).origin);
      }
      skipped.push(file);
    }
  }
  if (signal.aborted) throw new DOMException('Cancelled', 'AbortError');
  if (!saved.length) return { archive: null, saved, skipped };
  const list = (items: DownloadFile[]) => items.map(f => `${f.path}\n  ${f.provider}: ${f.url}`).join('\n');
  entries.push({ name: 'Sources.txt', bytes: encoder.encode([
    'Original papers and mark schemes © Pearson Education Ltd.',
    'Collected and shared for free by the named archives. Original files, unchanged.',
    '\nIncluded:\n' + list(saved),
    skipped.length ? '\nNot included (open these original links):\n' + list(skipped) : '',
    missing.length ? '\nMark schemes not available in the Arsenal registry:\n' + missing.join('\n') : '',
  ].filter(Boolean).join('\n')) });
  return { archive: zip(entries), saved, skipped };
}
