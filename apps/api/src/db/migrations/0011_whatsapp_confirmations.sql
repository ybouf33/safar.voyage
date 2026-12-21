CREATE TABLE `whatsapp_confirmations` (
	`id` varchar(36) NOT NULL,
	`session_key` varchar(64) NOT NULL,
	`to_number` varchar(40) NOT NULL,
	`to_lid` varchar(80),
	`question` text NOT NULL,
	`status` enum('pending','confirmed','declined','expired') NOT NULL DEFAULT 'pending',
	`external_id` varchar(160),
	`reply_text` text,
	`reply_name` varchar(120),
	`answered_at` timestamp NULL,
	`created_at` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `whatsapp_confirmations_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE INDEX `whatsapp_confirmations_pending_idx` ON `whatsapp_confirmations` (`session_key`,`status`,`to_number`);
