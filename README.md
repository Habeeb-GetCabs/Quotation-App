# get Quotes – Taxi Price Calculator & Quotation Management

Production-ready, mobile-first Taxi Price Calculator and Quotation Management System for **get Quotes**. Supports Sedan and SUV categories across Local, Outstation One-Way, and Outstation Round-Trip bookings with Google Maps Platform routing, dynamic round-trip free-time calculation, consolidated customer quotations, PDF export, WhatsApp sharing, Supabase PostgreSQL schema, and Android APK packaging via Capacitor & GitHub Actions.

---

## Core Business Rules

1. **Editable Vehicle Tariffs** (configured in **Tariff Settings**):
   - **Sedan**: Local (₹80 base, ₹28/km) · Outstation One-Way (₹300 base, ₹28/km) · Outstation Round-Trip (₹500 base, ₹14/km + internal Driver Beta).
   - **SUV**: Local (₹100 base, ₹45/km) · Outstation One-Way (₹340 base, ₹45/km) · Outstation Round-Trip (₹500 base, ₹20/km + internal Driver Beta).
2. **Round-Trip Dynamic Free-Time Calculation** (Outstation Round-Trip only):
   - `Free Allowance = Google Maps Complete Round-Trip Driving Duration + 2 Hours`
   - `Booking Duration = Manually Entered Drop Date/Time − Pickup Date/Time`
   - If `Booking Duration <= Free Allowance` → Extra-time charge is `₹0`.
   - If `Booking Duration > Free Allowance` → `Ceiling(Booking Duration − Free Allowance) × ₹150` per started hour.
   - Supports overnight and multi-day trips; operator-selected dates and times are never auto-modified.
3. **Strict Customer-Facing Price Privacy**:
   - Customers receive **ONE consolidated quotation price** on customer-facing screens, PDF documents, and WhatsApp messages.
   - Base fare, per-km rates, Driver Beta, and extra-time calculations remain strictly internal.
4. **Toll, Parking & State Permit**:
   - Approximate toll estimates from Google Routes API are displayed separately for operator awareness and **never added** to the quotation total.
   - Every customer quotation clearly states: *"Toll, parking and state permit charges are extra and payable separately as applicable."*

---

## Local Setup & Configuration

1. Install dependencies:
   ```bash
   npm install
   ```
2. Copy `.env.example` to `.env` and populate your restricted API keys:
   ```bash
   cp .env.example .env
   ```
   - `VITE_GOOGLE_MAPS_API_KEY`: Browser key restricted by HTTP referrer to Maps JavaScript API.
   - `GOOGLE_MAPS_API_KEY`: Server-side key restricted to Places API (New) and Routes API.
   - `VITE_SUPABASE_URL` / `VITE_SUPABASE_ANON_KEY`: Optional for Supabase production deployment.
3. Start the full-stack development server (port 3000):
   ```bash
   npm run dev
   ```

---

## Automated Testing

Run the full pricing engine and customer-privacy unit test suite (covers all 6 vehicle×trip combinations, all 4 dynamic round-trip free-time examples, overnight calculations, manual adjustments, and WhatsApp/customer privacy sanitization):

```bash
npm test
```

Type-check and build production bundle:

```bash
npm run lint
npm run build
```

---

## Supabase Database & Edge Function Deployment

Database migrations and Edge Function proxy templates are located under `/supabase`:

```bash
supabase db push
supabase secrets set GOOGLE_MAPS_API_KEY="YOUR_RESTRICTED_SERVER_KEY"
supabase functions deploy google-maps-proxy
```

---

## Android APK via Capacitor & GitHub Actions

This repository includes a Capacitor Android project (`capacitor.config.ts` and `android/`) and an automated GitHub Actions build workflow (`.github/workflows/build.yml`).

### Configure GitHub Secrets
In your GitHub repository, open **Settings → Secrets and variables → Actions** and add:
- `VITE_GOOGLE_MAPS_API_KEY` (required for map tiles in the WebView)
- `VITE_SUPABASE_URL` & `VITE_SUPABASE_ANON_KEY` (if using Supabase)
- Optional release signing secrets for production Play Store / signed APKs:
  - `ANDROID_KEYSTORE_BASE64`
  - `ANDROID_KEYSTORE_PASSWORD`
  - `ANDROID_KEY_ALIAS`
  - `ANDROID_KEY_PASSWORD`

### Download & Install the Android APK
1. Open your GitHub repository and click the **Actions** tab.
2. Open the latest successful **get Quotes Android APK Build** workflow run (triggers automatically on push to `main` or manually via **Run workflow**).
3. Scroll down to **Artifacts** and download **`get-quotes-android-apk`** (retained for 30 days).
4. Extract the downloaded ZIP archive:
   - `app-debug.apk` — ready to install directly on Android devices for testing.
   - `app-release-unsigned.apk` (or `app-release-signed.apk` when signing secrets are configured).
5. Transfer `app-debug.apk` (or `app-release-signed.apk`) to your Android phone and install it (enable *Install unknown apps* if prompted).
