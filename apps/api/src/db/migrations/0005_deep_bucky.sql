CREATE TABLE `hero_copy` (
	`id` varchar(36) NOT NULL,
	`locale` varchar(8) NOT NULL,
	`title` varchar(240) NOT NULL,
	`subtitle` varchar(600) NOT NULL DEFAULT '',
	`created_at` timestamp NOT NULL DEFAULT (now()),
	`updated_at` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `hero_copy_id` PRIMARY KEY(`id`),
	CONSTRAINT `hero_copy_locale_unique` UNIQUE(`locale`)
);
