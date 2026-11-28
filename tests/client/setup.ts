import { expect, afterEach } from "vite-plus/test";
import { cleanup } from "@testing-library/react";
import * as matchers from "@testing-library/jest-dom/matchers";
import { MotionGlobalConfig } from "motion/react";
import { toast } from "sonner";
import { pinClockWhileLoadingAndBeforeEachTest } from "../test-clock";

pinClockWhileLoadingAndBeforeEachTest();

// Extend Vitest's expect with jest-dom matchers
expect.extend(matchers);

// Motion animations (dialogs, tooltips, tabs, …) finish at once under test, so
// assertions never catch a surface mid-fade or still mounted for its exit.
MotionGlobalConfig.skipAnimations = true;
// Base UI popups likewise skip their open/close transitions.
(globalThis as { BASE_UI_ANIMATIONS_DISABLED?: boolean }).BASE_UI_ANIMATIONS_DISABLED = true;

// jsdom lacks the Pointer Capture, scroll-into-view and ResizeObserver APIs
// Base UI primitives (Select, Menu, Tooltip, …), cmdk and the command menu rely on. Minimal stubs — enough for the
// interaction paths exercised by component tests; not a faithful polyfill.
if (typeof window !== "undefined") {
  if (!Element.prototype.hasPointerCapture) {
    Element.prototype.hasPointerCapture = () => false;
  }
  if (!Element.prototype.setPointerCapture) {
    Element.prototype.setPointerCapture = () => {};
  }
  if (!Element.prototype.releasePointerCapture) {
    Element.prototype.releasePointerCapture = () => {};
  }
  if (!Element.prototype.getAnimations) {
    Element.prototype.getAnimations = () => [];
  }
  if (!Element.prototype.scrollIntoView) {
    Element.prototype.scrollIntoView = () => {};
  }
  if (!Element.prototype.scrollTo) {
    Element.prototype.scrollTo = () => {};
  }
  if (!window.matchMedia) {
    window.matchMedia = (query: string) =>
      ({
        matches: false,
        media: query,
        onchange: null,
        addEventListener() {},
        removeEventListener() {},
        addListener() {},
        removeListener() {},
        dispatchEvent: () => false,
      }) as MediaQueryList;
  }
  if (!window.ResizeObserver) {
    window.ResizeObserver = class {
      observe() {}
      unobserve() {}
      disconnect() {}
    };
  }
}

// Base UI's scroll lock and inert handling write attributes onto <html> and
// <body>; snapshot them so each test starts from the same root.
const rootAttributes = (el: Element) =>
  new Map(Array.from(el.attributes, (a) => [a.name, a.value]));
const initialAttributes =
  typeof document === "undefined"
    ? []
    : [document.documentElement, document.body].map((el) => [el, rootAttributes(el)] as const);

// Cleanup after each test
afterEach(() => {
  cleanup();
  toast.dismiss();
  for (const [el, attributes] of initialAttributes) {
    for (const { name } of Array.from(el.attributes)) {
      if (!attributes.has(name)) el.removeAttribute(name);
    }
    for (const [name, value] of attributes) el.setAttribute(name, value);
  }
});
