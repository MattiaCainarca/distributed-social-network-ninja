import type { PostImage } from '../types/post';
import { useEffect, useState } from 'react';
import { getBackend } from '../backend/actor';

/**
 * The `src` to show one of a post's images: its URL, or an object URL for an
 * uploaded image, loaded with `get_image` (undefined while loading or if it failed).
 */
export function useImageSrc(postId: string, image: PostImage): string | undefined {
  const [storedSrc, setStoredSrc] = useState<string>();
  const position = image.kind === 'stored'
    ? image.position
    : undefined;

  useEffect(() => {
    if (position === undefined)
      return;

    let objectUrl: string | undefined;
    let ignore = false;

    async function load(position: number) {
      try {
        const bytes = await getBackend().get_image(BigInt(postId), position);
        if (ignore || !bytes)
          return;
        objectUrl = URL.createObjectURL(new Blob([bytes as Uint8Array<ArrayBuffer>]));
        setStoredSrc(objectUrl);
      }
      catch {
        // The slide keeps showing its placeholder.
      }
    }

    void load(position);
    return () => {
      ignore = true;
      if (objectUrl)
        URL.revokeObjectURL(objectUrl);
    };
  }, [postId, position]);

  return image.kind === 'url'
    ? image.url
    : storedSrc;
}
