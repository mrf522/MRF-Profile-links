# MRF-QR — Normalized MySQL Database Design

**Engine:** MySQL 8.0+ / MariaDB 10.6+ (InnoDB)  
**Character Set / Collation:** `utf8mb4` / `utf8mb4_unicode_ci` (full Arabic & English support)  
**Design Principles:** 3NF normalization, strict foreign key integrity, row-level locking readiness (`credit_wallets`, `serial_numbers`, `orders`), immutable financial/credit/audit ledgers, zero binary PDF storage in DB.

---

## 1. Table Summary (20 Tables)

| Domain | Tables |
| :--- | :--- |
| **Identity & Access** | `users`, `user_profiles`, `admin_users`, `audit_logs`, `rate_limits` |
| **Subscriptions & Credits** | `subscription_plans`, `subscriptions`, `credit_wallets`, `credit_transactions`, `credit_packages` |
| **Serial Licensing** | `serial_batches`, `serial_numbers`, `serial_activations` |
| **Commerce & Payments** | `orders`, `payments`, `payment_webhook_events` |
| **Storage, PDFs & QR** | `storage_providers`, `pdf_documents`, `qr_codes`, `qr_scan_events` |

> **Proposed Additions Beyond Core List:**
> - `serial_batches`: Groups bulk-generated serials for admin tracking, batch notes, and batch-level auditing without storing plaintext codes.
> - `payment_webhook_events`: Guarantees strict idempotency against duplicate gateway webhook notifications.
> - `rate_limits`: Enables database-backed sliding-window brute-force protection on login, serial redemption, and `/d/{token}` without requiring Redis.

---

## 2. Detailed Table Specifications

### 2.1 `users`
Core customer authentication and account state table.

| Column Name | Data Type | Key / Constraints | Nullability | Description |
| :--- | :--- | :--- | :--- | :--- |
| `id` | `BIGINT UNSIGNED` | **PK**, `AUTO_INCREMENT` | `NOT NULL` | Surrogate primary key. |
| `uuid` | `CHAR(36)` | `UNIQUE` (`uk_users_uuid`) | `NOT NULL` | Public-safe UUIDv4 identifier (never exposes sequential IDs). |
| `email` | `VARCHAR(191)` | `UNIQUE` (`uk_users_email`) | `NOT NULL` | Normalized lowercase user email address. |
| `password_hash` | `VARCHAR(255)` | — | `NOT NULL` | Argon2id (or bcrypt) password hash via `password_hash()`. |
| `status` | `ENUM('pending_verification','active','suspended','deleted')` | `INDEX` (`idx_users_status`) | `NOT NULL` | Account lifecycle status (default `'active'` or `'pending_verification'`). |
| `email_verified_at` | `DATETIME` | — | `NULL` | Timestamp when email ownership was verified. |
| `failed_login_attempts` | `SMALLINT UNSIGNED` | — | `NOT NULL` | Consecutive failed login counter (default `0`). |
| `locked_until` | `DATETIME` | — | `NULL` | Temporary login lockout expiration timestamp. |
| `last_login_at` | `DATETIME` | — | `NULL` | Timestamp of most recent successful login. |
| `created_at` | `DATETIME` | — | `NOT NULL` | Record creation timestamp (UTC). |
| `updated_at` | `DATETIME` | — | `NOT NULL` | Record last-update timestamp (UTC). |

---

### 2.2 `user_profiles`
Customer profile details and persistent localization preferences (`ar` RTL default / `en` LTR).

| Column Name | Data Type | Key / Constraints | Nullability | Description |
| :--- | :--- | :--- | :--- | :--- |
| `user_id` | `BIGINT UNSIGNED` | **PK**, **FK** -> `users(id)` (`ON DELETE CASCADE`) | `NOT NULL` | 1:1 link to `users`. |
| `full_name` | `VARCHAR(150)` | — | `NOT NULL` | User display name. |
| `company_name` | `VARCHAR(150)` | — | `NULL` | Optional business/organization name. |
| `phone` | `VARCHAR(30)` | — | `NULL` | Optional contact phone number. |
| `preferred_locale` | `ENUM('ar','en')` | — | `NOT NULL` | Persistent UI language preference (default `'ar'`). |
| `timezone` | `VARCHAR(64)` | — | `NOT NULL` | IANA timezone for display formatting (default `'UTC'`). |
| `country_code` | `CHAR(2)` | — | `NULL` | ISO 3166-1 alpha-2 country code. |
| `created_at` | `DATETIME` | — | `NOT NULL` | Creation timestamp (UTC). |
| `updated_at` | `DATETIME` | — | `NOT NULL` | Update timestamp (UTC). |

---

