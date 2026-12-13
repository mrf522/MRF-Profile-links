-- ============================================================================
-- MRF-QR — Phase 01 Initial MySQL Database Schema (FOR REVIEW ONLY - DO NOT RUN)
-- Target Engine: MySQL 8.0+ / MariaDB 10.6+ (InnoDB)
-- Charset: utf8mb4 / utf8mb4_unicode_ci (Arabic RTL + English LTR)
-- All timestamps are stored in UTC.
-- ============================================================================

SET NAMES utf8mb4;
SET FOREIGN_KEY_CHECKS = 0;

-- ----------------------------------------------------------------------------
-- 1. Identity, Profiles, Admin & Security Infrastructure
-- ----------------------------------------------------------------------------

CREATE TABLE `users` (
    `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    `uuid` CHAR(36) NOT NULL,
    `email` VARCHAR(191) NOT NULL,
    `password_hash` VARCHAR(255) NOT NULL,
    `status` ENUM('pending_verification', 'active', 'suspended', 'deleted') NOT NULL DEFAULT 'active',
    `email_verified_at` DATETIME NULL,
    `failed_login_attempts` SMALLINT UNSIGNED NOT NULL DEFAULT 0,
    `locked_until` DATETIME NULL,
    `last_login_at` DATETIME NULL,
    `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    `updated_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (`id`),
    UNIQUE KEY `uk_users_uuid` (`uuid`),
    UNIQUE KEY `uk_users_email` (`email`),
    KEY `idx_users_status` (`status`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE `user_profiles` (
    `user_id` BIGINT UNSIGNED NOT NULL,
    `full_name` VARCHAR(150) NOT NULL,
    `company_name` VARCHAR(150) NULL,
    `phone` VARCHAR(30) NULL,
    `preferred_locale` ENUM('ar', 'en') NOT NULL DEFAULT 'ar',
    `timezone` VARCHAR(64) NOT NULL DEFAULT 'UTC',
    `country_code` CHAR(2) NULL,
    `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    `updated_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (`user_id`),
    CONSTRAINT `fk_user_profiles_user`
        FOREIGN KEY (`user_id`) REFERENCES `users` (`id`)
        ON DELETE CASCADE ON UPDATE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE `admin_users` (
    `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    `email` VARCHAR(191) NOT NULL,
    `full_name` VARCHAR(150) NOT NULL,
    `password_hash` VARCHAR(255) NOT NULL,
    `role` ENUM('super_admin', 'support_admin', 'finance_admin') NOT NULL DEFAULT 'support_admin',
    `preferred_locale` ENUM('ar', 'en') NOT NULL DEFAULT 'ar',
    `is_active` TINYINT(1) NOT NULL DEFAULT 1,
    `mfa_secret_encrypted` VARCHAR(255) NULL,
    `last_login_at` DATETIME NULL,
    `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    `updated_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (`id`),
    UNIQUE KEY `uk_admin_email` (`email`),
    KEY `idx_admin_role_active` (`role`, `is_active`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE `audit_logs` (
    `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    `actor_type` ENUM('admin', 'user', 'system', 'webhook') NOT NULL,
    `actor_id` BIGINT UNSIGNED NULL,
    `action` VARCHAR(100) NOT NULL,
    `target_type` VARCHAR(60) NULL,
    `target_id` BIGINT UNSIGNED NULL,
    `ip_address_hash` CHAR(64) NULL,
    `metadata_json` JSON NULL,
    `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (`id`),
    KEY `idx_audit_actor` (`actor_type`, `actor_id`),
    KEY `idx_audit_action` (`action`),
    KEY `idx_audit_target` (`target_type`, `target_id`),
    KEY `idx_audit_created_at` (`created_at`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE `rate_limits` (
    `bucket_key` VARCHAR(128) NOT NULL,
    `attempts` INT UNSIGNED NOT NULL DEFAULT 0,
    `window_reset_at` DATETIME NOT NULL,
    `blocked_until` DATETIME NULL,
    PRIMARY KEY (`bucket_key`),
    KEY `idx_rl_reset_at` (`window_reset_at`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ----------------------------------------------------------------------------
-- 2. Subscription Plans, Subscriptions, Credit Wallets & Packages
-- ----------------------------------------------------------------------------

CREATE TABLE `subscription_plans` (
    `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
    `code` VARCHAR(50) NOT NULL,
    `name_ar` VARCHAR(120) NOT NULL,
    `name_en` VARCHAR(120) NOT NULL,
    `description_ar` TEXT NULL,
    `description_en` TEXT NULL,
    `billing_interval` ENUM('monthly', 'annual', 'custom') NOT NULL DEFAULT 'monthly',
    `duration_days` SMALLINT UNSIGNED NOT NULL,
    `price_cents` INT UNSIGNED NOT NULL,
    `currency` CHAR(3) NOT NULL DEFAULT 'USD',
    `credits_per_cycle` INT UNSIGNED NOT NULL,
    `max_pdf_size_mb` SMALLINT UNSIGNED NOT NULL DEFAULT 25,
    `is_active` TINYINT(1) NOT NULL DEFAULT 1,
    `sort_order` SMALLINT UNSIGNED NOT NULL DEFAULT 0,
    `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    `updated_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (`id`),
    UNIQUE KEY `uk_sub_plans_code` (`code`),
    KEY `idx_sub_plans_active_interval` (`is_active`, `billing_interval`, `sort_order`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE `subscriptions` (
    `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    `user_id` BIGINT UNSIGNED NOT NULL,
    `plan_id` INT UNSIGNED NOT NULL,
    `status` ENUM('active', 'expired', 'cancelled', 'revoked') NOT NULL DEFAULT 'active',
    `source_type` ENUM('payment', 'serial', 'admin_grant') NOT NULL,
    `source_reference_id` BIGINT UNSIGNED NULL,
    `starts_at` DATETIME NOT NULL,
    `ends_at` DATETIME NOT NULL,
    `auto_renew` TINYINT(1) NOT NULL DEFAULT 0,
    `cancelled_at` DATETIME NULL,
    `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    `updated_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (`id`),
    KEY `idx_subs_user_status` (`user_id`, `status`),
    KEY `idx_subs_ends_at` (`status`, `ends_at`),
    CONSTRAINT `fk_subs_user`
        FOREIGN KEY (`user_id`) REFERENCES `users` (`id`)
        ON DELETE RESTRICT ON UPDATE RESTRICT,
    CONSTRAINT `fk_subs_plan`
        FOREIGN KEY (`plan_id`) REFERENCES `subscription_plans` (`id`)
        ON DELETE RESTRICT ON UPDATE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE `credit_wallets` (
    `user_id` BIGINT UNSIGNED NOT NULL,
    `trial_credits_balance` INT UNSIGNED NOT NULL DEFAULT 0,
    `subscription_credits_balance` INT UNSIGNED NOT NULL DEFAULT 0,
    `purchased_credits_balance` INT UNSIGNED NOT NULL DEFAULT 0,
    `lifetime_credits_consumed` BIGINT UNSIGNED NOT NULL DEFAULT 0,
    `version` INT UNSIGNED NOT NULL DEFAULT 1,
    `updated_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (`user_id`),
    CONSTRAINT `chk_cw_non_negative` CHECK (
        `trial_credits_balance` >= 0
        AND `subscription_credits_balance` >= 0
        AND `purchased_credits_balance` >= 0
    ),
    CONSTRAINT `fk_cw_user`
        FOREIGN KEY (`user_id`) REFERENCES `users` (`id`)
        ON DELETE CASCADE ON UPDATE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE `credit_transactions` (
    `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    `user_id` BIGINT UNSIGNED NOT NULL,
    `wallet_bucket` ENUM('trial', 'subscription', 'purchased') NOT NULL,
    `transaction_type` ENUM(
        'trial_grant',
        'subscription_grant',
        'subscription_cycle_reset',
        'package_purchase',
        'serial_grant',
        'pdf_consume',
        'refund',
        'admin_adjustment'
    ) NOT NULL,
    `amount_delta` INT NOT NULL,
    `balance_after` INT UNSIGNED NOT NULL,
    `reference_type` VARCHAR(40) NULL,
    `reference_id` BIGINT UNSIGNED NULL,
    `idempotency_key` VARCHAR(100) NOT NULL,
    `note` VARCHAR(255) NULL,
    `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (`id`),
    UNIQUE KEY `uk_ct_idempotency` (`idempotency_key`),
    KEY `idx_ct_user_created` (`user_id`, `created_at`),
    KEY `idx_ct_type` (`transaction_type`),
    KEY `idx_ct_ref` (`reference_type`, `reference_id`),
    CONSTRAINT `chk_ct_nonzero` CHECK (`amount_delta` <> 0),
    CONSTRAINT `fk_ct_user`
        FOREIGN KEY (`user_id`) REFERENCES `users` (`id`)
        ON DELETE RESTRICT ON UPDATE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE `credit_packages` (
    `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
    `code` VARCHAR(50) NOT NULL,
    `name_ar` VARCHAR(120) NOT NULL,
    `name_en` VARCHAR(120) NOT NULL,
    `credits_amount` INT UNSIGNED NOT NULL,
    `price_cents` INT UNSIGNED NOT NULL,
    `currency` CHAR(3) NOT NULL DEFAULT 'USD',
    `is_active` TINYINT(1) NOT NULL DEFAULT 1,
    `sort_order` SMALLINT UNSIGNED NOT NULL DEFAULT 0,
    `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    `updated_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (`id`),
    UNIQUE KEY `uk_cp_code` (`code`),
    KEY `idx_cp_active` (`is_active`, `sort_order`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ----------------------------------------------------------------------------
-- 3. Serial Number Licensing System
-- ----------------------------------------------------------------------------

CREATE TABLE `serial_batches` (
    `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    `batch_code` VARCHAR(40) NOT NULL,
    `serial_type` ENUM('monthly_subscription', 'annual_subscription', 'credit_package', 'promotional', 'custom') NOT NULL,
    `quantity` INT UNSIGNED NOT NULL,
    `label` VARCHAR(150) NOT NULL,
    `created_by_admin_id` BIGINT UNSIGNED NOT NULL,
    `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (`id`),
    UNIQUE KEY `uk_sb_batch_code` (`batch_code`),
    CONSTRAINT `fk_sb_admin`
        FOREIGN KEY (`created_by_admin_id`) REFERENCES `admin_users` (`id`)
        ON DELETE RESTRICT ON UPDATE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE `serial_numbers` (
    `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    `batch_id` BIGINT UNSIGNED NULL,
    `serial_hash` CHAR(64) NOT NULL,
    `masked_hint` VARCHAR(32) NOT NULL,
    `serial_type` ENUM('monthly_subscription', 'annual_subscription', 'credit_package', 'promotional', 'custom') NOT NULL,
    `target_plan_id` INT UNSIGNED NULL,
    `target_package_id` INT UNSIGNED NULL,
    `custom_credits` INT UNSIGNED NULL,
    `custom_duration_days` SMALLINT UNSIGNED NULL,
    `status` ENUM('unused', 'redeemed', 'revoked', 'expired') NOT NULL DEFAULT 'unused',
    `expires_at` DATETIME NULL,
    `revoked_at` DATETIME NULL,
    `revoked_by_admin_id` BIGINT UNSIGNED NULL,
    `revocation_reason` VARCHAR(255) NULL,
    `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (`id`),
    UNIQUE KEY `uk_sn_hash` (`serial_hash`),
    KEY `idx_sn_batch` (`batch_id`),
    KEY `idx_sn_hint` (`masked_hint`),
    KEY `idx_sn_status_type` (`status`, `serial_type`),
    KEY `idx_sn_expires_at` (`expires_at`),
    CONSTRAINT `fk_sn_batch`
        FOREIGN KEY (`batch_id`) REFERENCES `serial_batches` (`id`)
        ON DELETE SET NULL ON UPDATE RESTRICT,
    CONSTRAINT `fk_sn_plan`
        FOREIGN KEY (`target_plan_id`) REFERENCES `subscription_plans` (`id`)
        ON DELETE RESTRICT ON UPDATE RESTRICT,
    CONSTRAINT `fk_sn_package`
        FOREIGN KEY (`target_package_id`) REFERENCES `credit_packages` (`id`)
        ON DELETE RESTRICT ON UPDATE RESTRICT,
    CONSTRAINT `fk_sn_revoked_admin`
        FOREIGN KEY (`revoked_by_admin_id`) REFERENCES `admin_users` (`id`)
        ON DELETE RESTRICT ON UPDATE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE `serial_activations` (
    `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    `serial_id` BIGINT UNSIGNED NOT NULL,
    `user_id` BIGINT UNSIGNED NOT NULL,
    `granted_subscription_id` BIGINT UNSIGNED NULL,
    `granted_credits` INT UNSIGNED NOT NULL DEFAULT 0,
    `ip_address_hash` CHAR(64) NULL,
    `user_agent` VARCHAR(255) NULL,
    `activated_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (`id`),
    UNIQUE KEY `uk_sa_serial_id` (`serial_id`),
    KEY `idx_sa_user` (`user_id`),
    KEY `idx_sa_activated_at` (`activated_at`),
    CONSTRAINT `fk_sa_serial`
        FOREIGN KEY (`serial_id`) REFERENCES `serial_numbers` (`id`)
        ON DELETE RESTRICT ON UPDATE RESTRICT,
    CONSTRAINT `fk_sa_user`
        FOREIGN KEY (`user_id`) REFERENCES `users` (`id`)
        ON DELETE RESTRICT ON UPDATE RESTRICT,
    CONSTRAINT `fk_sa_subscription`
        FOREIGN KEY (`granted_subscription_id`) REFERENCES `subscriptions` (`id`)
        ON DELETE SET NULL ON UPDATE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ----------------------------------------------------------------------------
-- 4. Orders, Payments & Webhook Idempotency
-- ----------------------------------------------------------------------------

CREATE TABLE `orders` (
    `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    `order_number` VARCHAR(40) NOT NULL,
    `user_id` BIGINT UNSIGNED NOT NULL,
    `order_type` ENUM('subscription', 'credit_package') NOT NULL,
    `plan_id` INT UNSIGNED NULL,
    `credit_package_id` INT UNSIGNED NULL,
    `amount_cents` INT UNSIGNED NOT NULL,
    `currency` CHAR(3) NOT NULL DEFAULT 'USD',
    `status` ENUM('pending', 'paid', 'failed', 'cancelled', 'refunded') NOT NULL DEFAULT 'pending',
    `fulfilled_at` DATETIME NULL,
    `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    `updated_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (`id`),
    UNIQUE KEY `uk_orders_number` (`order_number`),
    KEY `idx_orders_user_status` (`user_id`, `status`),
    CONSTRAINT `fk_orders_user`
        FOREIGN KEY (`user_id`) REFERENCES `users` (`id`)
        ON DELETE RESTRICT ON UPDATE RESTRICT,
    CONSTRAINT `fk_orders_plan`
        FOREIGN KEY (`plan_id`) REFERENCES `subscription_plans` (`id`)
        ON DELETE RESTRICT ON UPDATE RESTRICT,
    CONSTRAINT `fk_orders_package`
        FOREIGN KEY (`credit_package_id`) REFERENCES `credit_packages` (`id`)
        ON DELETE RESTRICT ON UPDATE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE `payments` (
    `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    `order_id` BIGINT UNSIGNED NOT NULL,
    `user_id` BIGINT UNSIGNED NOT NULL,
    `provider` VARCHAR(40) NOT NULL,
    `provider_transaction_id` VARCHAR(191) NULL,
    `amount_cents` INT UNSIGNED NOT NULL,
    `currency` CHAR(3) NOT NULL DEFAULT 'USD',
    `status` ENUM('initiated', 'succeeded', 'failed', 'refunded') NOT NULL DEFAULT 'initiated',
    `paid_at` DATETIME NULL,
    `raw_summary_json` JSON NULL,
    `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    `updated_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (`id`),
    UNIQUE KEY `uk_payments_provider_tx` (`provider`, `provider_transaction_id`),
    KEY `idx_payments_order` (`order_id`),
    KEY `idx_payments_user` (`user_id`),
    KEY `idx_payments_status` (`status`),
    CONSTRAINT `fk_payments_order`
        FOREIGN KEY (`order_id`) REFERENCES `orders` (`id`)
        ON DELETE RESTRICT ON UPDATE RESTRICT,
    CONSTRAINT `fk_payments_user`
        FOREIGN KEY (`user_id`) REFERENCES `users` (`id`)
        ON DELETE RESTRICT ON UPDATE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE `payment_webhook_events` (
    `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    `provider` VARCHAR(40) NOT NULL,
    `provider_event_id` VARCHAR(191) NOT NULL,
    `event_type` VARCHAR(100) NOT NULL,
    `processing_status` ENUM('received', 'processed', 'ignored', 'failed') NOT NULL DEFAULT 'received',
    `payload_hash` CHAR(64) NOT NULL,
    `processed_at` DATETIME NULL,
    `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (`id`),
    UNIQUE KEY `uk_pwe_provider_event` (`provider`, `provider_event_id`),
    KEY `idx_pwe_status` (`processing_status`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ----------------------------------------------------------------------------
-- 5. Storage Abstraction, PDF Metadata, Dynamic QR & Analytics
-- ----------------------------------------------------------------------------

CREATE TABLE `storage_providers` (
    `id` SMALLINT UNSIGNED NOT NULL AUTO_INCREMENT,
    `code` VARCHAR(50) NOT NULL,
    `driver` ENUM('local', 's3') NOT NULL,
    `display_name` VARCHAR(120) NOT NULL,
    `config_reference` VARCHAR(120) NOT NULL,
    `is_active_for_writes` TINYINT(1) NOT NULL DEFAULT 0,
    `is_readable` TINYINT(1) NOT NULL DEFAULT 1,
    `used_bytes` BIGINT UNSIGNED NOT NULL DEFAULT 0,
    `quota_bytes` BIGINT UNSIGNED NULL,
    `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    `updated_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (`id`),
    UNIQUE KEY `uk_sp_code` (`code`),
    KEY `idx_sp_write` (`is_active_for_writes`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE `pdf_documents` (
    `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    `user_id` BIGINT UNSIGNED NOT NULL,
    `document_token` VARCHAR(32) NOT NULL,
    `title` VARCHAR(191) NOT NULL,
    `original_filename` VARCHAR(255) NOT NULL,
    `storage_provider_id` SMALLINT UNSIGNED NOT NULL,
    `storage_key` VARCHAR(255) NOT NULL,
    `mime_type` VARCHAR(100) NOT NULL DEFAULT 'application/pdf',
    `file_size_bytes` BIGINT UNSIGNED NOT NULL,
    `sha256_hash` CHAR(64) NOT NULL,
    `version_number` INT UNSIGNED NOT NULL DEFAULT 1,
    `is_password_protected` TINYINT(1) NOT NULL DEFAULT 0,
    `access_password_hash` VARCHAR(255) NULL,
    `status` ENUM('active', 'disabled_by_user', 'disabled_by_admin', 'deleted') NOT NULL DEFAULT 'active',
    `credit_transaction_id` BIGINT UNSIGNED NULL,
    `replaced_at` DATETIME NULL,
    `deleted_at` DATETIME NULL,
    `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    `updated_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (`id`),
    UNIQUE KEY `uk_pdf_token` (`document_token`),
    UNIQUE KEY `uk_pdf_storage_key` (`storage_key`),
    KEY `idx_pdf_user_status` (`user_id`, `status`),
    KEY `idx_pdf_status` (`status`),
    KEY `idx_pdf_provider` (`storage_provider_id`),
    KEY `idx_pdf_sha256` (`sha256_hash`),
    KEY `idx_pdf_created_at` (`created_at`),
    CONSTRAINT `fk_pdf_user`
        FOREIGN KEY (`user_id`) REFERENCES `users` (`id`)
        ON DELETE RESTRICT ON UPDATE RESTRICT,
    CONSTRAINT `fk_pdf_storage_provider`
        FOREIGN KEY (`storage_provider_id`) REFERENCES `storage_providers` (`id`)
        ON DELETE RESTRICT ON UPDATE RESTRICT,
    CONSTRAINT `fk_pdf_credit_tx`
        FOREIGN KEY (`credit_transaction_id`) REFERENCES `credit_transactions` (`id`)
        ON DELETE SET NULL ON UPDATE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE `qr_codes` (
    `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    `pdf_document_id` BIGINT UNSIGNED NOT NULL,
    `target_url` VARCHAR(512) NOT NULL,
    `foreground_hex` CHAR(7) NOT NULL DEFAULT '#000000',
    `background_hex` CHAR(7) NOT NULL DEFAULT '#FFFFFF',
    `error_correction` ENUM('L', 'M', 'Q', 'H') NOT NULL DEFAULT 'M',
    `total_scans` BIGINT UNSIGNED NOT NULL DEFAULT 0,
    `last_scanned_at` DATETIME NULL,
    `is_active` TINYINT(1) NOT NULL DEFAULT 1,
    `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    `updated_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (`id`),
    UNIQUE KEY `uk_qr_pdf_id` (`pdf_document_id`),
    KEY `idx_qr_active` (`is_active`),
    CONSTRAINT `fk_qr_pdf_document`
        FOREIGN KEY (`pdf_document_id`) REFERENCES `pdf_documents` (`id`)
        ON DELETE CASCADE ON UPDATE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE `qr_scan_events` (
    `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    `qr_code_id` BIGINT UNSIGNED NOT NULL,
    `pdf_document_id` BIGINT UNSIGNED NOT NULL,
    `visitor_ip_hash` CHAR(64) NOT NULL,
    `device_type` ENUM('mobile', 'tablet', 'desktop', 'bot', 'unknown') NOT NULL DEFAULT 'unknown',
    `os_family` VARCHAR(50) NULL,
    `browser_family` VARCHAR(50) NULL,
    `referer_host` VARCHAR(191) NULL,
    `country_code` CHAR(2) NULL,
    `scanned_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (`id`),
    KEY `idx_qse_qr_scanned` (`qr_code_id`, `scanned_at`),
    KEY `idx_qse_pdf_scanned` (`pdf_document_id`, `scanned_at`),
    KEY `idx_qse_qr_visitor` (`qr_code_id`, `visitor_ip_hash`),
    KEY `idx_qse_scanned_at` (`scanned_at`),
    CONSTRAINT `fk_qse_qr_code`
        FOREIGN KEY (`qr_code_id`) REFERENCES `qr_codes` (`id`)
        ON DELETE CASCADE ON UPDATE RESTRICT,
    CONSTRAINT `fk_qse_pdf_document`
        FOREIGN KEY (`pdf_document_id`) REFERENCES `pdf_documents` (`id`)
        ON DELETE CASCADE ON UPDATE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

SET FOREIGN_KEY_CHECKS = 1;

-- ============================================================================
-- Note on Configurable Pricing & Initial Reference Seed (Phase 02 Migration):
-- Default storage provider ('hostinger_local'), placeholder plans
-- ('starter', 'pro', 'business'), and credit packages (20, 50, 100, 500)
-- will be seeded via an idempotent Phase 02 migration/admin seed script,
-- never hardcoded into application business logic.
-- ============================================================================
