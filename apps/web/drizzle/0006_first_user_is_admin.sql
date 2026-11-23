-- Custom SQL migration file, put your code below! --

-- `is_admin` (the previous migration) starts false for every account. On an
-- existing install that would leave the jobs dashboard, now admin-only, with
-- no one who can open it and no page to promote anyone. The account that did
-- first-run setup is the lowest id, and it ran the app until now, so it
-- becomes the admin. A database with no users has nothing to promote.
UPDATE `users`
SET `is_admin` = true
WHERE `id` = (SELECT MIN(`id`) FROM `users`);
