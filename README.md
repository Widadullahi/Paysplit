# PaySplit

PaySplit routes incoming salary payments into savings wallets and bank transfers automatically every pay cycle based on user-defined rules.

**Stack:** Next.js 16 (App Router, Server Actions) · TypeScript · Tailwind CSS v4 · Cloudflare Workers (`@opennextjs/cloudflare`) · Cloudflare Email Service (+ optional ZeptoMail HTTPS fallback) · Cloudflare Cron Triggers · Supabase (Postgres + Auth) · HePaid (NGN payments) · PayPal (USD payments) · Dojah (KYC)

## Core capabilities

| Flow | Provider / Implementation | Notes |
|---|---|---|
| Auth & user sessions | Supabase Auth | Sign up, email OTP verification, login, password reset |
| Nigerian KYC | Dojah (NIN/BVN + selfie match) | Falls back to mock KYC when `KYC_PROVIDER=mock` |
| International KYC | Dojah (document analysis + liveness) | Supports passport and driver's licence photo uploads (PNG/JPG, max 2 MB) |
| NGN collection & payouts | HePaid (`PAYMENTS_PROVIDER=hepaid`) | Reserved virtual accounts, bank list/resolution, single transfers, signed webhooks; mock mode via `PAYMENTS_PROVIDER=mock` |
| USD collection & payouts | PayPal (Orders v2 pay links & Payouts API) | Public `/pay/<id>` link with webhook verification |
| Transactional emails | Cloudflare Email Service (primary) / ZeptoMail HTTPS | Primary REST API via `CLOUDFLARE_ACCOUNT_ID` + `CLOUDFLARE_API_TOKEN`; optional `ZEPTOMAIL_TOKEN` (`Zoho-enczapikey ...`) fallback |
| Hosting & scheduler | Cloudflare Workers + Cron Triggers | 15-minute `*/15 * * * *` schedule via `custom-worker.ts` |
| Statements & Admin | CSV + PDF 1.4 export & Admin Pay-In Console | Zero-dependency PDF statements (`/api/export/statement?format=pdf`), admin test pay-ins, masked beneficiary details |

"Simulate salary" on the dashboard (enabled when `ENABLE_SANDBOX_TOOLS=true`) and the Admin Overview "Initiate Test Pay-In" console inject a pay-in through the same ledger and split-runner path as a provider webhook.

## Architecture

```
Salary ──► Collection account / Pay link ──webhook──► pay_in (unique provider ref)
                                                         │  ledger: clearing → user collection
                                                         ▼
                              pay cycle = "each pay-in"  or  "fixed day (1-31)" (timezone-aware)
                                                         ▼
                         split_run (unique run_key) ─► planSplit(base, rules)
                                                         │
                        ┌────────────────────────────────┴───────────────────────────────┐
                   wallet rule                                                  beneficiary rule
          ledger: collection → wallet (instant)                ledger: collection → transit (hold)
                                                               PaymentProvider.transfer(reference)
                                                               success → transit → clearing (settle)
                                                               failed  → transit → collection (release, retry later)
```

### Money & ledger invariants
- **Integer minor units everywhere** (`bigint` in Postgres, safe integers in TypeScript). Percentages use basis points; `percentOf` uses `BigInt` and floors.
- **Double-entry, append-only ledger:** `post_journal()` in Postgres rejects unbalanced or multi-currency entries and is idempotent on its key. Updates/deletes on journal rows are blocked by triggers. Balances are derived from `account_balances`.
- **Deterministic full-or-skip allocation** (`src/lib/core/split-engine.ts`): one rule per Wallet or Beneficiary, priority `1–10` (`priority`, `created_at`, `id`). Fixed amounts are exact; percentages take a floored share of the confirmed salary base. A rule executes only if its full requested amount is available; otherwise it is marked `Skipped — Insufficient Funds` and lower-priority rules continue evaluating against remaining funds. Unallocated funds stay in the main collection balance.

### Idempotency, retries & reconciliation
- One run per pay-in / cycle / manual request enforced by unique `split_runs.run_key`.
- Pay-ins are claimed atomically (`held → splitting`).
- Every disbursement attempt records a fresh provider reference in `transfer_attempts`; conditional updates prevent double-settlement or double-refunds when webhooks, retries, and reconciliation race.
- Failed beneficiary transfers retry automatically (up to 4 attempts) via the 15-minute scheduler.

