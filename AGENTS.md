## Required: Vercel Environment Variables
These MUST be set in Vercel Dashboard → Project Settings → Environment Variables:
```
COOKIE_SECRET=a3f8b2c1d4e5f6a7b8c9d0e1f2a3b4c5d6e7f8a9b0c1d2e3f4a5b6c7d8e9f0
```
(Generate with: `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"`)
If missing, cookie signing fails and admin/delivery pages return 401.
Note: Do NOT use NEXT_PUBLIC_ prefix — the secret must stay server-side only.

Also set `PAYMENT_AUTO_CONFIRM_SECRET` (server-side only). The merchant's Tasker/MacroDroid
profile sends it as a `Bearer` token to `POST /api/payments/auto-confirm` when the bank
credit SMS arrives, so UPI orders auto-mark as paid without admin action.

<!-- BEGIN:nextjs-agent-rules -->
# This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` before writing any code. Heed deprecation notices.
<!-- END:nextjs-agent-rules -->

## Required: Supabase Realtime
Run this in Supabase Dashboard → SQL Editor before Realtime delivery updates work:
```sql
ALTER PUBLICATION supabase_realtime ADD TABLE public.orders;
```
(SQL is already in migration files — just needs execution against the live project)

## Required: Razorpay Webhook
1. Go to Razorpay Dashboard → Settings → Webhooks → Add New Webhook
2. URL: `https://siliguri-fresh-market.vercel.app/api/payment/webhook`
3. Events: `payment.captured`, `order.paid`
4. Copy the generated webhook secret into `RAZORPAY_WEBHOOK_SECRET` in Vercel env vars

## Required: Resend Domain Verification
1. Go to https://resend.com → Domains → Add Domain
2. Enter your sending domain (e.g. `siligurifreshmart.com`)
3. Add the DKIM/SPF DNS records at your DNS provider
4. Verify domain in Resend
5. Set `RESEND_API_KEY` and `RESEND_FROM_EMAIL` in Vercel env vars

## Goal
Make the site production-ready with delivery code verification, premium checkout/tracking, and polished auth pages.

## Constraints & Preferences
- Three admin emails only — passwords stored as Vercel env vars `ADMIN_PASSWORD_1/2/3`
- All code must compile cleanly (no TypeScript errors)
- Vercel production at `siliguri-fresh-market.vercel.app` (custom domain `siligurifreshmart.com` pending DNS)
- Supabase project: `nkjqbgguuujlxebkjgfo` — orders have 18+ columns including `delivery_code`
- Delivery code is for **customer verification only** — never shown to delivery boy in their app
- Delivery boy must ask customer for the 4-digit code to confirm delivery
- Password minimum 8 characters on signup

## Progress
### Done
- **Checkout page** (`src/app/(shop)/checkout/page.tsx`): premium single-page layout with glass-morphism cards, gradient icon containers, payment radio buttons, UPI fallback modal, collapsible coin banner
- **Cart drawer** (`src/components/cart/cart-drawer.tsx`): premium slide-out with gradient header, glass-morphism bg, rounded-2xl item cards, coupon section
- **Delivery confirmation code system**:
  - Types: `deliveryCode` in `Order` and `DeliveryAssignment`
  - Order store: generates 4-digit code in `createOrder`, `confirmDelivery(code)` calls `/api/delivery/confirm`
  - Admin orders API stores `delivery_code` + `payment_status`
  - Confirm API (`POST /api/delivery/confirm`): verifies code vs DB, sets `delivery_status=delivered`, marks COD as `paid`
  - Customer track page: shows code with copy button when `out_for_delivery` or `delivered`
  - Delivery boy page: **code badge removed** — boy never sees the code, only enters what customer provides
