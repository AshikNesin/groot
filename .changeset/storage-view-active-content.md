---
"@groot/shell": patch
"@groot/core": patch
---

"View" on the Storage page no longer runs script from an uploaded file. It
opened the file through a same-origin `blob:` URL, which dropped the
`Content-Disposition: attachment` the download route sets for HTML, SVG, XML
and JavaScript, so an uploaded `.html` ran its script with the viewer's
session. Such files now open as plain text. The rule for which types are
active is `isActiveContentType` in `@groot/core/storage/storage.schema`, shared
by the route and the client.
