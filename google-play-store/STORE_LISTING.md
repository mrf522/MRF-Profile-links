# Google Play Store Submission Pack — MRF-QR

All PWA endpoints, store graphics, and Android Trusted Web Activity (TWA) configuration files are prepared in this workspace.

## 1. Ready Store Graphics (in `public/`)

| Asset | Dimensions | Purpose in Google Play Console |
| --- | --- | --- |
| `public/pwa-512x512.png` | `512 × 512` PNG | App Icon (Hi-res Store Icon) |
| `public/pwa-maskable-512x512.png` | `512 × 512` PNG (15% safe zone) | Android Adaptive / Maskable Launcher Icon |
| `public/pwa-192x192.png` | `192 × 192` PNG | PWA Launcher Icon |
| `public/apple-touch-icon.png` | `180 × 180` PNG | iOS Safari Home Screen Icon |
| `public/store-feature-1024x500.png` | `1024 × 500` PNG | Google Play Feature Graphic |
| `public/store-screenshot-phone.png` | `1080 × 1920` PNG | Phone Screenshot (9:16) |
| `public/store-screenshot-wide.png` | `1280 × 720` PNG | Tablet / Wide Screenshot (16:9) |

## 2. Generate the Signed `.aab` File for Google Play Console

Google Play Console accepts a signed Android App Bundle (`.aab`). Once `https://mrf-qr.shop` is live with this build:

### Option A — One-Click Packaging via PWABuilder (No Local Android SDK Needed)
1. Go to [pwabuilder.com](https://www.pwabuilder.com/) and enter `https://mrf-qr.shop`.
2. Verify all PWA checks pass (`manifest.webmanifest`, `sw.js`, `512x512` & `maskable` icons).
3. Click **Package for stores -> Android -> Generate Package** using Package ID `shop.mrfqr.twa`.
4. Download the generated zip containing `app-release-bundle.aab` and `assetlinks.json`.

### Option B — Bubblewrap CLI (Using `google-play-store/twa-manifest.json`)
```bash
npm i -g @bubblewrap/cli
cd google-play-store
bubblewrap update
bubblewrap build
```
This outputs `app-release-bundle.aab` ready to upload to Google Play Console.

## 3. Link Google Play App Signing SHA-256 (`/.well-known/assetlinks.json`)

After uploading the `.aab` to Google Play Console (Internal Testing or Production):
1. In Play Console open **Setup -> App integrity -> App signing**.
2. Copy the **SHA-256 certificate fingerprint**.
3. Set these environment variables on your server and restart:
   - `ANDROID_PACKAGE_NAME=shop.mrfqr.twa`
   - `ANDROID_SHA256_FINGERPRINTS=AA:BB:CC:...`
4. Verify `https://mrf-qr.shop/.well-known/assetlinks.json` returns your fingerprint so Android opens the app fullscreen without the browser address bar.

## 4. Store Listing Copy

### English
- **App name (<= 30 chars)**: `MRF-QR — Bio & Dynamic PDF QR`
- **Short description (<= 80 chars)**: `Create link-in-bio pages, vCard contacts, and updatable PDF QR codes.`
- **Full description**:
  MRF-QR unites customizable Link-in-Bio hubs (`/@handle`), one-tap digital vCard business cards, and permanent Dynamic PDF-to-QR codes in one fast bilingual (Arabic & English) workspace.

  Key Features:
  - Link-in-Bio Hub (`/@handle`): Custom themes, embedded videos/audio, inquiry forms, and live click tracking.
  - One-Tap Digital Business Card (`.vcf`): Visitors can save your phone, email, and company details directly to contacts.
  - Instant Dynamic PDF-to-QR: Print your QR code once and replace menus, catalogs, portfolios, or brochures anytime without reprinting.
  - Live Scan Analytics: Track views, QR scans, device types, and link clicks in real time.

### العربية (Arabic)
- **اسم التطبيق**: `MRF-QR — روابط وصفحة بايو وQR`
- **وصف مختصر**: `أنشئ صفحة روابط @handle، بطاقة تواصل vCard، ورموز QR لملفات PDF قابلة للتحديث.`
- **الوصف الكامل**:
  تجمع منصة MRF-QR بين صفحات الروابط الاحترافية (Link-in-Bio)، وبطاقات الاتصال الرقمية (vCard)، ورموز الاستجابة السريعة الديناميكية لملفات PDF في تطبيق واحد ثنائي اللغة (العربية والإنجليزية).

  أهم المزايا:
  - صفحة روابط مخصصة (`/@handle`) مع ثيمات احترافية ونماذج تواصل وإحصائيات نقر فورية.
  - حفظ جهة الاتصال بضغطة واحدة عبر ملف `.vcf`.
  - تحديث ملفات PDF وراء رمز QR المطبوع في أي وقت دون الحاجة لإعادة الطباعة.
  - متابعة عمليات المسح والأجهزة والزيارات لحظة بلحظة.

## 5. Play Console Declarations
- **App Category**: Business / Productivity
- **Privacy Policy URL**: `https://mrf-qr.shop/privacy`
- **Support Email**: `mrf.corb@gmail.com`
- **Website**: `https://mrf-qr.shop`
