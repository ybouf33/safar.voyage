CREATE TABLE `admin_log` (
	`id` varchar(36) NOT NULL,
	`user_id` varchar(36),
	`user_name` varchar(120) NOT NULL,
	`action` varchar(120) NOT NULL,
	`target` varchar(64),
	`about` varchar(200),
	`created_at` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `admin_log_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE INDEX `admin_log_created_idx` ON `admin_log` (`created_at`);
