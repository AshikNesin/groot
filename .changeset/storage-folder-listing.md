---
"@groot/core": patch
---

Node local storage lists one folder level by reading only that directory instead of walking every nested directory and sorting all of its keys on each page. Listing the root of a 10,000-file account (100 folders × 100 files) measured ~10x faster over HTTP (35.5 ms → 3.5 ms p50) and ~16x with 20,000 files; the response and pagination are unchanged.
