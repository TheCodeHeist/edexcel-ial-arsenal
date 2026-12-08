/* Photos of working done on paper: whatever the camera or file picker gives (a 12-megapixel phone photo, a
   screenshot, a scan) made into a JPEG small enough to keep in the browser and to send to Kernel, but still sharp
   enough to read handwriting. iOS hands over HEIC photos as JPEG already; EXIF rotation is applied on decode. */

const MAX = 1600, Q = 0.82;
export const PHOTOS_MAX = 4;

async function decode(blob: Blob): Promise<CanvasImageSource & { width: number; height: number }> {
  if (typeof createImageBitmap === 'function') {
    try { return await createImageBitmap(blob, { imageOrientation: 'from-image' }); } catch { /* try an <img> */ }
  }
  const url = URL.createObjectURL(blob);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    return Object.assign(img, { width: img.naturalWidth, height: img.naturalHeight });
  } finally { URL.revokeObjectURL(url); }
}

function jpeg(src: CanvasImageSource, w: number, h: number, turn = 0): string {
  const c = document.createElement('canvas');
  const side = turn % 2 === 1;
  c.width = side ? h : w; c.height = side ? w : h;
  const g = c.getContext('2d')!;
  g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height);   // a transparent PNG would turn black
  g.translate(c.width / 2, c.height / 2);
  g.rotate((turn * Math.PI) / 2);
  g.drawImage(src, -w / 2, -h / 2, w, h);
  return c.toDataURL('image/jpeg', Q);
}

/** A photo as a JPEG data URL, at most MAX pixels on its long side. Throws a message for the student. */
export async function photoToJpeg(file: Blob): Promise<string> {
  if (!file.type.startsWith('image/') && file.type !== '') throw new Error("That isn't a picture.");
  let img;
  try { img = await decode(file); } catch { throw new Error("Couldn't open that picture. Try a JPEG or PNG."); }
  const k = Math.min(1, MAX / Math.max(img.width, img.height));
  const out = jpeg(img, Math.round(img.width * k), Math.round(img.height * k));
  if ('close' in img && typeof img.close === 'function') img.close();
  return out;
}

/** The same photo turned a quarter turn clockwise (a page shot sideways). */
export async function turnPhoto(dataUrl: string): Promise<string> {
  const img = await decode(await (await fetch(dataUrl)).blob());
  return jpeg(img, img.width, img.height, 1);
}

export const photoBlob = async (dataUrl: string) => (await fetch(dataUrl)).blob();
