---
"@groot/core": patch
---

Remove Doppler from secrets management. Secrets resolve from real
environment variables only (hosting platform env vars or a git-ignored
.env file): drop the @varlock/doppler-plugin, the DOPPLER_TOKEN item and
all doppler() resolvers from .env.schema — production secrets that are
unset now fail validation with a clear message instead of a Doppler auth
error. Setup script and docs updated to match.
