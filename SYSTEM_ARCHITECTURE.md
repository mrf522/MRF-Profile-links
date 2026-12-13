# MRF-QR — System Architecture & Environment Assessment

**Phase:** 01 — Architecture & Technical Planning  
**Status:** Proposed for Approval  
**Target Initial Host:** Hostinger Web / Business / Cloud Hosting + MySQL (InnoDB)  
**Target Scale Path:** Cloud VM / Containerized PHP + Managed MySQL + S3-Compatible Object Storage  

---

## 1. Executive Summary

**MRF-QR** is a bilingual (Arabic default `RTL`, English secondary `LTR`) commercial SaaS platform that converts uploaded PDF documents into permanent, trackable Dynamic QR Codes powered by a hybrid **Subscription + Credit Wallet** model and a cryptographic **Serial Number Licensing** system.

This document establishes:
1. An objective **Hostinger Environment Assessment** and framework recommendation without assuming SSH, Composer, Redis, Docker, or Node.js.
2. A **11-Module Modular Architecture** with clear boundaries and interaction flows.
3. A **Storage Abstraction Layer** decoupling physical files from MySQL and public URLs.
4. A **Dynamic QR Resolution Architecture** guaranteeing permanent links even across file replacements, storage migrations, and subscription expirations.

---

## 2. Hostinger Environment Assessment

Hostinger offers multiple tiers (Single/Premium Shared Web Hosting, Business Web Hosting, Cloud Hosting, and VPS). Because the initial tier is not locked to VPS, the architecture **must not assume** SSH access, server-side Composer execution, custom Nginx/Apache vhost edits, Redis, Docker, Node.js servers, or persistent background queue workers.

### 2.1 Compatibility Checklist

| Capability | Shared (Single / Premium) | Business / Cloud Hosting | Assessment & Architectural Implication |
| :--- | :--- | :--- | :--- |
| **PHP Version** | PHP 8.1 / 8.2 / 8.3 (via hPanel) | PHP 8.1 / 8.2 / 8.3 (via hPanel) | Target **PHP 8.2+** with strict typing; avoid PHP 8.3-only syntax for safety. |
| **MySQL / MariaDB** | MySQL 8.0 / MariaDB 10.6+ (InnoDB) | MySQL 8.0 / MariaDB 10.6+ (InnoDB) | Use standard **InnoDB** features (`FOR UPDATE`, transactions, `CHECK` or trigger-safe validation for MariaDB compatibility). |
| **SSH Access** | **Unavailable** on Single; limited on Premium | Available (jailed shell) | **Do not require SSH** for deployment or runtime maintenance. |
| **Composer Availability** | Unavailable on server (no SSH) | Available via SSH | Build/vendor dependencies locally (or CI) and deploy pre-built `vendor/` via SFTP/Git, or keep dependencies minimal. |
| **Laravel Compatibility** | **Problematic** (no SSH for artisan/composer, `public_html` root friction) | Supported, but heavy if no Redis/workers | Requires workarounds on entry shared plans (moving `public/` into `public_html/`). |
| **Cron Jobs** | Supported via hPanel (interval limits, e.g., min 5–15 min) | Supported via hPanel (1 min+) | Use **database-backed scheduled tasks** triggered by standard PHP CLI cron (`php cron/run.php`), no daemon workers. |
| **PHP Extensions** | `pdo_mysql`, `mbstring`, `openssl`, `fileinfo`, `gd`, `intl`, `curl`, `zip` typically enabled | Same + often `imagick` | Require only standard extensions; prefer **GD + pure-PHP SVG/PNG QR library** (`chillerlan/php-qrcode`) over `imagick`. |
| **Max Upload Size** | Configurable in hPanel PHP Options (often capped 128 MB–512 MB) | Higher caps (up to 512 MB–1 GB) | Enforce application-level PDF cap (e.g., 25 MB–50 MB per plan) well below PHP limits; stream uploads safely. |
| **PHP Execution Limits** | `max_execution_time` ~30–120s, `memory_limit` 256–512 MB | Higher (`300s+`, 768 MB–3 GB) | Stream PDF downloads via `readfile()` / chunked `fread()` to keep RAM usage constant (~8 MB) regardless of PDF size. |
| **Storage Permissions** | Standard user ownership (`755` dirs, `644` files) | Same | Private storage directory placed **above `public_html`** if allowed (`~/domains/example.com/storage`), with `.htaccess` fallback if inside web root. |
| **Document Root** | Fixed to `public_html/` on basic plans | Configurable or `public_html/` | Structure project so `public_html/` contains **only** `index.php` and static assets; application core sits outside `public_html/` or protected. |
| **HTTPS Support** | Free Let's Encrypt SSL via hPanel | Free Let's Encrypt SSL + Cloudflare option | Force HTTPS redirect and HSTS; set `Secure` flag on session cookies. |
| **Disk Space** | 50 GB–100 GB SSD (inode limits apply!) | 100 GB–200 GB NVMe (inode limits apply) | Monitor storage quota & inode count (`storage_providers.quota_bytes` + shard directories `YYYY/MM/`) and prepare early S3 offloading path. |

