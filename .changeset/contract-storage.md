---
"groot": minor
"@groot/core": minor
"@groot/shell": minor
---

The storage API (`/api/v1/storage`) has one contract, `storageContract`
(`@groot/core/storage/storage.schema`), which the server answers and
`storageApi` calls. The requests, the answers, `storageRoutes` and `storageApi`
are the same as before, so nothing has to change. Two calls that the server
always refused, `storageApi.deleteFolder("")` and `storageApi.deleteFolder("..")`,
now reject before a request is sent.
