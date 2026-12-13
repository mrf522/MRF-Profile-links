# MRF-QR — Project Directory Structure

**Architecture Style:** Structured PHP 8.2+ Modular MVC (PSR-4 Autoloaded)  
**Hostinger Compatibility:** Strictly separates publicly served `public/` (mapped to `public_html/`) from application source, configuration, views, translations, and private PDF storage (`storage/`).

---

## 1. Directory Layout

```text
mrfqr/
├── app/                                # Application core (OUTSIDE web root)
│   ├── Bootstrap/
│   │   ├── App.php                     # Container wiring, error handler, config bootstrap
│   │   ├── Router.php                  # Lightweight HTTP router with named routes & middleware
│   │   └── Database.php                # Singleton PDO factory (ATTR_EMULATE_PREPARES = false)
│   ├── Controllers/
│   │   ├── Public/
│   │   │   ├── HomeController.php      # Landing & pricing pages
│   │   │   ├── DocumentResolveController.php # /d/{token} dynamic QR resolver & PDF streamer
│   │   │   └── LocaleController.php    # Persistent AR/EN language switcher
│   │   ├── Auth/
│   │   │   ├── AuthController.php      # Register, login, logout, password reset
│   │   │   └── EmailVerificationController.php
│   │   ├── Dashboard/
│   │   │   ├── OverviewController.php  # User dashboard summary & wallet widget
│   │   │   ├── PdfController.php       # Upload, list, replace PDF, toggle active, delete
│   │   │   ├── QrController.php        # PNG/SVG QR download & visual customization
│   │   │   ├── SubscriptionController.php
│   │   │   ├── SerialRedeemController.php
│   │   │   ├── CheckoutController.php  # Order creation & gateway redirect
│   │   │   └── ProfileController.php   # Account & preferred_locale settings
│   │   ├── Webhook/
│   │   │   └── PaymentWebhookController.php
│   │   └── Admin/
│   │       ├── AdminAuthController.php
│   │       ├── AdminDashboardController.php
│   │       ├── AdminUserController.php
│   │       ├── AdminPlanController.php
│   │       ├── AdminPackageController.php
│   │       ├── AdminSerialController.php   # Batch generation (one-time CSV/display) & revocation
│   │       ├── AdminStorageController.php  # Provider status & migration trigger
│   │       └── AdminAuditController.php
│   ├── Middleware/
│   │   ├── SecurityHeadersMiddleware.php   # CSP, X-Frame-Options, nosniff, HSTS
│   │   ├── LocaleMiddleware.php            # Resolves AR (default RTL) / EN (LTR) + persists choice
│   │   ├── SessionMiddleware.php           # Hardened session start & idle timeout
│   │   ├── CsrfMiddleware.php              # Synchronizer token check for state-changing requests
│   │   ├── RateLimitMiddleware.php         # DB-backed sliding window throttling
│   │   ├── AuthUserMiddleware.php          # Verifies active customer session
│   │   └── AuthAdminMiddleware.php         # Verifies isolated admin session + RBAC role check
│   ├── Models/                             # Typed DTOs / Domain Entities (no ActiveRecord magic)
│   │   ├── User.php
│   │   ├── UserProfile.php
│   │   ├── SubscriptionPlan.php
│   │   ├── Subscription.php
│   │   ├── CreditWallet.php
│   │   ├── CreditTransaction.php
│   │   ├── CreditPackage.php
│   │   ├── SerialBatch.php
│   │   ├── SerialNumber.php
│   │   ├── Order.php
│   │   ├── Payment.php
│   │   ├── PdfDocument.php
│   │   ├── QrCode.php
│   │   └── AdminUser.php
│   ├── Repositories/                       # Parameterized PDO SQL queries only
│   │   ├── UserRepository.php
│   │   ├── SubscriptionRepository.php
│   │   ├── WalletRepository.php
│   │   ├── SerialRepository.php
│   │   ├── OrderRepository.php
│   │   ├── PaymentRepository.php
│   │   ├── PdfDocumentRepository.php
│   │   ├── QrCodeRepository.php
│   │   ├── AnalyticsRepository.php
│   │   ├── StorageProviderRepository.php
│   │   └── AuditLogRepository.php
│   ├── Services/                           # Business logic & atomic DB transaction boundaries
│   │   ├── AuthService.php                 # Registration + 3 free trial credits transaction
│   │   ├── UserService.php
│   │   ├── PdfValidationService.php        # MIME, %PDF- magic header, size, active-content checks
│   │   ├── PdfDocumentService.php          # Upload, replacement, soft-delete, access control
│   │   ├── DynamicQrService.php            # Token generation, PNG/SVG rendering, scan logging
│   │   ├── CreditWalletService.php         # Bucket separation, locking, deduction, idempotency
│   │   ├── SubscriptionService.php         # Eligibility, renewal cycle, expiration rules
│   │   ├── SerialGeneratorService.php      # CSPRNG Crockford Base32 + HMAC-SHA256 + memory CSV
│   │   ├── SerialActivationService.php     # Atomic single-use redemption
│   │   ├── PaymentService.php
│   │   ├── AnalyticsService.php
│   │   ├── AdminService.php
│   │   └── AuditLogService.php
│   ├── Infrastructure/
│   │   ├── Storage/
│   │   │   ├── StorageAdapterInterface.php
│   │   │   ├── StoredObjectMeta.php
│   │   │   ├── LocalDiskStorageAdapter.php # Hostinger private disk adapter
│   │   │   ├── S3StorageAdapter.php        # Future S3-compatible adapter
│   │   │   └── StorageAdapterFactory.php
│   │   ├── Payment/
│   │   │   ├── PaymentGatewayInterface.php
│   │   │   └── WebhookVerifier.php
│   │   ├── Security/
│   │   │   ├── CsrfTokenManager.php
│   │   │   ├── TokenGenerator.php          # random_bytes() helpers
│   │   │   └── RateLimiter.php
│   │   ├── I18n/
│   │   │   └── Translator.php              # Loads lang/{locale}/*.php, provides dir="rtl"|"ltr"
│   │   └── Logging/
│   │       └── FileLogger.php              # Structured JSON logs into storage/logs/
│   └── Helpers/
│       ├── View.php                        # Safe escaping wrapper e($str) & layout rendering
│       └── Response.php                    # HTML, JSON, Stream, Redirect responses
├── config/                                 # App config files reading from $_ENV (no secrets committed)
│   ├── app.php
│   ├── database.php
│   ├── security.php
│   ├── storage.php
│   ├── payments.php
│   └── routes.php
├── database/
│   ├── migrations/                         # Sequential SQL migrations (001_init.sql, etc.)
│   └── seeds/                              # Configurable initial plans, packages, local provider
├── lang/                                   # Bilingual localization dictionaries
│   ├── ar/                                 # Default Arabic (RTL)
│   │   ├── common.php
│   │   ├── auth.php
│   │   ├── dashboard.php
│   │   ├── billing.php
│   │   ├── serials.php
│   │   └── admin.php
│   └── en/                                 # Secondary English (LTR)
│       ├── common.php
│       ├── auth.php
│       ├── dashboard.php
│       ├── billing.php
│       ├── serials.php
│       └── admin.php
├── views/                                  # PHP templates using strict e() escaping
│   ├── layouts/
│   │   ├── base.php                        # Dynamic <html lang="ar|en" dir="rtl|ltr">
│   │   ├── dashboard.php
│   │   └── admin.php
│   ├── public/
│   ├── auth/
│   ├── dashboard/
│   ├── admin/
│   └── errors/                             # Bilingual 403, 404, 429, 500 views
├── cron/                                   # CLI scripts invoked by Hostinger Cron Jobs
│   ├── run.php                             # Dispatcher: expire subscriptions, clean rate_limits
│   └── migrate_storage.php                 # Chunked storage provider migrator (local -> S3)
├── public/                                 # Maps to Hostinger's public_html/
│   ├── .htaccess                           # Front-controller rewrite + deny dotfile access
│   ├── index.php                           # Single web entry point
│   ├── robots.txt
│   └── assets/
│       ├── css/                            # Compiled RTL/LTR logical-property CSS
│       ├── js/
│       └── img/
├── storage/                                # Private writable directory (OUTSIDE public_html/)
│   ├── .htaccess                           # Defense-in-depth: Require all denied
│   ├── pdfs/                               # Sharded YYYY/MM/<uuid>.pdf
│   ├── qr_cache/                           # Optional cached SVG/PNG renders
│   ├── logs/                               # Application & security logs
│   └── tmp/                                # Temporary upload staging before validation
├── tests/                                  # Automated unit & integration tests (PHPUnit)
│   ├── Unit/
│   │   ├── CreditWalletServiceTest.php
│   │   ├── SerialGeneratorServiceTest.php
│   │   └── PdfValidationServiceTest.php
│   └── Integration/
│       ├── DynamicQrResolutionTest.php
│       ├── SerialRedemptionRaceTest.php
│       └── SubscriptionExpiryBehaviorTest.php
├── vendor/                                 # Minimal pre-built Composer packages
├── .env.example                            # Template environment variables
├── .gitignore
└── composer.json                           # Minimal dependencies (chillerlan/php-qrcode, phpdotenv)
```

