---
"@groot/core": minor
---

**Production state defaults to one `/data` volume.** With `NODE_ENV=production` and no `DATABASE_URL`, the Node runtime now opens `file:/data/prod.db` (`defaultDatabaseUrl()` in `@groot/core/env`; development keeps `file:./data/dev.db`). Before, production silently fell back to `./data/dev.db` inside the app directory. Set `DATABASE_URL` to keep an existing path.

`bootstrap({ storage })` also accepts a factory that receives the validated env, and `uploadsRoot(env)` (`@groot/core/storage/node`) puts production uploads in `/data/uploads` (next to the database), so the Node entry no longer writes them to `./local/uploads` under the app directory, where a redeploy wipes them. `UPLOADS_DIR` overrides the location. Move existing files into the new folder if you used local uploads in production.
