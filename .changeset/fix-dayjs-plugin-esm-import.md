---
"@groot/core": patch
---

fix(storage): add `.js` extension to `dayjs/plugin/utc` ESM import

Use `"dayjs/plugin/utc.js"` in `packages/core/src/storage/zip.ts` so Node ESM resolves the plugin from the bundled production server without `ERR_MODULE_NOT_FOUND`.
