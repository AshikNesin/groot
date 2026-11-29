---
"@groot/ui": patch
---

fix(ui): React Doctor findings in Switch and SearchSelect

`Switch` stretches its thumb on hover and press with `scaleX`/`scaleY` from its
top-left corner instead of animating `width` and `height`, so the browser does
not re-lay it out every frame, and renders it with `m` inside `LazyMotion`.
`SearchSelect` moves its grouping, its create row, and its option and action
rows into a hook and small components. Props and markup are unchanged.
