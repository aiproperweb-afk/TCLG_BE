# TCLG Backend

Express 5 + MongoDB (Mongoose) API for the TCLG website. The only feature right now is **admin authentication**.

## Quick start

```bash
npm install
cp .env.example .env      # then fill in secrets (a ready-to-use .env already exists locally)
npm run dev               # http://localhost:5000/api/v1
```

The server needs MongoDB on `MONGODB_URI`. This can be a local instance or MongoDB Atlas (`mongodb+srv://…/tglg`).
If Atlas fails with `querySrv ECONNREFUSED`, your local DNS resolver is refusing SRV lookups. Set `DNS_SERVERS=8.8.8.8,1.1.1.1` to fix it.

`npm test` always uses a **local** `tglg_test` database (override it with `TEST_MONGODB_URI`) and drops it afterwards. Never point the tests at Atlas.

When the server starts and no account with `ADMIN_EMAIL` exists, it creates one from `ADMIN_EMAIL` / `ADMIN_PASSWORD`. An existing account is never overwritten.

| Script | What it does |
| --- | --- |
| `npm run dev` | Start with auto-reload (`node --watch`) |
| `npm start` | Start for production |
| `npm run seed:admin` | Create the admin account if it's missing |
| `npm run seed:admin -- --reset` | Reset the admin password from `.env` and sign out every session |
| `npm test` | Unit + integration tests (uses the `tglg_test` database, which is dropped afterwards) |
| `npm run lint` | ESLint |

## API

Base URL: `/api/v1`. Every response uses the same envelope:

```json
{ "success": true, "message": "…", "data": { … } }
{ "success": false, "message": "…", "errors": [{ "field": "email", "message": "…" }] }
```

| Method | Path | Auth | Description |
| --- | --- | --- | --- |
| GET | `/health` | – | Liveness check, including DB status (503 if the DB is down) |
| POST | `/auth/login` | – | Body `{ email, password }`. Sets cookies and returns `{ user, accessToken }` |
| POST | `/auth/refresh` | refresh cookie | Rotates both tokens |
| POST | `/auth/logout` | access token | Revokes all of the user's refresh tokens and clears cookies |
| GET | `/auth/me` | access token | Returns the current user |

### CMS (`/cms`)

Admin routes need an admin access token **and** the `X-CSRF-Protection: 1` header (the origin must
be allowed — see CORS below). Every write sends the page's current `revision`; a stale one gets **409**.

| Method | Path | Description |
| --- | --- | --- |
| GET | `/cms/public/pages?path=/about` | Published content only, or `data.page: null` when nothing is published |
| GET | `/cms/public/media/:id` | An uploaded image |
| GET | `/cms/admin/pages` | All pages (built-in ones are created on first listing, never overwritten) |
| POST | `/cms/admin/pages` | Create a custom page `{ title, path }` |
| GET | `/cms/admin/pages/:id` | Page with draft and published documents |
| PUT/PATCH | `/cms/admin/pages/:id/draft` | Save draft `{ data, revision }` |
| POST | `/cms/admin/pages/:id/publish` | Publish the draft atomically and record a version |
| POST | `/cms/admin/pages/:id/discard-draft` | Drop the draft |
| POST | `/cms/admin/pages/:id/unpublish` | Take the page offline (content kept as a draft) |
| GET | `/cms/admin/pages/:id/versions` | Last 50 published versions |
| POST | `/cms/admin/pages/:id/versions/:n/restore` | Restore as draft, or roll back live |
| GET | `/cms/admin/pages/:id/activity` | Audit log entries (kept 180 days) |
| DELETE | `/cms/admin/pages/:id` | Delete a custom page |
| GET/POST/PATCH/DELETE | `/cms/admin/media…` | Media library (PNG/JPEG/WebP/GIF/AVIF ≤ 5 MB, signature-checked, no SVG) |

**Showing publishes on the website at once:** set `FRONTEND_REVALIDATE_URL` (e.g.
`https://tclgindia.com/api/cms/revalidate`) and `REVALIDATE_SECRET` (same value as the frontend's
`REVALIDATE_SECRET`). After a publish, unpublish, rollback or delete the API tells the website to drop its
cached copy of that page. If either is unset, or the website can't be reached, the change is still saved
and the site picks it up on its own within about 10 seconds.

Documents are validated strictly (`src/validators/cmsDocument.schema.js`): allow-listed block types
and props, safe links only (relative, `#`, http(s), mailto, tel), images from `/images`, `/icons` or
the media library, rich text sanitised with `sanitize-html`, style values matched against fixed
patterns — no arbitrary CSS or JavaScript.

### How tokens work
- **Access token** (JWT, 15 min by default)
  - Set as the httpOnly cookie `access_token`.
  - Also returned in the response body.
  - Protected routes accept it either as that cookie or as an `Authorization: Bearer <token>` header.
- **Refresh token** (JWT, 7 days by default)
  - Set only as the httpOnly cookie `refresh_token`, scoped to `/api/v1/auth`.
  - It carries the user's `tokenVersion`. Logging out increments that version, which invalidates every refresh token issued before.
- **Cookie flags:** in production, cookies are `Secure` + `SameSite=Strict`. In development they are `SameSite=Lax`.

### Calling it from the Next.js frontend
```ts
await fetch(`${process.env.NEXT_PUBLIC_API_URL}/auth/login`, {
  method: "POST",
  headers: { "Content-Type": "application/json" },
  credentials: "include", // required so the browser stores and sends the cookies
  body: JSON.stringify({ email, password }),
});
```
`https://tclgindia.com` and `https://www.tclgindia.com` are always allowed. Add any other frontend origin (local dev, staging) to `CORS_ORIGIN` (comma-separated).

## Security measures
- Passwords are hashed with bcrypt (12 rounds) and are never returned (`select: false` + a `toJSON` transform).
- Login failures return the same 401 whether the email doesn't exist or the password is wrong. A dummy hash comparison keeps response times similar, so timing doesn't reveal which emails exist.
- Rate limits:
  - Login: 10 failed attempts per 15 min per IP.
  - Rest of the API: 300 requests per 15 min per IP.
- `helmet`, a CORS allow-list, a 100 kb body limit, and env validation at startup (the app refuses to boot with missing or short secrets).
- Every request body is validated with zod. Unknown fields are stripped.

## Project structure

```
index.js                  # bootstrap: env → DB → admin seed → listen, plus graceful shutdown
src/
  app.js                  # Express app factory (middleware, routes, errors)
  config/                 # env.js (zod-validated env), db.js
  constants/              # roles, messages, cookie options
  controllers/            # HTTP layer only: read req, call a service, send a response
  services/               # business logic (auth, user/admin bootstrap)
  models/                 # Mongoose schemas
  validators/             # zod request schemas
  middleware/             # auth (protect/authorize), validate, rateLimit, error
  routes/                 # index.js mounts the feature routers
  utils/                  # ApiError, ApiResponse, JWT helpers, logger
  jobs/ sockets/          # reserved for later
scripts/seed-admin.js
tests/{unit,integration}/ # node:test + supertest
```

Express 5 forwards rejected promises from async handlers to the error middleware automatically, so this project has no `asyncHandler` wrapper.

## Adding a feature
1. Add a model in `src/models`, a zod schema in `src/validators`, and logic in `src/services`.
2. Add a thin controller and a router, then mount the router in `src/routes/index.js`.
3. Protect admin endpoints with `protect, authorize(ROLES.ADMIN)`.
