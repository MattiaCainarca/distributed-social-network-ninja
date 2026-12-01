import type { Post } from '../types/post';
import { useEffect, useState } from 'react';
import { getBackend } from '../backend/actor';
import { toPost } from '../backend/mappers';
import { errorMessage } from '../errorMessage';

export type FeedKind = 'following' | 'new' | 'hot';

const pageSize = 20;

// Following and New continue after the last post loaded, since they are ordered by id.
// Hot is ordered by a score that changes over time, so it continues by position.
function loadPage(kind: FeedKind, loaded: Post[]) {
  const backend = getBackend();
  const cursor = loaded.length > 0
    ? BigInt(loaded[loaded.length - 1]!.id)
    : null;
  if (kind === 'hot')
    return backend.get_hot_feed(loaded.length, pageSize);
  if (kind === 'new')
    return backend.get_new_feed(cursor, pageSize);
  return backend.get_following_feed(cursor, pageSize);
}

/**
 * One home feed. Loaded again when the viewer changes (`liked_by_me` depends on
 * who asks) or when `refreshKey` changes.
 */
export function useFeed(kind: FeedKind, viewer: string | undefined, refreshKey: number) {
  const [posts, setPosts] = useState<Post[]>([]);
  const [loading, setLoading] = useState(true);
  const [hasMore, setHasMore] = useState(false);
  const [error, setError] = useState<string>();

  useEffect(() => {
    let ignore = false;

    async function loadFirstPage() {
      try {
        const page = await loadPage(kind, []);
        if (!ignore) {
          setPosts(page.map(toPost));
          setHasMore(page.length === pageSize);
        }
      }
      catch (err) {
        if (!ignore)
          setError(errorMessage(err));
      }
      finally {
        if (!ignore)
          setLoading(false);
      }
    }

    void loadFirstPage();
    return () => {
      ignore = true;
    };
  }, [kind, viewer, refreshKey]);

  async function loadMore() {
    setLoading(true);
    try {
      const page = await loadPage(kind, posts);
      // In Hot, a post can move up between two pages: skip any already shown.
      setPosts(current => [
        ...current,
        ...page.map(toPost).filter(post => !current.some(shown => shown.id === post.id)),
      ]);
      setHasMore(page.length === pageSize);
    }
    catch (err) {
      setError(errorMessage(err));
    }
    finally {
      setLoading(false);
    }
  }

  function removePost(id: string) {
    setPosts(current => current.filter(post => post.id !== id));
  }

  return {
    posts,
    loading,
    hasMore,
    error,
    loadMore,
    removePost,
  };
}