---

### 2.2 Framework Comparison: Laravel vs. Structured PHP MVC

| Evaluation Criterion | Option A: Laravel Application | Option B: Structured PHP MVC Application |
| :--- | :--- | :--- |
| **Shared Hosting Compatibility** | **Medium-Low.** Expects document root pointed to `/public`, CLI `php artisan` access, and writes extensive cache/view files. Requires `.htaccess` hacks on fixed `public_html`. | **High.** Designed natively for `public_html/` + sibling `app/` layout; zero CLI dependency in production; runs identically on entry Shared, Business, Cloud, and VPS. |
| **Deployment Simplicity** | Heavy `vendor/` (thousands of files, slows FTP/SFTP uploads and eats shared hosting **inode quotas**). | Compact codebase + minimal curated Composer packages (`chillerlan/php-qrcode`, `vlucas/phpdotenv` or native `.env` parser, optional AWS S3 SDK later) -> fast deployment, low inode footprint. |
| **Runtime Dependencies** | Often pulls developers toward queues (Redis/Horizon), Vite asset builds, and Eloquent magic that obscures transaction locks. | Zero Node.js/Redis/Docker requirements. Explicit PDO transactions (`BEGIN` / `SELECT ... FOR UPDATE` / `COMMIT`) for financial & credit integrity. |
| **Security & Maintainability** | Mature built-in CSRF, Auth, Validation, Migrations—faster initial scaffolding if team already knows Laravel. | Equally strong if built with disciplined **Router -> Middleware -> Controller -> Service -> Repository** layers, PDO prepared statements, and native `password_hash()` / CSRF helpers. |
| **Performance on Shared Hosting** | Higher boot latency (~40–80ms per request without OPcache preloading) on QR redirect `/d/{token}` endpoints. | Minimal boot overhead (~5–15ms), making `/d/{token}` dynamic QR resolution fast even under shared CPU limits. |
| **Cloud Migration Path** | Native container/cloud support. | Equally portable to Docker/Nginx/Cloud Run/AWS ECS because all state lives in MySQL and the `StorageAdapterInterface`. |

#### Recommendation

**Recommend Option B: Structured PHP 8.2+ Modular MVC Application** (with PSR-4 autoloading via minimal Composer libraries pre-packaged in `vendor/`, zero runtime Composer/SSH/Node/Redis dependency).

**Why:**
1. It guarantees **100% compatibility across every Hostinger tier**, including Shared Hosting without SSH or custom document root settings.
2. It protects shared hosting **inode limits** and keeps `/d/{token}` public QR resolution ultra-fast.
3. Explicit **Service + Repository + PDO Transaction** layers make financial, credit-ledger, and serial-activation logic easier to audit and free from ORM magic.
4. Because modules communicate through clean service interfaces (`StorageAdapterInterface`, `PaymentGatewayInterface`), migrating later to cloud containers or S3 storage requires **no rewrite of business logic**.

*(Alternative note: If the team confirms a Hostinger Cloud/VPS plan with permanent SSH + custom document root and strongly prefers Laravel, the database schema, module boundaries, and storage/QR contracts in this phase remain 100% reusable.)*

---

## 3. Modular System Architecture