### 2.3 `subscription_plans`
Configurable SaaS subscription tiers (no hardcoded commercial pricing in application code).

| Column Name | Data Type | Key / Constraints | Nullability | Description |
| :--- | :--- | :--- | :--- | :--- |
| `id` | `INT UNSIGNED` | **PK**, `AUTO_INCREMENT` | `NOT NULL` | Surrogate primary key. |
| `code` | `VARCHAR(50)` | `UNIQUE` (`uk_sub_plans_code`) | `NOT NULL` | Machine identifier (e.g., `'starter'`, `'pro'`, `'business'`). |
| `name_ar` | `VARCHAR(120)` | — | `NOT NULL` | Arabic plan display name. |
| `name_en` | `VARCHAR(120)` | — | `NOT NULL` | English plan display name. |
| `description_ar` | `TEXT` | — | `NULL` | Arabic marketing/feature summary. |
| `description_en` | `TEXT` | — | `NULL` | English marketing/feature summary. |
| `billing_interval` | `ENUM('monthly','annual','custom')` | `INDEX` (`idx_sub_plans_active_interval`) | `NOT NULL` | Billing cycle unit. |
| `duration_days` | `SMALLINT UNSIGNED` | — | `NOT NULL` | Cycle duration in days (e.g., `30`, `365`). |
| `price_cents` | `INT UNSIGNED` | — | `NOT NULL` | Configurable price in minor currency units (e.g., `300` = $3.00). |
| `currency` | `CHAR(3)` | — | `NOT NULL` | ISO 4217 currency code (default `'USD'`). |
| `credits_per_cycle` | `INT UNSIGNED` | — | `NOT NULL` | Credits granted per billing cycle (e.g., `30`, `100`, `300`). |
| `max_pdf_size_mb` | `SMALLINT UNSIGNED` | — | `NOT NULL` | Maximum PDF upload size allowed by plan (e.g., `25`). |
| `is_active` | `TINYINT(1)` | `INDEX` (`idx_sub_plans_active_interval`) | `NOT NULL` | Whether plan is available for new purchases (`1`/`0`). |
| `sort_order` | `SMALLINT UNSIGNED` | — | `NOT NULL` | UI display ordering. |
| `created_at` | `DATETIME` | — | `NOT NULL` | Creation timestamp (UTC). |
| `updated_at` | `DATETIME` | — | `NOT NULL` | Update timestamp (UTC). |

---

### 2.4 `subscriptions`
Tracks customer subscription periods and activation source (payment or serial number).

| Column Name | Data Type | Key / Constraints | Nullability | Description |
| :--- | :--- | :--- | :--- | :--- |
| `id` | `BIGINT UNSIGNED` | **PK**, `AUTO_INCREMENT` | `NOT NULL` | Surrogate primary key. |
| `user_id` | `BIGINT UNSIGNED` | **FK** -> `users(id)`, `INDEX` (`idx_subs_user_status`) | `NOT NULL` | Subscribing customer. |
| `plan_id` | `INT UNSIGNED` | **FK** -> `subscription_plans(id)` | `NOT NULL` | Assigned plan tier. |
| `status` | `ENUM('active','expired','cancelled','revoked')` | `INDEX` (`idx_subs_user_status`, `idx_subs_ends_at`) | `NOT NULL` | Current subscription state. |
| `source_type` | `ENUM('payment','serial','admin_grant')` | — | `NOT NULL` | Origin of subscription activation. |
| `source_reference_id` | `BIGINT UNSIGNED` | — | `NULL` | Order ID or Serial Activation ID for traceability. |
| `starts_at` | `DATETIME` | — | `NOT NULL` | Subscription period start (UTC). |
| `ends_at` | `DATETIME` | `INDEX` (`idx_subs_ends_at`) | `NOT NULL` | Subscription period expiration (UTC). |
| `auto_renew` | `TINYINT(1)` | — | `NOT NULL` | Whether recurring billing is enabled (`0` for serials). |
| `cancelled_at` | `DATETIME` | — | `NULL` | Timestamp if user/admin cancelled renewal. |
| `created_at` | `DATETIME` | — | `NOT NULL` | Creation timestamp (UTC). |
| `updated_at` | `DATETIME` | — | `NOT NULL` | Update timestamp (UTC). |

---

### 2.5 `credit_wallets`
1:1 balance ledger summary per user separating trial, subscription, and purchased credits.

