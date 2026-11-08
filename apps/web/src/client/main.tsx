import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import App from "./App";
// Inter loads from JS, not from the shell CSS: an @import there is inlined by
// Tailwind before Vite sees it, so the fonts' relative url()s were never
// emitted and production served index.html in their place.
import "@fontsource-variable/inter";
import "@groot/shell/index.css";
import { initTheme } from "@groot/shell/lib/theme";
import { ShellQueryProvider, createShellQueryClient } from "@groot/shell/lib/query-client";

initTheme();

// After a deploy, a tab still running the old bundle asks for chunks that no
// longer exist. Reload once to pick up the new build instead of breaking.
window.addEventListener("vite:preloadError", (event) => {
  try {
    if (sessionStorage.getItem("chunk-reload") === "1") return;
    sessionStorage.setItem("chunk-reload", "1");
  } catch {
    return;
  }
  event.preventDefault();
  window.location.reload();
});
// Re-arm only once this build has run for a while, so a chunk that fails
// right after boot cannot reload in a loop.
window.setTimeout(() => {
  try {
    sessionStorage.removeItem("chunk-reload");
  } catch {
    // Storage blocked: nothing to clear.
  }
}, 10_000);

// The shell owns the defaults (5-minute freshness, one query retry, no
// mutation retries) and resets the cache on every sign-in and sign-out.
const queryClient = createShellQueryClient();

const rootElement = document.getElementById("root");

if (!rootElement) {
  throw new Error("Root element not found");
}

createRoot(rootElement).render(
  <StrictMode>
    <ShellQueryProvider client={queryClient}>
      <App />
    </ShellQueryProvider>
  </StrictMode>,
);
