CREATE TABLE `attachment_cleanup_jobs` (
	`id` text PRIMARY KEY,
	`drive_file_id` text NOT NULL UNIQUE,
	`status` text DEFAULT 'pending' NOT NULL,
	`retry_count` integer DEFAULT 0 NOT NULL,
	`last_error` text,
	`next_retry_at` integer NOT NULL,
	`lease_expires_at` integer,
	`created_at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL,
	`updated_at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL
);
--> statement-breakpoint
CREATE INDEX `attachment_cleanup_status_idx` ON `attachment_cleanup_jobs` (`status`,`next_retry_at`);--> statement-breakpoint
CREATE INDEX `attachment_cleanup_lease_idx` ON `attachment_cleanup_jobs` (`lease_expires_at`);