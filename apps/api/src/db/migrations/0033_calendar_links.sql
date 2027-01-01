-- Rooms a partner also sells on Airbnb or Booking.com: the calendar link of each listing, and
-- the reservations read from it.
CREATE TABLE `calendar_links` (
	`id` varchar(36) NOT NULL,
	`partner_id` varchar(36) NOT NULL,
	`service_id` varchar(36) NOT NULL,
	`channel` varchar(12) NOT NULL,
	`url` varchar(700) NOT NULL,
	`feed_token` varchar(64) NOT NULL,
	`served` json NOT NULL,
	`served_at` timestamp NULL,
	`tried_at` timestamp NULL,
	`synced_at` timestamp NULL,
	`error` varchar(20),
	`created_at` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `calendar_links_id` PRIMARY KEY(`id`),
	CONSTRAINT `calendar_links_url_unique` UNIQUE(`url`),
	CONSTRAINT `calendar_links_feed_token_unique` UNIQUE(`feed_token`),
	CONSTRAINT `calendar_links_partner_id_fk` FOREIGN KEY (`partner_id`) REFERENCES `partners`(`id`) ON DELETE cascade,
	CONSTRAINT `calendar_links_service_id_fk` FOREIGN KEY (`service_id`) REFERENCES `services`(`id`) ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE `outside_reservations` (
	`id` varchar(36) NOT NULL,
	`link_id` varchar(36),
	`partner_id` varchar(36) NOT NULL,
	`service_id` varchar(36) NOT NULL,
	`channel` varchar(12) NOT NULL,
	`uid` varchar(255) NOT NULL,
	`kind` varchar(12) NOT NULL,
	`status` varchar(12) NOT NULL DEFAULT 'new',
	`start_date` date NOT NULL,
	`end_date` date NOT NULL,
	`guest_name` varchar(120),
	`guest_phone` varchar(60),
	`people` int,
	`note` varchar(300),
	`phone_end` varchar(4),
	`page_url` varchar(300),
	`created_at` timestamp NOT NULL DEFAULT (now()),
	`updated_at` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `outside_reservations_id` PRIMARY KEY(`id`),
	CONSTRAINT `outside_reservations_link_id_fk` FOREIGN KEY (`link_id`) REFERENCES `calendar_links`(`id`) ON DELETE set null,
	CONSTRAINT `outside_reservations_partner_id_fk` FOREIGN KEY (`partner_id`) REFERENCES `partners`(`id`) ON DELETE cascade,
	CONSTRAINT `outside_reservations_service_id_fk` FOREIGN KEY (`service_id`) REFERENCES `services`(`id`) ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `outside_reservations_service_dates` ON `outside_reservations` (`service_id`,`start_date`,`end_date`);
