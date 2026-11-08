---
"@groot/jobs": patch
---

fix(jobs): croner 11, so `?` in a schedule no longer fires every day

croner 10 read `?` in the day-of-month or day-of-week field as `*`, so a
schedule like `0 0 ? * MON` ran daily. croner 11 reads it as "no constraint on
this field", and the job runs on Mondays only. Fixed-time schedules in a
daylight-saving spring-forward gap now run at the first valid time after the
gap (`30 2 * * *` runs at 3:00, not 3:30). `nextCronRun()` still never returns
the instant it starts from; new tests pin both behaviours.