| Column Name | Data Type | Key / Constraints | Nullability | Description |
| :--- | :--- | :--- | :--- | :--- |
| `user_id` | `BIGINT UNSIGNED` | **PK**, **FK** -> `users(id)` (`ON DELETE CASCADE`) | `NOT NULL` | 1:1 owner account; locked via `FOR UPDATE` on mutations. |
| `trial_credits_balance` | `INT UNSIGNED` | `CHECK (trial_credits_balance >= 0)` | `NOT NULL` | Free trial credits (initialized to `3` on signup). |
| `subscription_credits_balance` | `INT UNSIGNED` | `CHECK (subscription_credits_balance >= 0)` | `NOT NULL` | Active cycle subscription credits. |
| `purchased_credits_balance` | `INT UNSIGNED` | `CHECK (purchased_credits_balance >= 0)` | `NOT NULL` | Standalone purchased / serial add-on credits. |
| `lifetime_credits_consumed` | `BIGINT UNSIGNED` | — | `NOT NULL` | Total credits ever consumed by PDF creations. |
| `version` | `INT UNSIGNED` | — | `NOT NULL` | Optimistic concurrency version counter alongside `FOR UPDATE`. |
| `updated_at` | `DATETIME` | — | `NOT NULL` | Last balance mutation timestamp (UTC). |

---

### 2.6 `credit_transactions`
Immutable append-only ledger recording every credit grant, deduction, expiry reset, and adjustment.

| Column Name | Data Type | Key / Constraints | Nullability | Description |
| :--- | :--- | :--- | :--- | :--- |
| `id` | `BIGINT UNSIGNED` | **PK**, `AUTO_INCREMENT` | `NOT NULL` | Surrogate primary key. |
| `user_id` | `BIGINT UNSIGNED` | **FK** -> `users(id)`, `INDEX` (`idx_ct_user_created`) | `NOT NULL` | Account affected. |
| `wallet_bucket` | `ENUM('trial','subscription','purchased')` | — | `NOT NULL` | Which credit bucket changed. |
| `transaction_type` | `ENUM('trial_grant','subscription_grant','subscription_cycle_reset','package_purchase','serial_grant','pdf_consume','refund','admin_adjustment')` | `INDEX` (`idx_ct_type`) | `NOT NULL` | Business event classification. |
| `amount_delta` | `INT` | — | `NOT NULL` | Signed change (`+30`, `-1`, etc.; never `0`). |
| `balance_after` | `INT UNSIGNED` | — | `NOT NULL` | Resulting balance of `wallet_bucket` immediately after commit. |
| `reference_type` | `VARCHAR(40)` | `INDEX` (`idx_ct_ref`) | `NULL` | Entity type (`'pdf_document'`, `'order'`, `'serial_activation'`, `'subscription'`). |
| `reference_id` | `BIGINT UNSIGNED` | `INDEX` (`idx_ct_ref`) | `NULL` | ID of the referenced entity. |
| `idempotency_key` | `VARCHAR(100)` | `UNIQUE` (`uk_ct_idempotency`) | `NOT NULL` | Prevents duplicate deductions or duplicate grants. |
| `note` | `VARCHAR(255)` | — | `NULL` | Human/admin audit note. |
| `created_at` | `DATETIME` | `INDEX` (`idx_ct_user_created`) | `NOT NULL` | Immutable event timestamp (UTC). |

---

### 2.7 `credit_packages`
Configurable standalone credit add-on packages (e.g., 20, 50, 100, 500 credits).

| Column Name | Data Type | Key / Constraints | Nullability | Description |
| :--- | :--- | :--- | :--- | :--- |
| `id` | `INT UNSIGNED` | **PK**, `AUTO_INCREMENT` | `NOT NULL` | Surrogate primary key. |
| `code` | `VARCHAR(50)` | `UNIQUE` (`uk_cp_code`) | `NOT NULL` | Machine key (e.g., `'pack_20'`, `'pack_50'`, `'pack_100'`, `'pack_500'`). |
| `name_ar` | `VARCHAR(120)` | — | `NOT NULL` | Arabic package name. |
| `name_en` | `VARCHAR(120)` | — | `NOT NULL` | English package name. |
| `credits_amount` | `INT UNSIGNED` | — | `NOT NULL` | Number of `purchased` credits granted. |
| `price_cents` | `INT UNSIGNED` | — | `NOT NULL` | Configurable price in minor currency units. |
| `currency` | `CHAR(3)` | — | `NOT NULL` | ISO 4217 currency code (default `'USD'`). |
| `is_active` | `TINYINT(1)` | `INDEX` (`idx_cp_active`) | `NOT NULL` | Availability flag (`1`/`0`). |
| `sort_order` | `SMALLINT UNSIGNED` | — | `NOT NULL` | UI display order. |
| `created_at` | `DATETIME` | — | `NOT NULL` | Creation timestamp (UTC). |
| `updated_at` | `DATETIME` | — | `NOT NULL` | Update timestamp (UTC). |

