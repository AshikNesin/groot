---
"@groot/ui": patch
---

Select: the menu gets `p-1` on its viewport (it sat on `SelectGroup`, so ungrouped items touched the menu's edge), triggers default to `w-full` instead of `w-fit` so they match the inputs beside them (pass a width class, e.g. `w-fit`, for compact triggers), and the menu aligns to the trigger's start edge instead of centring.
