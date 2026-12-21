ALTER TABLE `whatsapp_outbox` ADD `mode` enum('text','confirm') NOT NULL DEFAULT 'text' AFTER `kind`;
--> statement-breakpoint
ALTER TABLE `whatsapp_confirmations` ADD `plan_id` varchar(36) NULL AFTER `question`;
--> statement-breakpoint
ALTER TABLE `whatsapp_confirmations` ADD `partner_id` varchar(36) NULL AFTER `plan_id`;
