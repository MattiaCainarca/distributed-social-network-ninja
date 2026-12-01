import { useEffect, useState } from 'react';
import { getBackend } from '../backend/actor';

const storedAvatarPrefix = 'icp-avatar:stored:';

/** Resolves an uploaded avatar to a short-lived browser URL. */
export function useAvatarSrc(username: string, avatarUrl?: string) {
  const [src, setSrc] = useState<string>();

  useEffect(() => {
    if (!avatarUrl?.startsWith(storedAvatarPrefix))
      return;

    let disposed = false;
    let objectUrl: string | undefined;
    void getBackend().get_avatar(username).then((bytes) => {
      if (disposed || !bytes)
        return;
      // Copying also gives Blob an ArrayBuffer-backed view on TypeScript 6.
      objectUrl = URL.createObjectURL(new Blob([
        Uint8Array.from(bytes),
      ]));
      setSrc(objectUrl);
    }).catch(() => {
      if (!disposed)
        setSrc(undefined);
    });

    return () => {
      disposed = true;
      if (objectUrl)
        URL.revokeObjectURL(objectUrl);
    };
  }, [avatarUrl, username]);

  return avatarUrl?.startsWith(storedAvatarPrefix)
    ? src
    : avatarUrl;
}
