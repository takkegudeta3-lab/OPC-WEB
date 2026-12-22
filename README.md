# Oromia Police College — Website and CMS

Public website and headless CMS for the Oromia Police College: multilingual
news (EN/OM/AM), media gallery, admissions publication, branch pages, a
contact inbox, and an administration panel with role-based access control.

## Stack

- Node.js (ESM) + Express 5
- PostgreSQL + Prisma 7
- express-session with PostgreSQL session storage
- Static HTML/JS frontend (Bootstrap 5) with client-side i18n
- argon2id password hashing, CSRF protection, Helmet security headers

## Layout

```
backend/            Express app, routes, middleware, services
frontend/           Public pages (pages/), admin panel (admin/), assets/
prisma/             schema.prisma + migrations
scripts/            bootstrap-permissions.mjs and utilities
storage/media/      Uploaded photos and videos (photos/, videos/, temporary/)
tests/              node:test suites
```

## Setup (fresh machine)

1. Install Node.js 22+ and PostgreSQL 14+.

2. Install dependencies:

   ```
   npm ci
   ```

3. Create the database and a dedicated application role (least privilege:

   ```sql
   CREATE ROLE opc_admin LOGIN PASSWORD '<migration/shadow password>';
   CREATE ROLE opc_app LOGIN PASSWORD '<application password>';
   CREATE DATABASE oromia_police_college OWNER opc_admin;
   GRANT CONNECT ON DATABASE oromia_police_college TO opc_app;
   ```

   After connecting to `oromia_police_college` as `opc_admin`, grant the
   application role its runtime privileges:

   ```sql
   GRANT USAGE ON SCHEMA public TO opc_app;
   GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO opc_app;
   GRANT USAGE, SELECT, UPDATE ON ALL SEQUENCES IN SCHEMA public TO opc_app;
   ALTER DEFAULT PRIVILEGES IN SCHEMA public
     GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO opc_app;
   ALTER DEFAULT PRIVILEGES IN SCHEMA public
     GRANT USAGE, SELECT, UPDATE ON SEQUENCES TO opc_app;
   ```

   The application account needs schema `public` usage plus
   SELECT/INSERT/UPDATE/DELETE on tables and sequences. Sessions are stored
   in the `public.session` table (created by migration
   `20261129074700_reconcile_session_store`).

4. Generate the deployment secrets — do not invent them by hand:

   ```
   npm run secrets:generate                # prints once, or:
   npm run secrets:generate -- --out /root/secure/opc.env
   ```

   Fill `.env` on the deployment host only from that output (`DATABASE_URL`,
   `SHADOW_DATABASE_URL`, `SESSION_SECRET`). The application refuses to boot
   with a placeholder or weak `SESSION_SECRET`. Never commit the real `.env`;
   `npm run check:no-env` fails the build/archive if one appears in the tree.
   Full procedure: `docs/credential-rotation-runbook.md`.

5. Apply migrations and generate the Prisma client:

   ```
   npx prisma migrate deploy
   npx prisma generate
   ```

6. Bootstrap roles, permissions, the headquarters branch, and the first
   administrator account:

   ```
   node scripts/bootstrap-permissions.mjs
   ```

   It is idempotent. Without `ADMIN_INITIAL_PASSWORD` a random temporary
   password is printed once to the console.

7. Start the server:

   ```
   npm start          # production
   npm run dev        # watch mode
   ```

   The public site is served from `http://localhost:3000/`, the admin panel
   from `/admin/login.html`.

## Tests

```
npm test
```

Runs the full `node --test` suite (no database and no `.env` file required;
`tests/setup-env.mjs` injects test-only defaults, routes are tested with an
in-memory Prisma mock).

## Administration modules

| Area | Admin UI | API |
| --- | --- | --- |
| Branches & departments | `/admin/branches.html` | `/api/branches`, `/api/departments` |
| Users & roles | `/admin/users.html` | `/api/users/admin` |
| News workflow | `/admin/news.html` | `/api/news/admin` |
| Media workflow | `/admin/media.html` | `/api/media/admin` |
| Branch page content | `/admin/branch-content.html` | `/api/branch-content/admin` |
| Admissions publication | (API only for now) | `/api/admissions/admin` |
| Contact inbox | (API only for now) | `/api/contact` |

Content status flow everywhere: DRAFT -> IN_REVIEW -> APPROVED -> PUBLISHED
(rejected drafts return to DRAFT after edits). Review and publish actions
are reserved to headquarters (GLOBAL) roles; authors cannot review their own
submissions.

### News and media screens

`/admin/news.html` covers the full article lifecycle per language: create
with an English version (optional Oromo/Amharic tabs), edit drafts and
rejected translations, submit for review, approve/reject (rejection needs
notes), publish, unpublish, archive/restore, and machine-translate an
article into a missing language when the translation system is configured.
Each language version carries its own status; review buttons are hidden for
the author.

`/admin/media.html` covers photo (JPG/PNG/WebP, 10 MB) and video (MP4,
1000 MB, 12 minutes) uploads with trilingual titles/descriptions/alt text and display
order, plus the review workflow and deletion of drafts/rejected items.
Previews use the staff-only file route
`GET /api/media/admin/items/:id/file` (media.read permission), which serves
items in any status and is never cached — the public file route still
serves published items only.

## Main navigation (public site)

The shared header (`assets/js/site-chrome.js` + `assets/css/style.css`)
renders the seven main menus — Home, About Us, Academic Programs, Branches,
Leadership, Media, Get in Touch — as rounded pill items in a dock. On
desktop every menu opens a categorized hover panel: sub-pages are grouped
under labelled categories (for example Branches → Headquarters / Training
Branches / Overview; Academic Programs → Programs / Program Streams /
Admissions) and deep-link into real page sections. Panels animate open on
hover or keyboard focus, close on Escape / outside click, and stay in sync
with `aria-expanded`. On mobile the same groups render statically inside
the collapsible menu. All menu strings are translated by `assets/js/i18n.js`
(English / Afaan Oromoo / Amharic).

## Branch pages (public site)

The public branch pages render exclusively published CMS content:

- `pages/branches.html` loads the official branch directory from
  `GET /api/campuses` into the `#branchCards` grid. If the API is unreachable,
  the static fallback cards stay untouched.
- `pages/campus.html?code=ADAMA` builds the full campus page from
  `GET /api/campuses/:code?language=EN|OM|AM`; only sections in the
  `PUBLISHED` state are returned, with `publishedContent`.
- The legacy `pages/branch-*.html` pages hydrate the same endpoint through
  `assets/js/branch-page.js` (body carries `data-branch-code`).
- Everything re-renders when the visitor switches site language
  (`opc:language` event from `assets/js/i18n.js`); dynamic values are always
  written with `textContent`, so CMS content can never inject markup.

Editorial flow for these sections lives in `/admin/branch-content.html`:
pick a branch, edit a section in one of the three languages, then
save -> submit -> approve (headquarters, never the author) -> publish.
Every step is written to the audit log.

## Machine translation (optional)

The CMS can pre-translate branch sections and news into the other site
languages. It is off until configured through environment variables (see
`.env.example`):

```
TRANSLATION_ENABLED=true
TRANSLATION_PROVIDER=openai          # any OpenAI-compatible chat API
TRANSLATION_API_URL=https://api.example.ai/v1
TRANSLATION_API_KEY=<provider key>
TRANSLATION_MODEL=<chat model name>
TRANSLATION_TIMEOUT_MS=30000
TRANSLATION_LANG_EN=en               # set to match provider language packs;
TRANSLATION_LANG_OM=om               # clear or "off" disables a pair
TRANSLATION_LANG_AM=am
```

- `openai` provider: GLM/Z.ai, Azure OpenAI, OpenRouter, vLLM, Ollama and
  friends — one JSON-in/JSON-out request per section keeps terminology
  consistent. `libretranslate` translates field by field against a
  self-hosted server.
- Translation results are always stored as new `DRAFT` sections/translations
  for editorial review — machine output is never published automatically.
- The API key and endpoint URL never appear in logs or API responses;
  `GET /api/branch-content/admin/translation-status` only reports provider,
  model and supported languages.
- Endpoints: `POST /api/branch-content/admin/sections/:id/translate`
  (branch sections) and
  `POST /api/news/admin/articles/:id/translations` (news).

## Operational notes

- Set `TRUST_PROXY=1` when running behind a reverse proxy, so rate limiting
  and audit IP addresses reflect the real client.
- **Rate limiting (GAP-11)**: every `/api` request passes a global limiter
  (default 300 requests / 15 min per client IP), and the anonymous content
  endpoints (campuses, news, media, admissions, branches, departments) have a
  stricter GET-only budget (default 200 / 15 min). Login, password change and
  the public contact form keep their own stricter fixed limits. `/api/health`
  is deliberately unlimited so uptime probes never fail. Blocked requests
  answer `429` with a JSON body, `RateLimit-*` (draft-7) and `Retry-After`
  headers. Tune with `RATE_LIMIT_API_*` / `RATE_LIMIT_PUBLIC_*` in `.env`.
  The counters live in memory: run a single API instance, or move the limiters
  to a shared store (Redis) before scaling out.
- API requests and errors are written to stdout as single-line JSON;
  ship them with your platform's log collection.
- Uploaded media lives under `storage/media/`. Include it in backups
  together with the database.
- **Session secret rotation (GAP-07)**: the original `SESSION_SECRET` shipped
  inside a shared archive and is considered compromised — see
  `docs/credential-rotation-runbook.md` for the full incident response
  (database role passwords, session secret, verification checklist). Quick
  reference:

  ```
  npm run secrets:generate     # new SESSION_SECRET + opc_app/opc_admin passwords
  npm run check:no-env         # fails if any real .env is inside the tree
  ```

  `npm run check:no-env` is also wired as npm's `prepack` hook, so an archive
  can no longer silently carry a live `.env`. The application additionally
  refuses to boot when `SESSION_SECRET` is short, a placeholder, a repeated
  pattern, or marked "not for production" (`backend/config/sessionSecretPolicy.js`).
  Rotation invalidates all sessions; users simply sign in again.
- **Database dumps never enter version control** (they contain password
  hashes and session data). `backups/`, `database-backups/` and `*.dump` are
  gitignored; store dumps in a separate encrypted location.
- **Version control**: the project repository starts clean — timestamped
  `*.bak` / `*.before-*` copies of live files are banned by `.gitignore` and
  were removed from the tree. Do not commit editor or agent backup copies;
  use git history instead.
- The server drains idle keep-alive connections on `SIGTERM`/`SIGINT` and
  force-exits after a 10-second grace period, so deployments cannot hang on
  stuck client sockets.
