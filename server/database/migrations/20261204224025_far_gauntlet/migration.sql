CREATE TABLE `transaction_idempotency` (
	`id` text PRIMARY KEY,
	`actor_id` text NOT NULL,
	`idempotency_key` text NOT NULL,
	`fingerprint` text NOT NULL,
	`transaction_id` text NOT NULL,
	`expires_at` integer NOT NULL,
	`created_at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL,
	CONSTRAINT `fk_transaction_idempotency_actor_id_user_id_fk` FOREIGN KEY (`actor_id`) REFERENCES `user`(`id`) ON DELETE CASCADE,
	CONSTRAINT `fk_transaction_idempotency_transaction_id_transactions_id_fk` FOREIGN KEY (`transaction_id`) REFERENCES `transactions`(`id`) ON DELETE CASCADE
);
--> statement-breakpoint
CREATE UNIQUE INDEX `transaction_idempotency_actor_key_unique` ON `transaction_idempotency` (`actor_id`,`idempotency_key`);--> statement-breakpoint
CREATE INDEX `transaction_idempotency_expiry_idx` ON `transaction_idempotency` (`expires_at`);--> statement-breakpoint
CREATE INDEX `transaction_idempotency_transaction_idx` ON `transaction_idempotency` (`transaction_id`);