# MRF-QR — Phased Development Roadmap

**Precondition:** Begins **only after** Phase 01 architecture, schema, and `OPEN_DECISIONS.md` are reviewed and approved.

---

## Phase 02 — Core Foundation, i18n & Authentication
**Goal:** Bootable, secure PHP 8.2+ MVC skeleton with bilingual Arabic (RTL) / English (LTR) support and customer identity.
- **Deliverables:**
  - Composer setup (`chillerlan/php-qrcode`, `vlucas/phpdotenv`, PHPUnit dev-only).
  - Core Bootstrap, Router, PDO Database wrapper, Security Headers, CSRF, Session, and DB Rate Limiter middleware.
  - `INITIAL_SCHEMA.sql` migrations & configurable reference seeders (`hostinger_local` provider, default plans & credit packages).
  - Bilingual `lang/ar` & `lang/en` dictionaries + logical-property RTL/LTR UI layout shell.
  - Registration, Login, Logout, Password Reset, and atomic **3 Free Trial Credits** provisioning on signup.
- **Exit Criteria:** Automated tests pass for auth, CSRF, rate limiting, locale persistence, and initial trial wallet grant.

---

## Phase 03 — Storage Abstraction, PDF Upload & Dynamic QR Engine
**Goal:** Core SaaS value loop — upload PDF, generate permanent Dynamic QR, scan & track, replace PDF seamlessly.
- **Deliverables:**
  - `StorageAdapterInterface` + `LocalDiskStorageAdapter` (writing outside `public_html/`).
  - `PdfValidationService` (size, extension, `finfo` MIME, `%PDF-` magic header, active-content policy).
  - `PdfDocumentService` + `DynamicQrService` (`/d/{token}` resolver, PNG & SVG QR export, color/ECC customization).
  - PDF Replacement flow (new `storage_key`, increment `version_number`, preserve `document_token` & QR URL).
  - `AnalyticsService` recording `qr_scan_events` (hashed IP, device/OS, referer) and user-facing scan charts.
  - Hard rule enforcement: expired subscriptions still serve all existing `/d/{token}` links indefinitely.
- **Exit Criteria:** End-to-end integration tests verify upload, credit deduction rollback on failed upload, PDF replacement, and `/d/{token}` streaming after simulated subscription expiration.

---

## Phase 04 — Credit Wallet, Subscriptions, Serial Licensing & Payments
**Goal:** Full monetization engine combining Subscriptions, Credit Packages, Online Checkout, and Serial Numbers.
- **Deliverables:**
  - `CreditWalletService` separating `trial`, `subscription`, and `purchased` buckets with `SELECT ... FOR UPDATE` + `idempotency_key`.
  - `SubscriptionService` enforcing active-subscription requirement for new paid uploads (while permitting free trial credits and blocking expired accounts even if purchased credits remain).
  - `SerialGeneratorService` & `SerialActivationService` (Crockford Base32 CSPRNG, HMAC-SHA256 storage, one-time plaintext admin display/CSV export, single-use redemption, expiration & revocation).
  - `PaymentGatewayInterface` + initial chosen gateway adapter + idempotent `PaymentWebhookController`.
  - Cron script `cron/run.php` for subscription expiration & maintenance.
- **Exit Criteria:** Concurrency/race-condition tests confirm zero negative balances, zero duplicate webhook fulfillment, and zero double serial redemptions.

---

## Phase 05 — User & Administration Dashboards
**Goal:** Complete operational self-service for customers and full governance tools for administrators.
- **Deliverables:**
  - **User Dashboard (AR/EN):** PDF library management, QR download (PNG/SVG), scan analytics, wallet breakdown (`trial` vs `subscription` vs `purchased`), subscription & billing history, serial activation form, persistent language settings.
  - **Admin Dashboard (isolated `/admin` RBAC):** User management, configurable plans & credit packages CRUD (no hardcoded prices), serial batch generator (with one-time CSV download), serial search/revocation, payment & webhook audit viewer, storage provider health monitor, immutable `audit_logs` viewer.
- **Exit Criteria:** Full RBAC verification (`super_admin`, `finance_admin`, `support_admin`), password re-confirmation on sensitive admin actions, and RTL/LTR UI QA across desktop & mobile.

---

## Phase 06 — Security Hardening, Cloud S3 Readiness & Hostinger Launch
**Goal:** Production verification, load/security testing, and live Hostinger deployment.
- **Deliverables:**
  - `S3StorageAdapter` + `cron/migrate_storage.php` tested against an S3-compatible bucket (verifying zero broken QR URLs during migration).
  - Security checklist audit (OWASP Top 10, PDF XSS/sandbox headers, SQLi, IDOR, brute-force tests).
  - Hostinger staging deployment, phpMyAdmin/SQL import, SSL/HSTS verification, cron setup, off-site backup test & restore drill.
- **Exit Criteria:** Sign-off on production checklist and launch readiness.

---

## Pre-Implementation Risk Register

| Risk | Likelihood | Impact | Mitigation Before Phase 02 |
| :--- | :--- | :--- | :--- |
| Unresolved payment gateway choice delays Phase 04 checkout | Medium | High | Resolve target region & gateway in `OPEN_DECISIONS.md` before Phase 04. |
| PDF replacement policy during expired subscription is ambiguous | Medium | Medium | Confirm rule in `OPEN_DECISIONS.md` prior to Phase 03. |
| Hostinger shared plan limits parent-dir storage or cron frequency | Low | High | Verify exact Hostinger tier capabilities using the Phase 01 checklist before provisioning. |
