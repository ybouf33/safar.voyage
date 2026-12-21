CREATE TABLE IF NOT EXISTS `whatsapp_outbox` (
  `id` varchar(36) NOT NULL,
  `to_number` varchar(40) NOT NULL,
  `message` text NOT NULL,
  `kind` enum('test','partner','client') NOT NULL DEFAULT 'partner',
  `plan_id` varchar(36) DEFAULT NULL,
  `partner_id` varchar(36) DEFAULT NULL,
  `status` enum('pending','sending','sent','failed') NOT NULL DEFAULT 'pending',
  `attempts` int NOT NULL DEFAULT 0,
  `not_before` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `external_id` varchar(160) DEFAULT NULL,
  `error` text,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `sent_at` timestamp NULL DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `whatsapp_outbox_queue_idx` (`status`,`not_before`,`created_at`)
);
