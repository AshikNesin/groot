---
"groot": patch
---

`pnpm check:pnpm-policy` parses `pnpm-workspace.yaml` as YAML instead of
scanning lines, so it reads the `trustPolicyExclude` list however it is
written. The scanner read only `- item` lines under the key, so
`trustPolicyExclude: ["semver"]` passed with nothing checked. A bare name
exempts every release of a package, and pnpm accepts one in that list.

An exclude must now be a full `major.minor.patch` (with an optional
prerelease or build). pnpm already refuses a range there, so those forms
broke the install; the guard now fails them too, naming the entry. A file
that is not valid YAML fails the check instead of passing it.
