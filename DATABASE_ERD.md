# MRF-QR — Entity Relationship Diagram (ERD)

This diagram illustrates the normalized MySQL (InnoDB) relational schema across Identity, Subscriptions, Credit Wallet, Serial Licensing, Payments, Storage, PDF Documents, Dynamic QR Codes, Analytics, and Audit Logging.

```mermaid
erDiagram
    users ||--|| user_profiles : "has 1:1 profile"
    users ||--|| credit_wallets : "owns 1:1 wallet"
    users ||--o{ credit_transactions : "records ledger"
    users ||--o{ subscriptions : "holds"
    users ||--o{ serial_activations : "redeems"
    users ||--o{ orders : "places"
    users ||--o{ payments : "initiates"
    users ||--o{ pdf_documents : "uploads"

    subscription_plans ||--o{ subscriptions : "defines tier"
    subscription_plans ||--o{ orders : "sold in"
    subscription_plans ||--o{ serial_numbers : "granted by"

    credit_packages ||--o{ orders : "sold in"
    credit_packages ||--o{ serial_numbers : "granted by"

    admin_users ||--o{ serial_batches : "generates"
    admin_users ||--o{ serial_numbers : "revokes"
    serial_batches ||--o{ serial_numbers : "contains"
    serial_numbers ||--o| serial_activations : "redeemed once"
    subscriptions ||--o| serial_activations : "created via"

    orders ||--o{ payments : "settled by"

    storage_providers ||--o{ pdf_documents : "stores physically"
    credit_transactions ||--o| pdf_documents : "funds creation"
    pdf_documents ||--|| qr_codes : "maps 1:1 permanent URL"
    qr_codes ||--o{ qr_scan_events : "logs scans"
    pdf_documents ||--o{ qr_scan_events : "aggregates scans"

    users {
        bigint id PK
        char(36) uuid UK
        varchar(191) email UK
        varchar(255) password_hash
        enum status
        datetime created_at
    }

    user_profiles {
        bigint user_id PK,FK
        varchar(150) full_name
        enum preferred_locale "ar|en"
        varchar(64) timezone
    }

    admin_users {
        bigint id PK
        varchar(191) email UK
        enum role
        enum preferred_locale "ar|en"
        tinyint is_active
    }

    subscription_plans {
        int id PK
        varchar(50) code UK
        enum billing_interval
        smallint duration_days
        int price_cents
        int credits_per_cycle
        tinyint is_active
    }

    subscriptions {
        bigint id PK
        bigint user_id FK
        int plan_id FK
        enum status
        enum source_type
        datetime starts_at
        datetime ends_at
    }

    credit_wallets {
        bigint user_id PK,FK
        int trial_credits_balance
        int subscription_credits_balance
        int purchased_credits_balance
        bigint lifetime_credits_consumed
        int version
    }

    credit_transactions {
        bigint id PK
        bigint user_id FK
        enum wallet_bucket
        enum transaction_type
        int amount_delta
        int balance_after
        varchar(100) idempotency_key UK
        datetime created_at
    }

    credit_packages {
        int id PK
        varchar(50) code UK
        int credits_amount
        int price_cents
        tinyint is_active
    }

    serial_batches {
        bigint id PK
        varchar(40) batch_code UK
        enum serial_type
        int quantity
        bigint created_by_admin_id FK
    }

    serial_numbers {
        bigint id PK
        bigint batch_id FK
        char(64) serial_hash UK
        varchar(32) masked_hint
        enum serial_type
        int target_plan_id FK
        int target_package_id FK
        enum status
        datetime expires_at
        bigint revoked_by_admin_id FK
    }

    serial_activations {
        bigint id PK
        bigint serial_id UK,FK
        bigint user_id FK
        bigint granted_subscription_id FK
        int granted_credits
        datetime activated_at
    }

    orders {
        bigint id PK
        varchar(40) order_number UK
        bigint user_id FK
        enum order_type
        int plan_id FK
        int credit_package_id FK
        int amount_cents
        enum status
    }

    payments {
        bigint id PK
        bigint order_id FK
        bigint user_id FK
        varchar(40) provider
        varchar(191) provider_transaction_id UK
        int amount_cents
        enum status
    }

    payment_webhook_events {
        bigint id PK
        varchar(40) provider
        varchar(191) provider_event_id
        varchar(100) event_type
        enum processing_status
    }

    storage_providers {
        smallint id PK
        varchar(50) code UK
        enum driver "local|s3"
        tinyint is_active_for_writes
        tinyint is_readable
    }

    pdf_documents {
        bigint id PK
        bigint user_id FK
        varchar(32) document_token UK
        smallint storage_provider_id FK
        varchar(255) storage_key UK
        char(64) sha256_hash
        int version_number
        tinyint is_password_protected
        enum status
        bigint credit_transaction_id FK
    }

    qr_codes {
        bigint id PK
        bigint pdf_document_id UK,FK
        varchar(512) target_url
        char(7) foreground_hex
        char(7) background_hex
        enum error_correction
        bigint total_scans
        tinyint is_active
    }

    qr_scan_events {
        bigint id PK
        bigint qr_code_id FK
        bigint pdf_document_id FK
        char(64) visitor_ip_hash
        enum device_type
        datetime scanned_at
    }

    audit_logs {
        bigint id PK
        enum actor_type
        bigint actor_id
        varchar(100) action
        varchar(60) target_type
        bigint target_id
        datetime created_at
    }

    rate_limits {
        varchar(128) bucket_key PK
        int attempts
        datetime window_reset_at
        datetime blocked_until
    }
```

## Key Relational Invariants

1. **1:1 Customer Profile & Wallet:** `user_profiles.user_id` and `credit_wallets.user_id` are both Primary Keys and Foreign Keys to `users.id`, guaranteeing a single profile and single lockable wallet per user.
2. **1:1 Permanent QR per PDF:** `qr_codes.pdf_document_id` carries a `UNIQUE` constraint so every PDF maps to one permanent `document_token` URL even across file replacements (`version_number++`).
3. **Single-Use Serial Enforcement:** `serial_activations.serial_id` carries a `UNIQUE` constraint, providing database-level protection against race-condition double redemptions.
4. **Idempotent Financial & Credit Operations:** `credit_transactions.idempotency_key` and `payment_webhook_events.(provider, provider_event_id)` carry `UNIQUE` constraints to guarantee exactly-once processing.
5. **Separated Admin Trust Boundary:** `admin_users` is physically separate from `users`, preventing privilege escalation via user profile/role tampering.
