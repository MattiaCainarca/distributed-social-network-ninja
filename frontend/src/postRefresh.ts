import { createContext, use } from 'react';

/** Requests a fresh post snapshot after an interaction made on another page. */
export const PostRefreshContext = createContext<() => void>(() => {});

export function usePostRefresh() {
  return use(PostRefreshContext);
}