---

### 2.8 `serial_batches` *(Proposed Addition)*
Metadata for administrative batch serial generation campaigns.

| Column Name | Data Type | Key / Constraints | Nullability | Description |
| :--- | :--- | :--- | :--- | :--- |
| `id` | `BIGINT UNSIGNED` | **PK**, `AUTO_INCREMENT` | `NOT NULL` | Surrogate primary key. |
| `batch_code` | `VARCHAR(40)` | `UNIQUE` (`uk_sb_batch_code`) | `NOT NULL` | Human-readable batch reference (e.g., `'BATCH-202612-001'`). |
| `serial_type` | `ENUM('monthly_subscription','annual_subscription','credit_package','promotional','custom')` | — | `NOT NULL` | Type of serials inside the batch. |
| `quantity` | `INT UNSIGNED` | — | `NOT NULL` | Count of serials generated in this batch. |
| `label` | `VARCHAR(150)` | — | `NOT NULL` | Campaign/reseller description. |
| `created_by_admin_id` | `BIGINT UNSIGNED` | **FK** -> `admin_users(id)` | `NOT NULL` | Admin who generated the batch. |
| `created_at` | `DATETIME` | — | `NOT NULL` | Batch creation timestamp (UTC). |

---

### 2.9 `serial_numbers`
Cryptographically hashed license/credit activation keys (plaintext serials are **never** stored).

| Column Name | Data Type | Key / Constraints | Nullability | Description |
| :--- | :--- | :--- | :--- | :--- |
| `id` | `BIGINT UNSIGNED` | **PK**, `AUTO_INCREMENT` | `NOT NULL` | Surrogate primary key. |
| `batch_id` | `BIGINT UNSIGNED` | **FK** -> `serial_batches(id)`, `INDEX` (`idx_sn_batch`) | `NULL` | Optional parent batch ID. |
| `serial_hash` | `CHAR(64)` | `UNIQUE` (`uk_sn_hash`) | `NOT NULL` | Server-peppered HMAC-SHA256 hex digest of normalized serial. |
| `masked_hint` | `VARCHAR(32)` | `INDEX` (`idx_sn_hint`) | `NOT NULL` | Non-recoverable display mask (e.g., `'MRFQ-••••-••••-9K2P'`). |
| `serial_type` | `ENUM('monthly_subscription','annual_subscription','credit_package','promotional','custom')` | `INDEX` (`idx_sn_status_type`) | `NOT NULL` | License category. |
| `target_plan_id` | `INT UNSIGNED` | **FK** -> `subscription_plans(id)` | `NULL` | Plan granted if subscription/promo serial. |
| `target_package_id` | `INT UNSIGNED` | **FK** -> `credit_packages(id)` | `NULL` | Package granted if credit-package serial. |
| `custom_credits` | `INT UNSIGNED` | — | `NULL` | Custom credit grant for `promotional` or `custom` types. |
| `custom_duration_days` | `SMALLINT UNSIGNED` | — | `NULL` | Custom subscription duration in days when applicable. |
| `status` | `ENUM('unused','redeemed','revoked','expired')` | `INDEX` (`idx_sn_status_type`) | `NOT NULL` | Lifecycle status (`'unused'` initially). |
| `expires_at` | `DATETIME` | `INDEX` (`idx_sn_expires_at`) | `NULL` | Optional deadline by which the serial must be redeemed. |
| `revoked_at` | `DATETIME` | — | `NULL` | Timestamp if revoked by an admin. |
| `revoked_by_admin_id` | `BIGINT UNSIGNED` | **FK** -> `admin_users(id)` | `NULL` | Admin who revoked the serial. |
| `revocation_reason` | `VARCHAR(255)` | — | `NULL` | Mandatory audit reason for revocation. |
| `created_at` | `DATETIME` | — | `NOT NULL` | Creation timestamp (UTC). |

---

### 2.10 `serial_activations`
Immutable record of serial redemptions enforcing one-time activation and account binding.

