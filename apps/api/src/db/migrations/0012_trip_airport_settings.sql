ALTER TABLE `plans` ADD `arrival_airport` varchar(3);
--> statement-breakpoint
ALTER TABLE `plans` ADD `locale` varchar(5) DEFAULT 'en' NOT NULL;
--> statement-breakpoint
CREATE TABLE `app_settings` (
	`setting_key` varchar(64) NOT NULL,
	`value` json NOT NULL,
	`updated_at` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `app_settings_setting_key` PRIMARY KEY(`setting_key`)
);
