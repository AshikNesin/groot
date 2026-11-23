---
"groot": patch
---

GitHub Actions are pinned to commit SHAs everywhere. `test.yml` and
`react-doctor.yml` used `actions/checkout@v5`, and `test.yml` and
`groot-sync.yml` used `pnpm/action-setup@v4`, `actions/setup-node@v5` and
`peter-evans/create-pull-request@v6`, while the other workflows pinned to
SHAs: a moved tag would have run unreviewed code with the workflows' write
tokens. `pnpm check:action-pinning` (a static gate) fails a workflow that uses
a tag or a branch again.

The merged-branch cleanup now runs `scripts/delete-merged-branches.sh`
(tested in `tests/server/checks/delete-merged-branches.test.ts`) instead of
an inline loop:

- It passes `--` to `git push --delete`. A branch may be named `-lead` (a
  push creates it), and git read that as an option, printed its usage and
  deleted nothing.
- It exits non-zero when it cannot tell the default branch. On an empty
  repository `git remote show` answers `(unknown)`, which the loop took for a
  branch name. The step runs with `shell: bash` so that failure is not
  swallowed by its `tee` pipeline.
