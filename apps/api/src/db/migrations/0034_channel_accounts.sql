-- Airbnb and Booking.com connected with a login, through Channex.
CREATE TABLE `channel_accounts` (
	`partner_id` varchar(36) NOT NULL,
	`server` varchar(10) NOT NULL,
	`property_id` varchar(36) NOT NULL,
	`group_id` varchar(36) NOT NULL,
	`sites` json NOT NULL,
	`problem` varchar(20),
	`synced_at` timestamp NULL,
	`created_at` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `channel_accounts_partner_id` PRIMARY KEY(`partner_id`),
	CONSTRAINT `channel_accounts_property_id_unique` UNIQUE(`property_id`),
	CONSTRAINT `channel_accounts_partner_id_fk` FOREIGN KEY (`partner_id`) REFERENCES `partners`(`id`) ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE `channel_rooms` (
	`service_id` varchar(36) NOT NULL,
	`partner_id` varchar(36) NOT NULL,
	`room_type_id` varchar(36) NOT NULL,
	`rate_plan_id` varchar(36) NOT NULL,
	`sent` json NOT NULL,
	CONSTRAINT `channel_rooms_service_id` PRIMARY KEY(`service_id`),
	CONSTRAINT `channel_rooms_room_type_id_unique` UNIQUE(`room_type_id`),
	CONSTRAINT `channel_rooms_rate_plan_id_unique` UNIQUE(`rate_plan_id`),
	CONSTRAINT `channel_rooms_service_id_fk` FOREIGN KEY (`service_id`) REFERENCES `services`(`id`) ON DELETE cascade,
	CONSTRAINT `channel_rooms_partner_id_fk` FOREIGN KEY (`partner_id`) REFERENCES `partners`(`id`) ON DELETE cascade
);
--> statement-breakpoint
ALTER TABLE `outside_reservations` ADD `remote_id` varchar(36);
--> statement-breakpoint
ALTER TABLE `outside_reservations` ADD `code` varchar(60);
--> statement-breakpoint
ALTER TABLE `outside_reservations` ADD `asked` timestamp NULL;
--> statement-breakpoint
CREATE INDEX `outside_reservations_remote` ON `outside_reservations` (`remote_id`);