| Column Name | Data Type | Key / Constraints | Nullability | Description |
| :--- | :--- | :--- | :--- | :--- |
| `id` | `BIGINT UNSIGNED` | **PK**, `AUTO_INCREMENT` | `NOT NULL` | Surrogate primary key. |
| `serial_id` | `BIGINT UNSIGNED` | **FK** -> `serial_numbers(id)`, `UNIQUE` (`uk_sa_serial_id`) | `NOT NULL` | `UNIQUE` enforces strict single-use activation at DB level. |
| `user_id` | `BIGINT UNSIGNED` | **FK** -> `users(id)`, `INDEX` (`idx_sa_user`) | `NOT NULL` | Account bound to this serial activation. |
| `granted_subscription_id` | `BIGINT UNSIGNED` | **FK** -> `subscriptions(id)` | `NULL` | Resulting subscription record, if applicable. |
| `granted_credits` | `INT UNSIGNED` | — | `NOT NULL` | Credits granted (`0` if subscription-only without bonus). |
| `ip_address_hash` | `CHAR(64)` | — | `NULL` | SHA-256 salted hash of activating IP. |
| `user_agent` | `VARCHAR(255)` | — | `NULL` | Truncated activating client user-agent. |
| `activated_at` | `DATETIME` | `INDEX` (`idx_sa_activated_at`) | `NOT NULL` | Activation timestamp (UTC). |

---

### 2.11 `orders`
Commercial purchase intents for subscriptions or credit packages.

| Column Name | Data Type | Key / Constraints | Nullability | Description |
| :--- | :--- | :--- | :--- | :--- |
| `id` | `BIGINT UNSIGNED` | **PK**, `AUTO_INCREMENT` | `NOT NULL` | Surrogate primary key. |
| `order_number` | `VARCHAR(40)` | `UNIQUE` (`uk_orders_number`) | `NOT NULL` | Public invoice/order reference (`ORD-202612-XXXXXX`). |
| `user_id` | `BIGINT UNSIGNED` | **FK** -> `users(id)`, `INDEX` (`idx_orders_user_status`) | `NOT NULL` | Purchasing customer. |
| `order_type` | `ENUM('subscription','credit_package')` | — | `NOT NULL` | Product category. |
| `plan_id` | `INT UNSIGNED` | **FK** -> `subscription_plans(id)` | `NULL` | Target plan if `order_type = 'subscription'`. |
| `credit_package_id` | `INT UNSIGNED` | **FK** -> `credit_packages(id)` | `NULL` | Target package if `order_type = 'credit_package'`. |
| `amount_cents` | `INT UNSIGNED` | — | `NOT NULL` | Snapshot total price at checkout time. |
| `currency` | `CHAR(3)` | — | `NOT NULL` | ISO 4217 currency code. |
| `status` | `ENUM('pending','paid','failed','cancelled','refunded')` | `INDEX` (`idx_orders_user_status`) | `NOT NULL` | Order fulfillment state. |
| `fulfilled_at` | `DATETIME` | — | `NULL` | Timestamp when subscription/credits were provisioned. |
| `created_at` | `DATETIME` | — | `NOT NULL` | Order creation timestamp (UTC). |
| `updated_at` | `DATETIME` | — | `NOT NULL` | Order update timestamp (UTC). |

---

### 2.12 `payments`
Gateway payment attempts and settlement records linked to orders.

| Column Name | Data Type | Key / Constraints | Nullability | Description |
| :--- | :--- | :--- | :--- | :--- |
| `id` | `BIGINT UNSIGNED` | **PK**, `AUTO_INCREMENT` | `NOT NULL` | Surrogate primary key. |
| `order_id` | `BIGINT UNSIGNED` | **FK** -> `orders(id)`, `INDEX` (`idx_payments_order`) | `NOT NULL` | Parent order. |
| `user_id` | `BIGINT UNSIGNED` | **FK** -> `users(id)`, `INDEX` (`idx_payments_user`) | `NOT NULL` | Paying customer. |
| `provider` | `VARCHAR(40)` | `INDEX` (`idx_payments_provider_tx`) | `NOT NULL` | Payment provider key (e.g., `'stripe'`, `'paytabs'`, `'tap'`, `'manual'`). |
| `provider_transaction_id` | `VARCHAR(191)` | `UNIQUE` (`uk_payments_provider_tx`) | `NULL` | External gateway transaction/intent ID. |
| `amount_cents` | `INT UNSIGNED` | — | `NOT NULL` | Settled/attempted minor currency amount. |
| `currency` | `CHAR(3)` | — | `NOT NULL` | ISO 4217 currency code. |
| `status` | `ENUM('initiated','succeeded','failed','refunded')` | `INDEX` (`idx_payments_status`) | `NOT NULL` | Payment settlement status. |
| `paid_at` | `DATETIME` | — | `NULL` | Settlement timestamp (UTC). |
| `raw_summary_json` | `JSON` | — | `NULL` | Sanitized non-secret gateway response summary. |
| `created_at` | `DATETIME` | — | `NOT NULL` | Creation timestamp (UTC). |
| `updated_at` | `DATETIME` | — | `NOT NULL` | Update timestamp (UTC). |

---

### 2.13 `payment_webhook_events` *(Proposed Addition)*
Idempotent inbox preventing duplicate payment webhook processing.

