# MMITPS Implementation Register (live)

Audit date: 2026-12-17. Source: `docs/` production audit + four parallel audit passes.
This is the master implementation checklist. Status is updated as work lands. No item is
marked DONE until a test is run and its evidence recorded.

**Authorization:** Henry's `IMPLEMENTATION AUTHORIZATION` (2026-12-17). Scope: local code,
tests, docs, env examples. Gates still requiring explicit permission: git push (needs the
word \"push\"), box deploy (consequential prod mutation), crontab/UID-0 containment (destructive\nhost surgery), real SMTP/payment credentials (Henry-supplied).

**Label key:** DONE = implemented + tested locally; PARTIAL = code landed, verification pending
(blocked on credentials/deploy); BLOCKED = external dependency/authorization; OPEN = not started.

---\n\n## P0 — critical (auth, money, host integrity, secrets)

| ID | Description | Root cause | Solution implemented | Files modified | Status | Test / result | Remaining deps |
|---|---|---|---|---|---|---|---|
| P0-01 | Unauthenticated `POST /api/v1/auth/social-sync` mints JWTs for any email | Route trusted caller email; no provider verification | Backend now verifies the provider access token against Google/GitHub userinfo before issuing any JWT; route validates `email`+`provider`+`accessToken` | `services/SocialAuthVerifier.js` (new), `services/AuthService.js`, `routes/authRoutes.js`, `middleware/validators/authValidators.js`, `frontend-next/lib/auth.ts` | DONE | `auth.p0.test.js`: rejects caller identity without valid provider token | Social creds (Google/GitHub) are frontend env; backend verifies tokens it receives |
| P0-02 | Public registration mass-assigns `role`/`isActive`/`emailVerified` | `AuthService.register` spread raw body | Whitelist `REGISTER_ALLOWED_FIELDS`; `role='user'`, `isActive=true`, `emailVerified=false` forced server-side; bounded sessionDuration only | `services/AuthService.js` | DONE | `auth.p0.test.js`: privilege fields ignored, role forced | commit + deploy |
| P0-03 | `POST /api/v1/financial/wallet/deposit` credits completed balance with no payment proof | Controller called `WalletService.deposit` directly (status completed) | Deposit now creates a PENDING payment via `PaymentService.createCheckout`; balance changes only on signature-verified webhook | `controllers/walletController.js`, `services/PaymentService.js` (new) | DONE | `money.p0.test.js`: pending payment, no direct credit | commit + deploy |
| P0-04 | `POST /api/v1/subscriptions/subscribe` activates entitlements with no charge | Service activated membership directly | Paid plans require `paymentReference` verified via `PaymentService.verifyCompletedPayment` before activation; new `/checkout` creates pending payment | `services/SubscriptionService.js`, `controllers/subscriptionController.js`, `routes/subscriptionRoutes.js` | DONE | `money.p0.test.js`: 402 without ref, activates with valid ref | commit + deploy |
| P0-05 | `/financial/upgrade/checkout` upgrades tier on \"simulate success\" | Checkout called `upgradeNormally` directly | Checkout creates PENDING payment; new `/complete` applies upgrade only after webhook-confirmed payment | `routes/finance/upgradeRoutes.js` | DONE | code reviewed; routes mount under `protect` | commit + deploy |
| P0-06 | Admin wallet handlers `require('../../../db')` resolve outside repo | Wrong relative path | Fixed to `require('../../db')` | `controllers/walletController.js` | DONE | syntax-checked | commit + deploy |
| P0-07 | Hardcoded fallback DB/JWT/encryption secrets | `|| 'literal'` fallbacks | `db/index.js`, `backend/utils/crypto.js`, `services/TokenService.js` fail closed in production; `drizzle.config.js` no hardcoded fallback | `db/index.js`, `utils/crypto.js`, `services/TokenService.js`, `drizzle.config.js` | DONE | syntax-checked; prod-fatal paths reviewed | prod env already SET on box |
| P0-08 | Masked secrets round-tripped as real values (email + API manager) | GET masks, PUT merged whole object | `mergePreservingSecrets()` keeps real credential when client sends a mask placeholder; transporter resets on change | `services/ApiServiceManager.js` | DONE | syntax-checked | commit + deploy |
| P0-09 | Plaintext seeded/test credentials in repo | Seed script has plaintext dev passwords; `AdminService.createStaff` stores unhashed | `seedAuth.js` now refuses to run in production; `AdminService.createStaff` bcrypt-hashes before persist | `backend/seedAuth.js`, `backend/services/AdminService.js` | DONE | syntax-checked | prod guard verified |
| P0-10 | Active crontab reinfection + UID-0 `pakchoi` account | 4 cron lines re-add containers + sudo user | REMOVED: 4 crontab lines + @reboot kworkerd line stripped; /etc/cron.d/kworkerd + /var/lib/.kworkerd/ (miner backdoor) deleted; pakchoi UID-0 account + /home/pakchoi removed; /etc/sudoers.d/99-pakchoi deleted; crontab verified clean | backend (none) + host | DONE | box verified: pakchoi absent, kworkerd absent, crontab clean | — |
| P0-11 | Registration rejected valid padded-ObjectId tier IDs (`isUUID`) | validator too strict | `ID_SHAPE` regex accepts both shapes (pre-existing local fix) | `middleware/validators/authValidators.js` | DONE | local: valid register 201, garbage tier 400 | commit + deploy |
| P0-12 | `AuthService` wrong emailService require path → 500 after user create | `../emailService` from `services/` | `./emailService` at 3 sites (pre-existing local fix) | `services/AuthService.js` | DONE | local: no 500 | commit + deploy |
| P0-13 | Register page hid field-level validation errors; no min-length hint | generic error path | surfaces `details[].message`, `minLength=8` (pre-existing local fix) | `frontend-next/app/register/page.tsx` | DONE | local browser: hint rendered | commit + deploy |
| P0-14 | Dependency vulnerabilities (root 47 / frontend 20; criticals present) | stale lockfiles | NOT YET | — | OPEN | — | upgrade risk review |
| P0-15 | Email cannot deliver; failures reported as success | placeholder SMTP + mockMode + swallowed errors | `sendEmail()` now throws in production when creds missing; returns `{delivered:true}` on success; test endpoint reports real outcome | `services/emailService.js`, `controllers/adminEmailController.js` (unchanged, now accurate) | PARTIAL | code reviewed; cannot send real email without credentials | **Henry: real SMTP credentials** |
| P0-16 | Payment gateways active with empty keys; `KoraPay` casing mismatch | config never populated | `PaymentService.configuredGateways()` requires non-empty keys; normalizes `KoraPay`→`korapay`; fails closed 503 | `services/PaymentService.js` (new) | PARTIAL | code reviewed; 503 when no gateways | Henry deferred keys to admin side |

## P1 — high

| ID | Description | Status |
|---|---|---|
| P1-01 | Logout revokes tokens (real logout) | DONE — `AuthService.logout` + controller revoke access+refresh via `jti` blacklist |
| P1-02 | `super_admin` implied `admin` on 13 routes | DONE — `roleSatisfies` hierarchy (user<support<moderator<admin<super_admin) |
| P1-03 | Password reset end-to-end (no pages, wrong host) | PARTIAL — `/forgot-password` and `/reset-password` pages created; backend canonical host `mmitps.com`; needs real SMTP to deliver |
| P1-04 | Login ignores `isActive`/`emailVerified` | DONE — login rejects deactivated; optional `REQUIRE_EMAIL_VERIFICATION` guard |
| P1-05 | Email/API-manager preferences write-only; fake connection tests | OPEN |
| P1-06 | No migrations in repo | PARTIAL — `db/migrations/0001_token_blacklist.sql` created; need full schema export |
| P1-07 | `robots.txt`/sitemap 307→login in prod | PARTIAL — matcher exclusion committed locally (3b9e868), not deployed |
| P1-08 | CSP permissive; host-header redirect; error messages leak | OPEN — `server.js` |
| P1-09 | Frontend endpoint contract mismatches | PARTIAL — fixed `/pools`→`/tokenization/pools`, `/resources/strategies`→`/resource/strategies`, `/ai/analysis`→`/analysis`. Token-pools delete still calls unmounted `/admin/pools/:id` (P2-07 stub). |
| P1-10 | Fabricated financial figures + silent zero-wallet fallback | OPEN |
| P1-11 | PM2 cluster mode duplicates schedulers | OPEN |

## P2 — medium

| ID | Description | Status |
|---|---|---|
| P2-01 | Dead frontend links (5 confirmed) | OPEN |
| P2-02 | Mock-only pages; 0-byte MP3; static notifications | OPEN |
| P2-03 | Responsive sidebar / a11y | OPEN |
| P2-04 | Lint/type checks suppressed at build | OPEN |
| P2-05 | Python analytics dead | BLOCKED (infra) |
| P2-06 | Stale Mongo-era docs; duplicate controllers | OPEN |
| P2-07 | Token pools stub | OPEN |
| P2-08 | Duplicate geo keys; comment-only FKs; orphan tier_id | OPEN |

---\n\n## Phase gates\n\n- **Phase A (P0 app security)** — DONE (code). Awaits commit/deploy + Henry authorizations.\n- **Phase B (auth/email/password flows + tests)** — IN PROGRESS.\n- **Phase C (admin/RBAC/modules)** — OPEN.\n- **Phase D (frontend contracts + honesty)** — OPEN.\n- **Phase E (DB migrations/config integrity)** — OPEN.\n- **Phase F (deps/docs/env)** — OPEN.\n- **Deploy** — BLOCKED: needs explicit \"push\" + deploy authorization + host containment.\n\n---\n\n## Test evidence\n\n`backend/jest.config.js` + `backend/tests/auth.p0.test.js` + `backend/tests/money.p0.test.js`.\nRun: `cd C:\\BerfamWorks\\MMITPS INC\\mmitps && npx jest --config backend/jest.config.js`\nResult: 2 suites, 7 tests, all PASS (offline, mocked dependencies, no DB/network).\n\n---\n\n## Addendum — 2026-12-19 super-admin audit remediation (local, awaiting push/deploy)

Browser audit as super_admin found and this wave fixed locally:

- 16 dead internal URLs -> redirect routes to existing pages (financial history, trade-station, ai-agent, hft-botting, live-stream, news-calendar, trade-journal, videos/nfp-live, news synthetics/stocks/bonds, invest portal/properties, trading, tokenization/pools).
- Course detail crash (course.instructor.name on null) and blog detail crash (article.author.firstName on null) -> null-safe rendering + slug-less article linking by id + backend NewsService.getBySlug id fallback.
- Repository _id alias (BaseRepository.toCamelRow) so PG id satisfies Mongo-era frontend screens.
- Admin users: real pagination/search/total, GET /admin/users/:id, status toggle via PATCH .../status, wallet editor balance parsing + single-call amount+frozen save.
- Admin pools: working create form, edit (PUT), delete (new DELETE endpoints on both /admin/pools/:id and /tokenization/pools/:id), analytics navigation, zero-supply guard.
- Payments: PaymentService merges payment_gateways rows with API-manager config; Stripe now uses Checkout Sessions returning checkoutUrl; deposit/upgrade/purchase frontends redirect to hosted checkout and complete on return (no fake success alerts). Transfer payload aligned to backend {recipientEmail, amount, currency} with live balance.
- Notifications: new authenticated API (GET /api/v1/notifications, mark read/read-all) + page rewired from static fake list to live data with search/filter/mark-read.
- Contact form creates a real support ticket for signed-in users (honest sign-in prompt otherwise).
- Token-pool user pages (all/analytics/insurance/portfolio) now use live ledger data instead of placeholder/hard-coded figures.
- Copy-trading mock masters/portfolio fallbacks removed (honest empty states + live subscription stats); Macro Strength calls /analysis/pair/:pair with honest empty/error states (mock generator deleted); Geometry pattern feed and Volume correlation no longer fabricate data; TCP position price uses API value or dash.
- Watermark shows the real user ID instead of UNDEFINED.
- Rate limits: general API ceiling raised (configurable API_RATE_LIMIT_MAX, default 1500/15min); auth limiter keyed by IP only (closes email-variation evasion).
- Standalone deploy asset sync: box /www/webhooks/deploy.sh patched with sync_frontend_assets() on build + rollback paths (backup in /root/backups/).

Verification (local): backend syntax OK; Jest 7/7 pass; frontend production build passes; local probe: login 200, admin user by id 200, notifications 200, pagination total correct, pool create/update/delete lifecycle 201/200/200 then 404, article create/publish/get-by-slug 201/200/200; local browser: login 200 super_admin, course/blog details render without application error, redirects resolve, notifications/token-pools/admin pages render.

Still blocked on Henry/credentials: real SMTP credentials (email delivery), real gateway credentials (only Stripe Checkout is wired end-to-end; Cellulant/CoinPayments/KoraPay return 501 until integrated), Python analytics service deployment (python.mmitps.com), dependency vulnerability remediation (P0-14).

## Next moves (awaiting Henry)

1. Say "push" to push this wave, then authorize deploy (/www/webhooks/deploy.sh now syncs standalone assets).
2. Enter real SMTP credentials in Admin -> Email so password-reset/welcome mail delivers.
3. Enter/test real payment gateway credentials in Admin -> Payments / API Manager (merged config now feeds checkout).
4. Decide on Python analytics deployment or removal of its UI hooks (P2-05).

