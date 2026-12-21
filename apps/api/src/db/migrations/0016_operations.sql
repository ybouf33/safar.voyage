ALTER TABLE `users` ADD `active` boolean DEFAULT true NOT NULL;
--> statement-breakpoint
ALTER TABLE `users` ADD `prefs` json;
--> statement-breakpoint
ALTER TABLE `plans` ADD `admin_notes` text;
--> statement-breakpoint
CREATE TABLE `plan_messages` (
	`id` varchar(36) NOT NULL,
	`plan_id` varchar(36) NOT NULL,
	`author` enum('traveller','admin') NOT NULL,
	`author_name` varchar(120) NOT NULL,
	`body` text NOT NULL,
	`created_at` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `plan_messages_id` PRIMARY KEY(`id`),
	CONSTRAINT `plan_messages_plan_id_plans_id_fk` FOREIGN KEY (`plan_id`) REFERENCES `plans`(`id`) ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE `reviews` (
	`id` varchar(36) NOT NULL,
	`plan_item_id` varchar(36) NOT NULL,
	`partner_id` varchar(36) NOT NULL,
	`user_id` varchar(36) NOT NULL,
	`rating` int NOT NULL,
	`comment` text NOT NULL,
	`reply` text,
	`created_at` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `reviews_id` PRIMARY KEY(`id`),
	CONSTRAINT `reviews_plan_item_id_unique` UNIQUE(`plan_item_id`),
	CONSTRAINT `reviews_plan_item_id_plan_items_id_fk` FOREIGN KEY (`plan_item_id`) REFERENCES `plan_items`(`id`) ON DELETE cascade,
	CONSTRAINT `reviews_partner_id_partners_id_fk` FOREIGN KEY (`partner_id`) REFERENCES `partners`(`id`) ON DELETE cascade,
	CONSTRAINT `reviews_user_id_users_id_fk` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE `partner_blocks` (
	`id` varchar(36) NOT NULL,
	`partner_id` varchar(36) NOT NULL,
	`service_id` varchar(36),
	`start_date` date NOT NULL,
	`end_date` date NOT NULL,
	`note` varchar(200) NOT NULL DEFAULT '',
	`created_at` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `partner_blocks_id` PRIMARY KEY(`id`),
	CONSTRAINT `partner_blocks_partner_id_partners_id_fk` FOREIGN KEY (`partner_id`) REFERENCES `partners`(`id`) ON DELETE cascade,
	CONSTRAINT `partner_blocks_service_id_services_id_fk` FOREIGN KEY (`service_id`) REFERENCES `services`(`id`) ON DELETE cascade
);
