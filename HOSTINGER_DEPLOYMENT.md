# MRF-QR — Hostinger Practical Deployment Plan

**Target Host:** Hostinger Web / Business / Cloud Hosting (Apache/LiteSpeed + PHP 8.2+ + MySQL/MariaDB)  
**Zero-Assumption Guarantee:** Works **with or without** SSH/Composer, Redis, Docker, or Node.js.

---

## 1. Server Directory & Document Root Layout

Hostinger serves web traffic from `/home/<uXXXX>/domains/<yourdomain.com>/public_html/`.

```text
/home/<uXXXX>/domains/<yourdomain.com>/
├── mrfqr_core/              <-- Application code, .env, vendor/, cron/ (NOT web-accessible)
│   ├── app/
│   ├── config/
│   ├── database/
│   ├── lang/
│   ├── views/
│   ├── cron/
│   ├── vendor/
│   └── .env                 <-- Permissions: 0600 (never committed to Git)
├── mrfqr_storage/           <-- Private writable files (NOT web-accessible)
│   ├── pdfs/                <-- Sharded YYYY/MM/<uuid>.pdf
│   ├── qr_cache/
│   ├── sessions/            <-- Isolated PHP session files
│   ├── logs/
│   └── tmp/
└── public_html/             <-- Hostinger Document Root (ONLY public web entry)
    ├── .htaccess            <-- Rewrite all non-static requests to index.php
    ├── index.php            <-- Boots ../mrfqr_core/app/Bootstrap/App.php
    ├── robots.txt
    └── assets/
```

*(Fallback if a restricted plan blocks sibling folders above `public_html/`: place `mrfqr_core` and `mrfqr_storage` inside a non-guessable subfolder only if unavoidable, protected by Apache `Require all denied`, and immediately upgrade/move out of `public_html` when possible. All standard Hostinger hPanel plans allow sibling directories under `domains/<domain>/` or `~/mrfqr/`.)*

---

## 2. Step-by-Step Hostinger Provisioning

### 2.1 Domain & HTTPS
1. Point domain DNS (`A` record / Hostinger nameservers) to the Hostinger account.
2. In **hPanel -> Security -> SSL**, activate the free Let's Encrypt SSL certificate for both `yourdomain.com` and `www.yourdomain.com`.
3. Enable **Force HTTPS** in hPanel and confirm canonical URL in `.env` (`APP_URL=https://yourdomain.com`).
4. Add `Strict-Transport-Security: max-age=31536000; includeSubDomains` once HTTPS is verified.

### 2.2 PHP Configuration (hPanel -> Advanced -> PHP Configuration)
1. Select **PHP 8.2** (or **8.3**).
2. Verify enabled extensions: `pdo_mysql`, `mbstring`, `openssl`, `fileinfo`, `gd`, `intl`, `curl`, `json`, `ctype`.
3. Configure PHP Options:
   - `upload_max_filesize = 64M` (higher than highest plan PDF cap, e.g. 25–50 MB)
   - `post_max_size = 70M`
   - `memory_limit = 256M` (minimum)
   - `max_execution_time = 120`
   - `display_errors = Off`
   - `log_errors = On`
   - `expose_php = Off`

### 2.3 MySQL Database Creation (hPanel -> Databases -> Management)
1. Create a dedicated MySQL database (e.g., `uXXXX_mrfqr`) and dedicated MySQL user with **strong random password**.
2. Grant privileges only to `uXXXX_mrfqr` (never reuse main control-panel credentials).
3. Import `INITIAL_SCHEMA.sql` (and Phase 02 seed migrations) via **phpMyAdmin** (no SSH required) or `mysql` CLI if SSH is available.

### 2.4 Environment Configuration (`.env`)
Create `mrfqr_core/.env` directly on the server (via Hostinger File Manager or SFTP/SSH) with permissions `0600`:
- `APP_ENV=production`
- `APP_DEBUG=false`
- `APP_URL=https://yourdomain.com`
- `DEFAULT_LOCALE=ar`
- `DB_HOST=localhost` (or Hostinger MySQL host)
- `DB_NAME=...`, `DB_USER=...`, `DB_PASS=...`
- `STORAGE_LOCAL_ROOT=/home/<uXXXX>/domains/<yourdomain.com>/mrfqr_storage`
- `APP_KEY=<32-byte random base64>`
- `SERIAL_HMAC_KEY=<32-byte random hex>`
- `ANALYTICS_IP_SALT=<32-byte random hex>`
- Payment gateway keys & webhook secrets (Phase 04)

