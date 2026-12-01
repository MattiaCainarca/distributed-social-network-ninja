import { useEffect, useRef, useState } from 'react';

interface LikeState {
  liked: boolean;
  likes: number;
}

/**
 * A heart, for a post or a comment. A click updates it at once, because an
 * update call takes 1–2 seconds, and rolls back if the call fails.
 * `send` likes (`true`) or unlikes (`false`), and throws if the call fails.
 */
export function useLike(
  liked: boolean,
  likes: number,
  send: (_like: boolean) => Promise<void>,
  onConfirmed?: () => void,
) {
  const [state, setState] = useState<LikeState>({ liked, likes });
  // What the backend last confirmed: where a failed click rolls back to.
  const confirmedRef = useRef<LikeState>({ liked, likes });
  // Only the latest click may update the state: older answers are ignored.
  const clickRef = useRef(0);

  // New values from the backend (e.g. a reloaded feed) replace the local ones.
  const [source, setSource] = useState({ liked, likes });
  if (source.liked !== liked || source.likes !== likes) {
    setSource({ liked, likes });
    setState({ liked, likes });
  }
  useEffect(() => {
    confirmedRef.current = { liked, likes };
  }, [liked, likes]);

  async function toggle() {
    const next: LikeState = {
      liked: !state.liked,
      likes: Math.max(0, state.likes + (state.liked
        ? -1
        : 1)),
    };
    setState(next);
    const click = ++clickRef.current;
    try {
      await send(next.liked);
      if (click === clickRef.current) {
        confirmedRef.current = next;
        onConfirmed?.();
      }
    }
    catch {
      if (click === clickRef.current)
        setState(confirmedRef.current);
    }
  }

  return { ...state, toggle };
}
