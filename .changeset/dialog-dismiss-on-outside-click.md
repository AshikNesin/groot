---
"@groot/ui": minor
---

`DialogContent` now dismisses on a click outside the dialog (overlay/pointer-down) by default, matching platform modal conventions — previously outside clicks were ignored everywhere except the command palette, which had to opt in explicitly.

If a dialog holds input that is expensive to re-enter, opt out with `<DialogContent dismissOnOutsideClick={false}>`; the X button, Escape and `DialogClose` keep working either way.
