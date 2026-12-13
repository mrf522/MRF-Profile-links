# MRF-QR — Open Business & Technical Decisions Register

This document records assumptions and unresolved decisions identified during Phase 01. Each item includes alternatives and a recommended choice for stakeholder sign-off before Phase 02 implementation.

---

### OD-01: Free Trial Credits Expiration Policy *(Flagged Assumption)*
- **Context:** New accounts receive 3 free PDF upload credits. The Phase 01 brief states free credits are intended to be non-expiring, flagged as an assumption pending final approval.
- **Alternatives:**
  - **A (Recommended):** **Non-expiring free trial credits.** Users can test MRF-QR at their own pace without artificial urgency; existing QRs stay live forever.
  - **B:** Time-limited trial (e.g., expires 14 or 30 days after registration).
- **Recommended Choice:** **Option A** — reduces friction for commercial conversion while capping exposure at 3 uploads per verified account.

---

### OD-02: Credit Deduction Priority Order
- **Context:** A user may simultaneously hold `trial_credits`, `subscription_credits` (reset each cycle), and `purchased_credits` (persistent add-ons).
- **Alternatives:**
  - **A (Recommended):** **Subscription -> Trial -> Purchased.** Consumes expiring cycle credits first, preserving non-expiring trial and paid add-on credits for when the user needs overflow capacity.
  - **B:** Trial -> Subscription -> Purchased.
- **Recommended Choice:** **Option A** — fairest and most intuitive for paying subscribers; prevents user frustration from losing unused monthly credits before permanent ones.

---

### OD-03: Subscription Renewal Rollover vs. Reset
- **Context:** When a monthly/annual subscription renews, should unused `subscription_credits_balance` reset or roll over?
- **Alternatives:**
  - **A (Recommended):** **Reset to plan's `credits_per_cycle` on renewal** (with `purchased_credits_balance` remaining untouched).
  - **B:** Roll over unused subscription credits up to a cap (e.g., 2x cycle limit).
- **Recommended Choice:** **Option A** — aligns cleanly with separate `subscription` vs `purchased` credit buckets and encourages purchasing add-on credit packages for irregular spikes.

---

### OD-04: Replacing an Existing PDF When Subscription Is Expired
- **Context:** Core rule states: when a subscription expires, existing PDFs and QR Codes continue working indefinitely, and **new PDF creation** is blocked. What about **replacing the file** on an already-created dynamic QR?
- **Alternatives:**
  - **A:** Allow free file replacement even when expired (treats QR maintenance as part of permanent link promise).
  - **B (Recommended):** **Require an active subscription (or trial status) to upload/replace PDF files**, while keeping existing PDFs 100% readable/scannable indefinitely. (Or allow replacement only while subscribed, zero credit cost or 1 credit per policy.)
- **Recommended Choice:** **Option B (free replacement while subscription is active; blocked when expired)** — protects storage/bandwidth abuse on dormant expired accounts while preserving all live QR codes indefinitely. Also decide whether replacement consumes `0` credits (standard dynamic QR value) or `1` credit. *Sub-recommendation: `0` credits for replacing an existing document while subscribed, `1` credit for creating a new document.*

---

### OD-05: Email Verification Requirement Before Using Free Trial Credits
- **Context:** Unlimited unverified signups could abuse the 3 free trial credits to host spam PDFs.
- **Alternatives:**
  - **A (Recommended):** **Require email verification** before granting/allowing the 3 free trial PDF uploads (registration creates account in `pending_verification`; clicking email link activates account and unlocks the 3 credits).
  - **B:** Grant immediately on signup without email verification.
- **Recommended Choice:** **Option A** — essential anti-abuse and spam-hosting safeguard.

---

### OD-06: Malicious / Active-Content PDF Handling
- **Context:** PDFs can embed `/JavaScript`, `/JS`, `/Launch`, or `/EmbeddedFile` payloads.
- **Alternatives:**
  - **A (Recommended):** **Reject PDFs containing `/JavaScript`, `/JS`, `/Launch`, or `/RichMedia` actions** at upload validation time, and serve all PDFs with `Content-Security-Policy: sandbox` and `X-Content-Type-Options: nosniff`.
  - **B:** Allow all valid `%PDF-` files and rely solely on browser sandboxing / `Content-Disposition: attachment`.
- **Recommended Choice:** **Option A** — protects brand reputation and mobile scanner safety while keeping valid business/menu/brochure PDFs working seamlessly inline.

---

### OD-07: Primary Payment Gateway Selection
- **Context:** Arabic is the default language, suggesting MENA + international customers, while pricing examples are in USD.
- **Alternatives:**
  - **A (MENA + Global):** **Tap Payments** or **PayTabs** (supports Mada, Apple Pay, Visa/Mastercard, SAR/AED/USD).
  - **B (Global):** **Stripe** (best developer webhook tooling & subscriptions, requires supported entity country).
  - **C (Dual):** Abstract via `PaymentGatewayInterface` — launch with **Stripe** (or **Tap**) first, add the second adapter in Phase 04b.
- **Recommended Choice:** **Option C** — design around `PaymentGatewayInterface` and confirm the merchant entity country to pick the Phase 04 launch gateway (Stripe vs Tap/PayTabs).

---

### OD-08: Hosting Tier & Framework Confirmation
- **Context:** Architecture recommends **Structured PHP 8.2+ MVC** so the platform runs cleanly on any Hostinger plan (even without SSH/Composer).
- **Alternatives:**
  - **A (Recommended):** **Structured PHP 8.2+ Modular MVC** (zero SSH/Redis/Node requirement; runs on Shared, Business, Cloud, and VPS).
  - **B:** **Laravel** (viable if stakeholder commits exclusively to Hostinger Business/Cloud/VPS with SSH and custom document root).
- **Recommended Choice:** **Option A** unless Hostinger Cloud/VPS with SSH is confirmed upfront and the engineering team specifically mandates Laravel.

---

### OD-09: QR Scan Privacy & Retention Policy
- **Context:** `qr_scan_events` logs `visitor_ip_hash`, `device_type`, `os_family`, `browser_family`, `referer_host`, and `scanned_at`.
- **Alternatives:**
  - **A (Recommended):** Store **only salted SHA-256 IP hashes** (never raw IPs), exclude bots from `total_scans` (or tag `device_type = 'bot'`), and retain raw events for 12–24 months (archiving/aggregating older counts).
  - **B:** Store raw visitor IP addresses indefinitely.
- **Recommended Choice:** **Option A** — compliant with privacy expectations (GDPR/PDPL-friendly) and keeps `qr_scan_events` table size lean on MySQL.

---

### OD-10: Maximum PDF File Size & Account Retention After Soft Delete
- **Context:** Shared hosting disk and inode limits require clear ceilings.
- **Alternatives:**
  - **A (Recommended):** Configurable per-plan `max_pdf_size_mb` (e.g., Trial: 10 MB, Starter: 20 MB, Pro: 35 MB, Business: 50 MB) and permanent physical file purge 30 days after user soft-delete (`deleted_at`).
  - **B:** Uniform 50 MB limit for all tiers including free trial, and keep soft-deleted files forever.
- **Recommended Choice:** **Option A** — controls storage abuse on free trial accounts and prevents unbounded disk growth on Hostinger.
