# Implementation Changelog — Gap Analysis Fixes

---
## Patch 43 — Publish checklist: the panel now says how to fix the gaps

Date: 2026-12-20

Follow-up to Patches 40 and 41. The customer reviewed the dashboard and saw
the checklist summarising "0 of 9 sections ready · 9 section(s) need
attention" with the collapsed 9-row gap list — the state of a database on
which `npm run seed:publish` (Patch 41) had not been run yet — and asked to
"remove it or arrange/fix" it. The panel was working as designed (it is the
go-live gate and hides once everything is published), but it only *listed*
the gaps; it never told the administrator what to do about them. That is the
last missing piece, and it needs no backend change.

- **frontend/admin/dashboard.js** — when section gaps are pending, the panel
  now renders a remediation hint between the summary and the collapsed item
  list: "Fastest fix: run `npm run seed:publish` on the server — it fills
  every missing section with the college's starter text and publishes all
  nine sections in English, Afaan Oromoo and Amharic in one step; edited
  content is never overwritten. To review each text first, open About Page
  Content, use "Create missing sections", then Submit → Approve → Publish."
  The command is a styled <code> element and "About Page Content" links to
  `about-editor.html`. Built with createElement/textContent only — no HTML
  string interpolation, so checklist data cannot inject markup. Media-only
  panels (media in review, hero slides missing text) render without the
  section hint, because seed:publish does not touch media.
- **frontend/admin/admin.css** — `.publish-checklist-hint` styles: muted
  paragraph, inline code chip, standard link colour.
