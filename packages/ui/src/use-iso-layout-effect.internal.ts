import { useEffect, useLayoutEffect } from "react";

/** `useLayoutEffect` in the browser. On the server, where it has no counterpart, a no-op effect. */
export const useIsoLayoutEffect = typeof window === "undefined" ? useEffect : useLayoutEffect;