MRF-QR follows a layered modular architecture:
- **HTTP Layer:** Router, Middleware (Session, CSRF, Auth, Admin RBAC, Locale/RTL, Rate Limiter), Controllers.
- **Application / Domain Layer:** Services encapsulating all business rules and database transaction boundaries.
- **Infrastructure Layer:** PDO Repositories, Storage Adapters, QR Renderer, Payment Gateway Adapters, Mailer, Logger.

```mermaid
flowchart TB
    subgraph Clients["Clients & Public Traffic"]
        Browser["User / Admin Browser (AR RTL / EN LTR)"]
        Scanner["Mobile QR Scanner (/d/{token})"]
        Gateway["Payment Gateway Webhooks"]
    end

    subgraph Edge["HTTP & Middleware Pipeline"]
        Router["Front Controller & Router"]
        MW["Middleware: HTTPS, Locale, Session, CSRF, RateLimit, Auth/RBAC"]
    end

    subgraph Modules["Core Domain Modules (Services)"]
        AuthMod["1. Authentication Module"]
        UserMod["2. User Management Module"]
        PdfMod["3. PDF Management Module"]
        QrMod["4. Dynamic QR Module"]
        WalletMod["5. Credit Wallet Module"]
        SubMod["6. Subscription Module"]
        SerialMod["7. Serial Activation Module"]
        PayMod["8. Payment Module"]
        AnalyticsMod["9. Analytics Module"]
        AdminMod["10. Administration Module"]
    end

    subgraph Infra["Infrastructure & Storage Abstraction"]
        StorageLayer["11. Storage Abstraction Layer (StorageAdapterInterface)"]
        LocalAdapter["Hostinger Local Storage Adapter"]
        S3Adapter["Future S3-Compatible Adapter"]
        DB[("MySQL 8 / MariaDB InnoDB")]
    end

    Browser --> Router
    Scanner --> Router
    Gateway --> Router
    Router --> MW

    MW --> AuthMod
    MW --> UserMod
    MW --> PdfMod
    MW --> QrMod
    MW --> SubMod
    MW --> SerialMod
    MW --> PayMod
    MW --> AnalyticsMod
    MW --> AdminMod

    PdfMod --> WalletMod
    PdfMod --> SubMod
    PdfMod --> QrMod
    PdfMod --> StorageLayer
    QrMod --> PdfMod
    QrMod --> AnalyticsMod
    SerialMod --> SubMod
    SerialMod --> WalletMod
    PayMod --> SubMod
    PayMod --> WalletMod
    AdminMod --> SerialMod
    AdminMod --> UserMod
    AdminMod --> SubMod
    AdminMod --> AnalyticsMod

    AuthMod --> WalletMod
    AuthMod --> DB
    UserMod --> DB
    PdfMod --> DB
    QrMod --> DB
    WalletMod --> DB
    SubMod --> DB
    SerialMod --> DB
    PayMod --> DB
    AnalyticsMod --> DB
    AdminMod --> DB

    StorageLayer --> LocalAdapter
    StorageLayer -.-> S3Adapter
```

### 3.1 Module Responsibilities & Interactions

