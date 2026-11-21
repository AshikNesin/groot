---
"groot": patch
---

`pnpm dev` no longer needs portless. It serves plain `http://localhost:3000` on
a fresh clone with nothing installed globally. The named HTTPS URL
(`https://groot.localhost`) moved to the opt-in `pnpm dev:portless`, and
`pnpm groot:setup` no longer offers to install portless.
