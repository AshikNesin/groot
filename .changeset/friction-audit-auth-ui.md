---
"@groot/shell": patch
"@groot/ui": patch
---

Login and auth UX fixes from a production friction audit:

- Login failure toast maps 401 to "Invalid email or password." instead of surfacing the raw Axios message ("Request failed with status code 401"); network failures get a friendly line too. Same for passkey sign-in.
- Logout from the user menu shows a "Signed out" toast.
- The login page's right brand panel follows dark mode (`dark:bg-card`) instead of rendering a pure-white slab next to the dark form.
- Dropdown submenus open with a small `sideOffset` so they no longer overlap their parent menu.

- The command palette now closes on outside click / overlay tap (it opted
  into `dismissOnOutsideClick`); previously only Escape or running a
  command dismissed it.
