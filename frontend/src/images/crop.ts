// How an uploaded image is framed in the square of a post. The same math is
// used to show the editor and to draw the final image, so they always match.

export interface Crop {
  /** fill: covers the square (zoom and move it); fit: the whole image, with margins. */
  mode: 'fill' | 'fit';
  /** 1 = the image just covers the square. */
  zoom: number;
  /** Offset of the image from the center, as a share of its drawn size. */
  x: number;
  y: number;
}

export const defaultCrop: Crop = { mode: 'fill', zoom: 1, x: 0, y: 0 };
export const maxZoom = 3;

function clamp(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, value));
}

/** Where to draw an image of `width` × `height` in a square of side `frame`. */
export function placement(width: number, height: number, frame: number, crop: Crop) {
  const scale = crop.mode === 'fit'
    ? frame / Math.max(width, height)
    : (frame / Math.min(width, height)) * crop.zoom;
  const drawnWidth = width * scale;
  const drawnHeight = height * scale;
  return {
    left: (frame - drawnWidth) / 2 + crop.x * drawnWidth,
    top: (frame - drawnHeight) / 2 + crop.y * drawnHeight,
    width: drawnWidth,
    height: drawnHeight,
  };
}

/** Keeps the zoom in range and the image covering the whole square. */
export function clampCrop(width: number, height: number, crop: Crop): Crop {
  if (crop.mode === 'fit')
    return { ...crop, x: 0, y: 0 };
  const zoom = clamp(crop.zoom, 1, maxZoom);
  const drawn = placement(width, height, 1, { ...crop, zoom });
  const maxX = Math.max(0, (1 - 1 / drawn.width) / 2);
  const maxY = Math.max(0, (1 - 1 / drawn.height) / 2);
  return {
    mode: 'fill',
    zoom,
    x: clamp(crop.x, -maxX, maxX),
    y: clamp(crop.y, -maxY, maxY),
  };
}
