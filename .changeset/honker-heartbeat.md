---
"@groot/jobs": patch
---

fix(jobs): heartbeat honker job claims so jobs running past 30s aren't re-run

The SQLite (honker) adapter claimed jobs with a 30s visibility timeout and never extended it. A handler that ran longer than that lost its claim mid-run: honker handed the job to the next claim and ran it again, and the original run's completion UPDATE (guarded on an unexpired claim) matched nothing. A 45s job ran three times and was never marked completed. `work()` now heartbeats the claim every 10s while the handler runs, so a job runs once however long it takes; the 30s lease still bounds how long a crashed worker's job stays invisible before it is retried.
