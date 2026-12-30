# PixelMart Server

REST API backend for **PixelMart**, a digital products marketplace built with **Express 5 (ESM)**, **MongoDB Native Driver**, and **Better Auth**, configured for serverless deployment on **Vercel**.

## Live URL

- **Production API:** `https://pixel-mart-server-tau.vercel.app` *(set after deploying this repository to Vercel and configuring environment variables)*
- **Health Check:** `https://pixel-mart-server-tau.vercel.app/api/health`

## Purpose

PixelMart Server powers authentication, role-based access control (`admin`, `seller`, `buyer`), seller onboarding, digital asset catalog browsing, private Cloudinary file delivery, buyer cart & SSLCommerz sandbox checkout, verified reviews, aggregation-based analytics dashboards, admin moderation, and Gemini-powered product recommendations.

## Features

- **Authentication & RBAC (Better Auth + MongoDB Adapter):**
  - Email/password sign-up & sign-in with server-side password strength checks (min 6 chars, 1 uppercase, 1 lowercase) and Google OAuth.
  - Protected `role` (`buyer` default) and `status` (`active` default) fields that cannot be set by clients.
  - Middleware guards: `verifyToken` (`401`), `verifyAdmin`, `verifySeller`, `verifyBuyer` (`403`), and global `403` enforcement for `blocked` users.
- **Profile & Seller Onboarding:**
  - `GET/PATCH/PUT /api/profile` (restricted to `name`, `image`, `phone`, `bio`).
  - Buyer seller applications (`POST /api/seller-applications`, `GET /api/seller-applications/me`) preventing duplicate pending requests, plus admin list/approve/reject promoting approved applicants to `seller`.
- **Categories & Private Seller Product Management:**
  - Active categories (`GET /api/categories`) + idempotent category seed (`npm run seed:categories`).
  - Seller product CRUD (`POST/GET/PATCH/PUT/DELETE /api/seller/products`), private Cloudinary direct-upload signatures (`raw` + `private` storing only `productFileKey`), type/size validation, pending moderation reset on new/important edits, and rejection reasons visible to owners.
- **Public Catalog, Sellers & Reviews:**
  - `GET /api/products` (approved only) with combined search (name, description, tags, creator, file type), filters (`category`, `minPrice`, `maxPrice`, `rating`, `fileType`), sorting (`price_asc`, `price_desc`, `newest`, `best_selling`), and pagination (`total`, `page`, `totalPages`, `limit`).
  - Product details, featured (max 6), trending, recent, featured sellers, public seller profiles, latest reviews, and MongoDB indexes.
- **Buyer Cart, SSLCommerz Sandbox Checkout & Downloads:**
  - Embedded user cart (`/api/cart`) with server-calculated `subtotal`, `discount`, and `finalAmount`, blocking unapproved and already-purchased items.
  - SSLCommerz checkout (`POST /api/orders/init`), callback routes (`success`, `fail`, `cancel`, `ipn`), idempotent validation API verification, sanitized `paymentDetails`, `totalSales` updates, 10% commission / 90% seller earning split, cart clearing, and client redirects.
  - Buyer order history (`GET /api/orders`, `GET /api/orders/:id`) and ownership-checked short-lived signed downloads (`GET /api/orders/download/:productId`) recording `lastDownloadedAt`.
- **Reviews, Analytics, Admin & AI Recommendations:**
  - Paid-buyer-only reviews (`/api/reviews`, 1 per product), automatic product rating updates, read-only seller review filters (`/api/seller/reviews`), and admin moderation with required reasons.
  - Aggregation-only analytics (`/api/buyer/analytics`, `/api/seller/analytics`, `/api/admin/analytics`) strictly counting paid/completed orders.
  - Admin management (`/api/admin/users`, `/api/admin/products`, `/api/admin/orders`, `/api/admin/payments`, `/api/admin/reviews`) protecting the last active admin and prohibiting manual `paid` order overrides.
  - Rate-limited AI recommendations (`POST /api/recommendations`) querying approved candidates and using Gemini to pick and explain up to 4 products with timeout/error handling.

## npm Packages

