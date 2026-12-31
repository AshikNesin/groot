---
"@groot/core": minor
"@groot/ai": patch
"@groot/jobs": patch
"@groot/ui": patch
---

`@groot/core/utils/encoding.utils` exports `sha256(value)`, the SHA-256 of a string's UTF-8 bytes, and `@groot/core/errors` exports `errorMessage(error)`, which reads an `Error`'s message or any other thrown value as text. Core and jobs now call these instead of their own copies. In `@groot/ai`, the list of providers that refuse unknown fields and the Anthropic and Workers AI catalogs each have one definition, where discovery and the request path used to keep their own. No behaviour changes.