- **Delivery assignments loading**: API (`GET /api/delivery/assignments?boy_id=xxx`) now queries `orders` table directly (was incorrectly querying empty `delivery_assignments` table)
- **Layout mapper fixed** (`src/app/delivery/layout.tsx`): `orderToAssignment` now includes `deliveryCode` + `paymentStatus` + proper `status` mapping
- **Customer track page fixed** (`src/app/(shop)/track/[orderId]/page.tsx`): raw DB snake_case fields (`delivery_code`) now mapped to camelCase `Order` type with full field coverage — code badge appears correctly
- **Picked Up stage added** to customer tracking timeline: `received → picked_up → out_for_delivery → delivered`. Activates when `deliveryStatus === "picked_up"`. Shows "On the way to you!" text
- **Footer hidden** on checkout page (`src/app/(shop)/layout.tsx`): uses `usePathname()` — hides `<Footer />` when `pathname === "/checkout"`
- **Auth pages redesigned**: premium card layout with gradient backgrounds, password show/hide toggles, 8-char minimum validation with live Check/X indicator on signup
- **Admin custom weights**: weight input field (comma-separated) in Add/Edit product forms — stored as `string[]`
- **CSP fixed**: Razorpay subdomains allowed
- **Leaflet installed** + LiveMap component supports boy/customer/store markers
- **Supabase migration applied**: `delivery_locations` table + `delivery_code` column live
- **TypeScript**: compiles clean (`npx tsc --noEmit`)
- **Committed + pushed**: all changes on `master` (latest commit `c027051`)
- **Checkout address overhaul**: inline address creation form (no redirect), "Use My Location" button w/ `useGeolocation`, GPS coords saved with address, animated pulse + red border + auto-scroll on missing address
- **Checkout address premium polish**: red glow/shadow + scale animation on missing address, "Address Required" banner with bouncing alert icon, red-tinted icon container, "Missing" badge pulse, GPS coords display badge on saved address, larger + more prominent "Use My Location" buttons
- **Delivery boy page** (`src/app/delivery/page.tsx`): LiveMap showing boy (green) + customer (red) markers with live distance badge, GPS status card with pulsing Live indicator + coordinates, Haversine distance calculation per delivery card
- **Customer track page** (`src/app/(shop)/track/[orderId]/page.tsx`): dynamic ETA from boy's GPS speed (`speed * 3.6` km/h), live countdown timer ticking every minute, "Arriving in ~X min" pill badge, boy's speed shown in map overlay, "Updated at HH:MM:SS" timestamp
- **Admin delivery page** (`src/app/admin/delivery/page.tsx`): ETA badge per delivery (computed from distance + estimated speed), distance-away label, last-updated timestamp ("X min ago", "Just now"), stale GPS indicator (amber dot if >5 min), `calcDistance` Haversine function
- **Profit reconciliation** (commit `1154f24`): growth/profit APIs return `partnerPayouts`, `netProfit`, `netMargin` (summary literal updated to pass tsc); analytics shows Net Profit KPI, "Partner Payouts (cost)" card, "Delivery Fees (shop profit)"; boy EarningsCard caption clarifies fee belongs to shop. Customer delivery fee = shop profit; boy earns flat `DELIVERY_COMMISSION` ₹40
- **Cancel route fix** (commit `7ce8696`): removed non-existent top-level `cancelled_at` column from `/api/delivery/cancel` (orders table has no such column — timestamps live in `address_snapshot.json`)
- **Play API 36 compliance** (commits `914be6d`, `083574f`): TWA app (`android-twa/`, applyId `com.siligurifreshmart`) bumped to compileSdk/targetSdk 36, versionCode 6, versionName 3.3.0; signed AAB built; upload key reset approved — new key (SHA1 B6:93:1A:…) valid **Sep 15, 2026 2:47 PM UTC**; cert exported to `android-twa/android/upload-key-cert.pem`. Real signing creds live in `android-twa/android/key.properties` (`storeFile=../signing.keystore`, alias `freshmart-upload`) — read programmatically, docs' old values were wrong
- **Same-day delivery 9 AM–4 PM** (commit `131b78e`): slots order-before-9AM→9–12, before-12PM→12–4; store hours 9–16; consistent across home-faqs, landing translations EN/BN/HI, zones, fish subcat SEO, shipping policy + schema, bulk TIME_SLOTS, about, footer
- **Store hours → 9 AM–3 PM** (Nov 2026): `STORE_CLOSE_HOUR` 16→15 in `src/lib/store-hours.ts` (12-hour formatter added), OpeningHoursSpecification closes `15:00`; footer/about/llms.txt/puja copy updated. Delivery slots unchanged (11 AM–1 PM, 2 PM–3 PM)
- **Delivered Report** (Dec 2026): new admin section `/admin/delivered-report` (nav "Delivered Report", admin only) — one IST day or a range (Today / 7 days / 30 days / custom from–to) of delivered orders (website + manual) with every product line (name, weight/cut/cleaning, qty, rate, line total), customer, delivery partner, and payment mode (Cash / UPI collected / Prepaid). Summary cards + **Products sold** totals (qty, orders, revenue) + per-partner breakdown. **Export PDF** (multi-page A4 via html2canvas + jsPDF), **Share** (native file share sheet; fallback downloads PDF + opens WhatsApp summary), and **CSV**. API: `GET /api/admin/delivered-report?date=YYYY-MM-DD` or `?from=&to=` (`requireAdmin`, IST day bounds).
- **Delivery card items + phone cleanup** (Dec 2026): delivery partner cards now show the full item list by default (no collapsible `<details>`) with total qty, bold name/price and weight/cut/cleaning chips; an **Eye button** on every open and active order opens an `ItemsModal` with product pictures, qty × unit price and weight/cut/cleaning chips (open-pool API also returns `image`, `unitPrice`, `cut`, `cleaning`); `/api/delivery/assignments` includes `weightPrices` + `unitPrice`. Removed `+91 96354 80453` everywhere (footer, checkout, shipping policy, home FAQs, bulk, Durga Puja SEO, llms.txt, customer-app env).
- **Simplified manual order form** (Dec 2026): `src/components/admin/manual-order-modal.tsx` now asks only Name, Phone, Address line 1 and Products. Address is forward-geocoded via `/api/geocode?q=` (Nominatim search with raw-text fallback) to fill area/city/pincode/lat/lng and auto-apply the distance-based delivery fee; payment defaults to COD. Email/area/landmark/city/pincode/map/fee/extra/notes/slot inputs removed.
- **Admin orders mobile performance** (Dec 2026): `/api/admin/orders` now takes `?limit` + `?offset` and returns `{ orders, total }` (default latest 300 instead of all ~1,400 rows). Admin orders table renders 25 rows with "Show more", hides the Order ID/Items columns below `md`/`sm`, and "Load older" fetches the next 300. Product thumbnails lazy-load. `order-store.loadOrders(limit, offset)` merges pages; `ordersTotal` tracks the DB count.
- **Google Tag Manager** (Dec 2026): GTM container `GTM-PGVSK2D8` in `src/components/analytics/google-tag-manager.tsx`, mounted **only in `src/app/(shop)/layout.tsx`** (customer pages — admin/delivery/auth are excluded to keep staff screens fast; Meta Pixel moved there too) via `next/script` (`afterInteractive`) + `<noscript>` iframe. CSP in `next.config.ts` updated (script/img/connect/frame allow `googletagmanager.com`, `google-analytics.com`, `analytics.google.com`, `stats.g.doubleclick.net`, `googleads.g.doubleclick.net`). Configure GA4/ads tags inside GTM — do not hardcode gtag.
- **6–8 km delivery tier** (Dec 2026): split the old 4–8 km free band — 4–6 km keeps the ₹59/₹40/₹299 rules, 6–8 km now charges ₹49 below ₹999 (free at ₹999+). Far-zone free thresholds also raised: 16–20 km ₹200 below ₹2,999 (free ₹2,999+), 20–25 km ₹500 below ₹4,999 (free ₹4,999+). Updated `DELIVERY_TIERS`, footer, shipping policy FAQ + table, home FAQs, landing translations EN/BN/HI, llms.txt
- **Delivery partner self-assign + reject** (Dec 2026): `GET /api/delivery/available` (open pool shows customer name + item list + map preview — coords + area + landmark; phone/exact door hidden until claimed), `POST /api/delivery/claim` (atomic `.is("delivery_boy_id", null)`, respects `max_active_orders`), `POST /api/delivery/reject` (unassigns, appends `address_snapshot.delivery_rejections`, WhatsApp alert). Delivery app: "Available near you" list with location preview modal + Accept/Reject (Cancel buttons removed), one map showing accepted stops (violet) + open orders (grey) + hub/you, route cards sorted by optimized stops, "Navigate all stops" Google Maps link. Admin orders show a "Rejected by …" badge. Delivery history shows cash/UPI collected amount + timestamp (from `address_snapshot.payment_collected`) and flags prepaid orders. Rejections stored in JSONB — no migration
- **Phone numbers updated** (commit `85f3420`): `+91 9832966112` → `+91 96354 80453` everywhere; 3rd number `+91 62959 53287` added (footer, FAQs, shipping policy, checkout links, bulk wa.me fallbacks via `STORE_PHONE_2=919635480453`, `STORE_PHONE_3=916295953287`)
- **Site-wide rebrand → "Siliguri Freshmart"** (commit `77fa53a`): one word everywhere — src/, public/ (incl. sw.js, reviews.json, llms.txt), logo in header/footer/splash alts, docs, supabase SQL, android-twa strings.xml + settings.gradle, capacitor config. No "Siliguri Fresh Mart" / "Fresh Mart" matches remain
- **Product page redesign** (`src/app/(shop)/product/[slug]/product-client.tsx`): premium layout — rounded image card w/ hover zoom + gallery thumbnails, offer strip, ratings + "X bought today", delivery timeline, benefits list, Verified Seller + savings pills, qty stepper + Buy Now (desktop), nutrition + trust badges; Flipkart-style **sticky mobile buy bar** (thumb + live price/savings + Add to Cart) fixed at `bottom-[76px]`, above BottomNav; page wrapper adds `pb-44` on mobile so content clears the bar
- **Expandable sticky buy bar** (commit `e57dbeb`): compact bar = thumb + live total (price × qty) + savings + qty stepper + quick Add; tapping opens animated options panel containing weight pills, cut preference, cleaning options, total + Buy Now (shares state with desktop buy zone, scrolls at max-h 50vh)

