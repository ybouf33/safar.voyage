# Safar V1 — Morocco travel planning

A working monorepo for a travel platform. A traveller enters a city, start date,
nights, people, activities and a total budget. Safar builds a plan from the
partner catalogue, shows the 15% service fee on its own line, sends each item to
its partner, and follows the plan through to confirmation.

Every role has its own dashboard: travellers, partners and admins.

## Honesty rules (non-negotiable)

- **24 hours is an answer target we are building toward, not a guarantee.** This
  wording appears in the UI, in plan events and in the README.
- **No invented data.** Partners, prices, ratings, reviews, testimonials,
  statistics and coverage claims are never fabricated. Every number shown comes
  from the database.
- **Honest partial plans.** If the catalogue cannot fill a budget, Safar
  returns a partial plan that names what is missing. It never pads a plan with
  fake items.
- **Seed data is demo data.** All seeded records are labelled `DEMO DATA` in the
  database and in the admin UI. They are not real partners.

## Stack

| Layer | Choice |
| --- | --- |
| Web | Next.js 16 App Router, TypeScript, Tailwind CSS |
| API | Fastify 5, TypeScript, ESM, one plugin per feature module |
| Validation | Zod schemas in `packages/shared`, imported by both apps |
| Database | MySQL 8, Drizzle ORM and checked-in migrations |
| Monorepo | npm workspaces: `apps/api`, `apps/web`, `packages/shared` |
| Auth | Cookie sessions (httpOnly, secure, sameSite=lax), argon2id hashes |
| i18n | EN / FR / AR on every dashboard, Arabic renders RTL |

## Roles

| Role | How you get one | Dashboard |
| --- | --- | --- |
| `traveller` | Self-service sign-up at `/register` | `/me` |
| `partner` | Invite only (riad, activity or car firm) | `/partner` |
| `admin` | Invite only | `/admin` |

- A traveller needs no account to plan a trip. Signing in keeps the trip history
  and the private status link.
- Partner and admin accounts **cannot be self-registered**. An admin creates a
  single-use invite link; the recipient sets their name and password at
  `/invite/[token]`. A token works once and expires after 7 days.
- Every protected route declares its allowed roles in one place
  (`apps/api/src/plugins/access.ts`). The API answers 401 when there is no
  valid session and 403 when the role is wrong; the web app redirects to the
  visitor's own dashboard instead of showing an empty page.

## Layout

```
apps/api/src/
  server.ts
  plugins/              cors, session, csrf, rate-limit, access, auth-guard,
                        swagger, error-handler
  modules/
    auth/ catalog/ plans/ partners/ partner/ admin/ me/ whatsapp/ health/
  db/                   schema.ts, migrations/, migrate.ts, seed.ts,
                        reset-password.ts
  tests/                security.test.ts (node:test, runs against safar_test)
apps/web/
  app/
    page.tsx            landing page
    (app)/              plan/new, plan/[id], status/[token]
    (auth)/             login, register, forgot, reset/[token], invite/[token]
    (dash)/             me, me/plans/[id], partner, partner/inbox,
                        partner/services, partner/profile   (light sand theme)
    (admin)/            admin, admin/plans, admin/partners,
                        admin/catalogue                      (dark theme, light optional)
  components/
    dash/               i18n provider + EN/FR/AR dictionary, shell, roles,
                        UI primitives
    admin/              dark shell, overview, plans, partners, catalogue,
                        charts, icons, metrics
    landing/            landing sections, landing dictionary
  lib/                  API client (CSRF aware), formatting
packages/shared/src/
  schemas/              auth, catalog, plans, partners, admin, whatsapp
  types.ts
```

## Install and run locally

