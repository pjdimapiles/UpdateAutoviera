# Project Change Log & Requirements Reference

This document tracks all agreed product requirements, design decisions, and iterative updates for **AutoGrid Global** so they remain preserved for future sessions.

---

## Baseline Requirements (Locked)

1. **Marketplace Model:** Cars.com-inspired global vehicle marketplace with dealer storefronts, multi-country inventory, and direct buyer-to-seller inquiry.
2. **Global Reach & USD Pricing:** Open to sellers and buyers in any country. All listings are priced strictly in **US Dollars ($ USD)** by default, with a buyer-facing real-time currency converter button (`USD`, `PHP`, `EUR`, `GBP`, `JPY`, `AED`, `AUD`, `CAD`, `SGD`).
3. **Admin-Only GUI Site Customizer (Theme Studio):**
   - Restricted strictly to the Admin Console (`PeteCetera99`).
   - Live color palette customization, Google Font pairings, brand copy, and card/grid/carousel layout geometry, saved globally via `/api/admin/theme`.
4. **Listing Detail Experience:**
   - Clicking any listing opens the full vehicle detail view displaying the **main description**, specifications (including Stock #, Trim, Running Condition), **seller-provided car images**, and **seller-provided 360° walkaround video**.
5. **Auto-Carousel Image Display:**
   - Listing galleries automatically cycle through images with play/pause toggle, manual arrows, thumbnail strip, and hover-pause behavior.
6. **Change Tracking:**
   - All requirements and future updates are recorded both in `CHANGELOG.md` and inside the Admin-only **Change Log** view.

---

## Version History

### v1.4.4 — Admin Company Branding, SEO-Only Crawler Policy, Anti-Bot Shield & 3-Car Comparison (2026-11-27)
- **Admin Company Name Editor:** Added direct **Company & Marketplace Name** and tagline controls inside **Admin Console → Page Customization**, saving globally to `/api/admin/theme` and updating headers, footers, page `<title>`, OpenGraph/Twitter tags, Schema.org JSON-LD, and AI concierge branding.
- **SEO-Only Crawler Policy (`/robots.txt` & `/sitemap.xml`):** Configured dynamic `/robots.txt` and `/sitemap.xml` allowing Googlebot (`Googlebot`, `Googlebot-Image`, `Googlebot-Video`, `GoogleOther`) and recognized search/social bots while disallowing AI dataset scrapers (`GPTBot`, `CCBot`, `Bytespider`, `ClaudeBot`, `Amazonbot`) and `User-agent: *`.
- **Anti-Bot Human Protection:** Added server-side scraper User-Agent filtering (`403`), sliding-window IP rate limiting (`429`), and HMAC-signed Anti-Bot human verification + honeypot/timing checks across Member Signup, Forgot Password, Quick Lead forms, AI Concierge chat, and an optional Admin-togglable Strict Site-Wide Human Gate.
- **Smart Comparison Max 3 Cars:** Updated the side-by-side comparison limit across UI cards, modal, compare tray, and AI Comparison Verdict (`/api/assistant/smart-compare`) to up to **3 cars**.

### v1.4.3 — AI Customer Concierge Lead Capture & Smart 4-Car Comparison (2026-11-26)
- **AI Customer Concierge & Lead Routing:** Added a floating AI assistant powered server-side by `@google/genai` (`gemini-4-hydrogen`) that helps shoppers search live inventory, recommends vehicles inline, captures buyer lead details (conversationally or via the Quick Lead form), and routes leads to the Admin email (`pj.dimapiles@gmail.com`) and **Admin Console → Customer Leads**.
- **Smart Side-by-Side Comparison (Up to 4 Cars):** Added `+ Compare` toggles across vehicle cards and listing modals, a sticky bottom Compare Tray, smart similar-vehicle suggestions matched by type, price range, powertrain, and make, and automatic competitive advantage highlights (**Best Price**, **Lowest Mileage** normalized across `mi`/`km`, **Newest Year**, and **Top Savings %**), plus an optional AI Comparison Verdict.

### v1.4.2 — Seller Video URLs, YouTube Quick-Attach & In-Site Local Video Streaming (2026-11-26)
- **Seller Video URL Input + Add YouTube Link:** Sellers in `Sell a Vehicle` and `Member Portal` now enter any video URL with a dedicated **Add YouTube Link** quick-attach flow, instant provider detection, and inline buyer player preview.
- **Buyer In-Site Streaming Across Providers:** `Walkaround360Player` plays YouTube (`youtube-nocookie.com`), Vimeo, Dailymotion, Loom, Streamable, Google Drive, and Wistia inline inside the listing modal, plays `.m3u8` adaptive streams via `hls.js`, and streams direct external video URLs/Dropbox links locally through the SSRF-protected `GET /api/media/stream-video` Range proxy.

### v1.4.1 — Member Forgot Password & Email Reset Link Workflow (2026-11-26)
- **Forgot Password Flow:** Added a **Forgot password?** option on Member Login accepting either email or username (`POST /api/auth/forgot-password`), issuing a cryptographically random, single-use 30-minute reset link (`/?resetToken=...`).
- **Secure Token Verification & Password Update:** Reset links validate token hash and expiry via `GET /api/auth/reset-password/verify` and hash the new password with `scrypt` via `POST /api/auth/reset-password`.
- **Email Delivery & Admin Outbox:** Supports live Resend email delivery when `RESEND_API_KEY` is configured in Secrets, or logs preview reset links into **Admin Console → Members & Alerts** when running in preview without an email key.

### v1.4.0 — Type / Make / Model Dropdowns, CSV Type Sync & Nearest Dealership Locator (2026-11-26)
- **Type, Make & Cascading Model Dropdowns:** Added dropdown filters for **Type** (`Pick-up`, `Truck SUV`, `Camper`, `SUV`, `Coupe`, `Sedan`, `Sports`, `Electric`, `Van`, `Convertible`, `Wagon`, etc.), **Make**, and cascading **Model** filtered by the selected Make.
- **CSV Auto-Discovery & Admin Vehicle Type Editor:** Any new vehicle type encountered in uploaded/fetched CSV feeds is automatically appended to `/api/vehicle-types`, and Admin (`PeteCetera99`) can add, rename, or remove Types in the Admin Console (`Vehicle Types` tab).
- **Nearest Dealership Locator:** Added viewer-location dealership finder using browser Geolocation (`navigator.geolocation`), global Reference City Hubs, Haversine distance ranking (`km` / `mi`), nearest showroom highlight, and Google Maps directions links.

### v1.3.0 — Admin TOTP 2FA, Fee Rates, Member Logo & Inventory Portal, CSV Autofeed & Car Blog (2026-11-26)
- **Admin Credentials & Authenticator 2FA:** Configured Admin access for `PeteCetera99` (`pj.dimapiles@gmail.com`) with RFC-6238 TOTP QR code enrollment & 6-digit verification (`Security & 2FA` tab in Admin Console).
- **Admin Fee Rates & Page Customization:** Added editable Fee Rates (`Monthly`, `Annual`, `Trial Days`, `Featured Boost`, `Buyer Success Fee %`, `Admin Notification Email`) and kept Theme Studio customization strictly inside the Admin Console.
- **Member Account (`Scot99`), Logo Upload & Local Listing Editor:** Added dummy member account `Scot99`, Dealership Logo upload (`PUT /api/member/profile`) displayed on cards/details, and local listing editing (`PUT /api/listings/:id`).
- **CSV Upload & External Feed Auto-Fetch:** Parses **Stock Number, Year, Make, Model, Trim, Color, Running Condition, Price, and Discount Price**. Displays a **Save X%** badge on discounted vehicles. Automatically generates an **Error Spreadsheet (.csv)** for missing fields or unknown models while keeping vehicles listed online, and logs dual notifications for the seller and `pj.dimapiles@gmail.com`.
- **Car Blog:** Added a public Car Blog reader (`Car Blog`) with an Admin-only article editor (`POST/PUT/DELETE /api/admin/blog`).

### v1.2.0 — Admin-Only Access, Member Subscriptions & Anti-Abuse Trial Guard (2026-11-26)
- Protected Change Log, Theme Studio global publishing, and Member/Device Trial Audit strictly behind server-verified Admin authentication.
- Added Member Sign Up & Login supporting Monthly and Annual memberships with a 15-Day Free Trial.
- Added server-enforced Device Hardware Fingerprint + persistent device token + IP hash validation (`POST /api/auth/signup`) so each computer/gadget can only claim the 15-day trial once.

### v1.1.0 — USD Baseline & Real-Time Buyer Currency Converter (2026-11-26)
- Standardized every listing price, dealer showroom price, financing calculator, and seller listing form to **USD ($)** with real-time buyer currency conversion.

### v1.0.0 — Initial Marketplace & Theme Studio Launch (2026-11-26)
- Implemented global vehicle directory, dealer storefronts, Listing Detail Modal with Auto-Carousel + 360° Walkaround Video, Seller Listing Submission, Theme Studio, and Change Log tracker.
