---
"@groot/ui": patch
---

`SelectContent` now defaults to `position="popper"`, a dropdown anchored below the trigger and at least as wide as it. The previous default, Radix's `"item-aligned"`, opened the list on top of the trigger, covering the selected value and the fields around it. Pass `position="item-aligned"` to keep the old behaviour.
