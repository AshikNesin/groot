import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import type { RefObject } from "react";
import { animate } from "motion/react";
import { spring } from "../vendor/fluid/lib/springs";

// The CommandMenu root's three pieces of DOM bookkeeping: the highlight as a
// store, the list's scroll position, and the panel's measured height.

// Layout effects have no server counterpart; on the server they are no-ops.
const useIsoLayoutEffect = typeof window === "undefined" ? useEffect : useLayoutEffect;

/** The highlighted index as a store: rows and the field subscribe to the
 *  one value they need, so a highlight change re-renders the two rows it
 *  concerns instead of every row in the list. */
export interface HighlightStore {
  get: () => number | null;
  subscribe: (listener: () => void) => () => void;
}

// The highlight, published as a store right after each commit: rows and
// the field subscribe to the one value they need, so a change re-renders
// the two rows it concerns, not the list.
export function useHighlightStore(activeIndex: number | null) {
  const highlightRef = useRef<number | null>(null);
  const listenersRef = useRef(new Set<() => void>());
  const highlight = useMemo<HighlightStore>(
    () => ({
      get: () => highlightRef.current,
      subscribe: (listener) => {
        listenersRef.current.add(listener);
        return () => {
          listenersRef.current.delete(listener);
        };
      },
    }),
    [],
  );
  useIsoLayoutEffect(() => {
    highlightRef.current = activeIndex;
    listenersRef.current.forEach((listener) => listener());
  }, [activeIndex]);
  return { highlight, highlightRef };
}

// Scrolling is the root's, done the moment a move is decided rather
// than in an effect on the index: a move to the row already highlighted
// (Home at the top, ↓ in a one-row list, a query that keeps row 0) must
// still scroll, and no flag can be left behind for a pointer move to
// pick up. A keyboard move keeps its row at the CENTER of the viewport
// (as far as the ends allow) and the viewport travels there on the same
// fast spring as the highlight, so row and fill move together; a query
// reset snaps to the top, heading included. Offsets, not rects: the
// row's offsetParent is the list, whose offsetParent is the scroll
// area's root that the viewport fills, so their sum is the row's place
// in the scroll content whatever transform an ancestor carries. Never
// scrollIntoView, which also scrolls the page.
export function useScrollToRow(listRef: RefObject<HTMLDivElement | null>, reduceMotion: boolean) {
  const scrollAnimationRef = useRef<{ stop: () => void } | null>(null);
  const scrollToRow = useCallback(
    (index: number, mode: "center" | "top") => {
      const list = listRef.current;
      const viewport = list?.closest<HTMLElement>('[data-slot="scroll-area-viewport"]');
      if (!list || !viewport) return;
      scrollAnimationRef.current?.stop();
      scrollAnimationRef.current = null;
      if (mode === "top" || index === 0) {
        viewport.scrollTop = 0;
        return;
      }
      const row = list.querySelector<HTMLElement>(`[data-fluid-hover-index="${index}"]`);
      if (!row) return;
      const rowTop = row.offsetTop + list.offsetTop;
      const target = Math.max(
        0,
        Math.min(
          rowTop + row.offsetHeight / 2 - viewport.clientHeight / 2,
          viewport.scrollHeight - viewport.clientHeight,
        ),
      );
      if (reduceMotion) {
        viewport.scrollTop = target;
        return;
      }
      scrollAnimationRef.current = animate(viewport.scrollTop, target, {
        ...spring.fast,
        onUpdate: (value) => {
          viewport.scrollTop = value;
        },
      });
    },
    [reduceMotion],
  );
  useEffect(() => () => scrollAnimationRef.current?.stop(), []);
  return scrollToRow;
}

// The panel follows its rows: the column inside is measured (offsetHeight,
// transform-immune) and the frame springs to that number on the moderate
// tier. Never "auto": framer would read the visual size under a scaled
// ancestor. Reduced motion snaps. max-h inherits down the chain, so a
// cap on the wrapper (or on this root's className) bounds the column and
// the list scrolls past it.
export function useMeasuredHeight() {
  const columnRef = useRef<HTMLDivElement | null>(null);
  const [height, setHeight] = useState<number | null>(null);
  useEffect(() => {
    const el = columnRef.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const update = () => setHeight(el.offsetHeight);
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return { columnRef, height };
}
