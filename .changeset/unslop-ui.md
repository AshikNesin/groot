---
"groot": patch
"@groot/shell": patch
"@groot/jobs": patch
"@groot/ui": patch
---

The screens say less. A success toast is shown only when the result is out of sight (a saved setting, a new job, a purge count): a todo, file, passkey or key that appears, changes or leaves is its own message, and signing in or out no longer toasts. Helper lines that repeated a title are gone, buttons and dialog titles use sentence case with one name per action (`Add todo`, `New folder`, `Add job`, `Sign in`), and error toasts name what failed instead of `Error`. Todos show `1 of 3 done` in place of three pills and a status badge on each row. In Storage a file's name opens it, sizes align right, and folders are no longer tinted. Job counts of zero are not colored. Settings → Account lists the name and email once. The login page drops its dot grid, button arrows and `Welcome back`, and its default panel copy states what the starter holds. Fixes the garbled API keys description in Settings → MCP.
