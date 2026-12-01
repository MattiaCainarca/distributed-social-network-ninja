import type { Crop } from './crop';
import { placement } from './crop';

// The backend accepts JPEG, PNG or WebP, and all the uploads of a post travel
// in one call of at most 2 MB. Photos are resized and re-encoded in the browser
// so that five of them fit: each one ends up under 350 KB.
export const maxUploadBytes = 350 * 1024;
const sides = [1080, 864, 720];
const qualities = [0.85, 0.7, 0.55];

function toBlob(canvas: HTMLCanvasElement, type: string, quality: number): Promise<Blob | null> {
  return new Promise(resolve => canvas.toBlob(resolve, type, quality));
}

async function encode(canvas: HTMLCanvasElement, quality: number): Promise<Blob | null> {
  const webp = await toBlob(canvas, 'image/webp', quality);
  // Browsers that can't encode WebP return a PNG instead: use JPEG there.
  if (webp?.type === 'image/webp')
    return webp;
  return toBlob(canvas, 'image/jpeg', quality);
}

// Without a crop the image keeps its shape; with one it becomes a square.
function draw(bitmap: ImageBitmap, side: number, crop?: Crop): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  let area = { left: 0, top: 0, width: 0, height: 0 };
  if (crop) {
    canvas.width = side;
    canvas.height = side;
    area = placement(bitmap.width, bitmap.height, side, crop);
  }
  else {
    const scale = Math.min(1, side / Math.max(bitmap.width, bitmap.height));
    canvas.width = Math.round(bitmap.width * scale);
    canvas.height = Math.round(bitmap.height * scale);
    area = {
      left: 0,
      top: 0,
      width: canvas.width,
      height: canvas.height,
    };
  }
  const context = canvas.getContext('2d');
  if (!context)
    throw new Error('Your browser can\'t prepare images.');
  // JPEG has no transparency: transparent areas and the margins of "fit" are white.
  context.fillStyle = '#fff';
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.imageSmoothingQuality = 'high';
  context.drawImage(bitmap, area.left, area.top, area.width, area.height);
  return canvas;
}

/**
 * Resizes and compresses an image until it fits in `maxUploadBytes`. With a
 * crop, it is framed in a square as chosen in the editor.
 */
export async function prepareImage(file: File, crop?: Crop, maxBytes = maxUploadBytes): Promise<Blob> {
  if (!file.type.startsWith('image/'))
    throw new Error(`"${file.name}" is not an image.`);

  let bitmap: ImageBitmap;
  try {
    // Applies the EXIF orientation, so phone photos are not rotated.
    bitmap = await createImageBitmap(file);
  }
  catch {
    throw new Error(`"${file.name}" can't be opened. Try a JPEG, PNG or WebP file.`);
  }

  try {
    for (const side of sides) {
      const canvas = draw(bitmap, side, crop);
      for (const quality of qualities) {
        const blob = await encode(canvas, quality);
        if (blob && blob.size <= maxBytes)
          return blob;
      }
    }
  }
  finally {
    bitmap.close();
  }
  throw new Error(`"${file.name}" is too large, even after resizing.`);
}
