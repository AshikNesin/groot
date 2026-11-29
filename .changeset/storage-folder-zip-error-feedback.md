---
"groot": patch
"@groot/shell": patch
---

fix(shell): folder ZIP download reports server errors

The storage page handed the folder ZIP URL straight to the browser through a
link, so an error response (404, a 429 from the storage rate limiter, a 500)
was saved as `download.json` with no message on the page. `downloadFolder()`
now requests the ZIP first: on an error it rejects with the `ApiError`, shown
as a "Download failed" toast, and saves nothing; on success it cancels that
read and hands the URL to the browser, which still streams the archive to
disk. `downloadFolder()` now returns a promise. `apiClient.getResponse()` is
new: a GET whose body the caller reads or cancels.
