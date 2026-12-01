import { createContext, use } from 'react';

/** Shows a short success message at the bottom of the screen. */
export type Notify = (_message: string) => void;

export const NoticeContext = createContext<Notify>(() => {});

/** The function that shows a notice: provided by App, usable anywhere below it. */
export function useNotice(): Notify {
  return use(NoticeContext);
}
