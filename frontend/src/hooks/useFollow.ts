import { useRef, useState } from 'react';

/**
 * Keeps a follow button responsive while its update call is in progress.
 * A rejected call restores the last value confirmed by the canister.
 */
export function useFollow(
  followed: boolean,
  send: (_follow: boolean) => Promise<void>,
  onConfirmed?: (_following: boolean) => void,
) {
  const [isFollowing, setIsFollowing] = useState(followed);
  const confirmedRef = useRef(followed);
  const clickRef = useRef(0);

  const [source, setSource] = useState(followed);
  if (source !== followed) {
    setSource(followed);
    setIsFollowing(followed);
    confirmedRef.current = followed;
  }

  async function toggle() {
    const next = !isFollowing;
    setIsFollowing(next);
    const click = ++clickRef.current;
    try {
      await send(next);
      if (click === clickRef.current) {
        confirmedRef.current = next;
        onConfirmed?.(next);
      }
    }
    catch {
      if (click === clickRef.current)
        setIsFollowing(confirmedRef.current);
    }
  }

  return { isFollowing, toggle };
}
