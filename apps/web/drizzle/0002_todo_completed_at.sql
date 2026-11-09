ALTER TABLE `todos` ADD `completed_at` integer;--> statement-breakpoint
-- Backfill: until now `updated_at` stood in for the completion time.
UPDATE `todos` SET `completed_at` = `updated_at` WHERE `completed` = 1;
