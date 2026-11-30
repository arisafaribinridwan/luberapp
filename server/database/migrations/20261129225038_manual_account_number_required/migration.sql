PRAGMA foreign_keys=OFF;--> statement-breakpoint
CREATE TABLE `__new_manual_accounts` (
	`id` text PRIMARY KEY,
	`name` text NOT NULL,
	`account_number` text NOT NULL,
	`holder_name` text NOT NULL,
	`status` text DEFAULT 'ACTIVE' NOT NULL,
	`created_by_id` text,
	`updated_by_id` text,
	`created_at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL,
	`updated_at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL,
	CONSTRAINT `fk_manual_accounts_created_by_id_user_id_fk` FOREIGN KEY (`created_by_id`) REFERENCES `user`(`id`) ON DELETE SET NULL,
	CONSTRAINT `fk_manual_accounts_updated_by_id_user_id_fk` FOREIGN KEY (`updated_by_id`) REFERENCES `user`(`id`) ON DELETE SET NULL
);
--> statement-breakpoint
INSERT INTO `__new_manual_accounts`(`id`, `name`, `account_number`, `holder_name`, `status`, `created_by_id`, `updated_by_id`, `created_at`, `updated_at`) SELECT `id`, `name`, `account_number`, `holder_name`, `status`, `created_by_id`, `updated_by_id`, `created_at`, `updated_at` FROM `manual_accounts`;--> statement-breakpoint
DROP TABLE `manual_accounts`;--> statement-breakpoint
ALTER TABLE `__new_manual_accounts` RENAME TO `manual_accounts`;--> statement-breakpoint
PRAGMA foreign_keys=ON;--> statement-breakpoint
DROP INDEX IF EXISTS `member_status_idx`;--> statement-breakpoint
DROP INDEX IF EXISTS `member_user_idx`;--> statement-breakpoint
CREATE UNIQUE INDEX `manual_account_name_unique` ON `manual_accounts` (`name`);--> statement-breakpoint
CREATE INDEX `manual_account_status_idx` ON `manual_accounts` (`status`);--> statement-breakpoint
CREATE INDEX `manual_account_created_by_idx` ON `manual_accounts` (`created_by_id`);--> statement-breakpoint
CREATE INDEX `manual_account_updated_by_idx` ON `manual_accounts` (`updated_by_id`);--> statement-breakpoint
CREATE INDEX `member_status_name_idx` ON `members` (`status`,`name`);--> statement-breakpoint
CREATE INDEX `member_name_idx` ON `members` (`name`);