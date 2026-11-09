---
"@groot/jobs": patch
"@groot/shell": patch
"@groot/web": patch
---

fix: make the remaining implicit state machines explicit, and index them all

- shell: `/login` runs one sign-in at a time. While a password or passkey
  sign-in runs, its button shows that it is busy and the other method is
  disabled, so a double click no longer starts a second WebAuthn prompt (which
  the browser refuses with an error toast).
- shell: `CodeMirrorEditor` loads as `loading`, then `ready` or `failed`. When
  its chunks fail to load (a dropped connection, or a deploy under an open
  tab) it renders a plain text field that still edits the value, where it
  used to stay blank.
- jobs: the bulk "Rerun N" button counts and sends only the selected jobs the
  job state machine allows to re-run (completed and failed); with none it is
  disabled and says why. It used to send every selected job, and the server
  refused the rest.
- jobs: the runner's tick is one tagged slot (`idle`, or `running` with a
  `rerun` flag) instead of two fields that had to agree. Behaviour is
  unchanged.
- web: the Node process moves from `serving` to `draining` on the first
  SIGTERM/SIGINT. A second signal during the drain now exits at once, where it
  used to start a second shutdown that cut the first one short.
- docs: `docs/reference/state-machines.md` lists every state machine with its
  states, the file that moves it and the test that pins it.
