export interface PreparedImage {
  /** JPEG, long edge ≤ 1024px, base64 without the data: prefix */
  base64: string;
  mediaType: 'image/jpeg';
  /** Data URL of the same image, for preview */
  preview: string;
  /** 160×160 centre-cropped JPEG data URL for lists */
  thumb: string;
}

const MAX_EDGE = 1024;
const THUMB = 160;

export async function prepareImage(file: File): Promise<PreparedImage> {
  const img = await loadImage(file);
  const main = scaled(img, MAX_EDGE);
  const preview = main.toDataURL('image/jpeg', 0.85);
  const thumb = cover(main, THUMB).toDataURL('image/jpeg', 0.7);
  return { base64: preview.slice(preview.indexOf(',') + 1), mediaType: 'image/jpeg', preview, thumb };
}

function loadImage(file: File): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('image-decode'));
    };
    img.src = url;
  });
}

function context(c: HTMLCanvasElement): CanvasRenderingContext2D {
  const ctx = c.getContext('2d');
  if (!ctx) throw new Error('canvas');
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  return ctx;
}

function scaled(img: HTMLImageElement, maxEdge: number): HTMLCanvasElement {
  const w = img.naturalWidth;
  const h = img.naturalHeight;
  const s = Math.min(1, maxEdge / Math.max(w, h));
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(w * s));
  c.height = Math.max(1, Math.round(h * s));
  context(c).drawImage(img, 0, 0, c.width, c.height);
  return c;
}

function cover(src: HTMLCanvasElement, size: number): HTMLCanvasElement {
  const side = Math.min(src.width, src.height);
  const sx = (src.width - side) / 2;
  const sy = (src.height - side) / 2;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  context(c).drawImage(src, sx, sy, side, side, 0, 0, size, size);
  return c;
}

/**
 * When a photo was taken, from its EXIF DateTimeOriginal (or DateTimeDigitized), as a local timestamp; null when
 * the file is not a JPEG with that tag. Phones write the tag in local time without a zone, which is how a diary
 * wants it. Only the head of the file is read.
 */
export async function captureTime(file: File): Promise<number | null> {
  try {
    const v = new DataView(await file.slice(0, 256 * 1024).arrayBuffer());
    if (v.byteLength < 4 || v.getUint16(0) !== 0xffd8) return null;
    let off = 2;
    while (off + 4 <= v.byteLength) {
      const marker = v.getUint16(off);
      if ((marker & 0xff00) !== 0xff00 || marker === 0xffda) return null;
      const size = v.getUint16(off + 2);
      if (size < 2) return null;
      // APP1 that starts with "Exif\0\0"
      if (marker === 0xffe1 && off + 10 <= v.byteLength && v.getUint32(off + 4) === 0x45786966 && v.getUint16(off + 8) === 0) {
        return exifDate(v, off + 10, Math.min(v.byteLength, off + 2 + size));
      }
      off += 2 + size;
    }
  } catch {
    /* unreadable file: no capture time */
  }
  return null;
}

function exifDate(v: DataView, tiff: number, end: number): number | null {
  if (tiff + 8 > end) return null;
  const order = v.getUint16(tiff);
  const le = order === 0x4949;
  if (!le && order !== 0x4d4d) return null;
  if (v.getUint16(tiff + 2, le) !== 42) return null;
  /** The 12-byte entry for `tag` in the directory at `ifd`, or null. */
  const entry = (ifd: number, tag: number): number | null => {
    if (ifd < tiff || ifd + 2 > end) return null;
    const n = v.getUint16(ifd, le);
    for (let i = 0; i < n; i++) {
      const e = ifd + 2 + i * 12;
      if (e + 12 > end) return null;
      if (v.getUint16(e, le) === tag) return e;
    }
    return null;
  };
  const ascii = (e: number): string => {
    const count = v.getUint32(e + 4, le);
    const at = count <= 4 ? e + 8 : tiff + v.getUint32(e + 8, le);
    if (count > 64 || at < tiff || at + count > end) return '';
    let s = '';
    for (let i = 0; i < count; i++) {
      const c = v.getUint8(at + i);
      if (c === 0) break;
      s += String.fromCharCode(c);
    }
    return s;
  };
  const pointer = entry(tiff + v.getUint32(tiff + 4, le), 0x8769);
  if (pointer === null) return null;
  const exif = tiff + v.getUint32(pointer + 8, le);
  const e = entry(exif, 0x9003) ?? entry(exif, 0x9004);
  if (e === null) return null;
  const m = /^(\d{4}):(\d{2}):(\d{2}) (\d{2}):(\d{2}):(\d{2})/.exec(ascii(e));
  if (!m) return null;
  const [year, month, day, hour, minute, second] = m.slice(1).map(Number);
  const d = new Date(year, month - 1, day, hour, minute, second);
  // Date rolls 13 months or 61 minutes over into the next unit; a tag like that is corrupt, not a time.
  if (d.getFullYear() !== year || d.getMonth() !== month - 1 || d.getDate() !== day || d.getHours() !== hour || d.getMinutes() !== minute || d.getSeconds() !== second) return null;
  const ts = d.getTime();
  // A camera with an unset clock writes nonsense; a time in the future cannot be when the meal was eaten.
  return year >= 2000 && ts <= Date.now() + 60_000 ? ts : null;
}