| Column Name | Data Type | Key / Constraints | Nullability | Description |
| :--- | :--- | :--- | :--- | :--- |
| `id` | `BIGINT UNSIGNED` | **PK**, `AUTO_INCREMENT` | `NOT NULL` | Surrogate primary key. |
| `provider` | `VARCHAR(40)` | `UNIQUE` (`uk_pwe_provider_event`) | `NOT NULL` | Gateway name. |
| `provider_event_id` | `VARCHAR(191)` | `UNIQUE` (`uk_pwe_provider_event`) | `NOT NULL` | Gateway's unique event ID (composite unique with `provider`). |
| `event_type` | `VARCHAR(100)` | — | `NOT NULL` | Event name (e.g., `'checkout.session.completed'`). |
| `processing_status` | `ENUM('received','processed','ignored','failed')` | `INDEX` (`idx_pwe_status`) | `NOT NULL` | Processing outcome. |
| `payload_hash` | `CHAR(64)` | — | `NOT NULL` | SHA-256 of raw webhook body for tamper audit. |
| `processed_at` | `DATETIME` | — | `NULL` | Processing completion timestamp (UTC). |
| `created_at` | `DATETIME` | — | `NOT NULL` | Webhook receipt timestamp (UTC). |

---

### 2.14 `storage_providers`
Registry of active and historical physical storage backends (Hostinger disk, future S3).

| Column Name | Data Type | Key / Constraints | Nullability | Description |
| :--- | :--- | :--- | :--- | :--- |
| `id` | `SMALLINT UNSIGNED` | **PK**, `AUTO_INCREMENT` | `NOT NULL` | Surrogate primary key. |
| `code` | `VARCHAR(50)` | `UNIQUE` (`uk_sp_code`) | `NOT NULL` | Adapter key (e.g., `'hostinger_local'`, `'s3_eu_central'`). |
| `driver` | `ENUM('local','s3')` | — | `NOT NULL` | Storage adapter implementation type. |
| `display_name` | `VARCHAR(120)` | — | `NOT NULL` | Admin-readable label. |
| `config_reference` | `VARCHAR(120)` | — | `NOT NULL` | Env/config section key (secrets stay in `.env`, **never** in DB). |
| `is_active_for_writes` | `TINYINT(1)` | `INDEX` (`idx_sp_write`) | `NOT NULL` | Only active write provider receives new PDF uploads (`1`/`0`). |
| `is_readable` | `TINYINT(1)` | — | `NOT NULL` | Whether existing documents on this provider can still be served (`1`/`0`). |
| `used_bytes` | `BIGINT UNSIGNED` | — | `NOT NULL` | Tracked cumulative bytes stored. |
| `quota_bytes` | `BIGINT UNSIGNED` | — | `NULL` | Optional capacity alert threshold. |
| `created_at` | `DATETIME` | — | `NOT NULL` | Creation timestamp (UTC). |
| `updated_at` | `DATETIME` | — | `NOT NULL` | Update timestamp (UTC). |

---

### 2.15 `pdf_documents`
Metadata and storage pointers for uploaded PDFs (no binary PDF data in MySQL).

| Column Name | Data Type | Key / Constraints | Nullability | Description |
| :--- | :--- | :--- | :--- | :--- |
| `id` | `BIGINT UNSIGNED` | **PK**, `AUTO_INCREMENT` | `NOT NULL` | Surrogate primary key. |
| `user_id` | `BIGINT UNSIGNED` | **FK** -> `users(id)`, `INDEX` (`idx_pdf_user_status`) | `NOT NULL` | Document owner. |
| `document_token` | `VARCHAR(32)` | `UNIQUE` (`uk_pdf_token`) | `NOT NULL` | Permanent CSPRNG token used in `/d/{document_token}`. |
| `title` | `VARCHAR(191)` | — | `NOT NULL` | User-facing document title (UTF-8 Arabic/English). |
| `original_filename` | `VARCHAR(255)` | — | `NOT NULL` | Sanitized original uploaded filename for `Content-Disposition`. |
| `storage_provider_id` | `SMALLINT UNSIGNED` | **FK** -> `storage_providers(id)`, `INDEX` (`idx_pdf_provider`) | `NOT NULL` | Current physical storage provider. |
| `storage_key` | `VARCHAR(255)` | `UNIQUE` (`uk_pdf_storage_key`) | `NOT NULL` | Unpredictable object path (e.g., `pdfs/2026/12/<uuid>.pdf`). |
| `mime_type` | `VARCHAR(100)` | — | `NOT NULL` | Verified MIME type (`application/pdf`). |
| `file_size_bytes` | `BIGINT UNSIGNED` | — | `NOT NULL` | Exact byte size on storage. |
| `sha256_hash` | `CHAR(64)` | `INDEX` (`idx_pdf_sha256`) | `NOT NULL` | File integrity checksum (used during storage migration & audits). |
| `version_number` | `INT UNSIGNED` | — | `NOT NULL` | Increments when user replaces the PDF without changing `document_token`. |
| `is_password_protected` | `TINYINT(1)` | — | `NOT NULL` | Future protection toggle (`0` by default). |
| `access_password_hash` | `VARCHAR(255)` | — | `NULL` | Future Argon2id/bcrypt hash for protected PDF access. |
| `status` | `ENUM('active','disabled_by_user','disabled_by_admin','deleted')` | `INDEX` (`idx_pdf_user_status`, `idx_pdf_status`) | `NOT NULL` | Delivery state (remains `'active'` even if subscription expires). |
| `credit_transaction_id` | `BIGINT UNSIGNED` | **FK** -> `credit_transactions(id)` | `NULL` | Audit link to the `-1` credit deduction (if created via credit). |
| `replaced_at` | `DATETIME` | — | `NULL` | Timestamp of most recent PDF file replacement. |
| `deleted_at` | `DATETIME` | — | `NULL` | Soft-delete timestamp. |
| `created_at` | `DATETIME` | `INDEX` (`idx_pdf_created_at`) | `NOT NULL` | Creation timestamp (UTC). |
| `updated_at` | `DATETIME` | — | `NOT NULL` | Update timestamp (UTC). |