---

## 2. Hostinger `public_html` Mapping Rule

Hostinger shared plans serve HTTP requests from `domains/<domain>/public_html/`. To guarantee zero source/config/PDF exposure:

- **Preferred Sibling Layout (Shared & Cloud compatible):**
  - Place `app/`, `config/`, `database/`, `lang/`, `views/`, `cron/`, `storage/`, `vendor/`, and `.env` inside `domains/<domain>/mrfqr_core/` (one level **above** `public_html/`).
  - Place only the contents of `public/` (`index.php`, `.htaccess`, `assets/`) inside `domains/<domain>/public_html/`.
  - `public_html/index.php` defines `APP_ROOT = dirname(__DIR__) . '/mrfqr_core'` and boots the application cleanly.
- **Benefit:** Even if Apache `.htaccess` rules are misconfigured during maintenance, attackers cannot browse `.env`, `storage/pdfs/`, `config/`, or `app/` over HTTP.

---

## 3. Bilingual RTL / LTR Structural Conventions

- **Base Layout (`views/layouts/base.php`):** Outputs `<html lang="<?= e($locale) ?>" dir="<?= $locale === 'ar' ? 'rtl' : 'ltr' ?>">`.
- **CSS Architecture:** Uses CSS Logical Properties (`margin-inline-start`, `padding-inline-end`, `text-align: start`) so Arabic (`rtl`) and English (`ltr`) mirror automatically without duplicating stylesheets.
- **Persistence Order:**
  1. Authenticated user: read/update `user_profiles.preferred_locale` in MySQL + sync session & signed cookie.
  2. Guest user: read signed cookie `mrfqr_locale` (defaulting to `'ar'`), and persist to `user_profiles.preferred_locale` automatically upon registration/login.