| Package | Version | Purpose |
| --- | --- | --- |
| `express` | `^5.3.0` | HTTP server, routing, middleware pipeline |
| `mongodb` | `^7.10.1` | Official MongoDB Node.js native driver |
| `better-auth` | `^1.7.31` | Authentication, sessions, OAuth, and MongoDB adapter |
| `cloudinary` | `^2.12.0` | Signed direct uploads and private short-lived download URLs |
| `cors` | `^2.8.6` | Cross-origin resource sharing middleware for `CLIENT_URL` |
| `dotenv` | `^18.0.10` | Loads environment variables from `.env` in local development |

## How Express Verifies Better Auth Sessions

1. **Raw Body Mounting:** In [src/app.js](./src/app.js), Better Auth is mounted at `/api/auth/*splat` via `toNodeHandler(auth)` **before** `express.json()` so Better Auth reads the raw request body stream directly.
2. **Client Proxy Alignment:** [src/config/auth.js](./src/config/auth.js) sets `baseURL` to `CLIENT_URL` (`basePath: '/api/auth'`) because the Next.js frontend proxies `/api/*` requests, ensuring session cookies and OAuth callbacks match the client origin.
3. **Middleware Verification:** In [src/middlewares/auth.js](./src/middlewares/auth.js), `verifyToken` converts Express headers using `fromNodeHeaders(req.headers)` and calls `auth.api.getSession({ headers })`:
   - Missing, invalid, or expired sessions return **401 Unauthorized**.
   - Users with `status === 'blocked'` return **403 Forbidden** (and Better Auth `hooks.before` / `databaseHooks.session.create.before` also block blocked users on auth actions).
   - Valid sessions attach `req.user` and `req.session` from the server session only; `verifyAdmin`, `verifySeller`, and `verifyBuyer` enforce role checks (**403 Forbidden**) downstream.

## Vercel Production Deployment Checklist

- **Serverless Entry & Rewrites:** [vercel.json](./vercel.json) rewrites `/(.*)` to [api/index.js](./api/index.js), which exports the Express `app` without calling `app.listen()` (`index.js` skips `app.listen()` when `VERCEL` is set).
- **Proxy & CORS:** `app.set('trust proxy', 1)` preserves HTTPS protocol/IP behind Vercel's proxy. `CLIENT_URL` (primary client URL) and optional comma-separated `CORS_ORIGINS` configure `cors` and Better Auth `trustedOrigins`, while `/api/orders/payment/*` allows SSLCommerz gateway form POST redirects.
- **404 & Error Handling:** Unmatched routes flow through `notFoundHandler` (`404` JSON) and `errorHandler` (`{ success, message, data, meta }`), with `/favicon.ico` returning `204`.
- **Timeouts & Caching:** MongoDB client/DB connections and Better Auth initialization are cached across warm invocations with `5s` connect/selection and `15s` socket timeouts; Gemini (`GEMINI_TIMEOUT_MS=8000`) and SSLCommerz (`SSLC_TIMEOUT_MS=10000`) requests use `AbortController` timeouts to prevent `504` hangs.

### Required Environment Variables

See [.env.example](./.env.example) for the full template:

- `NODE_ENV=production`
- `MONGO_URI`, `DB_NAME`
- `CLIENT_URL`, optional `CORS_ORIGINS`, optional `SERVER_URL`
- `BETTER_AUTH_SECRET`, `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`
- `ADMIN_NAME`, `ADMIN_EMAIL`, `ADMIN_PASSWORD` *(for `npm run seed:admin`)*
- `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET`
- `SSLC_STORE_ID`, `SSLC_STORE_PASSWORD`, `SSLC_IS_LIVE`, `SSLC_CURRENCY`, `SSLC_TIMEOUT_MS`
- `GEMINI_API_KEY`, `GEMINI_MODEL`, `GEMINI_TIMEOUT_MS`

## Scripts

```bash
npm install
npm run dev              # Local development with --watch
npm start                # Start server
npm run seed:admin       # Seed/update admin user from env vars
npm run seed:categories  # Seed default categories idempotently
```
