---
"@groot/core": patch
---

Malformed passkey attestation or assertion data now returns 400/401 with the verifier's message instead of a 500.
