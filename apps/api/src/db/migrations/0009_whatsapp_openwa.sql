CREATE TABLE `whatsapp_sessions` (
	`id` varchar(36) NOT NULL,
	`session_key` varchar(64) NOT NULL,
	`status` enum('disconnected','connecting','qr_ready','connected','error') NOT NULL DEFAULT 'disconnected',
	`phone_number` varchar(40),
	`push_name` varchar(120),
	`qr_data_url` text,
	`last_error` text,
	`connected_at` timestamp NULL,
	`updated_at` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `whatsapp_sessions_id` PRIMARY KEY(`id`),
	CONSTRAINT `whatsapp_sessions_session_key_unique` UNIQUE(`session_key`)
);
--> statement-breakpoint
CREATE TABLE `whatsapp_messages` (
	`id` varchar(36) NOT NULL,
	`session_key` varchar(64) NOT NULL,
	`to_number` varchar(40) NOT NULL,
	`message` text NOT NULL,
	`kind` enum('test','partner','client') NOT NULL DEFAULT 'test',
	`status` enum('sent','failed') NOT NULL,
	`external_id` varchar(160),
	`error` text,
	`created_at` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `whatsapp_messages_id` PRIMARY KEY(`id`)
);