### In Progress
- *(none — all tracking features completed)*

### Blocked
- **Resend domain not verified**: DKIM/SPF DNS records not yet applied at Hostinger
- **Razorpay in test mode**: current keys `rzp_test_T3eebwyzkSd5mE` — wants live keys

## Key Decisions
- Delivery code visible to **customer only** — delivery boy enters it from customer's verbal/written code, never sees it in-app
- Delivery assignments loaded from `orders` table by `delivery_boy_id` (not `delivery_assignments` table which is never written to)
- Delivery page fetches codes from 3 fallback sources: assignment object → order store → direct `/api/delivery/orders` API
- Customer track page maps raw DB snake_case → camelCase TypeScript for all order fields including `deliveryCode`
- Footer hidden on checkout to reduce distraction during payment flow
- GPS location stored per-address via `useGeolocation` — passed into `createOrder` as `lat`/`lng`

## Next Steps
1. **Upload AAB to Play Store**: `android-twa/android/app/build/outputs/bundle/release/app-release.aab` (2.88 MB, Sep 2026 build, versionCode 6/3.3.0, signed with upload key). If versionCode 6 conflicts, bump and rebuild.
2. **IMPORTANT after Play upload**: Play re-signs the app with its own app-signing key. Get that SHA256 from Play Console → Setup → App signing and update `public/.well-known/assetlinks.json` (currently `4270793a…` = upload cert) to match Google's key, then redeploy, or TWA verification fails.
3. Get live Razorpay keys from user