Prerequisites: Node.js 20+ and MySQL 8 (Laragon's bundled MySQL works).

```bash
cd safar.voyage
npm install
cp .env.example .env
cp apps/api/.env.example apps/api/.env
cp apps/web/.env.example apps/web/.env.local

# Create the databases (Laragon MySQL: root with no password by default)
mysql -uroot -e "CREATE DATABASE IF NOT EXISTS safar_voyage CHARACTER SET utf8mb4; CREATE DATABASE IF NOT EXISTS safar_test CHARACTER SET utf8mb4;"
# Or with Docker
docker compose up -d

npm run migrate
npm run seed
npm run dev
```

- Web: http://localhost:3000
- API: http://localhost:4000/v1
- API docs: http://localhost:4000/docs

### Environment

| Variable | Where | Notes |
| --- | --- | --- |
| `DATABASE_URL` | `.env`, `apps/api/.env` | MySQL connection string (e.g. `mysql://root@localhost:3306/safar_voyage`) |
| `SESSION_SECRET` | `.env`, `apps/api/.env` | **Required**, min 16 characters. Signs the CSRF token. Generate one with `node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"` |
| `API_PORT`, `API_HOST` | `apps/api/.env` | API listen address |
| `WEB_ORIGIN` | `apps/api/.env` | Exact browser origin, used for CORS and invite links |
| `WHATSAPP_WEBHOOK_SECRET` | `apps/api/.env` | Optional. Required only if the webhook is exposed |

No secret is ever sent to the browser bundle. `SESSION_SECRET` and the database
credentials stay on the API side.

### Demo accounts

The seed creates one demo city (Marrakech), three demo partners and five
services, all labelled `DEMO DATA`. It creates no accounts and no passwords.

Staff sign-in is created deliberately, with a password you choose:

```bash
npm run create-admin -- you@example.com "a long password you keep to yourself"
```

That is the only way an admin account is made. Travellers sign themselves up;
partners are created by an admin from the partner application queue. If an
older database still holds the seeded `@demo.test` or `@safar.demo` logins,
`npm run seed` deletes them.

## Useful scripts

```bash
npm run typecheck       # all three workspaces
npm test                # API security tests (needs the safar_test database)
npm run build           # shared -> api -> web
npm run db:generate     # create a new Drizzle migration after a schema change
npm run migrate         # apply migrations
npm run seed            # idempotent demo catalogue seed (creates no accounts)
npm run create-admin -- <email> <password>   # the only way to make an admin
npm run reset-password -- <email> <new-password>   # local account recovery
npm run start           # run the built apps
```

### Resetting a password locally

If you lock yourself out during development:

```bash
npm run reset-password -- admin@demo.test "a-new-long-password"
```

The command hashes the new password, deletes every session for that account and
invalidates any pending password-reset token. In the browser the same flow is
available at `/forgot`: it always answers `204` (so it never reveals whether an
address exists) and emails a single-use link that is valid for 60 minutes.
In development the link is printed in the API log instead of being emailed.

## Authentication rules

- Sessions live in the `safar_session` cookie: 32 random bytes, stored in the
  database as a SHA-256 hash, `httpOnly`, `secure` in production, `sameSite=lax`.
- A session slides for 30 days and is hard-capped at 90 days from creation.
- Signing out deletes the session row. Changing the password deletes every
  other session and keeps the current one.
- Passwords are hashed with **argon2id** and are never logged or returned.
- **CSRF**: state-changing web requests need the `x-csrf-token` header to match
  the `safar_csrf` cookie (double submit). `/v1/webhooks/*` is exempt.
- **Rate limit**: 5 failed logins per minute per IP and per email, then a
  15-minute lockout answered with `429` and a `retry-after` header. Unknown
  emails still run a dummy hash so the answer time does not leak account
  existence. The failure message is always "Email or password is incorrect."

## Web pages

- `/` — landing page: nav with EN/FR/AR switch (Arabic is RTL), hero with the
  trip form (city, start date, nights, people, budget) on the first screen,
  how it works, a real sample plan screen, destinations (live vs coming soon),
  why Safar, pricing, for partners with the application form, FAQ, final CTA
  and footer. The trip form passes its values to `/plan/new` in the query
  string and the wizard opens on the activities step. The sample plan numbers
  are the verified planner output for the seeded demo catalogue
  (`components/landing/sample.ts`).
- `/plan/new` — five steps: city, dates and people, activities, budget, contact. No account needed.
- `/plan/[id]` — day-by-day plan, budget breakdown with the service fee as its own line, edit/remove items, Send, Cancel.
- `/status/[token]` — public, read-only status link. Never shows traveller contact details.
- `/login`, `/register`, `/forgot`, `/reset/[token]`, `/invite/[token]` — the
  light auth screens. The language switch works on all of them.
- `/me` — traveller overview: plan cards with status, totals and budget, plus
  "start a new trip".
- `/me/plans/[id]` — one trip: day by day, item statuses, budget with the fee
  line, edit/remove, cancel, and the private status link (copy or rotate it).
- `/partner` — partner overview: five numbers (new items, awaiting an answer,
  accepted, declined, average response time) and an inbox preview.
- `/partner/inbox` — the items sent to you. Accept with your final price or
  decline with a reason. Traveller contact details are never shown.
- `/partner/services` — add, edit, activate, deactivate and delete your services.
- `/partner/profile` — your company details and your answer target in hours.
- `/admin` — dark admin dashboard: four summary numbers (plans today, awaiting
  partners, confirmed plans, active partners), the plans that have been waiting
  on a partner the longest, then the reference cards (activity, new requests,
  pipeline, report, partners, services, acceptance rate). Every figure is
  computed in `components/admin/metrics.ts` from database rows.
- `/admin/plans` — every plan with filters for status, city and creation date.
  Filters are kept in the URL so a view can be shared. Dispatch to partners.
- `/admin/partners` — partners with activate/deactivate, an invite form and the
  list of invites with their state.
- `/admin/catalogue` — every service, including inactive ones, with filters for
  city, type and availability.

Tables become cards on small screens. Admin pages are dark by default; the traveller and
partner pages use the light sand palette. Every dashboard offers EN / FR / AR;
Arabic mirrors the whole layout right to left.

### Admin top bar tools

The icon row in the admin top bar (present on all four `/admin` pages) holds three working controls:

- **Globe (language)** — shows the current language badge (EN / FR / AR). Clicking it opens a
  dropdown listing English, Français and العربية; picking one switches the locale for the whole
  dashboard, closes the menu and (for Arabic) flips the page to RTL. Keyboard: ↑/↓/Home/End move,
  Enter selects, Esc closes and returns focus to the globe. Outside clicks close it.
- **Moon / Sun (colour mode)** — toggles the admin between dark (reference look) and light. The
  whole admin is restyled from CSS variables (`--admin-*` in `app/globals.css`, exposed as the
  `sneat.*` Tailwind palette) driven by `<html data-admin-theme="dark|light">`. The choice is saved
  in `localStorage['safar-admin-theme']` and a tiny pre-paint script in
  `app/(admin)/admin/layout.tsx` applies it before first paint, so a light-mode admin never
  flashes dark. Other admin tabs follow the change.
- **Search (magnifier, or press `/`)** — opens a centred search dialog (Esc or a click on the
  backdrop closes it; focus returns to the search button). It searches plans (city, traveller,
  reference, status), partners (name, type, city, WhatsApp), services (title, type, city) and the
  four admin pages, loads them from `/v1/admin/plans|partners|services`, groups results by type
  and highlights the matched text. ↑/↓ move the highlighted row, Enter opens it, a click opens it
  directly. Plans open on `/admin/plans?plan=<id>`, partners on `/admin/partners?account=…`,
  services on `/admin/catalogue?city=…`.

Code: `components/admin/topbar-tools.tsx` (menu, toggle, dialog), `components/admin/theme.tsx`
(theme context), `components/admin/icons.tsx` (`IconSun`, `IconX`, `IconArrowEnter`).

## API

All routes are under `/v1`. The role each route accepts is listed in
`apps/api/src/plugins/access.ts`.

```
GET    /auth/csrf
POST   /auth/register|login|logout|logout-all
GET    /auth/me
POST   /auth/password/forgot|reset|change
POST   /auth/invites/accept
GET|PATCH /me/profile              GET /me/plans
GET    /me/plans/:id               POST /me/plans/:id/share
GET    /partner/summary            GET /partner/items?status=
POST   /partner/items/:id/accept   POST /partner/items/:id/decline
GET|POST /partner/services         PATCH|DELETE /partner/services/:id
GET    /admin/summary              GET /admin/plans?status=&city=&from=
GET    /admin/plans/:id            POST /admin/plans/:id/dispatch
GET|POST /admin/partners           PATCH /admin/partners/:id
GET|POST /admin/invites            GET /admin/services?city=&type=&active=
GET    /catalog/cities              GET /catalog/services?city=&type=&people=&date=
POST   /plans                       GET|PATCH /plans/:id
POST   /plans/:id/send              POST /plans/:id/cancel
GET    /plans/:id/events            GET /public/status/:token
POST   /partners/apply              GET|PATCH /partners/me
GET    /health                      GET /health/db
POST   /webhooks/whatsapp
```

The WhatsApp webhook accepts `{ From, Body }` (or lowercase `from`/`body`).
`1` accepts the last sent item for that number at the proposed price; `2`
declines it. If `WHATSAPP_WEBHOOK_SECRET` is set, send it in the
`x-webhook-secret` header.

## Plan generation rules

1. Filter services by city, active status, matching type; stays also need `capacity >= people`.
2. Stay: cheapest stay whose price × nights fits, preferring non-`high` season prices when dates are outside June–September.
3. Activities: from the requested activities, up to two per day, cheapest first, while the running total stays under 70% of the budget remaining after the stay.
4. Transport: one airport transfer if a transport service exists, plus one transport day when an activity is outside the city centre.
5. Total = stay + activities + transport, with a separate 15% line called "service fee".
6. If the total exceeds the budget, activities are dropped from the most expensive down until it fits, and the dropped names are reported.
7. If no stay fits, the plan is `planned` with an empty stay and an honest message.

Plans move `draft → planned → sent → partially_confirmed → confirmed`. A plan is
`confirmed` only when every item is `accepted`. Items expire 24 hours after
`sent_at` with no answer; the platform then proposes a catalogue replacement.
The sweep runs on read and every minute in the API process.

## Tests

```bash
npm test
```

The suite runs against the `safar_test` database (create it once with the same
credentials as your dev database). It covers the rules that matter:

- a traveller cannot read another traveller's plan;
- a partner cannot accept an item that was not sent to them;
- admin routes reject a partner, and a partner route rejects a traveller;
- an expired session answers 401;
- an invite token cannot be used twice, and an expired invite is rejected;
- a missing or wrong CSRF token is rejected;
- login answers the same message for a wrong password and an unknown email, and
  locks out after five failures;
- the partner summary reports zeros instead of inventing numbers;
- a traveller cannot read a plan that belongs to somebody else.

## Deploy on a VPS

Using aaPanel? Follow [README-DEPLOY-AAPANEL.md](README-DEPLOY-AAPANEL.md) step by step.

1. Install Node.js 20+ and MySQL 8. Create a database and user, then set
   `DATABASE_URL`, `SESSION_SECRET` (a long random string), `API_HOST`,
   `WEB_ORIGIN` (your HTTPS origin) and `NEXT_PUBLIC_API_URL` in `.env`.
2. Clone the repo, `npm install`, `npm run build`, `npm run migrate`.
   Skip `npm run seed` unless you deliberately want demo catalogue data; never
   expose demo partners as real inventory. It creates no logins: make your own
   admin with `npm run create-admin -- <email> <password>`.
3. Put a reverse proxy (nginx/Caddy) in front of port 3000 with TLS. Serve the
   API on port 4000 and proxy `/v1` and `/docs` if you want a single origin.
   Set `WEB_ORIGIN` to the exact browser origin or CORS will reject requests.
4. Start both processes with PM2:

   ```bash
   npm install -g pm2
   pm2 start ecosystem.config.cjs
   pm2 save
   pm2 startup
   ```

5. `npm run seed` is idempotent. `npm run build` must be re-run after code
   changes before restarting PM2.

## Notes

- Auth cookies are httpOnly and `sameSite=lax`; no token is stored in localStorage.
- The public status endpoint strips `travellerContact` from the plan.
- `POST /v1/partners/apply` is public and stores an inactive `partners` row
  with `user_id = NULL` (migration `0001_partner_applications.sql`). No user
  account is created and nothing is listed publicly until an admin reviews it.
- Catalogues are per-database. Coverage is whatever partners exist in your
  database — no coverage claims are made in the UI. The Destinations section
  marks a city live only when `/v1/catalog/cities` returns services for it.
- Landing page copy lives in `apps/web/components/landing/dictionary.ts`
  (EN/FR/AR). Dashboard copy lives in `apps/web/components/dash/dict.ts`
  (EN/FR/AR). The language choice is stored in `localStorage` (`safar-locale`)
  and is shared by the landing page and every dashboard.
- The admin colour mode is stored separately in `localStorage['safar-admin-theme']`
  (default `dark`) and only affects `/admin`. It is applied to `<html data-admin-theme>`
  by a pre-paint script, so the root layout marks `<html suppressHydrationWarning>`.
- The top-bar tool labels live under `admin.top.*` in `components/dash/dict.ts`
  (EN/FR/AR); keep the three dictionaries in sync.
