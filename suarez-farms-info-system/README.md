# Suarez Farms ordering site

## Run locally

1. Install Node.js 22.5 or later.
2. Copy `.env.example` to `.env` and set a strong `ADMIN_PASSWORD`. To use Supabase locally, also set its URL and service-role key; without those variables, local development uses SQLite.
3. Run `npm start` and open `http://127.0.0.1:3000`.

The initial admin username is `adminsuarez`. The local `.env` file is ignored by Git. Do not publish the supplied development password or expose this local-only server to the public internet.

The storefront groups menu items into categories such as Coffee, Frappe, and Rice Meals, with selectable subcategory tabs and photo-led item cards. Items without a photo show editable alt text in the photo area. The admin can select an existing category or create one while adding an item, and can edit item names, subcategories, descriptions, photo alt text, prices, availability, and photos. JPG, PNG, and WebP uploads are limited to 5 MB. Admins can also review orders, update order status, and mark GCash payments as pending or paid.

The menu starts empty so the admin can add the client's current items and prices before accepting orders. Default drink add-ons are available to configure.

Customers choose dine-in, takeout, or delivery before ordering, and can change the order type before checkout. Dine-in has no additional fees. Takeout adds ₱5 for utensils and ₱10 per non-beverage meal box; orders with three or more boxes are marked for a paper bag. Delivery requires an address and a driving distance from Google Maps, the free OpenStreetMap fallback, or a manually entered one-way estimate; the server doubles the distance and applies ₱26/KM from 9:00 AM–5:00 PM or ₱32/KM from 5:01 PM–9:00 PM. Delivery is unavailable outside those hours or when an admin disables rider availability. Dine-in and takeout accept GCash or cash at the counter; delivery requires GCash. GCash checkout requires a 13-digit reference and may include a payment receipt image. The order flow does not collect card/bank credentials or verify GCash transactions. Before accepting GCash orders, an admin must configure the shop's GCash number and QR code under GCash merchant details. The server validates payment references and calculates mode-related fees before saving orders.

The admin dashboard separates overview, orders, menu, delivery availability, announcements, special items, and payment setup into navigable views. Admins can enable/disable delivery and manage published announcements, which appear on the landing page. When the dashboard is open, it checks for order changes every 10 seconds and shows in-app notifications for new or updated orders. Signed-in customers receive notifications when their order status changes; guests can track their order during the current session.

The Special Items page lists admin-managed products with descriptions, prices, and a scheduled sale start time. Items can be published, hidden, updated, or deleted; published items are labeled as upcoming until their sale start time.

## Suarez Farms Carabao Stars

The public **Loyalty Program** page uses a dedicated Carabao Stars emblem and explains membership, eligible earning, carryover, reward tiers, exclusions, and per-batch expiry. Customer registration requires a unique Philippine mobile number, full name, and password; email is optional. Customers can sign in with their email or mobile number and view **MY CARABAO STARS**, including the available balance, carryover progress, batch expiry dates, rewards, mug claim status, and a reference-coded transaction history.

Eligible food and beverage spend earns one Star per ₱200. Delivery/packaging fees and redeemed discount amounts are excluded. Stars post only after an order is both marked paid and completed. In the admin workspace, staff can verify cash payments and complete orders; the Carabao Stars member page also has a cashier POS form for completed/paid in-store or advance orders. Both order paths are idempotent. Cancellation and eligible-amount refund actions reverse Stars and recalculate later earnings that depended on the refunded carryover. Manual additions/deductions require a reason and are audit logged. Mug redemptions deduct Stars immediately and the admin tracks fulfillment.

The existing application store remains the source of truth: SQLite transactions are used locally, while the Supabase deployment uses a revision-checked RPC that commits the application state and its normalized loyalty-table projection atomically. Program changes are versioned and applied prospectively; each batch snapshots its earning threshold and expiration period.

Run the loyalty checks with `npm test`.

For automatic delivery-route distances, the server uses `GOOGLE_MAPS_API_KEY` for Google Maps Routes API when configured, then falls back to the free OpenStreetMap Nominatim geocoder and OSRM routing service if Google is unavailable or has no route. No key is required for this fallback. The customer can share their browser location or enter an address; the server calculates a driving distance from Suarez Farms, Naujan, Oriental Mindoro 5204, and checkout always provides a Google Maps directions link. The checkout identifies the distance source and allows manual one-way KM entry if both route providers fail. Public OpenStreetMap services are community-operated and best-effort, not a guaranteed production SLA; requests are rate-limited and results are cached in the current browser session. Keep any Google key server-side and restrict it to the Routes API. The older Distance Matrix API is in Legacy status and is no longer available to new Google Cloud projects.

Guests can follow orders placed in the current browser session using a random tracking token; GCash reference lookup remains available. Account holders can browse order history and reorder. Admins can review payment references and optional receipt uploads, verify and prepare, reject/cancel, update order status, search/filter orders, view summary KPIs, and manage menu availability and prices. The admin dashboard refreshes incoming orders automatically while open.

## Deploy to Vercel with Supabase

The Vercel deployment uses Supabase instead of local SQLite. The app persists its store state in the `suarez_farms_state` table, uploads menu photos and the GCash QR image to the public `suarez-farms-public` bucket, and keeps payment receipts in the private `suarez-farms-private` bucket. Customer and admin sessions are stored as hashed tokens in Supabase so they continue working across serverless invocations.

1. Create a Supabase project.
2. In the Supabase **SQL Editor**, run `supabase-schema.sql`, then run `supabase-loyalty.sql`. The second migration adds the normalized loyalty ledger, service-role-only row security, and transactional RPCs used to atomically save application state and its loyalty projection.
3. In the Vercel project settings, set **Root Directory** to `suarez-farms-info-system` and the production branch to `master`. `vercel.json` forces the **Other** framework preset and builds the static site into `dist`; leave the dashboard's Build Command and Output Directory unset so the config takes effect.
4. Add these Vercel **Environment Variables** for Production:
   - `SUPABASE_URL`: the project URL from Supabase **Project Settings → API**.
   - `SUPABASE_ANON_KEY`: optional for future client-side Supabase Auth integrations. The current storefront does not use it.
   - `SUPABASE_SERVICE_ROLE_KEY`: the service-role key from that page. Keep it server-only; never add it to browser code or commit it.
   - `ADMIN_PASSWORD`: a new, strong admin password.
   - Optionally set `ADMIN_USERNAME` (defaults to `adminsuarez`), `GCASH_MERCHANT_NAME`, `GCASH_MERCHANT_NUMBER`, and `GOOGLE_MAPS_API_KEY`.
5. Redeploy the project. On first request, the app clears the old seeded menu and demo orders once, then initializes the empty menu and default add-ons in Supabase.

The one-time reset removes the old seeded menu and only the two known demonstration orders; other customer orders and accounts are preserved. Configure the shop's GCash number and QR code in the admin dashboard before checkout.

For local development without Supabase variables, the existing SQLite-backed local mode remains available. Image uploads in Supabase mode use short-lived signed URLs so 5 MB images do not exceed Vercel's function request-body limit. Do not rely on local files or SQLite for Vercel production data.

Loyalty defaults are ₱200 per Star, 12 months per earning batch, and 350 Stars for the Personalized Suarez Farms Mug. Admins can update the earning threshold, expiry period, mug settings, reward tiers, availability, descriptions, and image URLs under **Store management → Loyalty settings**. Changes apply to future batches and do not rewrite historical transactions.