---

### 2.16 `qr_codes`
Dynamic QR configuration, payload URL, and aggregate scan counters linked 1:1 to `pdf_documents`.

| Column Name | Data Type | Key / Constraints | Nullability | Description |
| :--- | :--- | :--- | :--- | :--- |
| `id` | `BIGINT UNSIGNED` | **PK**, `AUTO_INCREMENT` | `NOT NULL` | Surrogate primary key. |
| `pdf_document_id` | `BIGINT UNSIGNED` | **FK** -> `pdf_documents(id)` (`ON DELETE CASCADE`), `UNIQUE` (`uk_qr_pdf_id`) | `NOT NULL` | 1:1 link to PDF document. |
| `target_url` | `VARCHAR(512)` | — | `NOT NULL` | Canonical permanent URL (`https://.../d/{document_token}`). |
| `foreground_hex` | `CHAR(7)` | — | `NOT NULL` | QR module hex color (default `'#000000'`). |
| `background_hex` | `CHAR(7)` | — | `NOT NULL` | QR background hex color (default `'#FFFFFF'`). |
| `error_correction` | `ENUM('L','M','Q','H')` | — | `NOT NULL` | QR ECC level (default `'M'`). |
| `total_scans` | `BIGINT UNSIGNED` | — | `NOT NULL` | Fast counter cache updated on scan. |
| `last_scanned_at` | `DATETIME` | — | `NULL` | Timestamp of latest scan event. |
| `is_active` | `TINYINT(1)` | `INDEX` (`idx_qr_active`) | `NOT NULL` | Quick disable flag (`1` by default). |
| `created_at` | `DATETIME` | — | `NOT NULL` | Creation timestamp (UTC). |
| `updated_at` | `DATETIME` | — | `NOT NULL` | Update timestamp (UTC). |

---

### 2.17 `qr_scan_events`
Time-series scan analytics log (free for users & scanners).

| Column Name | Data Type | Key / Constraints | Nullability | Description |
| :--- | :--- | :--- | :--- | :--- |
| `id` | `BIGINT UNSIGNED` | **PK**, `AUTO_INCREMENT` | `NOT NULL` | Surrogate primary key. |
| `qr_code_id` | `BIGINT UNSIGNED` | **FK** -> `qr_codes(id)` (`ON DELETE CASCADE`), `INDEX` (`idx_qse_qr_scanned`) | `NOT NULL` | Scanned QR record. |
| `pdf_document_id` | `BIGINT UNSIGNED` | **FK** -> `pdf_documents(id)` (`ON DELETE CASCADE`), `INDEX` (`idx_qse_pdf_scanned`) | `NOT NULL` | Denormalized document ID for fast user-level analytics queries. |
| `visitor_ip_hash` | `CHAR(64)` | `INDEX` (`idx_qse_qr_visitor`) | `NOT NULL` | Salted SHA-256 hash of visitor IP (privacy-preserving unique count). |
| `device_type` | `ENUM('mobile','tablet','desktop','bot','unknown')` | — | `NOT NULL` | Parsed from User-Agent. |
| `os_family` | `VARCHAR(50)` | — | `NULL` | Parsed OS (e.g., `'iOS'`, `'Android'`, `'Windows'`). |
| `browser_family` | `VARCHAR(50)` | — | `NULL` | Parsed browser family. |
| `referer_host` | `VARCHAR(191)` | — | `NULL` | Sanitized referring hostname if present. |
| `country_code` | `CHAR(2)` | — | `NULL` | Optional country header from Cloudflare/edge if available. |
| `scanned_at` | `DATETIME` | `INDEX` (`idx_qse_scanned_at`, `idx_qse_qr_scanned`) | `NOT NULL` | Scan timestamp (UTC). |