### 2.5 Private Storage Permissions
- `mrfqr_storage/` and subdirectories: `0750` (owner read/write/execute; group read/execute if needed by LiteSpeed/PHP-FPM; **no world write/read** `o=`).
- Uploaded PDFs written with `0640` permissions.
- Include an Apache `.htaccess` (`Require all denied`) inside `mrfqr_storage/` as defense-in-depth.

### 2.6 Front Controller `.htaccess` (`public_html/.htaccess`)
- Disable directory listing (`Options -Indexes`).
- Block hidden files (`^\.`).
- Route all non-file/non-directory requests (including `/d/{token}`, `/admin/*`, `/webhooks/*`) cleanly to `index.php`.

---

## 3. Application Deployment Workflow

### Option A: No-SSH Deployment (Shared Hosting Baseline)
1. Run `composer install --no-dev --optimize-autoloader` locally / in CI (GitHub Actions).
2. Run PHPUnit tests in CI before packaging.
3. Produce a clean release archive (`mrfqr-release.zip` excluding `.env`, `tests/`, `.git/`).
4. Upload via **SFTP** or **hPanel File Manager** into a staged directory, extract, run any pending SQL migration via phpMyAdmin or protected one-time admin migration runner, and swap the `mrfqr_core` / `public_html` release cleanly.

### Option B: SSH / Git Deployment (Business / Cloud / VPS)
1. Maintain `releases/<timestamp>/` and update symlink or atomic directory swap.
2. Run `php database/migrate.php` via SSH before flipping symlink.
3. Clear PHP OPcache (`opcache_reset()` via authenticated CLI/endpoint if enabled).

---

## 4. Cron Jobs (hPanel -> Advanced -> Cron Jobs)

No persistent daemon workers required. Configure two lightweight PHP CLI cron jobs:

| Schedule | Command | Responsibility |
| :--- | :--- | :--- |
| `*/15 * * * *` | `/usr/bin/php /home/<uXXXX>/domains/<yourdomain.com>/mrfqr_core/cron/run.php` | 1. Mark `subscriptions` with `ends_at <= UTC_NOW` as `expired` (without touching `pdf_documents` or `qr_codes`!).<br>2. Expire unredeemed `serial_numbers` past `expires_at`.<br>3. Purge stale `rate_limits` rows and old `tmp/` upload artifacts.<br>4. Update `storage_providers.used_bytes` metrics. |
| `*/5 * * * *` *(only during S3 migration)* | `/usr/bin/php /home/<uXXXX>/domains/<yourdomain.com>/mrfqr_core/cron/migrate_storage.php` | Processes bounded batch (e.g., 50 PDFs/run) from Hostinger local storage to S3-compatible storage with SHA-256 verification. |

---

## 5. Database & File Backups

1. **Hostinger Automated Backups:** Enable daily/weekly backups in hPanel (weekly on Premium, daily on Business/Cloud).
2. **Independent Off-Site MySQL Backup:** Schedule an automated `mysqldump --single-transaction --routines --triggers` (via Hostinger Cron or external backup script) compressed with `gzip` and pushed off-site (e.g., encrypted S3 bucket or private backup target) so recovery does not rely solely on the same hosting account.
3. **PDF Storage Backups:** Mirror `mrfqr_storage/pdfs/` incrementally to off-site object storage (or transition primary storage to S3-compatible storage with versioning enabled once scale grows).
4. **Restore Drill:** Test full DB + storage restoration on a staging database quarterly before commercial launch.

---

## 6. Production Error Handling & Monitoring

- Never display PHP stack traces, SQL errors, or `.env` values to users; render localized Arabic/English `500` error views with a unique correlation `request_id`.
- Write structured JSON error logs to `mrfqr_storage/logs/app-YYYY-MM-DD.log` with log rotation (retain 30 days).
- Monitor `/health` (lightweight endpoint checking DB connectivity + storage adapter `healthCheck()`, returning only `200 OK` / `503` without leaking host internals) via an external uptime monitor.
