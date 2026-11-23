-- Custom SQL migration file, put your code below! --

-- `jobs_singleton_idx` (the next migration) allows one created or active job
-- per (name, singleton_key). Before, that rule was only a check in the queue,
-- and concurrent enqueues could slip past it, so a database may already hold
-- duplicate pending jobs. Creating the index on top of them would fail and
-- stop the app from booting, so cancel every duplicate first, keeping one:
-- a running (active) job over a waiting one, else the earliest created.
-- Cancelled rows stay, with their data, until housekeeping removes them.
UPDATE `jobs`
SET `state` = 'cancelled',
    `completed_at` = (unixepoch() * 1000)
WHERE `state` IN ('created', 'active')
  AND `singleton_key` IS NOT NULL
  AND `id` NOT IN (
    SELECT `id`
    FROM (
      SELECT `id`,
             ROW_NUMBER() OVER (
               PARTITION BY `name`, `singleton_key`
               ORDER BY CASE `state` WHEN 'active' THEN 0 ELSE 1 END, `created_at`
             ) AS `rank`
      FROM `jobs`
      WHERE `state` IN ('created', 'active') AND `singleton_key` IS NOT NULL
    )
    WHERE `rank` = 1
  );