## Critical Context
- **Custom domain is LIVE**: `www.siligurifreshmart.com` serves the site + manifest.json + `.well-known/assetlinks.json` (fingerprint `4270793a…` = current upload cert). TWA sideload builds from before Sep 2026 showed `example.com` because the domain wasn't live then — rebuild the APK/AAB after any brand/domain change
- `assetlinks.json` must match the cert used to sign the APK the user actually installs: sideload → upload cert; Play distribution → Google Play app-signing key (update after upload!)
- Gradle files must be saved WITHOUT UTF-8 BOM (PowerShell `Set-Content -Encoding UTF8` adds one and breaks `settings.gradle` — strip BOM if Gradle errors)
- `notification` table has FK issue on Vercel — needs `user_id` type change or removal from realtime publication
- `delivery_assignments` table exists but is never written to — all assignment data comes from `orders` table via `delivery_boy_id`
- 4-digit delivery code generated client-side in `createOrder`, stored in DB during order creation, verified server-side by `/api/delivery/confirm`
- Customer track page shows Picked Up stage when `deliveryStatus === "picked_up"` — order `status` stays `out_for_delivery` during this phase
- Checkout uses `useGeolocation` hook for live location — geo button in both inline creation form and existing address edit form

## Relevant Files
- `src/app/(shop)/checkout/page.tsx`: checkout page — inline address creation + live location + animated warning (DONE)
- `src/app/delivery/page.tsx`: delivery boy page — LiveMap showing boy + customer markers, GPS status card, distance badges (DONE)
- `src/app/(shop)/track/[orderId]/page.tsx`: customer tracking — Picked Up stage, dynamic ETA, live countdown, speed overlay (DONE)
- `src/app/api/delivery/assignments/route.ts`: queries `orders` table directly for delivery codes
- `src/app/delivery/layout.tsx`: `orderToAssignment` maps `deliveryCode`, `paymentStatus`, `deliveryStatus`
- `src/app/(shop)/layout.tsx`: hides footer on checkout via `usePathname()`
- `src/app/admin/delivery/page.tsx`: admin delivery — ETA per delivery, last-updated timestamps, stale GPS indicator (DONE)
- `src/components/maps/LiveMap.tsx`: Leaflet map with boy/customer/store markers
- `src/lib/hooks/use-geolocation.ts`: geolocation hook