---

### 2.18 `admin_users`
Strictly isolated administrative accounts (prevents privilege escalation from `users`).

| Column Name | Data Type | Key / Constraints | Nullability | Description |
| :--- | :--- | :--- | :--- | :--- |
| `id` | `BIGINT UNSIGNED` | **PK**, `AUTO_INCREMENT` | `NOT NULL` | Surrogate primary key. |
| `email` | `VARCHAR(191)` | `UNIQUE` (`uk_admin_email`) | `NOT NULL` | Admin login email. |
| `full_name` | `VARCHAR(150)` | — | `NOT NULL` | Admin display name. |
| `password_hash` | `VARCHAR(255)` | — | `NOT NULL` | Argon2id/bcrypt password hash. |
| `role` | `ENUM('super_admin','support_admin','finance_admin')` | `INDEX` (`idx_admin_role_active`) | `NOT NULL` | Granular RBAC role. |
| `preferred_locale` | `ENUM('ar','en')` | — | `NOT NULL` | Admin UI language (`'ar'` default). |
| `is_active` | `TINYINT(1)` | `INDEX` (`idx_admin_role_active`) | `NOT NULL` | Active status (`1`/`0`). |
| `mfa_secret_encrypted` | `VARCHAR(255)` | — | `NULL` | Optional TOTP secret for Phase 03+ 2FA enforcement. |
| `last_login_at` | `DATETIME` | — | `NULL` | Most recent admin login timestamp (UTC). |
| `created_at` | `DATETIME` | — | `NOT NULL` | Creation timestamp (UTC). |
| `updated_at` | `DATETIME` | — | `NOT NULL` | Update timestamp (UTC). |

---

### 2.19 `audit_logs`
Immutable administrative and security event trail.

| Column Name | Data Type | Key / Constraints | Nullability | Description |
| :--- | :--- | :--- | :--- | :--- |
| `id` | `BIGINT UNSIGNED` | **PK**, `AUTO_INCREMENT` | `NOT NULL` | Surrogate primary key. |
| `actor_type` | `ENUM('admin','user','system','webhook')` | `INDEX` (`idx_audit_actor`) | `NOT NULL` | Originator category. |
| `actor_id` | `BIGINT UNSIGNED` | `INDEX` (`idx_audit_actor`) | `NULL` | ID of `admin_users` or `users` (`NULL` for system cron). |
| `action` | `VARCHAR(100)` | `INDEX` (`idx_audit_action`) | `NOT NULL` | Action key (e.g., `'serial.batch_created'`, `'serial.revoked'`, `'user.suspended'`). |
| `target_type` | `VARCHAR(60)` | `INDEX` (`idx_audit_target`) | `NULL` | Target entity table/name. |
| `target_id` | `BIGINT UNSIGNED` | `INDEX` (`idx_audit_target`) | `NULL` | Target entity primary key. |
| `ip_address_hash` | `CHAR(64)` | — | `NULL` | Salted SHA-256 of actor IP. |
| `metadata_json` | `JSON` | — | `NULL` | Before/after diff or context (must **never** include passwords or plaintext serials). |
| `created_at` | `DATETIME` | `INDEX` (`idx_audit_created_at`) | `NOT NULL` | Immutable event timestamp (UTC). |

---

### 2.20 `rate_limits` *(Proposed Addition)*
Lightweight database-backed rate limiter eliminating any Redis dependency on Hostinger.

| Column Name | Data Type | Key / Constraints | Nullability | Description |
| :--- | :--- | :--- | :--- | :--- |
| `bucket_key` | `VARCHAR(128)` | **PK** | `NOT NULL` | Hash of scope + identifier (e.g., `sha256('serial_redeem:' . $userId)`). |
| `attempts` | `INT UNSIGNED` | — | `NOT NULL` | Attempts within current window. |
| `window_reset_at` | `DATETIME` | `INDEX` (`idx_rl_reset_at`) | `NOT NULL` | Expiry of current counting window (cleaned by cron). |
| `blocked_until` | `DATETIME` | — | `NULL` | Cooldown timestamp when threshold exceeded. |
