CREATE TABLE `hero_slides` (
	`id` varchar(36) NOT NULL,
	`title` varchar(120) NOT NULL,
	`description` varchar(240) NOT NULL DEFAULT '',
	`backdrop_url` varchar(500) NOT NULL,
	`card_url` varchar(500) NOT NULL,
	`link_url` varchar(500) NOT NULL DEFAULT '',
	`sort_order` int NOT NULL DEFAULT 0,
	`active` boolean NOT NULL DEFAULT true,
	`created_at` timestamp NOT NULL DEFAULT (now()),
	`updated_at` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `hero_slides_id` PRIMARY KEY(`id`)
);
