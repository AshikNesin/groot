---
"@groot/jobs": patch
"@groot/shell": patch
"@groot/ui": patch
---

fix: clear React Doctor findings that have a local fix

The jobs table splits its empty, error, and loading states out of the list component. The shell account menu is its own component, and the code editor keeps one empty link-range list so its extension memo is stable. A command-menu row resolves its data outside the row component. Dialog, alert dialog, tabs, tooltip, the fluid highlight, and the command menu render Motion through `m` inside `LazyMotion`. Dialog tests name the dialog with `DialogTitle`.
