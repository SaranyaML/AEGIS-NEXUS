import { createContext, useContext } from 'react';

/**
 * Intro phase shared by the preloader, the top bar and the headlines (Alpha Project M1–M3):
 * "loading" → "burning" → "ready" → "done". `started` is true from "ready" on, which is when
 * the header rises in and headlines reveal word by word.
 */
export const IntroContext = createContext({ phase: 'done', started: true });
export const useIntro = () => useContext(IntroContext);