### Scheduled jobs (Cloudflare Cron Triggers)
`wrangler.jsonc` schedules `*/15 * * * *`, handled by `custom-worker.ts` calling `POST /api/cron/tick` with `Authorization: Bearer <CRON_SECRET>`. Each tick runs due fixed-day cycles (days `1–31`, clamping `29–31` to month-end in shorter months), releases pay-ins held pending KYC, retries failed transfers, sends upcoming-split reminders, and reconciles in-flight disbursements.

## Running locally

```bash
npm install --legacy-peer-deps
cp .env.example .env.local
npm run dev
```

- **Zero-config local mode:** If `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, and `SUPABASE_SECRET_KEY` are left unset, the app boots against an in-process `@electric-sql/pglite` database running the migrations in `supabase/migrations/` (including `0004_prd_v1_2.sql`).
- **Mock vs HePaid Sandbox:** With `PAYMENTS_PROVIDER=mock` and `KYC_PROVIDER=mock`, you can test offline (NIN `70123456789` + any selfie; beneficiary accounts ending in `0000` simulate failure and `1111` stay pending until reconciliation). To test live with HePaid sandbox, set `PAYMENTS_PROVIDER=hepaid`, `HEPAID_SECRET_KEY`, and `HEPAID_WEBHOOK_SECRET`. When email credentials are unset, signup verification codes display directly on `/verify-email`.
- **Admin access:** Promote a user to admin using `supabase/seed-admin.sql`.

### Quality checks

```bash
npm test          # unit tests + SQL ledger/migration tests in PGlite
npm run lint
npm run typecheck
npm run build
```

## Deploying to Cloudflare Workers

1. **Supabase:** Create a project, run `supabase/migrations/0001_init.sql` through `0004_prd_v1_2.sql` in the SQL editor, and set Site URL + redirect `https://<your-domain>/auth/callback` in Supabase Auth.
2. **Email Delivery:** Enable Cloudflare Email Service on your sending domain with SPF/DKIM/DMARC DNS records and create an API token (`CLOUDFLARE_ACCOUNT_ID`, `CLOUDFLARE_API_TOKEN`, `EMAIL_FROM`). Alternatively, leave Cloudflare Email unset and configure `ZEPTOMAIL_TOKEN` for ZeptoMail's HTTPS Send Mail API (Workers do not allow raw outbound SMTP sockets).
3. **Secrets:** Upload all required variables from `.env.example` to your Worker (`npx wrangler secret put <KEY>` or in the Cloudflare dashboard).
4. **Webhooks:**
   - HePaid: `https://<your-domain>/api/webhooks/hepaid` (`virtual_account.credited`, `transfer.succeeded`, `transfer.failed`, `transfer.reversed`), then set `HEPAID_WEBHOOK_SECRET`.
   - PayPal: `https://<your-domain>/api/webhooks/paypal` (`PAYMENT.CAPTURE.COMPLETED`, `PAYMENT.PAYOUTS-ITEM.*`), then set `PAYPAL_WEBHOOK_ID`.
5. **Deploy:**

```bash
npm run deploy
```

To preview locally in the Workers runtime before deploying:

```bash
npm run preview
```

## Project layout

```
custom-worker.ts        Cloudflare Worker entrypoint (OpenNext fetch + 15-min Cron Trigger)
open-next.config.ts     @opennextjs/cloudflare adapter configuration
wrangler.jsonc          Cloudflare Workers config, assets binding, and cron schedule
src/lib/core            Pure money, split engine, and pay-cycle logic
src/lib/providers       Payments (hepaid, paypal, mock), KYC (dojah, mock), Email (Cloudflare / ZeptoMail)
src/lib/server          Ledger, split runner, PDF generator, webhooks, scheduler, queries, auth, audit
src/app                 Routes, Server Actions, and API endpoints
supabase/migrations     Postgres schema, ledger functions, RLS policies, PRD v1.2 constraints, and triggers
public/openapi.yaml     HTTP API reference
```