| # | Module | Primary Responsibilities | Key Interactions |
| :- | :--- | :--- | :--- |
| 1 | **Authentication Module** | Registration, login/logout, password hashing (Argon2id/bcrypt), password reset tokens, session lifecycle, anti-brute-force throttling, admin MFA/re-auth hooks. | Calls **User Management** to create profile and **Credit Wallet** to grant initial 3 free trial credits inside the signup transaction. |
| 2 | **User Management Module** | Account profile, persistent UI language (`ar` default / `en`), RTL/LTR preference, account status (`active`, `suspended`), timezone/billing info. | Reads/writes `users` and `user_profiles`; supplies locale context to Middleware & Views. |
| 3 | **PDF Management Module** | PDF validation (MIME, magic bytes `%PDF-`, size, safety checks), upload orchestration, metadata persistence, PDF replacement (versioning without changing QR URL), soft delete/archival, controlled file streaming. | Checks upload eligibility with **Subscription** & **Credit Wallet**, stores bytes via **Storage Abstraction Layer**, triggers **Dynamic QR** creation, and commits credit deduction transactionally. |
| 4 | **Dynamic QR Module** | CSPRNG `document_token` generation, resolving `/d/{token}` requests, rendering QR codes in PNG & SVG (with customizable foreground/background/error-correction metadata), future password-gate verification for protected PDFs. | Linked 1:1 with **PDF Management**; logs scans asynchronously/non-blocking via **Analytics**; caches rendered QR images via **Storage Abstraction Layer** or generates on-the-fly. |
| 5 | **Credit Wallet Module** | Separate tracking of `trial_credits`, `subscription_credits`, and `purchased_credits`; atomic deductions (`1 credit = 1 new PDF`), renewal resets, package top-ups, idempotent append-only `credit_transactions` ledger, strict negative-balance prevention. | Invoked transactionally by **Authentication** (trial grant), **PDF Management** (deduction), **Subscription** (cycle renewal), **Payment** (package purchase), **Serial Activation**, and **Administration**. |
| 6 | **Subscription Module** | Configurable subscription plans (`STARTER`, `PRO`, `BUSINESS`, etc.), subscription lifecycle (`active`, `past_due`, `expired`, `cancelled`), eligibility checks for **new paid PDF uploads**, renewal cycle management. | Interacts with **Credit Wallet** on activation/renewal, **Payment** & **Serial Activation** for provisioning, and **PDF Management** for upload authorization. Never disables existing QR links upon expiration. |
| 7 | **Serial Activation Module** | CSPRNG serial generation (`MRFQ-XXXX-XXXX-XXXX-XXXX`), HMAC-SHA256 hashing, batch tracking, one-time atomic redemption, expiration & revocation enforcement, brute-force protection. | Activated by users (routes to **Subscription** or **Credit Wallet**) and managed/generated/revoked by **Administration**. |
| 8 | **Payment Module** | Order creation, checkout handoff to gateway-agnostic provider interface, webhook signature verification, idempotent webhook event storage, payment state transitions, invoice/receipt metadata. | Credits **Subscription** or **Credit Wallet** via atomic transaction upon verified `paid` webhook/confirmation. |
| 9 | **Analytics Module** | Recording QR scan events (`qr_scan_events`), IP hashing for privacy, User-Agent device/OS parsing, aggregated per-PDF & per-user scan metrics, admin platform KPIs. | Receives events from **Dynamic QR** resolver without blocking PDF delivery; serves dashboards in **User** & **Admin** modules. |
| 10 | **Administration Module** | Separate RBAC-protected admin console: manage users, plans, credit packages, serial batches & revocations, storage provider health, payment audits, and immutable `audit_logs`. | Orchestrates across all domain services; every mutating admin action writes to `audit_logs`. |
| 11 | **Storage Abstraction Layer** | Uniform `StorageAdapterInterface` (`putStream`, `getStream`, `exists`, `delete`, `stat`) hiding filesystem vs S3 implementation details, managing unique unpredictable object keys and storage provider routing. | Used by **PDF Management** (and optional QR image cache); backed initially by Hostinger local disk and extensible to S3-compatible providers. |

---

## 4. Storage Architecture

### 4.1 Core Principles

1. **Zero Binary Blobs in MySQL:** MySQL stores only metadata (`storage_provider_id`, `storage_key`, `original_filename`, `mime_type`, `file_size_bytes`, `sha256_hash`).
2. **Outside Public Web Root:** On Hostinger, physical PDFs reside outside `public_html/` (e.g., `/home/u123456789/domains/example.com/mrfqr_storage/pdfs/2026/12/<uuid>.pdf`). If an entry-level plan restricts sibling directory creation, a `.htaccess` (`Require all denied` / `Deny from all`) + `index.html` guard serves as defense-in-depth—never primary isolation.
3. **Unpredictable Storage Identifiers:** Files are never stored using original filenames or sequential IDs. Every upload receives a CSPRNG UUID/32-hex identifier sharded by `YYYY/MM/` to prevent directory inode bottlenecks and path guessing.
4. **No Path Leakage:** Internal directory paths and storage keys are never returned in HTML, JSON APIs, or HTTP headers.
5. **Controlled File Delivery:** All reads pass through PHP `/d/{token}` (or `/d/{token}/file`), allowing access checks, password verification (future), scan logging, and proper `Content-Type: application/pdf` + `Content-Disposition: inline; filename="..."` headers.

