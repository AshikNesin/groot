---
"groot": patch
"@groot/shell": patch
---

fix(shell): save the folder ZIP from a blob

After checking the response, the storage page still handed the folder ZIP
URL to the browser to download, and in some browsers that did nothing.
`downloadFolder()` now reads the archive from the one request it makes and
saves it through a blob URL, as `downloadFile()` does, with a "Downloaded"
toast; errors still reject. `storageApi.folderZip()` is new. Blob URLs are
revoked after a delay instead of at once. Removes `apiClient.getResponse()`,
added in the previous patch and now unused.
