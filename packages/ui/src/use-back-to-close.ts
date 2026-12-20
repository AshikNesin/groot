/**
 * Browser Back closes the open overlay (dialog, command menu, mobile drawer)
 * instead of leaving the page, as it does in native apps.
 *
 * While an overlay is open it owns a history entry, marked `__overlay` in
 * `history.state`: opening pushes one, Back pops it and closes the overlay,
 * and closing the overlay any other way (Escape, a button) goes back over its
 * entry so no stray step is left behind. Nested overlays stack; Back closes
 * the top one.
 *
 * `history.pushState`/`replaceState` are wrapped once, on first use, so that
 * a navigation made while an overlay's entry is on top replaces that entry
 * (the router's page lands where the overlay was), and a navigation made
 * while the overlay's own Back is in flight waits for it to land.
 */
import * as React from "react";

const KEY = "__overlay";

type Overlay = { token: string | null; close: () => void };

const stack: Overlay[] = [];
let ownPop: string | null = null;
let pushingOwn = false;
let installed = false;
let nativePush: History["pushState"] | null = null;
let nativeReplace: History["replaceState"] | null = null;
type Deferred = { kind: "push" | "replace"; args: Parameters<History["pushState"]> };
let deferred: Deferred[] = [];

function currentToken(): string | undefined {
  const state: unknown = window.history.state;
  if (state && typeof state === "object" && KEY in state) {
    const token = (state as Record<string, unknown>)[KEY];
    return typeof token === "string" ? token : undefined;
  }
  return undefined;
}

function held(token: string): boolean {
  return stack.some((overlay) => overlay.token === token);
}

function newToken(): string {
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

function pushEntry(overlay: Overlay) {
  const token = newToken();
  const state: unknown = window.history.state;
  pushingOwn = true;
  try {
    window.history.pushState(
      { ...(state && typeof state === "object" ? state : {}), [KEY]: token },
      "",
    );
  } finally {
    pushingOwn = false;
  }
  overlay.token = token;
}

function claimEntry(overlay: Overlay) {
  const current = currentToken();
  if (current !== undefined && !held(current)) overlay.token = current;
  else pushEntry(overlay);
}

function landOwnPop() {
  ownPop = null;
  const queued = deferred;
  deferred = [];
  for (const { kind, args } of queued) {
    const apply = kind === "push" ? nativePush : nativeReplace;
    apply?.apply(window.history, args);
  }
  for (const overlay of stack) if (overlay.token === null) claimEntry(overlay);
}

function onPopState(event: PopStateEvent) {
  if (ownPop !== null) {
    event.stopImmediatePropagation();
    landOwnPop();
    return;
  }
  const current = currentToken();
  const keep = current === undefined ? -1 : stack.findIndex((o) => o.token === current);
  for (const overlay of stack.slice(keep + 1).reverse()) {
    overlay.token = null;
    overlay.close();
  }
}

function install() {
  if (installed) return;
  installed = true;
  const push = window.history.pushState;
  const replace = window.history.replaceState;
  nativePush = push;
  nativeReplace = replace;
  window.history.pushState = function pushState(...args) {
    if (pushingOwn) {
      push.apply(window.history, args);
      return;
    }
    if (ownPop !== null) {
      deferred.push({ kind: "push", args });
      return;
    }
    if (currentToken() !== undefined) {
      replace.apply(window.history, args);
      return;
    }
    push.apply(window.history, args);
  };
  window.history.replaceState = function replaceState(...args) {
    if (ownPop !== null) {
      deferred.push({ kind: "replace", args });
      return;
    }
    replace.apply(window.history, args);
  };
  window.addEventListener("popstate", onPopState, { capture: true });
}

/**
 * While `active`, Back calls `close` instead of leaving the page. `close`
 * may change between renders; the latest one is called.
 */
export function useBackToClose(active: boolean, close: () => void) {
  const closeRef = React.useRef(close);
  React.useLayoutEffect(() => {
    closeRef.current = close;
  });

  React.useEffect(() => {
    if (!active || typeof window === "undefined") return;
    install();
    const overlay: Overlay = { token: null, close: () => closeRef.current() };
    if (ownPop === null) claimEntry(overlay);
    stack.push(overlay);
    return () => {
      stack.splice(stack.indexOf(overlay), 1);
      const token = overlay.token;
      if (token === null) return;
      setTimeout(() => {
        if (currentToken() !== token || held(token) || ownPop !== null) return;
        ownPop = token;
        window.history.back();
        setTimeout(() => {
          if (ownPop === token) landOwnPop();
        }, 1000);
      }, 0);
    };
  }, [active]);
}