### 4.2 Storage Adapter Interface Contract

```text
interface StorageAdapterInterface
  - putStream(string $storageKey, resource $stream, array $metadata = []): StoredObjectMeta
  - getStream(string $storageKey): resource
  - exists(string $storageKey): bool
  - delete(string $storageKey): bool
  - getSize(string $storageKey): int
  - healthCheck(): bool
```

- **`LocalDiskStorageAdapter` (Phase 02 Initial):** Maps `$storageKey` to `<PRIVATE_STORAGE_ROOT>/$storageKey`, enforces canonical path prefix verification (`realpath` check preventing `../` traversal), writes atomically via temp file + `rename()`, and streams downloads in 64 KB chunks (`fpassthru`/`fread`) to maintain flat memory usage.
- **`S3CompatibleStorageAdapter` (Future Cloud Phase):** Maps `$storageKey` directly to an S3 object key in a private bucket. Reads either stream through the application endpoint (preserving token control, scan analytics, and custom domain branding) or issue ultra-short-lived signed responses only when direct CDN edge offload is explicitly enabled.

### 4.3 Storage Migration Strategy (Local -> S3 / Provider A -> Provider B)

Because every document record stores `(storage_provider_id, storage_key)` independently of its public `document_token`, migrating providers **never alters public QR URLs**:

1. **Register New Provider:** Add the target S3-compatible provider row in `storage_providers` (`is_active_for_writes = 0`, `is_readable = 1`).
2. **Dual-Read Capability:** Application resolves reads dynamically using `pdf_documents.storage_provider_id` -> `StorageAdapterFactory::forProvider($id)`. Old files remain readable from Hostinger disk while new uploads can be switched to S3 immediately (`is_active_for_writes = 1`).
3. **Chunked Background / Cron Migrator:** A CLI/Cron batch worker selects rows where `storage_provider_id = old_id` in small batches (e.g., 50 files/run):
   - Streams object from Source Adapter -> Destination Adapter.
   - Verifies byte size and `sha256_hash` integrity.
   - Atomically updates `pdf_documents.storage_provider_id` (and new `storage_key` if changed) inside a MySQL transaction.
4. **Grace Period & Cleanup:** Retain source files for a configurable verification window (e.g., 14 days), then purge verified migrated files from the old provider.
5. **Zero Downtime & Zero Broken QRs:** Throughout migration, `https://example.com/d/{UNIQUE_DOCUMENT_TOKEN}` remains 100% unchanged.

---

## 5. Dynamic QR Architecture

### 5.1 Permanent URL & Resolution Flow

Every PDF document is assigned a cryptographically random, URL-safe `document_token` (128-bit entropy, 22-character Base62/Base64url string, e.g., `d/7kQ9mX2pL8vR4nT1wZ6cB3`).

```mermaid
sequenceDiagram
    autonumber
    actor Scanner as User / Mobile Scanner
    participant Router as Public Endpoint (/d/{token})
    participant QRMod as Dynamic QR Module
    participant Analytics as Analytics Module
    participant Storage as Storage Abstraction Layer
    participant Provider as Hostinger Disk / Future S3

    Scanner->>Router: GET /d/7kQ9mX2pL8vR4nT1wZ6cB3
    Router->>QRMod: Resolve document_token
    QRMod->>QRMod: Lookup pdf_documents + qr_codes (status = active)
    alt Document not found or deleted
        QRMod-->>Scanner: 404 Not Found (bilingual friendly page)
    else Password protection enabled (future)
        QRMod-->>Scanner: Render unlock form / verify session token
    else Active & Authorized (even if user subscription expired!)
        QRMod->>Analytics: Record scan event (hashed IP, UA, timestamp)
        QRMod->>Storage: getStream(storage_provider_id, storage_key)
        Storage->>Provider: Open read stream
        Provider-->>Storage: PDF byte stream
        Storage-->>Router: Stream chunks (Content-Type: application/pdf)
        Router-->>Scanner: Inline PDF response
    end
```