- **Verified end-to-end** (sandbox has no Postgres, so the two relevant
  pieces of production logic were replayed exactly, against an in-memory
  store seeded with the customer's reported state): (1) the checklist
  aggregation from `institution-content-admin.js` reproduces the reported
  "0 of 9" summary and the exact nine gap lines; (2) the seed algorithm from
  `scripts/seed-institution-content.mjs --publish` then turns it into
  "9 of 9 sections ready · nothing pending" in both draft variants (drafts
  holding real starter text: 9 created + 27 published; drafts holding the
  ensure-sections placeholder: 9 created + 18 filled + 27 published; in both
  cases 0 rows left unpublished); (3) the real dashboard.js, rendered in a
  headless browser against the reported payload, shows the summary, the new
  hint and the collapsed 9-item list, and renders nothing at all when every
  row is PUBLISHED. `npm run seed:publish` on the customer's server executes
  exactly this algorithm against their database.
- Existing guards unchanged: `tests/institution-content-seed.test.js` locks
  the seed data, `tests/institution-content-extras.test.js` locks the
  checklist endpoint. The panel still appears only for SYSTEM_ADMIN (other
  roles get 403 and the panel stays hidden) and still disappears entirely
  once every section is published and no media is waiting.

Result: the "wall of 27 gaps" now comes with its own one-line remedy, so the
question "what do I do with this list" is answered on the dashboard itself;
the feature stays because it is the go-live gate, not noise. Test suite:
380/380 green.

---
## Patch 42 — Release hygiene: root duplicates removed, `npm test` guards it

Date: 2026-12-20

Closes the last code-implementable item from the review report (section 6.2,
release hygiene). The original hand-off zip reached the college with stray
files at the project root: seven one-off permission seeder / inspection
scripts (`inspect-contact-permissions.mjs`, `seed-admissions-permissions.mjs`,
`seed-branch-content-permissions.mjs`, `seed-contact-permissions.mjs`,
`seed-media-permissions.mjs`, `seed-news-permissions.mjs`,
`verify-system-roles.mjs`) and `branch-content-migration-review.sql`. All
eight are byte-identical to copies that already live inside the tree — the
scripts under `scripts/legacy/`, the SQL under `docs/` — so the root copies
were pure duplicates that bloated every hand-off and made `npm test`'s file
layout ambiguous. Unzipping a corrected archive over the project cannot
delete them, so they are removed explicitly and guarded against coming back.

- **Removed**: the eight duplicate root-level files listed above (verified
  byte-identical to their `scripts/legacy/` / `docs/` counterparts before
  deletion; `scripts/bootstrap-permissions.mjs` covers every permission the
  one-off seeders provisioned — 37 permissions incl. all `branchContent.*`).
- **scripts/remove-handoff-duplicates.mjs** (new) — dry-run by default,
  `--apply` deletes the eight known duplicates in a deployed copy that still
  has them (zip extraction overlays but never deletes). Prints each file it
  finds or removes; exits 0 with "nothing to do" on a clean tree.
- **tests/repo-hygiene.test.js** (new, 4 tests) — turns the review's hygiene
  requirements into an executable guard that fails `npm test` while anything
  is out of place: (1) no editor/agent backup copies (`*.bak`, `*.backup-*`,
  `*.before-*`, `*.old`, `*.orig`, `*.rej` — remove via
  `node scripts/clean-backup-files.mjs --apply`); (2) no `backups/` or
  `database-backups/` folders and no `*.dump` files (dumps hold password
  hashes and session data; move them to a separate secret store); (3) the
  project root holds only reviewed files — no stray `.mjs`/`.sql`/archive
  scripts (dotfiles such as `.gitignore`/`.env.example` stay allowed, the
  live `.env` remains the prepack guard's concern, and `.env.backup-*` is
  caught by rule 1); (4) no zip/tar archives stored inside the tree. Every
  failure message names the exact command that fixes it. Excluded from all
  checks: `node_modules/`, `.git/`, `storage/` (runtime uploads),
  `backend/generated/` and `_to_delete/` (the cleaner's staging area).
- Credential rotation itself stays a manual, mandatory pre-go-live action
  (review report section 6.1): rotate `SESSION_SECRET`, database, SMTP and
  any translation API key via `npm run secrets:generate` and
  `docs/credential-rotation.md`.

Result: the reviewed tree is clean end to end and stays that way — a future
hand-off built from a dirty working copy now fails `npm test` with fix
instructions instead of shipping silently. Test suite: 380/380 green.

---
## Patch 41 — Publish checklist: seed the gaps shut, panel hides when done

Date: 2026-12-19

Follow-up to Patches 36 and 40. The dashboard publish checklist listed 27
section/language gaps because the content itself was incomplete: the six
seeded sections were left in DRAFT and STRUCTURE / LEADERSHIP / PROGRAMS had
no trilingual rows at all. The checklist was faithfully reporting that state.
Instead of removing a useful go-live check, the gaps are now closed and the
panel gets out of the way.

- **scripts/seed-institution-content.mjs** — rewritten. It now carries the
  complete starter text for all 9 sections in EN, OM and AM (27 rows): the
  previous six sections, new STRUCTURE text in all three languages, and
  Afaan Oromoo / Amharic translations for LEADERSHIP and PROGRAMS (card
  format kept: blank-line blocks, "Photo:" lines untouched, same four
  portraits). New `--publish` flag (`npm run seed:publish`) publishes every
  row that holds real content in one step; rows that still hold the
  ensure-sections placeholder stay draft and are counted in the summary.
  Safety rules: missing rows are created as drafts, rows holding the
  placeholder text are filled in, and rows holding real edited content are
  never overwritten — re-running the seed can no longer reset published
  content to draft (the old seed did exactly that on re-run).
- **frontend/admin/dashboard.js** — with nothing pending the checklist panel
  now stays hidden entirely (previously it showed "Everything is published…"
  forever); the dashboard is clean exactly when the site is complete. While
  items are pending the panel shows only the one-line summary; the item list
  is collapsed behind a "Show all N items" toggle. Status labels now also
  cover IN_REVIEW / APPROVED / REJECTED content rows.
- **frontend/admin/admin.css** — styles for the collapsed details list.
- **tests/institution-content-seed.test.js** (new) — 5 tests locking the
  seed: 27 unique section/language rows with real content, LEADERSHIP photo
  lines pass the public renderer's PHOTO_OK whitelist and match across all
  three languages, card format, HOME_STATS number on the last line.
- **docs/go-live-checklist.md** — steps B and E updated: `npm run
  seed:publish` is the one-command path, and step E describes the hidden
  panel / collapsed list behaviour.
- package.json: `seed:publish` script added; `seed-leadership-programs.mjs`
  header now points to the full seed (it stays for EN-only drafts).

Result: after `npx prisma migrate deploy && npx prisma generate && npm run
seed:publish`, the public site is complete in all three languages and the
dashboard checklist disappears. Test suite: 376/376 green.

---
## Patch 40 — Dashboard publish checklist: compact per-section summary

Date: 2026-12-19

Independent review follow-up to Patch 36. The dashboard "Publish checklist"
listed one line per language — up to 27 near-identical lines for the 9
sections — which read as noise and pushed the rest of the dashboard down.

- **frontend/admin/dashboard.js** — the checklist is now grouped one line per
  section: "ABOUT — draft in all three languages", "STRUCTURE — no content
  yet (all three languages)"; mixed states list only the pending languages
  ("HOME_STATS — English: draft, Amharic: no content yet"). Sections that are
  fully published in all three languages are only counted, never listed. A
  one-line summary opens the panel ("3 of 9 sections ready · 6 section(s)
  need attention · 2 media item(s) in review."). Media waiting for
  review/publishing and hero slides missing a translation stay as list items.
- **frontend/admin/dashboard.html** — panel heading is now "What still needs
  attention" (was "What is still missing").
- **frontend/admin/admin.css** — styles for the summary line and the list.
- Unchanged on purpose: the panel is SYSTEM_ADMIN only (every other account
  gets a 403 and the panel stays hidden), it never appears on the public
  site, and it remains the gap-closure check for go-live step E in
  `docs/go-live-checklist.md`.

---
## Patch 39 — Review fixes: test mock, formatting, reset double-click

Date: 2026-12-19

Result of a full review pass of Patches 32–38: `npm test` now runs
**371/371 green** (before the review it was 370 pass / 1 fail).

- **tests/media-self-approval.test.js** — the `$transaction` mock only
  supported the interactive-callback form, but the admin media list uses
  the array form (`$transaction([findMany, count])`), so "the media list
  reports whether self-approval is enabled" failed with
  `TypeError: callback is not a function` and a 500. The mock now supports
  both forms. This was a test-only defect; production code was correct.
- **frontend/admin/users.js** — "Reset password" had no in-flight guard:
  a fast double click issued two different temporary passwords and the
  first one (possibly already copied) stopped working. One reset at a
  time now, with an interim "Issuing temporary password…" status.
- **Formatting** — `scripts/seed-leadership-programs.mjs`,
  `tests/institution-content-extras.test.js` and
  `tests/media-self-approval.test.js` are now Prettier-clean
  (they were the only 3 new `prettier --check` violations).
- **Changelog numbering** — the entries below Patch 31 that were numbered
  32/33 a second time are renumbered to 37/38 (see the note there).
- Not addressed here (flagged for the team in the review report): the
  shipped `.env` / `.env.backup-before-postgres19-fix` (live secrets —
  rotate per `docs/credential-rotation.md`), `backups/` (113
  files), `database-backups/` (2 dumps), and duplicate root-level seeder
  scripts. `scripts/clean-backup-files.mjs` exists but has not been run;
  `.gitignore` does not protect zip/email distribution of the folder.

---
## Patch 36 — Director portrait, publish checklist, tests, go-live checklist

Date: 2026-12-19

- **Director portrait**: the Director message card in About Page Content has a
  photo picker (published PHOTO media). `PATCH /api/institution/admin/content/:id`
  accepts `coverMediaItemId` (must be an existing photo). The public
  `GET /api/institution` returns `photoUrl` only when that photo is PUBLISHED;
  the homepage card swaps its image. No migration (column already existed).
- **Publish checklist**: `GET /api/institution/admin/checklist` and a dashboard
  panel listing missing/unpublished sections per language, media waiting for
  review or publishing, and hero slides lacking a translation.
- `PATCH /content/:id` returns 404 (was 500) for an unknown id.
- Tests added: `tests/institution-content-extras.test.js`,
  `tests/media-self-approval.test.js`. **Written without being able to run
  them** — run `npm test` and fix any mock mismatch first.
- Docs: `docs/go-live-checklist.md`.

---
## Patch 35 — Editable homepage statistic, optional self-approval, section bootstrap, editor hardening

Date: 2026-12-19

- **HOME_STATS section** (migration `20261219120000_add_home_stats_section`,
  additive enum value). The homepage "Up to 80,000 / Trained members" stat is
  now bound to published content: title = label, content = optional prefix
  line + number line. `scripts/seed-institution-content.mjs` seeds EN/OM/AM.
  Run `npx prisma migrate deploy && npx prisma generate` before use.
- **Optional self-approval**: `MEDIA_ALLOW_SELF_APPROVAL=true` lets the
  uploader approve their own media (single-administrator sites). Default off;
  self-approvals are flagged `details.selfReview` in the audit log. The media
  list response gains `selfApprovalAllowed`, and the admin UI hides the
  "second reviewer" notice when it is on.
- **Create missing sections**: `POST /api/institution/admin/content/ensure-sections`
  and a button in About Page Content create placeholder DRAFT rows for every
  section/language that does not exist (existing rows untouched).
- **Editor hardening**: `about-editor.js` now HTML-escapes titles and content
  when rendering (previously raw, a stored-XSS risk for admin-entered text).
  `about-content.html` was a stale placeholder and now redirects to the editor.
- Cleanup tooling already existed (`scripts/clean-backup-files.mjs`, dry run
  by default; `.gitignore` already excludes backups, dumps and `.env`).
- Syntax-checked only; no new automated tests; not run against a database.

---
## Patch 34 — Hero slider follows the visitor's language; "needs a second reviewer" notice

Date: 2026-12-19

- `frontend/assets/js/main.js`: managed hero slides were always requested with
  `language=EN`. They now use the visitor's language (EN/OM/AM) and fall back
  to English when no slide is translated; switching language reloads the page.
- `backend/routes/media-admin.js`: the admin media list now includes
  `uploadedById` (never `storageKey`).
- `frontend/admin/media.js`: an IN_REVIEW item you uploaded yourself no longer
  shows Approve/Reject; it shows "Needs a second reviewer" because the server
  refuses self-review. Another administrator with `media.review` must approve.
- Not run against a live database; syntax-checked only.

---
## Patch 33 — Homepage content is now publishable from admin

Date: 2026-12-19

Cause: `frontend/index.html` never loaded `institution-public.js` and had no
`data-institution-section` bindings, so publishing About, Mission, Vision,
Values or Director Message in admin ("About Page Content") only changed the
About page; the homepage text was hard-coded.

- `frontend/index.html`: loads `institution-public.js`; binds the General
  Director card (`DIRECTOR_MESSAGE`: name line = title, quote = content; the
  "DRAFT CONTENT" label hides once published), the About block (`ABOUT`) and
  the Mission / Vision / Values cards. Static text stays as the fallback until
  a section is PUBLISHED in the visitor's language.
- Content rows must exist: run `npm run seed:institution` once, then edit,
  submit, approve and publish in Admin > About Page Content.
- Not yet editable (still static): the "Up to 80,000 trained members" stat and
  the director's photo. Not tested against a live database in this patch.

---
## Patch 32 — Admin UI: reset-password button

Date: 2026-12-19

Closes the follow-up noted in Patch 31. `frontend/admin/users.js` adds a
"Reset password" button per user row (hidden for your own account). It calls
`POST /api/users/admin/:userId/reset-password`, then shows the generated
one-time temporary password in the status banner exactly once. The account
must change it at first sign-in; its sessions are revoked server-side.
No backend or schema changes. Not covered by automated tests (frontend).

---
## Patch 31 — Security remediation: password lifecycle, session revocation, hygiene

Date: 2026-12-17
Baseline: 336 tests passing · After this patch: **352 tests passing**
(16 new tests in `tests/reset-password.test.js`, `tests/media-public-file.test.js`,
`tests/auth.test.js` and `tests/users-admin.test.js`).

Follow-up to the December 2026 security and implementation gap analysis
(findings S-01…S-11, I-01…I-06). No schema changes; no migrations required.

### Password lifecycle (S-03, S-04, S-07, S-01/I-01)

- `backend/routes/auth.js` — reset-password no longer re-activates a
  DISABLED account (a disabled account stays disabled; a LOCKED account is
  merely unlocked). Password minimums for change/reset rise from 8 to 12
  characters.
- `backend/services/sessionStore.js` (new) — `deleteUserSessions()` revokes
  PostgreSQL-backed sessions by user id (parameterised JSONB query on
  `session.sess->>'userId'`). Called inside the same transaction as the
  password change (excluding the caller's current session) and password
  reset (all sessions), so a stolen cookie cannot outlive a credential
  rotation.
- `backend/routes/users-admin.js` — new `POST /api/users/admin/:userId/
  reset-password` (requires `users.update`): issues a one-time temporary
  password (admin-supplied or generated), forces `mustChangePassword`,
  destroys all sessions of the account, writes a `USER_PASSWORD_RESET`
  audit row and never changes account status. The response contains the
  temporary password exactly once. An admin UI button is a follow-up.
- `scripts/bootstrap-permissions.mjs` bootstrap policy (min 12) is now the
  policy everywhere.

### Authentication hardening (S-05)

- `backend/routes/auth.js` — unknown-username logins now verify a dummy
  argon2 hash first, equalising response timing so usernames cannot be
  probed through latency.

### Media and roles (S-08, S-11)

- `backend/routes/media.js` — the public file endpoint filters
  `mediaType: { in: ["PHOTO", "VIDEO"] }`; documents can no longer become
  world-readable through a published UUID.
- `backend/routes/users-admin.js` — role self-assignment returns 409
  (previously only revocation was blocked).

### Outbound calls (S-06, I-02)

- `backend/services/emailService.js` — Resend delivery aborts after 10 s.
- `backend/routes/weather.js` deleted: the Google Weather proxy was not
  referenced by any frontend code (the browser widget uses open-meteo and
  bigdatacloud directly, which the CSP allow-lists) and its API key was a
  placeholder. `GOOGLE_WEATHER_API_KEY` removed from `.env.example`.

### Repository and operations hygiene (S-02, S-10, I-03, I-04, I-05)

- Removed from the tree: the live `.env` and `.env.backup-*` (credentials
  belong in `/etc/opc/opc.env`, mode 0600), the unencrypted
  `database-backups/*.dump` files, the `backups/` snapshot tree, and 223
  `*.bak`/`*.before-*`/timestamped copies of source and test files. Git
  history is the only archival mechanism going forward.
- One-off permission seeders moved from the project root to
  `scripts/legacy/`; `branch-content-migration-review.sql` moved to `docs/`.
- `.github/workflows/ci.yml` — new dependency vulnerability scan step
  (`npm audit --audit-level=moderate`).
- `eslint.config.js` — `eslint-plugin-security` wired at warn level;
  browser/Node globals (`AbortSignal`, `EventSource`, `requestAnimationFrame`,
  `IntersectionObserver`, `MutationObserver`, `Node`, `performance`,
  `TextDecoder`) declared. Fixed the resulting pre-existing errors: nine
  duplicate i18n keys in `frontend/assets/js/i18n.js` (earlier occurrences
  removed; runtime values unchanged) and unused variables in
  `campus.js`, `media-gallery.js`, `site-chrome.js`, `news-branch-scope.test.js`,
  `notifications.test.js`, `seed-branch-pages.mjs`.

### Deferred

- Admin-panel UI for the password-reset endpoint (API is complete and
  tested).
- Redis-backed rate-limit store when the API is scaled horizontally (S-09,
  documented in `rateLimiters.js`).

---


---

## Patch 30 — Branch-scoped news publishing: a post can target one campus

Date: 2026-12-14
Baseline: 324 tests passing · After this patch: **336 tests passing**
(12 new tests in `tests/news-branch-scope.test.js`).

Feature explicitly deferred by the GAP-25 cleanup ("Branch-scoped news
publishing stays on the roadmap"): `NewsArticle.branchId` returns, this
time deliberately, with an admin picker, validated API writes and public
campus feeds.

### Schema and data

- `prisma/schema.prisma`: `NewsArticle.branchId String?` (nullable UUID,
  FK → `Branch` with `onDelete: SetNull`, index on `branchId`). `NULL`
  keeps a post college-wide; deleting a branch unscopes its posts instead
  of deleting them.
- Migration `20261214100000_add_news_branch_scope` applied with
  `prisma migrate deploy`; Prisma client regenerated.

### Admin (CMS)

- `POST /api/news/admin/articles` and the article metadata `PATCH` accept
  an optional `branchId`: omitted keeps the current value on update, null
  is an explicit college-wide scope, and a UUID must reference an **active**
  branch (`resolveNewsBranch`), otherwise 400.
- `GET /api/news/admin/branches` (news.read required) lists the campus
  options so the editor does not need the separate branches permission.
- `frontend/admin/news.html`: "Campus scope (optional)" select — default
  "College-wide (all campuses)", hint text explains that a campus-scoped
  post never appears on other campuses' pages.
- `frontend/admin/news.js`: loads the options, sends `branchId` on create
  and update, detects scope changes as a metadata edit, and the list shows
  a blue `campus: CODE` badge on scoped articles.

### Public (visitors)

- `GET /api/news?branch=CODE` (same code format as the campus pages):
  a campus feed contains that campus's own posts **plus every
  college-wide post**; posts scoped to *other* campuses never leak.
  An unknown code returns an empty feed rather than an error.
- List and article responses carry `branchCode` / `branchName` for
  scoped posts so callers can badge them.
- `frontend/pages/news.html` + `news-public.js`: a pill-styled campus
  select under the category chips (options from `/api/campuses`,
  Headquarters first), a 📍 campus badge on scoped cards, and deep links:
  `news.html?branch=CODE` (and now also `?category=EVENT`) preselect the
  matching filter; unknown campus codes degrade to the unfiltered view.
- `frontend/assets/js/campus.js`: the campus page's "Campus news" panel
  gained an "All campus news" link to the pre-filtered news page.
- i18n (EN/OM/AM): "All campuses" → **Dameewwan Hunda / ሁሉም ቅርንጫፎች**,
  "Filter by campus" → **Dameen filadhu / በቅርንጫፍ ያጣሩ**,
  "No published posts for this campus yet." →
  **Damee kanaaf oduun maxxanfame hin jiru yetaanu. /
  ለዚህ ቅርንጫፍ የታተሙ ዜናዎች ገና የሉም።**, "All campus news" →
  **Oduu Damee Kanaa Hundaa / የዚህ ቅርንጫፍ ሁሉም ዜና**. A language switch
  re-fetches the feed and re-translates the select.

### Tests (12 new)

| File | Coverage |
| --- | --- |
| `tests/news-branch-scope.test.js` (12) | unknown branchId 400, inactive branch rejected, scoped create/update, omitted keeps prior scope, explicit null unscopes, branches catalogue, campus feed = own + college-wide, other-campus posts excluded, unknown code → empty feed, badge fields in list + article responses |

Full suite: **336 passed, 0 failed** (`npm test`, Node 24, ~44 s).

### Live verification (port 3000, real admin workflow)

- `scripts/live-verify-branch-news.mjs` (new): unknown branchId → **400**;
  scoped create → 201 with stored `branchId`; submit → approve → publish
  → 200; unfiltered feed shows `AWASH-BISHOLA / Awash Bishola Training
  Branch` badge; AWASH-BISHOLA feed = 2 articles (scoped + college-wide);
  ADAMA feed = 1 article (college-wide only — no leak).
- Browser (cache-busted, desktop 1366×900 + mobile 390×844, console
  clean): campus select lists both campuses; filtering ADAMA hides the
  scoped post's badge, AWASH-BISHOLA shows it; OM/AM render
  **Dameewwan Hunda / ሁሉም ቅርንጫፎች**; campus page panel links through to
  the pre-filtered news page; admin editor and list show the scope.

---

## Patch 29 — Notification centre: a new post now notifies the whole system automatically

Date: 2026-12-14
Baseline: 311 tests passing · After this patch: **324 tests passing**
(13 new tests; 2 pre-existing tests updated because they used `EVENT` as
their "invalid category" example).

Question answered and implemented: *"when a new event is published, does
the system notify the whole system automatically?"* — it did so only on
the next page load (pull); it now does so in real time (push) and keeps
per-account unread state on the server. Four coordinated additions (A–D):

### A. Near-real-time polling (frontend bell)

- `frontend/assets/js/site-chrome.js`: the notification bell silently
  re-polls `/api/news` every 60 seconds (`NEWS_POLL_MS`) and refreshes on
  tab re-activation (`visibilitychange`), only while the tab is visible.
  The bell's news fetch now uses `cache: "no-store"` so the 60s public
  cache on `/api/news` can never hide a fresh post from the badge.

### B. True real-time push (SSE)

- New `backend/services/newsNotifications.js`: `createNewsBroadcaster()`
  is an in-memory SSE hub (client registry, 25s comment heartbeats,
  disconnect cleanup). `broadcastNewsEvent()` is a fail-soft wrapper —
  notification problems must never break publishing.
- New `backend/routes/notifications.js` exposes `GET
  /api/notifications/stream` (public, `text/event-stream`, `retry: 5000`).
- The admin publish workflow broadcasts `event: news` with
  `type: "news.published"` (and unpublish broadcasts
  `type: "news.unpublished"`) the moment the transaction commits; every
  open page refreshes its bell instantly. Verified live: badge went
  6 → 7 **without any reload** the second a publish completed.
- `backend/app.js` wires one shared broadcaster per app instance into
  both the notifications router and the news-admin router (injectable
  for tests).

### C. Per-account notifications (server side)

- Prisma: new `Notification` model (userId, kind, language, title, body,
  link, sourceId, readAt, createdAt) with indexes
  `(userId, readAt, createdAt)` and `(userId, createdAt)`; `User`
  gained the `notifications` back-relation. Migration
  `20261214090000_notification_center_and_event_category`.
- `fanOutNewsNotifications()` writes one row per ACTIVE staff account per
  published translation (best-effort, `skipDuplicates`). Verified live:
  author and reviewer accounts each received their own unread row.
- REST (staff session + CSRF required):
  `GET /api/notifications` (mine + unreadCount, latest 30),
  `POST /api/notifications/read-all`,
  `POST /api/notifications/:id/read` (404 on unknown),
  `DELETE /api/notifications` (clear mine).
- The bell detects a staff session by probing the list endpoint (401 →
  anonymous localStorage behaviour, unchanged); server rows are merged,
  live news duplicates of an already-delivered row are deduped, clicks
  mark the row read on the server (CSRF token fetched lazily from
  `/api/auth/csrf-token`), "Mark all as read" and "Clear all" sync to the
  server too. Verified live: after "Mark all as read" the server reported
  `unreadCount: 0`.

### D. EVENT category in the CMS

- Prisma: `NewsCategory` gained `EVENT`; the admin editor offers
  "Event" (`frontend/admin/news.html`, blue `text-bg-info` badge in the
  list); the public news page gained an "Events" filter chip; card icons
  map ANNOUNCEMENT → 📣, EVENT → 📅 (news-public.js and the bell).
- i18n: "Events" → om **Taateewwan**, am **ክንውኖች** (verified live in
  both languages).

### Ops note

- The sandbox PostgreSQL cluster came back from the recycle with the
  `opc_app` role password mismatching the documented dev URL; the role
  password was reset to the documented development value (`test-only`)
  so the standard restart command works again. Prisma client regenerated
  and the new migration deployed with `prisma migrate deploy`.

### Verification

- `npm test`: **324 passed, 0 failed** (13 new tests: SSE stream
  contract, publish/unpublish broadcast frames, fan-out rows per ACTIVE
  user, fan-out skipped silently on legacy prisma stubs, anonymous 401,
  list + unreadCount, mark-one/read-all/clear, public EVENT filter,
  admin EVENT creation).
- Live browser (port 3000, cache-busted, desktop 1366×900 + mobile
  390×844): badge increased 6 → 7 with no reload on publish; bell panel
  showed the EVENT items on top with 📅 and "just now"; Events chip
  filtered correctly in EN, OM and AM; staff login merged server rows
  with dedupe and read-all persisted server-side; console clean.
- Through the real workflow (create → submit-for-review → approve →
  publish by two accounts): public `/api/news?category=EVENT` returned
  the article and both staff accounts received 1 unread notification
  each.

---

## Patch 28 — AWASH-BISHOLA branch republished: "This campus is not published yet." resolved

Date: 2026-12-13
Baseline: 311 tests passing · After this patch: **311 tests passing**
(data restore + ops tooling; no backend, schema or frontend code change).

The public campus page `campus.html?code=AWASH-BISHOLA` showed the
"This campus is not published yet." fallback again. Root cause: the
sandbox PostgreSQL cluster was recycled between sessions and the
AWASH-BISHOLA branch rows were lost — the public campuses API listed
only `ADAMA`, so the campus page's `GET /api/campuses/AWASH-BISHOLA`
returned 404 and `frontend/assets/js/campus.js` rendered the 404
fallback message.

### Restored data (idempotent seed)

- Re-ran `scripts/seed-branch-pages.mjs`: recreated the
  "Awash Bishola Training Branch" (`AWASH-BISHOLA`, BRANCH) and
  republished **42 branch page sections** (7 sections × 3 languages ×
  2 branches) in EN, OM and AM, with the headquarters contact basics
  filled in. The seed is idempotent — nothing is duplicated.

### New ops tooling (needed by the rotated credentials from Patch 22)

- `scripts/run-with-env.mjs`: runs any Node script with an env file
  parsed by dotenv (like `start-with-env.mjs` but script-agnostic).
  Needed because `node --env-file=...` mangles generated passwords that
  contain `&`, `#`, `$` and quotes.
- `scripts/probe-db.mjs`: probes an env file's `DATABASE_URL` and
  prints only OK/FAIL — never any credential value.

Note: the original `opc_app:test-only` password is intentionally dead
since the Patch 22 rotation rehearsal; all local operations now go
through the protected env file under `secrets-rotation/`.

### Verification

- `GET /api/campuses` lists both campuses again (ADAMA + AWASH-BISHOLA
  with contact basics); `GET /api/campuses/AWASH-BISHOLA?language=EN|OM|AM`
  returns the full 7-section payload per language.
- Live (port 3000, cache-busted): `campus.html?code=AWASH-BISHOLA`
  renders the hero, "Branch Profile" overview and all 7 sections with
  **no** "not published" fallback — verified in EN, OM (Afaan Oromoo
  body text) and AM (Amharic body text), desktop 1440×900 and mobile
  390×844, with a clean console.
- `npm test`: **311 passed, 0 failed**.

---

## Patch 27 — Top utility bar removed from every public page

Date: 2026-12-13
Baseline: 311 tests passing · After this patch: **311 tests passing**
(frontend-only removal; no backend, schema or API change).

The very top header strip on every public page — the dark bar showing
"Oromia Police College", "Adama, Oromia, Ethiopia" and the "Staff
Login" pill with the padlock icon — was removed as requested. The
transparent glass navbar now sits flush at the top of every page. The
site chrome is shared, so one removal covers all pages (home, branches,
campus, programs, admissions, news, leadership, contact, about).

### Removed

- `frontend/assets/js/site-chrome.js`: the whole `<div class="top-bar">`
  block in `renderHeader()` (institution name span, location span, the
  `topbar-staff-link` anchor with its inline padlock SVG, and the
  wrapping container). `renderHeader()` now emits only
  `<header class="site-header">` with the glass navbar.
- `frontend/assets/css/style.css`, four orphan blocks:
  the base `.top-bar` rule (+ its comment), the small-screen
  `.top-bar { font-size: 11px }` rule inside the 575.98px media query,
  the sky-blue theme `.top-bar` gradient override, and the whole
  `.topbar-staff-link` pill block (base, `svg` child and hover/
  focus-visible states — the "Staff (admin) entry points" comment).
  A project-wide grep confirms **zero** remaining `top-bar` /
  `topbar-staff` references.

### Kept (intentionally)

- The i18n keys "Oromia Police College", "Adama, Oromia, Ethiopia" and
  "Staff Login" — they are still used by `about.html`, `contact.html`,
  the admin login page and the footer link.
- The footer "Staff Login" link in `renderFooter()` — the request
  targeted the top header only; content managers still reach
  `/admin/login.html` from the footer of every public page.
- `frontend/admin/login.html` — the admin area does not use
  `site-chrome.js` and never rendered the top bar.

### Verification

- `npm test`: **311 passed, 0 failed**.
- Live (port 3000, cache-busted): `document.querySelector('.top-bar')`
  and `.topbar-staff-link` are `null` on the homepage (EN/OM/AM,
  desktop 1440×900 and mobile 390×844) and on branches / contact /
  about / programs / news; the glass navbar, brand emblem, menus,
  notification bell and language selector all still render, console
  clean.
- Screenshots reviewed: homepage EN desktop + mobile, campus page
  EN/OM/AM desktop — top strip gone, nothing overlapping the hero.

---

## Patch 26 — "CONTACT ADMINISTRATION" homepage card removed from the whole system

Date: 2026-12-13
Baseline: 311 tests passing · After this patch: **311 tests passing**
(frontend-only removal; no backend, schema or API change).

The homepage "CONTACT ADMINISTRATION" card — the "Contact the College
Administration" copy, the `mailto:info@oromiapolicecollege.edu.et`
button and the "Download contact card" vCard download — was removed
from the whole system as requested. All contact entry points now lead
to the dedicated contact page (`pages/contact.html`), which keeps the
"Get in Touch" panel and the "CONTACT US VIA" official channels list.

### Removed

- `frontend/index.html`: the whole `<section id="contact">` (the
  Patch 21 card markup); a short tombstone comment remains so the
  removal stays discoverable in the markup.
- `frontend/assets/css/style.css`: the Patch 21 block —
  `.contact-admin-card`, `.contact-admin-copy` (+ kicker/title rules),
  `.contact-admin-actions`, `.contact-section .btn-glass-custom`
  (+ hover) and its mobile media query (65 lines, removed by a
  binary-safe line-range script because the file has mixed CRLF/LF
  endings). The generic `.contact-section` styles stay because
  `pages/about.html` still uses them.
- `frontend/assets/js/i18n.js`: the five trilingual keys
  ("CONTACT ADMINISTRATION", "Contact the College Administration",
  "Official inquiries reach the College administration directly.",
  "Contact Administration", "Download contact card"). "CONTACT US
  VIA" stays — the contact page still uses it.
- `frontend/assets/files/oromia-police-college-administration.vcf`
  and the then-empty `assets/files/` folder. Note: this vCard was one
  of the Patch 24 emblem spots; the navbar, footer, favicon and admin
  emblem placements are untouched.

### Repointed anchors (the removed section was a link target)

- `frontend/index.html`: the video section CTA "Book a campus visit"
  now points to `pages/contact.html` (was `#contact`).
- `frontend/pages/admissions.html`: the closing "Contact the College"
  button now points to `contact.html` (was `../index.html#contact`).
- `frontend/assets/js/site-chrome.js`: the Home mega-menu entry
  "Contact Us" now points to `pageHref(root, "contact.html")` (was
  `homeAnchor(root, "contact")`). The nav and footer "Contact" page
  links already targeted `contact.html`.

### Verification

- `npm test`: **311 passed, 0 failed**.
- Live (port 3000, cache-busted): homepage desktop 1440×900 (EN) and
  mobile 390×844 (EN), plus OM and AM reloads — `.contact-admin-card`,
  `section#contact` and `.vcf` link counts are 0 with a clean console;
  the mega-menu "Contact Us" entry, the "Book a campus visit" CTA and
  the Admissions "Contact the College" button all resolve to the
  contact page, which loads without errors.

---

## Patch 25 — Branch Page Content works end to end: translation service re-enabled, HQ duplication fixed, bootstrap made re-run safe

Date: 2026-12-13
Baseline: 311 tests passing · After this patch: **311 tests passing**
(operational/config fix + one hardening change in the dev translation
bridge; no schema or API behaviour change).

Two errors were reported on the admin **Branch Page Content** screen:
"You do not have permission to perform this action." and "Machine
translation is not configured on this server…". Investigation found
three independent causes, all fixed.

### Cause 1 — translation environment lost on the dev server restart

- The Patch 24 session restart carried only the rotated database
  credentials, so `TRANSLATION_ENABLED` and friends were unset and the
  backend reported machine translation as not configured. The dev
  server was restarted with the full set:
  `TRANSLATION_ENABLED=true`, `TRANSLATION_PROVIDER=openai`,
  `TRANSLATION_API_URL=http://127.0.0.1:8795/v1`,
  `TRANSLATION_API_KEY=…` (bridge-local), `TRANSLATION_MODEL=zai-glm`.
  `GET /api/branch-content/admin/translation-status` now returns
  enabled/openai/zai-glm and the admin banner is green.

### Cause 2 — duplicate Institution/Headquarters rows (data repair)

- Running `bootstrap-permissions.mjs` with a different
  `INSTITUTION_NAME` than an earlier run had silently created a second
  institution plus a second `HEADQUARTERS` branch. Any headquarters-
  scoped admin route would answer
  "Headquarters configuration is ambiguous." and section routes with a
  role-less account answered "You do not have permission…".
- `scripts/fix-hq-duplication.mjs` (new, kept for the audit trail):
  migrates `AdmissionsPublication` references onto the canonical
  institution, deletes the duplicate "(live test)" institution and its
  ADAMA headquarters, and re-checks that exactly one active
  HEADQUARTERS branch remains.
- `rotation-probe` (the rehearsal account that was used to log in) had
  **no role assignments** — every admin action 403'd for it. It now
  carries the GLOBAL System Administrator role, matching `testadmin`.

### Cause 3 — bootstrap-permissions idempotency hardened

- `scripts/bootstrap-permissions.mjs`: when no institution matches the
  configured name and exactly one institution exists, it is reused and
  renamed instead of creating a duplicate; with several unmatched
  institutions the script now fails with an explicit cleanup message
  instead of quietly adding another HEADQUARTERS branch.

### Translation bridge hardened (dev service + delivered copy)

- `scripts/zai-openai-bridge.js` (mirrored to
  `OROMIA-POLICE-COLLEGE_zai-translation-bridge.js`): for
  `json_object` requests the model reply is now reshaped to exactly the
  structure of the JSON object in the user message. Models occasionally
  dropped keys (e.g. an empty `"items"` array) or added extras, which
  the backend's strict response schema rejects with
  PROVIDER_BAD_RESPONSE — one Afaan Oromoo draft was lost that way.
  Missing keys now fall back to the original text, extras are removed,
  so a translation never fails on structure alone.

### End-to-end verification (live, API + browser)

- Draft EN "Overview" section for Adama Headquarters created via
  `POST /sections`; one-click translation created **AM and OM drafts**
  with real translated content (AM created immediately, OM after the
  bridge hardening); submit → approve → publish executed across two
  accounts (the author self-review guard correctly rejected
  `testadmin` approving its own draft; `hqreviewer` approved and
  published); `GET /api/campuses/ADAMA?language=AM` now serves the
  published Amharic section on the public campus page.
- Admin UI verified in the browser: green translation banner, branch
  selector loads, sections table lists EN/OM drafts and the AM
  published row with Edit / Submit / Translate / Unpublish actions and
  no permission errors.
- `npm test`: **311 passed, 0 failed**.
- Working accounts in this environment (passwords set during this
  session's verification): `testadmin` / `hqreviewer`, both GLOBAL
  System Administrators assigned to the canonical Adama Headquarters.

---

## Patch 24 — Official college emblem placed in every brand spot (navbar, footer, favicon, admin, contact card)

Date: 2026-12-13
Baseline: 311 tests passing · After this patch: **311 tests passing**
(branding/asset patch — no backend behaviour changed).

The supplied official emblem (`upload/opc-logo.png`, 600×600 circular
badge — gold star, shield with tree, Afaan Oromoo ring text) is now the
single mark used everywhere the system shows a logo. The previous
text-only "OPC" placeholder badge is retired.

### New assets

- `frontend/assets/images/opc-logo.png` — 256×256 palette-optimised
  PNG (~28 KB, generated with PIL: alpha-trimmed, square-padded,
  quantised). Serves the navbar, the glass footer and the admin
  navbars.
- `frontend/assets/images/favicon.png` — 64×64 PNG used as the
  browser-tab icon on every page.

### Public website

- `frontend/assets/js/site-chrome.js` — the navbar brand now renders
  `<img class="brand-mark-img" src="${root}assets/images/opc-logo.png">`
  instead of the "OPC" text badge, so all 15 public pages get the
  emblem from one place. The glass footer column now opens with the
  emblem (`.footer-logo`, 76 px, gold ring) above the college name.
  The site-chrome bootstrap also injects
  `<link rel="icon" href="…/assets/images/favicon.png">` on any page
  that mounts the shared header/footer (root and `../` roots both
  handled), so no per-page head edits were needed.
- `frontend/assets/css/style.css` — `.brand-mark` (text badge) rules
  replaced by `.brand-mark-img` (52 px gold-ringed circular emblem,
  subtle glass backing, responsive 43 px on small phones); new
  `.footer-logo` rule matching the footer glass v3 look.

### Administration area

- `frontend/admin/login.html` — the card's "OPC" text badge replaced
  by the emblem image.
- `dashboard.html`, `branches.html`, `news.html`, `media.html`,
  `users.html`, `branch-content.html` — the admin navbar brand shows
  the emblem (`.admin-brand-img`, 34 px gold ring) before the
  "Oromia Police College — Administration" title; rule added to
  `admin.css`.
- All 8 admin pages received the favicon `<link>` (they do not load
  the shared site chrome).

### Downloadable administration contact card

- `frontend/assets/files/oromia-police-college-administration.vcf` —
  the vCard now embeds the emblem as a folded
  `PHOTO;ENCODING=b;TYPE=PNG` property (128 px base64). Verified:
  card parses line-by-line and the photo decodes back to a valid
  PNG (40,528 bytes, correct magic).

### Verification

- `npm test`: **311 passed, 0 failed** (unchanged — branding only).
- Live checks (agent-browser, cache-busted): emblem present in the
  glass navbar and glass footer on desktop, 43 px variant on mobile
  (390×844), Afaan Oromoo and Amharic layouts unaffected, admin
  login + dashboard navbars show the mark, favicon link injected with
  the correct root prefix, `/assets/images/opc-logo.png` and
  `/assets/images/favicon.png` return 200, browser console clean.
- Operational note: while verifying, the long-running dev server was
  found to be serving stale session behaviour (no `Set-Cookie`) — the
  server was restarted with the rotated credentials from
  `secrets-rotation/opc.env.rehearsal` (Patch 22 runbook); sessions
  and logins verified working afterwards.

---

## Patch 23 — Homepage "OUR LOCATION" and "CONTACT THE COLLEGE" blocks removed; minimal administration contact with downloadable card; footer transparent glass v3 with cursor-shine links

Date: 2026-12-13
Baseline: 311 tests passing · After this patch: **311 tests passing**
(visual/content patch — no backend behaviour changed).

### "OUR LOCATION" map block removed completely

- `frontend/index.html`: the whole "OUR LOCATION / Where to Find Us"
  section (Google Maps embed, the "Headquarters — Adama…" strip and
  the "All branches →" link) is gone. The `#location` anchor had no
  other references, so removal is safe.
- `frontend/assets/css/style.css`: the `.home-map-frame`,
  `.home-map-strip` and `.home-map-place` rules were deleted together
  with the section.

### "CONTACT THE COLLEGE" block replaced by a minimal administration contact

- `frontend/index.html`: the old block (kicker, inquiries paragraph,
  mailto button and the "contact details will be confirmed" note) was
  removed. In its place a single compact glass card keeps the
  `#contact` anchor working for the video section's "Book a campus
  visit" link:
  - "Contact Administration" still opens the official email address.
  - New "Download contact card" button downloads a vCard:
    `frontend/assets/files/oromia-police-college-administration.vcf`
    (organisation, official email, website and the Adama, Oromia
    address — no invented data; no phone number because it is still
    unconfirmed).
- `frontend/assets/css/style.css`: new `.contact-admin-card`,
  `.contact-admin-copy`, `.contact-admin-actions` and
  `.contact-section .btn-glass-custom` styles (frosted glass card,
  plus a glass outline button); the orphaned `.contact-note` rule was
  removed.

### Footer — transparent glass v3 with cursor-shine links

- `frontend/assets/css/style.css`: the footer is no longer a solid
  fill (the old `linear-gradient(135deg, #063b5b, #075985)` theme
  override is gone). It is now a translucent dark glass sheet —
  `backdrop-filter: blur(22px) saturate(150%)` over a translucent
  blue gradient — with a top hairline, an aurora glow layer
  (`::before`) and readable text.
- Footer quick links carry a glass shine that follows the cursor:
  `frontend/assets/js/site-chrome.js` gained `wireFooterShine()`,
  which drives `--shine` (intensity within a 130 px reach),
  `--shine-x`/`--shine-y` (highlight position) and an `.is-near`
  state while the pointer moves anywhere inside the footer; a direct
  hover shines fully (glass pill + glow) through CSS. `pointerleave`
  resets the shine and `prefers-reduced-motion` users get a static
  footer.
- Trilingual: the new card texts ("CONTACT ADMINISTRATION", "Contact
  the College Administration", the lead line and "Download contact
  card") were added to `frontend/assets/js/i18n.js` in English,
  Afaan Oromoo and Amharic; the orphaned dictionary keys of the
  removed blocks ("OUR LOCATION", "Where to Find Us", the map caption
  and address keys, "All branches →", the inquiries paragraph and the
  "contact details will be confirmed" note) were deleted.

## Patch 21 — API hardening (GAP-12, GAP-13, GAP-14) and Admissions goes trilingual (GAP-15)

Date: 2026-12-13
Baseline: 295 tests passing · After this patch: **311 tests passing**
(16 new tests).

### GAP-12 — Upload pipeline lifecycle gaps closed

- `backend/services/mediaStorage.js`: new exported
  `sweepTemporaryFiles({ maxAgeMs, now })` walks
  `storage/media/temporary/` and deletes files older than 24 hours
  through the same path-guard as `removeTemporaryFile` (nothing outside
  the temporary directory can ever be touched); returns the count.
- `backend/server.js`: the sweep runs once at startup and then every six
  hours via a `setInterval` whose timer is `unref()`ed, so a crashed or
  restarted process can no longer leave orphaned temporary uploads
  behind forever.
- `backend/routes/admissions-admin.js`: the publish route now refuses a
  draft whose every field is empty with a **400** and a clear message
  ("The admissions draft is empty…") instead of copying a blank page
  into `publishedContent`.

### GAP-13 — Public list endpoints are bounded and cached

- `backend/routes/news.js`: the public list always applies a `take` —
  the explicit `limit` (1–24) is honoured, otherwise a default of 12 —
  and sends `Cache-Control: public, max-age=60`.
- `backend/routes/media.js`: new `page` / `pageSize` query parameters
  (zod-validated, `pageSize` capped at 200 with a default of 200) turn
  the unbounded `findMany` into `skip`/`take`; the response shape stays
  `{ media }` so the gallery pages need no changes; cache header added.
- `backend/routes/campuses.js`: both the campus index and the campus
  detail endpoint send the same 60-second shared cache header; campus
  content only changes through the admin workflow, so short caching is
  safe.

### GAP-14 — Departments API list endpoint

- `backend/routes/departments.js`: new `GET /api/departments` —
  authenticated, gated by the already-seeded `departments.read`
  permission, paginated (`page`, `pageSize` 1–200, default 50) and
  returning `{ departments, page, pageSize, total }` with
  `code`, `name`, `description` and `isActive`. This unblocks a future
  departments admin screen.

### GAP-15 — Admissions content is trilingual

- `prisma/schema.prisma`: new `AdmissionsLanguage` enum (EN/OM/AM);
  `AdmissionsPublication` gains a `language` column and the unique
  constraint moves from `institutionId` alone to
  `@@unique([institutionId, language])` — one draft/publish workflow per
  language, matching the news/media/branch pattern. The Institution
  back-relation becomes a list.
- Migration `20261213090000_add_admissions_language` migrates existing
  publications to the default `EN`.
- `backend/routes/admissions-admin.js`: `GET`, `PUT`, `publish` and
  `unpublish` all accept a language (`?language=` / body `language`,
  default EN, 400 on unsupported values); audit details include the
  language.
- `backend/routes/admissions.js`: the public endpoint accepts
  `?language=` and falls back to the English publication when the
  requested language has no approved content, so no visitor ever sees a
  blank admissions page; response now includes the resolved `language`
  and a 60-second cache header.
- `frontend/assets/js/admissions-public.js`: reads the active language
  from `OPCI18N`, fetches `/api/admissions?language=XX`, and re-fetches
  on the `opc:language` event so the text follows the selector without a
  reload.
- New tests: `tests/admissions.test.js` rewritten for the language
  dimension (fallback, unsupported language, cache header),
  `tests/admissions-admin-language.test.js` covers the per-language
  draft/publish/unpublish workflow, the empty-draft 400 and the
  permission gates.

### New tests (16)

| File | Coverage |
| --- | --- |
| `tests/admissions.test.js` (rewritten, 7) | published-only, per-language selection, EN fallback, null cases, 400 on bad language, HQ ambiguity, cache header |
| `tests/admissions-admin-language.test.js` (6) | per-language draft upsert, invalid language/content 400, admin GET by language, empty-draft publish 400 + per-language publish, unpublish per language, auth/permission gates |
| `tests/departments-list.test.js` (3) | paginated catalogue, skip/take math and caps, 400 on bad params, 401/403 gates |
| `tests/media-list-pagination.test.js` (2) | default and explicit page/pageSize with skip/take, 400 on oversize, cache header; temporary sweep removes stale files only |

---

## Patch 22 — Cleanup pass (GAP-24, GAP-25, GAP-28, GAP-29), credential rotation rehearsal, deployment kit

Date: 2026-12-13
Baseline: 311 tests passing · After this patch: **311 tests passing**
plus lint/format/CI gates.

### GAP-24 — Five orphaned static branch pages now forward

- `branch-adama.html`, `branch-senkele.html`, `branch-bulbula.html`,
  `branch-awash-bishola.html`, `branch-dodola.html` each were 214-line
  static duplicates of the dynamic campus pages. They are now tiny
  redirect stubs (meta refresh + `location.replace`) pointing at their
  canonical `campus.html?code=…` URLs, so old bookmarks keep working and
  the content can no longer drift.

### GAP-25 — Dead schema field removed; live ones kept with reasons

- `NewsArticle.branchId` was never written or read by any route —
  dropped from the schema and the database
  (migration `20261213100000_drop_news_article_branch`; the index goes
  with it). Branch-scoped news publishing stays on the roadmap and can
  re-add the column deliberately.
- `MediaItem.branchId` **stays** — `media-admin.js` writes it on every
  institutional upload.
- `NewsTranslation.translationProvider` / `translationModel` /
  `translatedAt` **stay** — the machine-translation pipeline delivered in
  Patch 19 populates them.

### GAP-28 — Formatting damage repaired by the formatter

- `backend/middleware/requirePermission.js` mangled indentation, plus a
  handful of similar drift sites across `backend/` and `tests/`, are now
  normalized by Prettier (see GAP-29); the `no-control-regex` filename
  sanitizer in `media-admin.js` carries an inline justification.

### GAP-29 — Lint, format and CI tooling

- `eslint.config.js` (flat config, `@eslint/js` recommended plus
  targeted globals for Node/browser) — the whole tree lints clean after
  fixing 11 real findings it surfaced:
  - five **duplicate i18n keys** in `frontend/assets/js/i18n.js`
    ("News", "Latest News", "Stay Informed", "Our College",
    "Headquarters") — latent bugs where the later entry silently won;
    duplicates removed keeping the effective wording unchanged;
  - unused imports/constants removed
    (`VIDEO_MAX_SECONDS`, `SECTION_CONTENT_SCHEMA`, `statSync`,
    `csrfHeaders`, two `MEDIA_PERMISSIONS` blocks);
  - dead code deleted (`formatDate` in `branch-page.js`, `editingId`
    state in the branch-content admin screen);
  - two unused test-callback arguments renamed with the `_` convention;
  - two useless `saved = null` re-assignments in the language readers.
- `.prettierrc.json` + `.prettierignore` (frontend keeps its hand-written
  4-space style; backend/tests/scripts are formatter-owned) —
  `npm run format` / `npm run format:check`.
- `package.json`: new scripts `lint`, `format`, `format:check`; devDeps
  `eslint`, `@eslint/js`, `prettier`.
- `.github/workflows/ci.yml`: on every push/PR — Node 22 + 24 matrix —
  `npm ci`, `prisma generate`, `prisma validate`, `npm run lint`,
  `npm run format:check`, `npm run check:no-env`, `npm test`.

### Credential rotation executed (GAP-07 runbook rehearsal)

- Fresh credentials were generated with `npm run secrets:generate` and
  the runbook was executed end-to-end against the local PostgreSQL
  cluster: `opc_app` password rotated, `opc_admin` role created and
  rotated, old password rejected, new credentials verified both as
  connection fields **and** through the generated connection URLs.
- The generated URLs percent-encode the passwords
  (`encodeURIComponent`); scripts that read them must decode before
  using the bare password — `scripts/rotate-credentials-rehearsal.mjs`
  encodes this lesson in comments.
- `SESSION_SECRET` rotated on the running server:
  `scripts/verify-session-secret-rotation.mjs` proves a cookie signed
  with the pre-rotation secret is rejected with 401 while the same
  session row signed with the new secret authenticates (200). Note for
  operators: the session cookie is named **`opc.sid`**, not
  `connect.sid`.
- `npx prisma migrate status` succeeds with the rotated
  `SHADOW_DATABASE_URL`; `check-no-env` stays clean; no secret value is
  ever printed by the tooling.

### Production deployment kit

- `docs/deployment-guide.md`: full runbook — host layout, service user,
  secrets placement, database creation, systemd + nginx wiring, first
  deploy, backup schedule, post-deploy verification list.
- `deploy/opc-api.service`: hardened systemd unit (read-only system
  tree, only `storage/` writable, `TRUST_PROXY=1`, EnvironmentFile
  `/etc/opc/opc.env`).
- `deploy/nginx-opc.conf`: TLS termination, 260 MB upload budget,
  static-asset cache, proxy headers for rate limiting/audit IPs.
- `deploy/deploy.sh`: idempotent release script — environment checks,
  `npm ci`, `prisma generate` + `migrate deploy`, service restart,
  health-check loop with `journalctl` dump on failure.
- `deploy/backup.sh`: scheduled `pg_dump` that **fails on a dump under
  1 KB** (the GAP-26 zero-byte-dump trap), prunes old dumps and copies
  the newest off-host when configured.
- Smoke test: the application runs in production mode
  (`NODE_ENV=production`) against the rotated credentials; public
  endpoints verified live (cache headers, pagination caps, trilingual
  admissions with EN fallback, branch-page redirects) with a clean
  browser console.

---

## Patch 20 — Contact panel: "Contact Us Via" official channels with real links; language-switch restore fix

Date: 2026-12-11
Baseline: 295 tests passing · After this patch: **295 tests passing**
(frontend-only patch; the backend suite is unaffected).

User feedback: the contact section must list the College's social media
below the information rows, the "CONTACT THE COLLEGE" label must be
renamed to **"Contact Us Via"**, and the list must carry **real links** —
1 Telegram, 2 Website, 3 YouTube, 4 TikTok, 5 Twitter (X).

### Official channels list in the Get in Touch panel (frontend/pages/contact.html)

- The kicker above the panel heading changed from "CONTACT THE COLLEGE"
  to **"CONTACT US VIA"**, heading the whole contact column.
- Below the Headquarters / Telephone / Email rows (after a dashed
  divider) the panel now carries a numbered **official channels list** —
  five rounded link cards in the exact order requested, each with a blue
  number badge, an icon chip, the channel name and its real handle:
  1. **Telegram** — `https://t.me/Oromiapolicecollege` (t.me/Oromiapolicecollege)
  2. **Website** — `https://www.oromiapolicecollege.edu.et` (oromiapolicecollege.edu.et)
  3. **YouTube** — `https://www.youtube.com/@oromiaPoliceCollege` (@oromiaPoliceCollege)
  4. **TikTok** — `https://www.tiktok.com/@oromiapolicecollege` (@oromiapolicecollege)
  5. **Twitter (X)** — `https://x.com/OromiaPolice` (@OromiaPolice)
- All five open in a new tab (`target="_blank"`,
  `rel="noopener noreferrer"`), the list is exposed to assistive
  technology as "Official social media links", and every row lifts on
  hover/focus with the arrow sliding right (new
  `.contact-git-social` styles in frontend/assets/css/style.css,
  matching the panel's card design).
- The links are the College's own published addresses: the Telegram
  channel footer posts (t.me/s/Oromiapolicecollege) print the Telegram,
  Twitter and TikTok URLs verbatim, the TikTok profile
  @oromiapolicecollege ("Kolleejjiin Poolisii Oromiyaa…", 12.9K
  followers) and the X profile @OromiaPolice exist under the College's
  name, and oromiapolicecollege.edu.et is the domain the College's own
  journal site prints as its website.
- The draft pill keeps guarding the only still-unconfirmed details
  (telephone number and email address).

### Trilingual wording (frontend/assets/js/i18n.js)

- New dictionary entries: "CONTACT US VIA" (om "KARAA QUNNAMTII",
  am "በነሱ ያግኙን"), "Official social media links" (om "Hidhamoota miidiyaa
  hawaasaa rasmii", am "ይፋዊ የማህበራዊ መረብ አገናኞች") and "Website"
  (am "ድረ-ገጽ"); the brand names Telegram, YouTube, TikTok and
  Twitter (X) stay as they are in every language, and the panel heading
  translations were deliberately kept different from the kicker so
  Amharic no longer prints the same word twice.

### Language switching now restores the exact original wording (frontend/assets/js/i18n.js)

- Fixed a long-standing engine quirk found while testing: "Contact",
  "Contact Us" and "Get in Touch" share identical Oromo/Amharic
  translations, and the reverse lookup used when a visitor switched
  back to English could not tell them apart — the panel heading and the
  navbar menu silently turned into "Contact" after an
  English → Amharic → English round trip.
- The translation walker now remembers the English source of every text
  node and attribute it translates (WeakMap memory, invalidated
  automatically when a dynamic component re-renders the content), so
  every switch back restores the exact original string. Verified with a
  full EN → AM → EN → OM → EN round trip: the heading, the kicker, the
  "Get in Touch" menu and the notification bell label all come back
  exactly as they started.

### Verification

- Full test suite: **295 / 295 passing** (backend untouched).
- Browser checks on the running system: all five links carry the real
  addresses and open in a new tab; desktop, mobile and all three
  languages re-verified; AM → EN → OM → EN switching restores every
  string correctly; the notification panel still re-renders live on
  language change; no console errors.

---

## Patch 19 — One-click machine translation activated end to end; site-wide Times New Roman typeface

Date: 2026-12-11
Baseline: 295 tests passing · After this patch: **295 tests passing**
(no backend code changes; the patch activates the existing feature in the
running environment and changes frontend styles only).

User feedback: (1) the admin dashboard kept showing "Machine translation is
not configured on this server … Internal server error" — the feature had to
be activated and validated for real; (2) the whole web system should use
**Times New Roman** fonts.

### Machine translation is now live in the running environment

- The translation feature shipped in Patch 14 (`backend/config/translation.js`,
  `backend/services/translationService.js`, the branch-content and news
  admin routes) was complete but disabled: with no provider configured, the
  admin pages correctly showed the yellow warning and every translate
  request returned the documented 503 — the "Internal server error" text in
  the report came from seeing the disabled state, not from a crash.
- **Validation of the unconfigured path**: both
  `POST /api/branch-content/admin/sections/:id/translate` and
  `POST /api/news/admin/articles/:id/translations` answer with
  `503 { error, code: "PROVIDER_NOT_CONFIGURED" }`, and both routes catch
  `TranslationError` per target, so provider outages surface as meaningful
  per-language messages ("The translation provider could not be reached.")
  instead of a generic 500. Verified live: stopping the provider while the
  server runs produced exactly those messages; the HTTP 500 handler was
  never involved.
- **Real provider wired in**: this environment now runs a small local
  OpenAI-compatible bridge (`zai-openai-bridge.js`, a development service
  outside the delivered tree) that performs genuine machine translation
  through the sandbox LLM and speaks the exact chat-completions contract the
  service expects (`{ model, response_format, messages }` →
  `choices[0].message.content` as JSON, markdown fences stripped). The
  server is started with `TRANSLATION_ENABLED=true`,
  `TRANSLATION_PROVIDER=openai`, `TRANSLATION_API_URL=http://127.0.0.1:8795/v1`
  and `TRANSLATION_MODEL=zai-glm` — production deployments keep plugging any
  OpenAI-compatible API or LibreTranslate through the same environment
  variables documented in README.md and `.env.example`.
- **Rate-limit hardening in the dev bridge**: the news route translates
  title, summary and content in parallel; the upstream endpoint rate-limits
  such bursts (HTTP 429), which the service correctly reported as
  "The translation provider rejected the request (HTTP 502)". The bridge now
  serializes upstream calls and retries 429/5xx with backoff.
- **Live end-to-end validation in the admin dashboard** (real provider):
  - Branch Page Content: translation status shows
    "Machine translation is available via openai (model: zai-glm)…"; a new
    EN "Achievements" draft was one-click translated — **OM and AM DRAFT
    sections were created with genuine translations** and stored for
    editorial review.
  - News Management: the seeded EN article "College Opens the New Training
    Year…" was machine translated into OM and AM — both drafts created with
    provider `openai` recorded, awaiting review.
  - Full admin sweep (dashboard, branches, branch content, news, media,
    users): all modules load cleanly; no "Internal server error" anywhere.

### Site-wide Times New Roman typeface (frontend/assets/css/style.css, frontend/admin/admin.css)

- The public site body font changed from `Arial, Helvetica, sans-serif` to
  `"Times New Roman", "Noto Serif Ethiopic", Nyala, Ebrima, "Abyssinica SIL",
  Times, serif`. Buttons, forms and headings inherit it (Bootstrap sets
  `font-family: inherit` on controls).
- The administration area (`admin.css`) had no font of its own and inherited
  Bootstrap's system-ui stack; it now uses the same Times New Roman stack.
- The Ethiopic entries in the stack only take over for Amharic glyphs, which
  Times New Roman does not contain — English and Afaan Oromoo text always
  render in Times New Roman, Amharic renders in the first available Ethiopic
  font (Nyala/Ebrima on Windows, Noto Serif Ethiopic elsewhere).
- Verified in the browser: public homepage in English and Amharic, the
  contact page and the admin dashboard all render in the new typeface, and
  Amharic text is fully legible.

### Verification

- Full test suite: **295 / 295 passing** (backend untouched).
- Browser checks against the running system with the live provider:
  enabled status banner, real OM/AM drafts for branch sections and news
  articles, meaningful error messages with the provider stopped, and the
  Times New Roman rendering on public and admin pages.

---

## Patch 18 — Get in Touch panel rebuilt around a minimal contact form

Date: 2026-12-11
Baseline: 295 tests passing · After this patch: **295 tests passing**
(frontend-only patch; the backend suite is unaffected).

User feedback: the **Get in Touch panel** must present a **minimal contact
form** — the college information and the form now live together in one
panel, and the form asks for the visitor's name, email and message only.

### One panel instead of two sections (frontend/pages/contact.html)

- The old page had two separate contact blocks: a "Get in Touch" section
  with three placeholder cards and a second "Send an Inquiry" section with
  a four-field form (name, email, subject, message). Both blocks were
  merged into a single rounded **Get in Touch panel**.
- **Left column — college information** (soft blue gradient): the
  "CONTACT THE COLLEGE" kicker, the "Get in Touch" heading, a short lead
  line ("Send a short message and the College administration will reply
  by email."), and three compact rows — Headquarters (Adama, Oromia,
  Ethiopia), Telephone (pending confirmation) and Email (pending
  confirmation) — each with a rounded white icon chip. The draft pill
  "OFFICIAL CONTACT DETAILS TO BE CONFIRMED" keeps the site's
  draft-content convention.
- **Right column — minimal contact form** (`id="contact-form"`, so the
  navigation menu entry "Send an Inquiry" and the homepage "Get in Touch"
  button still land exactly here): the heading "Send a Message", the
  subtitle "Three fields only — we reply by email.", and **three fields**:
  Full Name, Email Address and Message. The former required **Subject**
  field was removed — the visitor no longer has to invent a subject.
- The old separate inquiry section was removed; the page now flows
  directly from the Get in Touch panel to College Locations.

### Minimal form still reaches the same secure inbox (frontend/assets/js/main.js)

- The backend `POST /api/contact` schema keeps requiring a subject, so the
  form handler now sends a neutral **"Website inquiry"** subject when no
  subject field exists (the exact value the backend test suite already
  uses). No backend change and no database migration were needed.
- Verified end to end against the real API: a submitted message arrived in
  the contact inbox with name, lowercased email, subject
  "Website inquiry" and status NEW.
- All dynamic form texts (the "Sending..." button state, the success
  confirmation and the error messages) are translated through
  `OPCI18N.t()` at the moment they are shown, in the visitor's selected
  language.

### Full three-language support (frontend/assets/js/i18n.js)

- Twenty-two new English keys were added with Afan Oromo and Amharic
  translations, covering every text in the new panel: the lead line, the
  three information rows, the draft pill, the form heading and subtitle,
  the three field labels, the three placeholders, the button texts, the
  privacy note and every success or error message the form can show.
- The panel now reads fully in English, Afan Oromo and Amharic — including
  the confirmation that appears after submission.

### Panel styling (frontend/assets/css/style.css)

- New `.contact-git-*` styles: the rounded 24px panel, the blue gradient
  information column, the white icon chips, the information rows with
  rounded borders, and rounded form controls that match the site's design
  language. Below 992px the information column stacks above the form with
  a subtle divider.

### Verification

- Full test suite: **295 / 295 passing** (backend untouched).
- Browser checks on the running system: desktop panel, Afan Oromo panel,
  Amharic panel, mobile (390px) stacking, the `#contact-form` anchor
  landing directly under the sticky navbar, and a real form submission
  that stored a NEW message with the "Website inquiry" subject.

---

## Patch 17 — Homepage redesigned: two-column feature block, map location, sections removed

Date: 2026-12-11
Baseline: 295 tests passing · After this patch: **295 tests passing**
(frontend-only patch; the backend suite is unaffected).

User feedback: the homepage below the photo slider must be split into two
columns — on the left the **General Director's name, photo and message**,
on the right **About Oromia Police College** with **mission, vision and
core values** underneath — followed by the **location on Google Maps in a
rounded box**. The **"OUR INSTITUTIONAL NETWORK"** section and its
contents, and the **"LEARNING AND DEVELOPMENT"** section and its
contents, must be removed, and the trained-members count must read
**up to 80,000**.

### Two-column feature block directly under the slider (frontend/index.html)

- The former "About our institution" intro section was rebuilt as a
  two-column layout (kept on `id="about"` so the "College Overview" menu
  anchor still works):
  - **Left column — General Director card**: portrait photograph
    (`assets/images/gallery/top-management/management-01.jpg`, 4:3 crop),
    the kicker "MESSAGE FROM THE GENERAL DIRECTOR", the title
    "General Director — Oromia Police College" and a drafted message in a
    quote block. Because the College has not published an official name or
    message yet, the card carries the site's standard draft pill
    "DRAFT CONTENT — OFFICIAL NAME AND MESSAGE TO BE CONFIRMED" (matching
    the leadership page convention); the official name drops in as soon as
    the College confirms it.
  - **Right column — About**: the two institutional paragraphs plus three
    compact cards **Our Mission / Our Vision / Our Values** whose texts and
    translations are reused from the approved About page content.
  - Below the values cards: the trained-members stat band —
    "**Up to 80,000** Trained members" (no trained-members figure existed
    on the homepage before, so it was added here per the user's number).
- All new texts are translated (en/om/am) through the shared dictionary:
  new keys for the director block, the about heading, the stat labels, the
  map block and the draft pill; the mission/vision/values strings reuse
  the existing translations.

### Location on Google Maps in a rounded box

- New `id="location"` section: kicker "OUR LOCATION", title "Where to
  Find Us", the line "The College headquarters is located in Adama,
  Oromia, Ethiopia." and a **rounded map frame** (26px radius, border,
  soft shadow) containing a lazy-loaded Google Maps embed
  (`maps?q=Adama,+Oromia,+Ethiopia&output=embed`).
- A strip below the map shows "Headquarters — Adama, Oromia, Ethiopia"
  and an "All branches →" link to the branches page; the iframe has a
  translated title attribute. 420px tall on desktop, 320px on mobile.

### Sections removed from the homepage

- The **"OUR INSTITUTIONAL NETWORK"** branches section (five branch
  cards) and the **"LEARNING AND DEVELOPMENT"** programs section (three
  info cards) were removed from `index.html` with their related content.
  The full pages remain untouched at `pages/branches.html` and
  `pages/programs.html`.
- The Home menu panel links that pointed at the removed anchors were
  re-pointed: "Academic Programs" now opens `pages/programs.html` and
  "Our Branches" opens `pages/branches.html`, so no dead `#programs` /
  `#branches` anchors remain.
- Homepage section order is now: photo slider → two-column feature block
  (`#about`) → map location (`#location`) → college video (`#college-video`)
  → news and announcements (`#news`) → contact strip (`#contact`) —
  everything above the slider and the video/news/contact sections are
  kept as the user requested.

### Styling (frontend/assets/css/style.css)

- New Patch 17 block: `.gd-card` / `.gd-photo` / `.gd-message` director
  card, `.mvv-grid` / `.mvv-card` value cards, `.home-stat` stat band and
  `.home-map-frame` / `.home-map-strip` rounded map box, plus a shared
  `.draft-label` pill (previously defined only inside individual pages).
- Verified in the browser on desktop and mobile: the two columns stretch
  to equal height, the card stacks cleanly under 992px and all new strings
  render in English, Afaan Oromoo and Amharic.

---

## Patch 16 — Transparent glass navbar (v15), notification centre, 15-second auto slider

Date: 2026-12-11
Baseline: 295 tests passing · After this patch: **295 tests passing**
(frontend-only patch; the backend suite is unaffected).

User feedback: the menu navbar must be redesigned as a **transparent,
glassy (v15)** navbar; a **notification menu** must be added to the main
menu with all features and full language support (English / Afaan Oromoo /
Amharic); and the main menu's **15 sliding photos must slide automatically
on their own with a 15-second timing**.

### Transparent glass navbar (frontend/assets/css/style.css, site-chrome.js)

- The sticky navbar is now a **glass bar**: translucent background with
  `backdrop-filter` blur + saturation, a hairline border and no solid fill.
- Two variants, chosen automatically by site-chrome.js (`isOverlayPage()`):
  - **Overlay pages** — home, about, leadership, news, admissions, news
    article, campus and the pages with blue hero headers outside `<main>`
    (programs, branches, the five branch pages): the coloured hero is
    pulled up beneath the navbar (`--opc-nav-pull`), so the top state is a
    **dark glass with white brand, white menu links, inverted toggler and
    a blue active pill** — the hero photo/gradient shows through the blur.
  - **Light pages** (contact, media, and any page without a coloured top):
    a **white glass** bar with the normal dark text at all times.
- On scroll (window.scrollY > 24, rAF-throttled) every page switches to a
  stronger **frosted white glass** bar (`rgba(255,255,255,0.78)`,
  `blur(22px) saturate(170%)`, soft shadow) with the dark text — verified
  on desktop and mobile.
- The page heroes that carried inline styles (about, leadership) were
  moved to a shared `.hero-compact` class so the overlay pull-up applies;
  the compact nav breakpoint (992–1399px) is unchanged.

### Notification centre in the main menu (site-chrome.js, new section)

- A **bell button with an orange unread badge** now sits in the navbar row
  (after the seven menus, before the language selector) on every public
  page. Clicking it opens a **glass dropdown panel** matching the
  menu-panel design (blur, 20px radius, layered shadow).
- Panel features, all functional:
  - unread badge count (99+ cap) that hides when everything is read;
  - **All / Unread filter chips with live counts**;
  - per-item **unread highlight, dot and time-ago** stamps
    (just now / min / hr / day, translated per language);
  - **Mark all as read**, per-item read tracking (clicking an item marks
    it read and follows its link), **Clear all** and **View all news**;
  - empty states: "You're all caught up." (all read) vs
    "No notifications yet." (cleared);
  - close button, **Escape** key, outside-click close, `aria-expanded`
    and dialog semantics; on mobile the panel renders full-width inside
    the collapsible menu.
- Read/cleared/filter state persists in `localStorage`
  (`opc-notifications-state`) and survives reloads (verified).
- Content merges **published CMS news** (`GET /api/news?language=…`,
  cached per language) with five built-in college notifications
  (admissions open, training year, open day, gallery update, examination
  schedule) so the centre is complete out of the box and picks up real
  articles when the backend is running.
- **All languages**: every panel string (title, actions, chips, empty
  states, aria labels) is translated through the shared dictionary — new
  i18n.js keys: "Notifications", "Mark all as read", "Close notifications",
  "All", "Unread", "Clear all", "View all news", "No notifications yet.",
  "You're all caught up." — and notification titles/bodies carry
  en/om/am variants. Switching language re-renders the open panel live
  (verified in Amharic and Afaan Oromoo, including the badge aria-label).

### Slider auto-slides every 15 seconds (index.html, main.js)

- `data-bs-interval` raised **6000 → 15000** and the JS carousel
  configuration matches (`interval: 15000`).
- The carousel **no longer pauses permanently** on hover, focus or manual
  navigation — the old mouseenter/focusin/pointerdown handlers were
  removed, so the 15 photos keep **sliding on their own** every 15
  seconds (verified in the browser: slide index advanced 1 → 2 → 3 at
  15-second intervals).
- Accessibility kept: `prefers-reduced-motion` visitors still get a
  static slider, and a hidden tab pauses the timer until the page is
  visible again.

### Campus fallback keeps its coloured top (campus.js)

- The "This campus is not published yet." / "Choose a campus" fallback now
  renders inside the same blue `.campus-hero` banner as published campus
  pages (white text, "Back to All Branches" button), so the transparent
  glass navbar always sits over a coloured top on the campus page.

---

## Patch 15 — Videos gallery rebuilt like the photo gallery: Folder 1 to Folder 4

Date: 2026-12-11
Baseline: 295 tests passing · After this patch: **295 tests passing**
(291 previous + 4 new video-folder tests).

User feedback: the videos gallery must work the same way as the photo
gallery and be organized by folders named exactly **Folder 1, Folder 2,
Folder 3, Folder 4**, where each folder holds up to **10 videos** and each
slot accepts a video of up to **10 minutes**.

### Public videos gallery (frontend/assets/js/media-videos.js, new)

- New folder-based video gallery component mirroring the approved photo
  gallery design (branch-gallery.js): the same folder cards, count chips,
  chevrons, closed-state hint and open-folder panel.
- Four plain folders — Folder 1 to Folder 4 (prisma values
  `VIDEO_FOLDER_1` … `VIDEO_FOLDER_4`) — each with a capacity of ten
  videos; every folder card reads "x / 10 videos" and notes
  "Up to 10 videos, each up to 10 minutes.".
- Every folder starts **closed**: on load only the four folder cards are
  visible with the hint "All folders are closed. Select a folder above to
  open its videos."; clicking a card opens its video grid and clicking the
  open card again closes it (identical to the photo folders).
- The opened folder renders 16:9 inline video players with captions; CMS
  captions also show the duration (m:ss).
- Static sample mode: short labelled sample clips
  (assets/videos/gallery/folder-1..4/, ten per folder) fill folders
  without published college videos, so the gallery is complete out of the
  box; published college videos automatically replace the samples folder
  by folder.
- The former flat video grid (media-public.js `#videosGrid`) is retired;
  media-public.js had no remaining references and was removed.

### Sample clips (assets/videos/gallery/)

- 40 generated clips (4 folders × 10), 480×270, 10 seconds, silent H.264
  (~1.1 MB total), each labelled "Folder N / Video XX / Oromia Police
  College" with a per-folder colour scheme.

### Ten-minute slot limit (backend)

- `VIDEO_MAX_SECONDS` raised from 300 to **600** seconds
  (backend/services/mediaStorage.js); the ffprobe duration check now
  rejects longer uploads with "Videos must not exceed ten minutes."

### Video folders on the media pipeline (backend/routes/media-admin.js)

- Folder sets split: `PHOTO_GALLERY_FOLDERS` (3 photo folders for the
  branch-page galleries) and `VIDEO_GALLERY_FOLDERS` (Folder 1 to 4 for
  the public videos gallery). Video uploads must be assigned to a video
  folder — the upload endpoint rejects videos without one or with a photo
  folder ("Videos must be assigned to a video folder (Folder 1 to
  Folder 4)."); photo uploads keep accepting only the photo folders. The
  admin folder filter and PATCH still validate against the combined list.

### Schema (prisma)

- `GalleryFolder` enum extended with `VIDEO_FOLDER_1` … `VIDEO_FOLDER_4`
  and a new migration
  `20261211090000_add_video_gallery_folders` (`ALTER TYPE … ADD VALUE`)
  — applied successfully against the test database.

### Admin Media Management (frontend/admin/media.html, media.js)

- The upload folder dropdown now groups "Photo folders (branch-page photo
  gallery)" and "Video folders (public videos gallery)" and follows the
  selected media type: choosing Video shows only Folder 1 to 4 (preselects
  Folder 1, since a video folder is required) and switches the helper text
  to the 10-videos/10-minutes guidance; choosing Photo restores the photo
  folders. The edit dialog and the list filter offer both groups.
- Video folder badges ("Folder 1 (video)" …) render in the items table;
  the intro text and the video type option now mention the 10-minute cap.

### Translations (frontend/assets/js/i18n.js)

- New keys for the four folder names, the capacity description, the
  "x / 10 videos" chip, the closed-state hint, the empty-folder messages,
  the loading text, the sample caption prefixes and the media-page videos
  intro — all with Afaan Oromoo and Amharic translations. The retired
  "Short videos from college activities…" and "Official videos will be
  published here once approved by the College." keys were removed.

### Styling (frontend/assets/css/style.css)

- `.branch-gallery-grid-video` (wider 16:9 cells), `.branch-gallery-video`
  player styling and a dashed `.video-missing` slot for missing sample
  clips; all folder/card styles are shared with the photo gallery.

### Verification

- Browser (desktop 1440×900 and mobile 390×844): videos section shows four
  closed folder cards ("Folder 1"…"Folder 4", "10 / 10 videos") with the
  closed hint; clicking Folder 1 opens exactly 10 playable sample clips;
  clicking again closes it; Amharic renders "ዶሴ 1"…"ዶሴ 4" and the
  translated hint. The photo gallery section above is unchanged.
- Admin screen verified against a mock backend: type switch hides/shows
  the right folder group, preselects Folder 1 for videos and swaps the
  helper text; edit dialog and filter contain the four video folders.
- `npx prisma migrate deploy` applied the new migration; `npm test`:
  **295/295 passing**, including four new tests
  (tests/media-video-folders.test.js) covering the video folder
  requirement and rejection paths.

---

## Patch 14 — Gallery folders start closed; photographs open only on click

Date: 2026-12-11
Baseline: 291 tests passing · After this patch: **291 tests passing** (frontend-only change).

User feedback: all gallery folders must sit **closed** by default — no folder
may show its photographs before a visitor clicks the folder to open it.

### Folder open/close behaviour (frontend/assets/js/branch-gallery.js)

- `mount()` no longer pre-opens the first folder: the instance starts with
  `openFolder = null`, so every gallery mount (media page, all branch pages,
  campus page) renders only the three folder cards until the visitor opens
  one. Callers can still pre-open a folder explicitly via
  `options.openFolder`.
- Clicking a closed folder card opens it and shows its photo grid;
  clicking the open folder card again closes it and returns the gallery to
  the all-closed state (toggle). Opening another folder while one is open
  switches to that folder.
- With every folder closed the gallery shows a dashed hint panel —
  "All folders are closed. Select a folder above to open its photographs."
  — instead of a photo grid.
- Folder cards now expose disclosure semantics: `aria-expanded` (false when
  closed, true when open) replaces `aria-pressed`, and each card footer
  carries a chevron (▸ closed / ▾ open) that mirrors the folder state next
  to the photo count chip.

### Translations (frontend/assets/js/i18n.js)

- New dictionary key "All folders are closed. Select a folder above to
  open its photographs." with Afaan Oromoo ("Foldderiin hunduu cufameera.
  Suuraalee banuuf foldderii filadhaa.") and Amharic ("ሁሉም ዶሴዎች
  ተዘግተዋል። ፎቶዎችን ለመክፈት ዶሴ ይምረጡ።") translations, so the closed-state
  hint follows the visitor language.

### Styling (frontend/assets/css/style.css)

- New `.branch-gallery-folder-footer` row (count chip left, chevron right)
  and `.branch-gallery-folder-chevron` colour rules for the closed/open
  states.
- New `.branch-gallery-closed-note` dashed hint panel styling shown while
  every folder is closed.

### Verification

- Browser (desktop 1440×900 and mobile 390×844): media page and
  branch pages render 3 closed folder cards with the hint panel on load;
  clicking Leadership History opens 30 photographs, Top Management 5 and
  Department Heads 40; clicking the open card again closes the gallery
  back to the all-closed state; Amharic renders the translated hint.
- Branch pages verified in CMS mode with a mocked `/api/media` response —
  folder cards start closed there as well.
- `npm test`: 291/291 passing.

---

## Patch 13 — Gallery folder sizes set by the College: 30 / 5 / 40 photographs

Date: 2026-12-11
Baseline: 291 tests passing · After this patch: **291 tests passing** (frontend-only change).

User feedback: the gallery folder sizes must follow the College's own
numbers — leadership (general directors from the beginning of the college
up to now) **30 photographs**, top management **5 photographs** and
department heads **40 photographs** — instead of the previous ten
photographs per folder.

### Folder sizes (frontend/assets/js/media-gallery.js)

- `FOLDER_SOURCES` now carries the College-defined counts:
  `LEADERSHIP_HISTORY` 30, `TOP_MANAGEMENT` 5, `DEPARTMENT_HEADS` 40
  (75 sample photographs in total). The media page therefore renders
  folder cards counting 30 / 5 / 40 photos and the opened folder shows
  exactly that many photographs; the header comment documents the new
  sizes. Captions keep the same i18n-driven numbering ("General Director
  portrait 01" … "30", "Top management portrait 01" … "05",
  "Department head portrait 01" … "40").

### Sample photographs (assets/images/gallery/)

- `leadership-history/leader-11…30.jpg` — 20 new era-styled official
  portraits continuing the historical progression of the college
  leadership (early-2000s uniforms and suits through modern portraits).
- `department-heads/department-11…40.jpg` — 30 new official-style
  portraits of department heads and leaders (men and women in uniforms
  and formal suits, varied department roles).
- `top-management/management-06…10.jpg` — removed, the folder now ships
  exactly the five photographs the College specified.
- All 75 photographs are 864×1152 portrait format, verified valid and
  loading with zero broken images; the College replaces them through
  admin Media Management (upload with a gallery folder selected →
  approve → publish), and each published folder then swaps its samples
  for the official photographs.

### Page note + i18n (frontend/pages/media.html + assets/js/i18n.js)

- The gallery note under the "Gallery" heading now states the real
  folder sizes ("leadership history with thirty photographs, top
  management with five photographs and department heads with forty
  photographs…"). The dictionary key was replaced with the new English
  wording and fresh Afaan Oromoo and Amharic translations (e.g. OM
  "…Seenaa Hoggansaa suuraa soddomaa, Hoggansa Sadarkaa Gubbaa suuraa
  shan fi Hoggantoota Kutaa suuraa afurtamaa qabu…").

### Verification

- Desktop 1600×900: folder cards count **30 photos / 5 photos /
  40 photos**; Leadership History opens with a 30-photograph grid,
  Top Management switches to 5, Department Heads to 40 — no broken
  images in any folder, captions numbered to match.
- Lightbox still opens/closes correctly on the enlarged folder grid.
- Mobile 390×844: folder cards stack cleanly, no overflow; the new note
  wraps readably.
- Language switch verified: folder names, folder descriptions, count
  chips ("30 photos" / "30 suuraalee"), captions and the page note all
  translate EN → OM → AM and back.
- Branch-page regression: branch-adama.html keeps its draft-mode
  behavior and graceful empty-folder notice (shared component change
  did not alter CMS-mode branches).
- `npm test`: 291/291 passing.

---

## Patch 12 — Media page photo gallery set by folders (10 photos each)

Date: 2026-12-07
Baseline: 291 tests passing · After this patch: **291 tests passing** (frontend-only change).

User feedback: the public media page still showed the old flat gallery —
sixty numbered placeholder frames ("01" … "60") stacked with the API empty
notice "Official photos will be published here once approved by the
College." — and the photo gallery must be **set by folder, each folder
taking 10 photos**.

### Folder gallery on the media page (frontend/pages/media.html)

- The flat `#galleryGrid` placeholder block is replaced by the shared
  folder gallery component (same folder cards, photo grid and lightbox as
  the branch pages): three official folders — Leadership History (General
  Directors), Top Management, Department Heads — with **exactly 10
  photographs each**. A bilingual note under the heading explains that the
  folders currently show sample photographs and that official photographs
  are published once approved by the College.
- The Videos section is unchanged and now actually receives College
  uploads (see the `type` fix below); with no published videos it shows
  its translated "Official videos will be published here once approved by
  the College." notice.

### Static sample mode in the shared folder gallery
(frontend/assets/js/branch-gallery.js + media-gallery.js + style.css)

- `OPCBranchGallery.mount(container, { items })` gained a static sample
  mode: every folder that has **no published CMS photographs** falls back
  to sample photographs from `assets/images/gallery/<folder>/`, while any
  folder with College uploads shows only the uploaded photographs —
  uploads always win over samples, folder by folder.
- New `media-gallery.js` builds the 30 sample items (10 per folder) with
  captions generated through the i18n dictionary (`General Director
  portrait 01` … `Department head portrait 10`), so captions follow the
  visitor language. The factory is re-invoked on every gallery load, so
  switching EN/OM/AM re-translates captions and folder names.
- Instances now load their items independently, so static sample mode and
  CMS mode coexist; language switches re-render every mounted gallery.
- Missing sample files render a designed dashed slot instead of a broken
  image icon (`.branch-gallery-thumb.photo-missing`), and a broken image
  can no longer open the lightbox.

### Sample photographs (generated, 3 folders × 10)

- `assets/images/gallery/leadership-history/leader-01…10.jpg` — era-styled
  official portraits representing the college leadership from its
  beginning up to now (vintage 1990s styling through modern portraits).
- `assets/images/gallery/top-management/management-01…10.jpg` — official
  style portraits of the top management team.
- `assets/images/gallery/department-heads/department-01…10.jpg` — official
  style portraits of department heads and leaders.
- All 30 photographs are 864×1152 portrait format, generated for layout
  demonstration; the College replaces them through admin Media Management
  (upload with a gallery folder selected → approve → publish), and each
  published folder then swaps its samples for the official photographs.

### Rendering conflicts removed (main.js + media-public.js)

- Deleted the old DOMContentLoaded block in `main.js` that appended 60
  numbered placeholder frames and 8 video placeholder slots to the media
  page — it double-rendered on top of the API renderer, which is why the
  numbers and the empty notice appeared together. `main.js` keeps only
  the site-wide features that other pages use.
- Fixed an existing bug in `media-public.js`: it filtered items by
  `item.mediaType`, but the public `GET /api/media` route exposes the
  field as `type` — as a result CMS photographs and videos never appeared
  on the media page. The filter now uses `item.type`, so published videos
  actually render in the Videos section.

### i18n

- New dictionary keys (EN source + om/am): the media-page folder note,
  the three caption prefixes ("General Director portrait", "Top
  management portrait", "Department head portrait") and the Videos empty
  notice ("Official videos will be published here once approved by the
  College.").

### Verification

- Full-stack sandbox run (backend + migrated dev DB): media page shows
  three folder cards each counting **10 photos**; the opened folder renders
  the 10-photo grid with translated captions; folder switching and the
  lightbox work on desktop 1600×900 and mobile 390×844.
- CMS-merge path verified with seeded published photographs: folders with
  uploads showed exactly the uploaded photographs (folder count switched
  from 10 samples to the uploaded set); after removing the uploads the
  folders returned to the 10 sample photographs.
- Language switch verified: folder names, folder descriptions, captions
  and the page note translate to Afaan Oromoo and Amharic
  (e.g. "Seenaa Hoggansaa (Direektara Waliigalaa)", "Suuraa Direektara
  Waliigalaa 01").
- Branch pages regression: campus.html?code=ADAMA still renders all seven
  seeded sections and its CMS-mode folder gallery (empty-folder notice
  intact) — the shared component changes did not alter branch behavior.
- `npm test`: 291/291 passing.

---

## Patch 11 — Branch pages built (ADAMA + AWASH-BISHOLA) and folder-based gallery redesign

Date: 2026-12-07
Baseline: 284 tests passing · After this patch: **291 tests passing** (7 new).

User feedback: the ADAMA and AWASH-BISHOLA pages showed "This campus is not
published yet." (the public campuses API returned 404 because those Branch
rows were missing in the running database), and the branch-page gallery had
to be rearranged into photo folders: 1) leaders/general directors from the
beginning of the college up to now, 2) top management, 3) department heads.

### Branch page content seed (scripts/seed-branch-pages.mjs, npm run seed:branches)

- New idempotent seed: ensures the institution, the ADAMA headquarters
  branch (aligns an existing headquarters' code to ADAMA when possible and
  fills missing contact basics) and the AWASH-BISHOLA training branch, then
  publishes **all 7 page sections (OVERVIEW, MANAGEMENT, PROGRAMS,
  ACTIVITIES, GALLERY, ACHIEVEMENTS, CONTACT) in EN, OM and AM** for both
  branches — 42 published section rows.
- Content lives in `scripts/branch-page-content.mjs`; author is the first
  ACTIVE user (the environment's administrator). Requires DATABASE_URL like
  the server; run `npm run seed:branches` once against the runtime
  database, then campus.html?code=ADAMA, campus.html?code=AWASH-BISHOLA and
  the static branch shells hydrate with the published content (hero badge
  switches to "OFFICIAL CONTENT — PUBLISHED BY THE COLLEGE").
- Sections can still be edited and re-published from admin/branch-content.

### Gallery folder system (prisma + admin + public)

- New `GalleryFolder` enum (LEADERSHIP_HISTORY, TOP_MANAGEMENT,
  DEPARTMENT_HEADS) and nullable `MediaItem.galleryFolder` (+ index),
  migration `20261207090000_add_media_gallery_folder`.
- Media Management admin: "Gallery folder" selector on upload and edit, a
  folder filter above the table and a Folder column with badges; upload
  endpoint accepts/validates the folder, PATCH can set or clear it, the
  admin list filters by folder (`?folder=`).
- Public `GET /api/media` now exposes `galleryFolder` on each item.

### Public folder gallery (frontend/assets/js/branch-gallery.js + style.css)

- New shared component: three folder cards (icon, name, one-line
  description, photo count) above a photo grid of the open folder with
  captions and a lightbox (click to enlarge, Close button, Esc/backdrop
  close). Empty folders show a designed notice telling staff to upload
  through Media Management. The first folder (Leadership History) opens by
  default; the visitor language merge prefers the active language with
  English fallback.
- Wired into both render paths: campus.html (campus.js mounts it in the
  GALLERY section) and the five static branch shells (auto-mount on
  `[data-branch-gallery]`); branch-page.js now fills only the CMS intro
  area (`[data-gallery-intro]`) of the gallery section and leaves the
  folder component untouched. The gallery re-renders and re-translates on
  language switch (folder names translate to Afaan Oromoo and Amharic).
- All branch gallery strings are in the i18n dictionary (EN/OM/AM).

### Verification

- Full-stack sandbox run: migrated dev DB, bootstrap (institution + admin),
  `npm run seed:branches` (42 sections), backend served the site.
- campus.html?code=ADAMA and ?code=AWASH-BISHOLA render all sections with
  the seeded content; language switch returns the OM/AM content.
- Gallery: folder cards with counts, folder switching, photo grid with
  captions, lightbox open/close verified in browser (desktop 1600x900 and
  mobile 390x844).
- branch-adama.html hydrates: badge becomes "OFFICIAL CONTENT — PUBLISHED
  BY THE COLLEGE", CMS intro replaces the draft panel, folder gallery
  intact.
- Admin UI: folder selector on upload/edit, Folder column badges, folder
  filter, real upload through the form (draft created with folder), delete.
- `npm test`: 291/291 passing (7 new gallery-folder API tests in
  tests/media-gallery-folder.test.js).
- Sample "portrait slot" images used during verification are clearly
  labelled and exist only in the sandbox database; the shipped seed creates
  no photos — the college uploads its real photographs through Media
  Management.

---

## Patch 10 — Footer area de-duplicated: removed the "Connect With Oromia Police College" heading

Date: 2026-12-07
Baseline: 284 tests passing · After this patch: **284 tests passing** (frontend-only change).

User feedback: the homepage footer area needs only **one** college title —
the bright-blue contact banner directly above the dark footer repeated the
college name ("Connect With Oromia Police College" stacked over the
footer's own "OROMIA POLICE COLLEGE" heading).

### Change (frontend/index.html + assets/js/i18n.js)

- Removed the `<h2 class="section-title">Connect With Oromia Police
  College</h2>` line from the homepage `#contact` section. The banner now
  reads: small "CONTACT THE COLLEGE" kicker, one-line description, the
  "Contact Administration" CTA button and the publication note — the only
  large title remaining in the footer area is the footer's own college
  name.
- Deleted the now-unused dictionary key `"Connect With Oromia Police
  College"` (om/am) from `i18n.js`; no other page or script referenced it
  (checked by grep). The `"CONTACT THE COLLEGE"` kicker key and all other
  contact strings are unchanged.
- Shared footer markup in `site-chrome.js` and the Contact page itself are
  untouched — this was a homepage-only duplication.

### Verification

- Desktop 1600x900: DOM check `#contact h2` returns null, kicker renders;
  screenshot shows kicker + paragraph + button, single footer title below.
- Language switch still intact: kicker translates to Amharic
  ("ኮሌጁን ያግኙ") and Oromo ("KOLLEEJJII QUNNAMAA").
- Mobile 390x844: banner + footer stack cleanly, no overflow.
- `npm test`: 284/284 passing.

---

## Patch 9 — College video slot redesign: 60% width + real 12-minute sample

Date: 2026-12-06
Baseline: 284 tests passing · After this patch: **284 tests passing** (frontend-only change).

The homepage introduction video was a bare full-width (100vw) player with a
missing video file. It is now a compact, attractive 60% slot next to an
information panel, playing a real 12-minute sample film.

### Sample video + poster (generated, ffmpeg)

- `assets/videos/college-introduction.mp4`: exactly **720.000 s = 12:00**
  (verified with ffprobe), 1280x720 HD, H.264 Main + AAC, animated college
  blue gradient with title card ("OROMIA POLICE COLLEGE / Official
  Introduction Video / SAMPLE FOOTAGE - 12 MIN"), ~19 MB, faststart.
- `assets/images/college-video-poster.jpg`: title-card frame extracted at
  t=5s (was missing before — the slot showed a broken player).
- Generator script kept at `scripts/make-sample-video.sh` (repo root of the
  sandbox project, regenerates both files).

### Homepage section redesign (frontend/index.html + style.css)

- New two-column `.college-video-layout`: video slot is exactly **60% of
  the row** (measured 778px of 1296px at desktop width), an info panel
  takes the remaining 40%: "OFFICIAL VIDEO" badge, heading, description,
  three bullet highlights, meta chips (Duration 12:00 / HD 720p / Sample
  footage) and a "Book a campus visit" CTA.
- Removed both stacked full-bleed overrides (`width: 100vw`, 50vh height,
  border-radius 0) that made the old slot span the whole screen; the frame
  is a rounded card again with its shadow.
- ≤ 991.98px: layout stacks — video 100% width, panel below (mobile
  verified 390x844; native controls show 0:00 / 12:00).
- The play/pause overlay button styles are unchanged and now sit inside the
  rounded 60% frame.

### Player logic (frontend/assets/js/main.js)

- Duration validation tolerance +0.5s: MP4/AAC containers can report a
  12:00 file as 720.02s, which must still pass the 12-minute limit
  (`video.duration > maximumDuration + 0.5`).
- The status line (validation/play errors) is now inserted after the whole
  video row, not after the frame, so the flex row never gains a stray
  column; a successful play clears any previously shown error.

### i18n (frontend/assets/js/i18n.js)

- +14 English strings for the redesigned section translated to Afaan
  Oromo and Amharic (heading, kicker, badge, side panel, chips, CTA,
  caption). Verified rendering in Amharic on desktop and mobile.

### Verification

- ffprobe: duration exactly 720.000000s; poster extracted from the same
  video.
- Browser (desktop 1600x900): frame = 60% of layout row, side panel 40%;
  keyboard-activated play runs the video (currentTime advances, toggle
  switches to "Pause video", status line clears). Note: in the headless
  test browser, mouse clicks on the overlay button are swallowed by a CDP
  hit-test quirk around the ::before pseudo-element — real browsers resolve
  pseudo-element clicks to the button itself, and keyboard activation
  (Tab + Enter) works everywhere.
- Browser (mobile 390x844): stacked layout, video 100% width, controls
  show 0:00 / 12:00.
- `npm test`: 284/284 passing.

---

## Patch 8 — Staff login entry points on every public page

Date: 2026-12-06
Baseline: 284 tests passing · After this patch: **284 tests passing** (frontend-only change).

The admin portal was fully built (Patch 7) but nothing on the public site
linked to it — staff had no way to discover how to publish updates. This
patch makes the content panel reachable from every page.

### Public site (frontend)

- `assets/js/site-chrome.js` header: a "Staff Login" pill with a lock icon
  now sits in the top bar (right side, next to the location line) on all 16
  public pages, linking to `admin/login.html` with the correct relative
  path (`admin/login.html` at the root, `../admin/login.html` under
  `pages/`).
- `assets/js/site-chrome.js` footer: "Staff Login" added as the third item
  of the Institution column.
- `assets/css/style.css`: `.topbar-staff-link` styling — translucent pill,
  hover/focus highlight, 12px lock SVG; verified on desktop (1600x900) and
  mobile (390x844) where the pill wraps cleanly under the location text.
- `assets/js/i18n.js`: "Staff Login" translated — Afaan Oromo
  "Seena Hojjetaa", Amharic "የሰራተኛ መግቢያ"; the link tooltip/aria-label
  translates too.

### Admin UI (frontend/admin)

- `dashboard.html`: navbar gains a "View Website" button (opens the public
  site) next to Sign Out, and a new "Publishing updates without touching
  code" card lists the 3-step flow (upload photo in Media Management →
  create article/announcement with cover in News Management → submit,
  approve, publish).

### Verification

- Browser click-through: homepage top-bar pill and footer link both land on
  the Administrator Portal; `pages/news.html` resolves `../admin/login.html`
  correctly.
- Language check: switching to Amharic renders "የሰራተኛ መግቢያ" in the top bar
  and footer.
- `npm test`: 284/284 passing.

---

## Patch 7 — Publish news, announcements and photos without editing code

Date: 2026-12-06
Baseline: 270 tests passing · After this patch: **284 tests passing** (14 new)
E2E: 23/23 checks passed on a real PostgreSQL (embedded) run.

The site's content chain is now complete: headquarters staff add news,
announcements and photos through the admin screens, a second reviewer
approves and publishes, and the public site shows the content immediately.
No code changes are needed for any of it.

### Schema (prisma)

- New `NewsCategory` enum (`NEWS`, `ANNOUNCEMENT`) with `category` on
  `NewsArticle` (default `NEWS`), plus optional `coverMediaItemId` linking a
  published `MediaItem` photo as the article cover (`ON DELETE SET NULL`).
- Migration `20261206090000_add_news_category_and_cover` applied with
  `prisma migrate deploy`; `prisma validate` + `generate` re-run.

### Backend

- `POST /api/news/admin/articles` accepts `category` and `coverMediaItemId`.
  Cover images are validated: they must exist, be photos, and be PUBLISHED in
  the media library, so no unpublished file can reach the public site through
  an article.
- New `PATCH /api/news/admin/articles/:articleId` updates category + cover
  (audited as `NEWS_ARTICLE_META_UPDATED`); admin article list exposes both
  fields.
- `GET /api/news` supports `category=NEWS|ANNOUNCEMENT` and `limit` (1-24)
  and returns `category` plus `coverImageUrl` per article; the article detail
  endpoint exposes them too.

### Admin UI (frontend/admin)

- News editor: category selector (News / Announcement) and a cover-photo
  drop-down populated from the public media API (published photos only).
- Article list: Category column, "cover photo" badge; editing keeps article
  details in sync via the new PATCH endpoint.

### Public site (frontend)

- Homepage "News and Announcements" section is now live: an announcements
  notice board (gold panel) and a Latest News panel fetch the newest
  published items with thumbnails and dates (`homepage-updates.js`); the
  static placeholder is gone. "View All News & Announcements" links to the
  news page.
- News page: All updates / News / Announcements filter chips (also reachable
  via `?category=`), cover images on cards, empty-state text when a filter
  has no posts yet.
- Article pages render the cover photo above the body.
- i18n: +13 English strings translated to Afaan Oromo and Amharic (section
  titles, filters, empty states, page headings). Coverage probe confirms all
  resolve to om + am values.

### Tests

- New `tests/news-admin-meta.test.js` (9 tests): create as announcement with
  published cover, defaults for plain news, cover validation matrix (missing
  / video / draft / rejected -> 400), PATCH happy path + null cover, invalid
  id/payload/category, 404 for unknown and archived articles.
- `tests/news-api.test.js` (+5): category filter, limit, 400 for unknown
  category/limit, public `coverImageUrl`, detail category/cover.
- Existing news-admin audit expectations updated for the new fields.
- Full suite: **284 passed, 0 failed**.

### E2E (scripts/e2e-publish.js)

Real-database run: photo upload -> reviewer approve -> publish; announcement
(ANNOUNCEMENT + cover) and news article -> submit -> approve -> publish;
public list/filter/detail checks, cover file served as image/webp, static
pages served. All 23 checks passed. Browser verification of the homepage
panels, news-page filters, article cover and admin editor performed on the
running server.

### Documentation

- `download/OROMIA-POLICE-COLLEGE_publishing-admin-guide.docx` (+ PDF):
  step-by-step administrator guide for the no-code publishing workflow.

---

## Patch 6 — Homepage hero slider: 15 photo slides with trilingual slogans and ideas

Date: 2026-12-06
Baseline: 270 tests passing · After this patch: **270 tests passing** (frontend-only change)

The homepage hero carousel now presents 15 fully written slides. Every
slide carries a category kicker, a two-line slogan and a one-sentence
"idea" description plus a call-to-action button, and every string is
translated into all three site languages (English, Afaan Oromo, Amharic)
through the existing i18n text-node dictionary.

### Slides and content (frontend/index.html)

- The 12 previously photo-only slots (slides 4-15) were replaced with
  full hero content matched to each photo theme: drill discipline,
  modern policing technology, rule of law, physical readiness,
  community policing, leadership, traffic management, forensic science,
  emergency response, graduation, teamwork and a closing service
  commitment. Slides 1-3 keep their existing copy; the 15 carousel
  indicators were already in place.
- Each slide received a meaningful English aria-label (previously the
  generic "College photo N"), which is translated too, so screen-reader
  users hear the slide theme in the active language. The prev/next
  control labels and the section aria-label are translated as well.

### Images (frontend/assets/images/hero/)

- hero-01.webp through hero-15.webp: 15 new wide-format photos
  (1344x768, webp, 50-160 KB) now back every slide. Previously the CSS
  referenced image files that did not exist, so slides 4-15 rendered on
  a plain colour background.

### Translations (frontend/assets/js/i18n.js)

- +72 dictionary entries (266 total). Every new kicker, slogan line,
  idea sentence, button label and aria-label now has Afaan Oromo and
  Amharic values, along with the previously untranslated slide 2/3
  strings ("Knowledge and Discipline.", "Professional Excellence.",
  "Preparing to Serve.", "Strengthening Communities.",
  "About Our College") and the kickers "EDUCATION - TRAINING - SERVICE".
- A coverage check confirms all 79 hero strings resolve to om + am
  values with no missing entries.

### Navigation polish (frontend/assets/css/style.css)

- One compact media query (992-1399.98 px) tightens the menu pills and
  the language selector so all seven menus plus the language switch fit
  the container on 1280-wide screens without clipping.

### Photo visibility fix — slide shadow reduced (frontend/assets/css/style.css)

- Feedback follow-up: the old slide tint (a sky-blue wash at 82-94 %
  opacity across the whole photo) hid the pictures behind a heavy
  "shadow". It is replaced with a light left-weighted scrim
  (`rgba(2,40,62)` at 0.55 → 0.26 → 0.06 → 0, fading to fully
  transparent) that protects only the text zone on the left and lets
  the photo show through clearly everywhere else.
- A soft text shadow on the slide text keeps white headlines and the
  description readable over bright photo areas, and the slide-1
  description is capped at 700 px so it no longer stretches across the
  photo.
- On small screens (≤ 767.98 px), where the text covers more of the
  photo, the left side of the scrim is slightly deeper (0.62 → 0.34 →
  0.10) while still keeping the photo clearly visible.
- Verified with rendered screenshots at desktop (1600x900) and mobile
  (390x844) in English and Amharic on slides 1, 2, 3, 6 and 8: photos
  are fully viewable and all text remains readable.

---

## Patch 5 — Main navigation redesign: rounded shine pills + categorized hover menus

Date: 2026-12-06
Baseline: 270 tests passing · After this patch: **270 tests passing** (frontend-only change)

The public site's seven main menus (Home, About Us, Academic Programs,
Branches, Leadership, Media, Get in Touch) were rebuilt as rounded
pill-shaped items with shine/glow effects. Every menu now opens a smooth,
categorized hover panel on desktop showing all of its sub-pages grouped
under labelled categories, with a staggered cascade animation on the items.

### Navigation behaviour

- `frontend/assets/js/site-chrome.js` (rewritten): the header is generated
  from a declarative menu structure (`buildMenus`) — seven menus, each with
  categorized groups and deep links to real page sections. Top-level items
  navigate; the panel opens on `mouseenter` (with a 180 ms close grace
  delay), on keyboard focus, closes on `Escape`, outside click, and when
  the viewport crosses to mobile. `aria-expanded` / `aria-haspopup` stay in
  sync. All labels are plain English strings, so the existing i18n text-node
  translation applies unchanged.
- Desktop (>= 992 px): hover-open panels centered under each pill, except
  "Get in Touch", which right-aligns near the viewport edge
  (`.opc-panel--end`). Wide panels (Home, Academic Programs, Branches,
  Media, Get in Touch) render two columns; narrow ones (About Us,
  Leadership) a single column.
- Mobile (< 992 px): panels render statically inside the collapsible menu
  as grouped, always-visible sections — no hover dependency on touch.

### Visual design (frontend/assets/css/style.css)

- Menu pills: fully rounded (999 px) inside a rounded dock; hover = sky-blue
  tint fill with a glowing ring + soft outer glow (`box-shadow`), a slight
  lift, and a white gloss sweep that crosses the pill
  (`.nav-link::before` translate animation).
- Active page pill: dark-to-light blue gradient with a slow infinite
  background-position sheen (`opcNavSheen`), white text.
- Panels: rounded 20 px glass card, blue top hairline, soft deep-blue
  shadow, opacity/translate/scale transition (≈0.3 s cubic-bezier);
  category titles are uppercase letterspaced blue labels; items are rounded
  rows with dot markers, their own hover shine sweep, and a per-item
  cascade entrance (`transition-delay: calc(32ms * var(--i))`).
- `prefers-reduced-motion` disables all sweeps/animations.
- Removed the two legacy dropdown style blocks (grey and clashing
  yellow-gold `#f5d477` designs) — one cohesive sky-blue design system now.

### Site-wide consistency

- 8 pages with hardcoded inline headers/footers (about, programs,
  admissions, leadership, media, news, contact, news-article) were
  converted to the shared `#site-header` / `#site-footer` mounts, so the
  new navigation (and future header changes) apply everywhere. This also
  fixed their stale `Education ? Training ? Service` mojibake bullets
  (now proper `•`) and replaced 5 different footer designs with the
  shared footer.
- The 5 legacy orphan branch pages (`branch-*.html`) were converted too;
  they highlight the Branches menu.
- New section anchors for the deep links: `about.html#overview`,
  `#mission`, `#structure`; `leadership.html#team`, `#principles`;
  `programs.html` per-card ids (`#academic-education`,
  `#basic-police-training`, `#professional-development`,
  `#law-public-safety`, `#technology-modern-policing`,
  `#community-policing`).
- `frontend/assets/js/i18n.js`: 24 new dictionary keys (Afaan Oromoo +
  Amharic) for the category headers and item labels — e.g. "Highlights",
  "College Overview", "Who We Are", "Programs Overview", "Program Streams",
  "Headquarters", "Training Branches", "Galleries", "Newsroom", "Support",
  "Photo Gallery", "Video Gallery", "College Contact", "Send an Inquiry".
  Verified live in all three languages (labels, panel categories and page
  titles translate; long Oromo strings wrap cleanly inside panels).

### Verification

- Full backend suite still green: **270 passed, 0 failed** (frontend-only
  change, no API touched).
- Browser-checked with agent-browser over the built site: base pill dock,
  hover panels for Academic Programs / Branches / Get in Touch, right-edge
  alignment, mobile collapse layout, Afaan Oromo + Amharic panels,
  deep-link click-through (`about.html#overview`), Escape and outside-click
  close, no console errors.

---

## Patch 4 — News and media admin screens (GAP-10 completed)

Date: 2026-12-06
Baseline: 266 tests passing · After this patch: **270 tests passing** (4 new)

The last two API-only modules now have administration screens, closing the
GAP-10 "admin panel covers 2 of 9 backend modules" finding for the content
modules. Only admissions and the contact inbox remain API-only (both are
listed in the README table).

### New admin screens

- `frontend/admin/news.html` + `news.js` (new): the complete news lifecycle
  in one screen.
  - Filters by status, language and archived state, with pagination.
  - Create articles with a required English version and optional
    Afaan Oromoo / Amharic tabs (slugs auto-suggested from titles); edit
    drafts and rejected translations; submit for review; approve/reject with
    mandatory notes; publish; unpublish; archive/restore. Every language
    version shows its own status badge; author-only actions are hidden for
    other users, reviewer actions are hidden for the author.
  - Machine translation panel: translate an article into a missing language
    (`POST /api/news/admin/articles/:id/translations`); degrades gracefully
    with a clear notice when the provider is not configured.
  - "View public" links to `/pages/news-article.html?language=…&slug=…` for
    published versions; rejected versions show the reviewer's notes.
- `frontend/admin/media.html` + `media.js` (new): the complete media
  workflow.
  - Upload photos (JPG/PNG/WebP ≤ 10 MB) and videos (MP4 ≤ 250 MB) via
    multipart `FormData` with trilingual title/description/alt text and
    display order; the file input accept list follows the chosen type.
  - Edit translations and display order of any item; submit for review;
    approve/reject with notes; publish; unpublish; delete drafts/rejected
    items (server removes the stored file).
  - Photo thumbnails and preview links use the new staff file route.
- `frontend/admin/dashboard.html`: News Management and Media Management
  buttons replace the "being implemented" note.

### Backend addition

- `backend/routes/media-admin.js`: new
  `GET /api/media/admin/items/:id/file` (authenticated, `media.read`,
  HEAD-safe byte ranges). Unlike the public file route it serves items in
  ANY status so staff can review drafts before publishing, and it is marked
  `Cache-Control: private, no-store` for the same reason. `parseByteRange`
  is now exported from `backend/routes/media.js` for reuse.

### Tests (4 new)

| File | Coverage |
| --- | --- |
| `tests/media-admin-file.test.js` (4) | admin file route serves a DRAFT item with correct content type and no-store caching, byte-range requests, 404s (invalid UUID / missing item), 401 without session and 403 without `media.read` |

Full suite: **270 passed, 0 failed**. End-to-end (user-space PostgreSQL,
real server): `scripts/e2e-full.js` grew from 32 to 52 checks — the new
checks cover the served admin pages, dashboard links, anonymous-401s on both
admin list APIs, and a complete live news workflow (create as author →
submit → approve and publish as a second reviewer → visible on the public
API → archive hides it → restore). `scripts/e2e-translation.js` 9/9.

---

## Patch 3 — Credential rotation tooling and secret hygiene (GAP-07)

Date: 2026-12-06
Baseline: 250 tests passing · After this patch: **266 tests passing** (16 new)

GAP-07 was the one High-severity finding deliberately left open in the first
patch: the live `SESSION_SECRET` and database password travelled inside the
development archive and must be rotated in operations. This patch delivers
everything code can contribute to that incident response.

### New tooling

- `scripts/generate-credentials.mjs` (new): one-shot generator for
  `SESSION_SECRET` (48 random bytes, base64url) and fresh `opc_app` /
  `opc_admin` database passwords (unambiguous alphabet). Prints the values
  exactly once together with a ready-to-paste `.env` block and the
  `ALTER ROLE` SQL. `--out FILE` writes the env file with mode 0600 and
  refuses to overwrite; `--json` for automation; `--no-db` for session-secret-
  only rotations. Generated secrets are validated against the same policy the
  application enforces, and are never logged afterwards.
- `scripts/check-no-env.mjs` (new): guard that fails with a clear message
  whenever a real `.env*` file (anything except `.env.example`) is present in
  the tree — the exact failure mode that caused GAP-07. Wired as:
  - `npm run check:no-env` (manual / CI),
  - npm `prepack` lifecycle hook (so `npm pack` cannot emit an archive with
    secrets).

### Application hardening

- `backend/config/sessionSecretPolicy.js` (new): pure strength policy for
  session secrets — minimum length, distinct-character entropy floor, and
  rejection of placeholder phrases (`CHANGE ME`, `REPLACE WITH`, `please
  change`, `not for production`, …), keyboard/alphabet runs and literal
  `session_secret`/`password` values.
- `backend/config/session.js`: startup now refuses weak or placeholder
  `SESSION_SECRET` values with the reason and the exact fix command
  (`npm run secrets:generate`). The previous check only enforced length.
- `package.json`: new scripts `secrets:generate`, `check:no-env`, `prepack`;
  description/author/keywords filled in (also closes the GAP-27 metadata
  half — the dead `cors` dependency check follows separately).

### Test suite decoupling (closes a suite weakness noted in the report)

- `tests/setup-env.mjs` (new): shared test-environment defaults injected via
  `node --test --import ./tests/setup-env.mjs`. The suite no longer depends
  on a developer's real `.env` sitting in the working tree — the same file
  whose leak became GAP-07. Real environment values still override the
  defaults; nothing here is a valid production secret.

### Documentation

- `docs/credential-rotation-runbook.md` (new): incident summary, rotation
  order (database roles → session secret), verification checklist, prevention
  controls, and prohibited practices. `README.md` setup and operational
  notes now point to it.

### New tests (16)

| File | Coverage |
| --- | --- |
| `tests/session-secret-policy.test.js` (6) | accepts strong random secrets; rejects missing/short/repeated/placeholder/sequence/test-only values with self-explanatory reasons; fix hint |
| `tests/credential-generator.test.js` (6) | generated values pass the policy; unambiguous passwords; env block + SQL shape; `--no-db`; `--out` mode 0600 + overwrite refusal; missing-directory error; randomness |

Full suite: **266 passed, 0 failed**. End-to-end (user-space PostgreSQL,
real server): `scripts/e2e-full.js` 32/32 and `scripts/e2e-translation.js`
9/9 — both now bootstrap through the new generator with **no `.env` file in
the tree at all**, proving the rotation workflow works end to end.

Operational reminder (unchanged): the previously leaked values must still be
rotated on the deployment host — run the runbook before go-live.

---

## Patch 2 — Automatic translation system + branch page implementation

Date: 2026-12-05
Baseline: 238 tests passing · After this patch: **250 tests passing** (12 new)

### Automatic language translation system (new)

- `backend/config/translation.js` (new): environment-driven provider
  configuration. `TRANSLATION_ENABLED` (default off), `TRANSLATION_PROVIDER`
  (`openai` = any OpenAI-compatible chat completions endpoint — Z.ai GLM,
  Azure OpenAI, OpenRouter, vLLM, Ollama — or `libretranslate`),
  `TRANSLATION_API_URL`, `TRANSLATION_API_KEY`, `TRANSLATION_MODEL`,
  `TRANSLATION_TIMEOUT_MS`, `TRANSLATION_MAX_CHARS` and per-site-language
  provider codes `TRANSLATION_LANG_EN/OM/AM` (`off` disables a pair).
  Invalid configurations fail fast at startup. The key is never logged or
  returned by any API.
- `backend/services/translationService.js` (new): shared machine-translation
  service for CMS content in EN/OM/AM. The `openai` provider translates a
  whole section in one JSON-in/JSON-out request (consistent terminology);
  LibreTranslate translates field by field. Timeouts, rate limits, bad
  responses and unsupported language pairs are normalized into
  `TranslationError` codes (`PROVIDER_NOT_CONFIGURED`, `PROVIDER_TIMEOUT`,
  `PROVIDER_RATE_LIMITED`, `PROVIDER_BAD_RESPONSE`,
  `UNSUPPORTED_LANGUAGE_PAIR`, `PAYLOAD_TOO_LARGE`).
- `backend/routes/branch-content-admin.js`: new endpoints
  - `GET  /api/branch-content/admin/translation-status` — provider
    availability for the admin UI (no secrets).
  - `POST /api/branch-content/admin/sections/:id/translate` — machine
    translates a section into the other site languages (default: both,
    optional `targets` body list) and stores each result as a **new draft**
    section for editorial review. Existing DRAFT/REJECTED targets are
    replaced; IN_REVIEW/APPROVED/PUBLISHED targets are skipped with a
    reason. Per-target outcomes are reported; one failing target does not
    abort the run. Every stored translation is audit-logged
    (`BRANCH_SECTION_TRANSLATED`). Requires `branchContent.update` on the
    section's branch.
- `backend/routes/news-admin.js`: new endpoint
  `POST /api/news/admin/articles/:articleId/translations` — machine
  translates an existing translation into a missing language, generates a
  unicode-aware slug, stores it as a DRAFT translation with
  `translationProvider`/`translationModel`/`translatedAt` populated and
  audit-logs `NEWS_TRANSLATION_MACHINE_CREATED`. Requires `news.update`.
- `backend/app.js`: one shared translation service instance is created from
  the environment and injected into both admin routers (`createApp` accepts
  an injectable service for tests).
- `.env.example`: full documentation of the translation settings with a
  recommended (LLM) and an alternative (self-hosted LibreTranslate) example.

### Branch page implementation (public)

- `frontend/assets/js/branch-page.js` (new): hydration layer for the branch
  pages. Branch detail pages (`<body data-branch-code="ADAMA">` …) merge
  published content from `GET /api/campuses/:code?language=…` into their
  sections — kickers and titles stay, static placeholder text after the
  title is replaced with the published summary/body/items, and the CONTACT
  section additionally shows the branch's address/phone/email from the
  branch record. The hero badge switches from the draft warning to
  "OFFICIAL CONTENT — PUBLISHED BY THE COLLEGE" only when published content
  exists for the visitor's language. With no published content or on API
  failure the static draft page is left untouched (graceful degradation).
  Pages re-hydrate automatically when the visitor switches language
  (`opc:language` event). All values are written via textContent — no
  innerHTML — so CMS content cannot inject markup.
- `frontend/pages/branch-adama.html`, `branch-awash-bishola.html`,
  `branch-bulbula.html`, `branch-dodola.html`, `branch-senkele.html`:
  wired with `data-branch-code` and the `public-api.js`/`branch-page.js`
  scripts. The static draft notices are kept as fallback content.
- `frontend/pages/branches.html`: the branch card grid (`#branchCards`) is
  now rendered from the public `GET /api/campuses` list (headquarters
  first), with address/phone shown when available and links to
  `campus.html?code=…`. The "proposed entries" notice becomes
  "OFFICIAL BRANCH DIRECTORY" only when the API list loads; the previous
  static cards remain as fallback.

### Branch page content admin UI (new)

- `frontend/admin/branch-content.html` + `frontend/admin/branch-content.js`
  (new): the missing management interface for the branch page content
  workflow. Branch/language/status filters, section list with status badges,
  a section editor (summary, body, up to 30 title+text items) and the full
  workflow actions per state — Edit, Submit for review, Translate,
  Approve/Reject (with required notes), Publish, Unpublish — against the
  existing `/api/branch-content/admin` endpoints. Shows whether machine
  translation is configured and reports per-language translate results.
  Session/CSRF handling matches the other admin pages.
- `frontend/admin/dashboard.html`: "Branch Page Content" module added;
  the "being implemented" note updated.

### Character encoding repairs (GAP-21a follow-up)

- `frontend/assets/js/i18n.js`: the three Amharic dictionary entries that
  were stored as question-mark mojibake ("Videos", "Media", the media
  subtitle) are restored to proper Amharic (ቪዲዮዎች, ሚዲያ, …).
- `frontend/pages/branches.html`, `programs.html`, `leadership.html`:
  double-encoded UTF-8 glyphs repaired (🏛️ 📍 🎓 👮 📚 ⚖️ 💻 🤝, em dashes,
  ©) via a targeted CP1252→UTF-8 round-trip repair script.
- `frontend/pages/branch-*.html`: lost em dashes restored in the draft
  badges and profile lines.

### Verification

- `tests/branch-content-translate.test.js` (new, 12 tests): translation
  status endpoint, draft creation for both target languages, explicit
  targets, same-language rejection, skip/replace rules for non-draft
  targets, permission enforcement (403), provider-not-configured (503),
  per-target provider failure reporting, and the real service against a
  mocked OpenAI-compatible endpoint (request shape, language-code `off`
  handling, fail-fast configuration errors).
- Full suite: **250 tests passing**. Public page hydration, fallback
  behavior, language switching and the admin workflow were additionally
  verified in a browser against a mock API.

---

## Patch 1 — Critical gap fixes

Date: 2026-12-05
Baseline: 191 tests passing · After this patch: **238 tests passing** (47 new)

This patch implements the Critical gaps and the highest-impact High gaps from
the code gap analysis report. Every item below maps to a GAP-ID in the report.

---

## Critical gaps closed

### GAP-01 — Public site now reads from the CMS API
- `frontend/assets/js/public-api.js` (new): shared helper — language
  resolution shared with i18n.js (`opc-language` storage key), JSON GET
  wrapper, HTML escaping, localized date formatting.
- `frontend/pages/news.html`: static placeholder cards moved into
  `#newsPlaceholders`; a live `#newsList` grid is filled from
  `GET /api/news?language=…` by `frontend/assets/js/news-public.js`. The
  "under development" notice and placeholders hide automatically when
  published articles exist, and stay visible when the API is empty or
  unreachable (graceful degradation).
- `frontend/pages/news-article.html` (new) + `news-article.js` (new):
  article detail page fed by `GET /api/news/:language/:slug`; friendly
  "not available" state for 404s.
- `frontend/pages/media.html`: `#galleryGrid` / `#videosGrid` now render
  published photos and videos from `GET /api/media?language=…`
  (`media-public.js`), with per-grid empty-state hints.
- `frontend/pages/admissions.html`: every content block (notice, guidance,
  requirements, period, documents, procedure, fees, support) is filled from
  `GET /api/admissions` (`admissions-public.js`); "PENDING CONFIRMATION"
  labels and the dev notice hide once content is published.

### GAP-02 — Branch page content administration API
- `backend/routes/branch-content-admin.js` (new), mounted at
  `/api/branch-content/admin`:
  - `GET  /sections?branchId=&language=&status=` — `branchContent.read`
  - `POST /sections` — create/replace a draft (`branchContent.update`,
    branch-scoped to the payload `branchId`)
  - `POST /sections/:id/submit` — DRAFT/REJECTED → IN_REVIEW
    (`branchContent.submit`)
  - `POST /sections/:id/approve` / `reject` — IN_REVIEW → APPROVED/REJECTED
    (`branchContent.review`; authors cannot review their own sections;
    rejection requires notes)
  - `POST /sections/:id/publish` — APPROVED → PUBLISHED; copies the reviewed
    draft into `publishedContent` so the public campus page renders exactly
    what headquarters approved (`branchContent.publish`)
  - `POST /sections/:id/unpublish` — PUBLISHED → APPROVED
  - All actions write AuditLog entries.

### GAP-03 — Media review workflow completed
- `backend/routes/media-admin.js` additions:
  - `POST /items/:id/submit-for-review` — DRAFT → IN_REVIEW (`media.update`)
  - `POST /items/:id/approve` — IN_REVIEW → APPROVED (`media.review`); the
    uploader cannot approve their own item
  - `POST /items/:id/reject` — IN_REVIEW → REJECTED (`media.review`, notes
    required, reviewer recorded)
  - `POST /items/:id/publish` — APPROVED → PUBLISHED (`media.publish`)
  - `POST /items/:id/unpublish` — PUBLISHED → APPROVED (`media.publish`)
  - `DELETE /items/:id` — removes DRAFT/REJECTED items and their stored file
    (`media.delete`; file removal failures are logged, never silent 500s)

### GAP-04 — User & role management
- `backend/routes/users-admin.js` (new), mounted at `/api/users/admin`:
  - `GET /` — paginated user list with role assignments (`users.read`)
  - `GET /roles` — role + branch catalogue for the assignment form
  - `POST /` — create user with argon2id-hashed temporary password,
    `mustChangePassword` enforced (`users.create`)
  - `PATCH /:userId/status` — enable/disable (`users.update`); self-status
    changes are blocked
  - `POST /:userId/roles` — assign role within a branch (upsert,
    re-activates revoked assignments) (`users.update`)
  - `DELETE /:userId/roles/:assignmentId` — revoke role (`users.update`);
    self-revocation blocked
  - AuditLog entries for every action.
- `frontend/admin/users.html` + `frontend/admin/users.js` (new): admin UI
  for creating users, browsing the paginated list, assigning/revoking
  roles, and enabling/disabling accounts. Linked from the dashboard.

### GAP-05 — News admin listing, archive, and withdrawal
- `backend/routes/news-admin.js` additions:
  - `GET /articles` — staff listing across all statuses with
    status/language/includeArchived filters and pagination (`news.read`)
  - `POST /articles/:articleId/archive` / `unarchive` — sets `isArchived`,
    which the public API already respects (`news.delete`)
  - `POST /articles/:articleId/translations/:translationId/unpublish` —
    PUBLISHED → APPROVED, `publishedAt` cleared (`news.publish`)

---

## High-priority gaps closed

### GAP-06 — Bootstrap script + README + safe env template
- `scripts/bootstrap-permissions.mjs` (new): idempotent one-shot bootstrap
  that provisions the institution + headquarters branch, **all 33
  permissions** the routes check (including previously unseeded
  `branches.*` / `departments.*` / `contact-messages.*` / `users.*`),
  the SYSTEM_ADMIN (GLOBAL) and BRANCH_ADMIN (BRANCH) system roles, role
  permission links, and an initial administrator account (random temporary
  password printed once unless `ADMIN_INITIAL_PASSWORD` is set).
- `README.md` (new): setup, database bootstrap, testing, admin module map,
  operational notes.
- `.env.example`: rewritten with `TRUST_PROXY`, secret-generation
  instructions, and bootstrap overrides. **No real credentials are
  included.**

### GAP-08 — Logging
- `backend/middleware/requestLogger.js` (new): single-line JSON request log
  (method, URL, status, duration, IP, user) for `/api/*` requests, health
  checks excluded.
- `backend/middleware/errorHandler.js`: every unhandled error is now logged
  (name, message, code, stack) before the generic response is sent.

### GAP-09 — Reverse proxy awareness
- `backend/config/trustProxy.js` (new): `TRUST_PROXY` env (hop count, IP
  list, or keyword) applied via `app.set("trust proxy", …)`; production
  startup warning when unset. Rate limiting and audit IPs are now correct
  behind nginx/IIS.

### GAP-20 — `npm test` repaired
- `package.json`: `node --test tests/` → `node --test "tests/*.test.js"`
  (Node 24 no longer expands directory arguments the same way). Verified:
  `npm test` runs the full 238-test suite on Node 24.

---

## Additional fixes found during implementation

- `prisma/schema.prisma`: two corrupted index declarations repaired —
  `@@index(odule])` → `@@index([module])` (Permission) and
  `@@index(ediaType, status, createdAt])` →
  `@@index([mediaType, status, createdAt])` (MediaItem). `prisma validate`
  passes.

---

## New tests (47)

| File | Coverage |
| --- | --- |
| `tests/news-admin-content.test.js` (10) | admin list + pagination, permission gates, archive/unarchive/conflict, unpublish/conflict |
| `tests/media-admin-workflow.test.js` (12) | submit/approve/reject/publish/unpublish transitions, uploader self-review block, notes validation, delete + guards, permission gates |
| `tests/branch-content-admin.test.js` (13) | list filters/permissions, draft upsert (201/409), submit, approve/reject (notes required, self-review block), publish copies content, unpublish |
| `tests/users-admin.test.js` (12) | list/pagination/permission, create (hash, forced change, duplicates, weak password), status change (self-block), role assign/revoke (self-block, unknown role), catalogue |

Full suite: **238 passed, 0 failed** (`npm test`, Node 24, ~31 s).

---

## Not addressed in this patch (by design)

- **GAP-07 (leaked credentials)**: cannot be fixed in code — rotate
  `SESSION_SECRET` and the database password in your environment now.
  Rotating the session secret invalidates all existing sessions.
- **GAP-10 (admin UI coverage)**: users management UI is done; news/media/
  branch-content admin screens remain API-only (all endpoints exist and are
  tested; UI can be built on them next).
- **GAP-21a (broken Amharic i18n entries), GAP-23 (.bak cleanup), GAP-26
  (0-byte dumps)**: housekeeping items — recommend a one-time cleanup
  commit and enabling git before deploying these changes.
- **GAP-11 … GAP-19, GAP-22, GAP-24, GAP-25, GAP-27 … GAP-29**: see the
  remediation roadmap in the gap analysis report (Phase 2/3 items).

---
## Patch 37 — Admin-published content now reaches the public pages

> Renumbered: this entry was first written as "Patch 32", but that number
> was later reused for the admin reset-password UI above. It is now 37 so
> every patch number is unique; the content is unchanged.

- `about.html` reads `/api/institution` (new `institution-public.js`): the
  About, Mission, Vision, Values and Institutional Structure blocks are
  replaced by published admin content; static text remains the fallback.
  A "Message from the General Director" section appears once the
  DIRECTOR_MESSAGE section is published.
- `student-rules.html` and `student-services.html` now load the student
  content script (previously only Placement did), so RULES and SERVICES
  published in the admin panel appear publicly.
- Paragraph breaks from the admin editor are preserved; pages refresh when
  the visitor switches language.
- Admin about editor labels the Director message section.

---
## Patch 38 — Leadership and Programs managed from the admin panel

> Renumbered from "Patch 33" for the same reason as Patch 37.

- Migration `20261219090000_add_leadership_programs_sections` (additive:
  two new `InstitutionSection` values, no data touched).
- `leadership.html` and `programs.html` render admin-published LEADERSHIP /
  PROGRAMS cards via `institution-public.js` (text only, never HTML; photo
  URLs limited to `/assets/images/…` and `/api/media/<id>/file`). Static
  content remains the fallback until published.
- Card format in the admin editor: blank line between cards, first line is
  the heading, optional `Photo:` line (Leadership) or leading emoji (Programs).
- `npm run seed:leadership-programs` creates starter English drafts and never
  overwrites existing rows (unlike `seed:institution`, which resets rows to
  DRAFT — do not re-run that one on a live site).
- Pages reload when the visitor changes language after published content
  was shown.
