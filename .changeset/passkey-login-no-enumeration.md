---
"@groot/core": patch
---

`POST /passkey/login/options` no longer reveals which emails belong to
accounts that use passkeys. Sent an `email`, it narrowed `allowCredentials` to
that user's passkeys, and left the list empty for any other address: an
unauthenticated caller could probe emails with it, and received the account's
credential IDs. Every request now gets an empty `allowCredentials`, so the
browser offers the discoverable passkeys it holds for the site. The route still
accepts `email` and ignores it, so a client that sends it keeps working.

`generatePasskeyAuthenticationOptions()` takes no argument as a result.
