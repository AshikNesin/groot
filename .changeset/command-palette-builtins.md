---
"@groot/shell": minor
---

The command palette takes `builtIns` again, and `Layout` takes `commandBuiltIns`. Passing `false` drops the shell's Navigation, Theme and Account groups, for an app that builds its own and would otherwise list them twice. The Fluid command menu rewrite (#147) had removed the option.
