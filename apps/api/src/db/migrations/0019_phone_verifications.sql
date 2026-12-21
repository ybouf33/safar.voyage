-- WhatsApp codes that prove a phone number at sign-up. Additive: creates the table only when missing.
CREATE TABLE IF NOT EXISTS `phone_verifications` (
	`id` varchar(36) NOT NULL,
	`phone` varchar(20) NOT NULL,
	`code_hash` varchar(64) NOT NULL,
	`ip` varchar(64),
	`attempts` int NOT NULL DEFAULT 0,
	`expires_at` timestamp NOT NULL,
	`used_at` timestamp NULL,
	`created_at` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `phone_verifications_id` PRIMARY KEY(`id`),
	KEY `phone_verifications_phone_idx` (`phone`, `created_at`)
);
