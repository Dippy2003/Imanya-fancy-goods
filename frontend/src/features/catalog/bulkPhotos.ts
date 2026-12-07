/** Runs async tasks a few at a time and reports progress after each one. */
export async function runInPool<T>(
  items: T[],
  concurrency: number,
  worker: (item: T) => Promise<void>,
  onDone: () => void,
): Promise<void> {
  let next = 0;
  const lane = async () => {
    while (next < items.length) {
      const item = items[next++];
      try {
        await worker(item);
      } finally {
        onDone();
      }
    }
  };
  await Promise.all(Array.from({ length: Math.min(concurrency, items.length) }, lane));
}

export const apiErrorMessage = (err: any, fallback = 'Upload failed') =>
  err?.response?.data?.error?.message ||
  (err?.code === 'ECONNABORTED' ? 'Timed out' : err?.message || fallback);

const MAX_SIDE = 2000;
const SHRINK_ABOVE_BYTES = 1.5 * 1024 * 1024;

/**
 * Shrinks large photos (phone photos are often 4–8 MB) to at most 2000px on the longest side
 * as JPEG, so uploads are quick and stay under the 5 MB limit. Small images are sent unchanged.
 */
export async function shrinkPhoto(file: File): Promise<File> {
  if (!/^image\/(jpeg|png|webp)$/.test(file.type)) return file; // the server explains unsupported types
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file);
  } catch {
    return file;
  }
  const scale = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height));
  if (scale === 1 && file.size <= SHRINK_ABOVE_BYTES) {
    bitmap.close();
    return file;
  }
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    bitmap.close();
    return file;
  }
  ctx.fillStyle = '#ffffff'; // JPEG has no transparency
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.85));
  if (!blob || blob.size >= file.size) return file;
  return new File([blob], file.name.replace(/\.[^.]+$/, '') + '.jpg', { type: 'image/jpeg' });
}

export interface PhotoName {
  file: File;
  /** The whole file name without extension, e.g. "GIFT-001-2". */
  stem: string;
  /** The name without a trailing photo number, e.g. "GIFT-001" (same as stem if there is none). */
  base: string;
  /** Photo number from the name; 0 when there is none, so that photo comes first. */
  order: number;
}

/** Reads "GIFT-001.jpg", "GIFT-001-2.jpg", "GIFT-001_2.jpg" or "GIFT-001 (2).jpg". */
export function parsePhotoName(file: File): PhotoName {
  const stem = file.name.replace(/\.[^.]+$/, '').trim();
  const m = stem.match(/^(.+?)(?:\s*\((\d{1,2})\)|[-_ ](\d{1,2}))$/);
  if (!m) return { file, stem, base: stem, order: 0 };
  return { file, stem, base: m[1].trim(), order: Number(m[2] ?? m[3]) };
}