### 5.2 Key Architectural Guarantees

- **QR Formats (PNG & SVG):** Generated cleanly in PHP (`chillerlan/php-qrcode`) using Error Correction Level `M` or `Q` (with configurable quiet zone and brand foreground/background colors). SVGs provide infinite print clarity; PNGs provide universal preview/download compatibility.
- **PDF Replacement Without Changing QR URL:** When a user uploads a replacement PDF for an existing document, the system stores the new file under a fresh `storage_key`, increments `version_number` in `pdf_documents` (optionally archiving previous metadata in `pdf_document_versions`), updates `sha256_hash` and `file_size_bytes`, and leaves `document_token` and `qr_codes.qr_payload_url` untouched.
- **Subscription Expiration Immunity:** Public resolution checks `pdf_documents.status = 'active'` and `qr_codes.is_active = 1` **without** requiring an active subscription on the owner's account. Even if a user's subscription expires or is cancelled, all existing QR codes and PDFs continue serving indefinitely.
- **Future Password-Protected Documents:** `pdf_documents` includes `is_password_protected` and `access_password_hash` (`NULL` by default). When enabled in a future phase, `/d/{token}` presents a localized RTL/LTR PIN/password gate and issues a short-lived `HttpOnly` per-document unlock token in session before streaming the PDF.
- **Scan Analytics:** Every valid view records an event in `qr_scan_events` (filtering known bots optionally, hashing raw IPs with a rotating or secret salt so PII is minimized while unique-visitor estimates remain possible).

---

## 6. Credit, Subscription & Serial Flow Overview

1. **Free Trial:** New user registration atomically creates `users`, `user_profiles` (`preferred_locale = 'ar'`), and `credit_wallets` with `trial_credits_balance = 3` + ledger entry in `credit_transactions`. *(Assumption: trial credits are non-expiring; see `OPEN_DECISIONS.md`.)*
2. **Upload Gate:** Before accepting a new PDF creation:
   - Check if user has `(active valid subscription AND (subscription_credits + purchased_credits) >= 1)` **OR** `(trial_credits >= 1)`.
   - If the subscription is expired and `trial_credits == 0`, block **new PDF creation** even if `purchased_credits > 0` ("buying additional credits does not reactivate an expired subscription").
3. **Upload Execution & Rollback Safety:**
   - Upload & validate PDF -> write to temporary/target storage -> start DB transaction -> lock wallet (`SELECT ... FOR UPDATE`) -> re-verify eligibility & balance -> deduct `1` credit with unique `idempotency_key` -> insert `pdf_documents` & `qr_codes` -> `COMMIT`.
   - If DB commit fails, delete the newly written physical file; if physical upload/validation fails, never open the deduction transaction.
4. **Serial Numbers:** Generated as CSPRNG codes (Crockford Base32), stored exclusively as HMAC-SHA256 hashes, displayed in plaintext **once** in the generation response to the admin, and redeemed atomically inside a transaction (`SELECT ... FOR UPDATE` on `serial_numbers`).

---

## 7. Key Architectural Risks & Mitigations

| Risk | Impact | Mitigation |
| :--- | :--- | :--- |
| Hostinger plan lacks SSH/Composer | Deployment failure if app expects CLI build | Ship self-contained PHP MVC with minimal pre-vendored dependencies and browser/cron-friendly setup. |
| Shared hosting inode or disk exhaustion | Upload failures across platform | Shard storage folders (`YYYY/MM/`), minimize `vendor/` file count, track storage usage per user/provider, support seamless S3 migration. |
| Race condition in concurrent PDF uploads | Negative credit balance or free uploads | Row-level locking (`SELECT ... FOR UPDATE`) on `credit_wallets` + `UNSIGNED` / `CHECK` non-negative constraints + idempotency keys. |
| Malicious PDF containing active JS/XSS | Stored XSS or browser exploitation | Serve PDFs with `X-Content-Type-Options: nosniff`, `Content-Security-Policy: sandbox`, strict `%PDF-` validation, and optional download fallback. |
| Subscription expiry breaking live QR codes | Loss of customer trust / broken print runs | Decouple `/d/{token}` resolution completely from subscription status checks. |
