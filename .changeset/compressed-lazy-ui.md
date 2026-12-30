---
"groot": patch
---

A first visit downloads about a quarter of what it did: 338 kB, down from 1,360 kB. `pnpm build` stores each text file in `dist/client/assets` as `.br` and `.gz` beside the file, and the Node server sends those bytes to a browser that accepts them, so it compresses nothing per request. Workers is unchanged: Cloudflare compresses its assets. The starter's `App.tsx` loads Storage, Jobs, Settings, Login, Setup and Consent when their route is first opened. To do the same in your app, copy its `page()` helper; it is not `React.lazy`, whose Suspense fallback holds a page back for 300ms even when its chunk arrives in 10.
