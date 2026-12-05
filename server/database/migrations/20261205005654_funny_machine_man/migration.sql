ALTER TABLE `transactions` ADD `reversal_of_transaction_id` text;--> statement-breakpoint
ALTER TABLE `transactions` ADD `reversal_reason` text;--> statement-breakpoint
PRAGMA foreign_keys=OFF;--> statement-breakpoint
CREATE TABLE `__new_transactions` (
	`id` text PRIMARY KEY,
	`tx_type` text NOT NULL,
	`fund_purpose` text,
	`tx_date` text NOT NULL,
	`debit_account` text NOT NULL,
	`credit_account` text NOT NULL,
	`amount` integer NOT NULL,
	`description` text NOT NULL,
	`meeting_reference` text,
	`related_transaction_id` text,
	`reversal_of_transaction_id` text,
	`reversal_reason` text,
	`member_id` text,
	`destination_account` text,
	`source_account` text,
	`attachment_url` text,
	`attachment_drive_id` text,
	`created_by_id` text NOT NULL,
	`created_at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL,
	CONSTRAINT `fk_transactions_member_id_members_id_fk` FOREIGN KEY (`member_id`) REFERENCES `members`(`id`) ON DELETE RESTRICT,
	CONSTRAINT `fk_transactions_destination_account_manual_accounts_id_fk` FOREIGN KEY (`destination_account`) REFERENCES `manual_accounts`(`id`) ON DELETE RESTRICT,
	CONSTRAINT `fk_transactions_source_account_manual_accounts_id_fk` FOREIGN KEY (`source_account`) REFERENCES `manual_accounts`(`id`) ON DELETE RESTRICT,
	CONSTRAINT `fk_transactions_created_by_id_user_id_fk` FOREIGN KEY (`created_by_id`) REFERENCES `user`(`id`) ON DELETE RESTRICT
);
--> statement-breakpoint
INSERT INTO `__new_transactions`(`id`, `tx_type`, `fund_purpose`, `tx_date`, `debit_account`, `credit_account`, `amount`, `description`, `meeting_reference`, `related_transaction_id`, `reversal_of_transaction_id`, `reversal_reason`, `member_id`, `destination_account`, `source_account`, `attachment_url`, `attachment_drive_id`, `created_by_id`, `created_at`) SELECT `id`, `tx_type`, `fund_purpose`, `tx_date`, `debit_account`, `credit_account`, `amount`, `description`, `meeting_reference`, `related_transaction_id`, `reversal_of_transaction_id`, `reversal_reason`, `member_id`, `destination_account`, `source_account`, `attachment_url`, `attachment_drive_id`, `created_by_id`, `created_at` FROM `transactions`;--> statement-breakpoint
DROP TABLE `transactions`;--> statement-breakpoint
ALTER TABLE `__new_transactions` RENAME TO `transactions`;--> statement-breakpoint
PRAGMA foreign_keys=ON;--> statement-breakpoint
CREATE INDEX `transaction_type_idx` ON `transactions` (`tx_type`);--> statement-breakpoint
CREATE INDEX `transaction_date_idx` ON `transactions` (`tx_date`);--> statement-breakpoint
CREATE INDEX `transaction_member_idx` ON `transactions` (`member_id`);--> statement-breakpoint
CREATE INDEX `transaction_related_idx` ON `transactions` (`related_transaction_id`);--> statement-breakpoint
CREATE INDEX `transaction_reversal_idx` ON `transactions` (`reversal_of_transaction_id`);--> statement-breakpoint
CREATE INDEX `transaction_destination_account_idx` ON `transactions` (`destination_account`);--> statement-breakpoint
CREATE INDEX `transaction_source_account_idx` ON `transactions` (`source_account`);--> statement-breakpoint
CREATE INDEX `transaction_created_by_idx` ON `transactions` (`created_by_id`);
