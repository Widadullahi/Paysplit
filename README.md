# PaySplit

PaySplit routes an incoming salary into savings wallets and transfers to other people, by rules the user sets, automatically every pay cycle. Built for the Talent Nation full-stack assessment.

**Live:** https://paysplit-78.vercel.app

**Stack:** Next.js 16 (App Router, Server Actions) · TypeScript · Tailwind v4 · Supabase (Postgres + Auth) · Monnify (NGN payments) · PayPal (USD payments) · Dojah (KYC) · Resend (email) · Vercel + GitHub Actions (hosting, scheduler).

## What runs against real sandboxes

| Flow | Provider | Status on the live site |
|---|---|---|
| Sign up, log in, password reset | Supabase Auth | Working |
| Nigerian KYC: NIN/BVN lookup + selfie match | Dojah sandbox | Working (selfie match confidence returned by Dojah) |
| International KYC: passport / driver's licence photo + live selfie | Dojah document analysis + Dojah liveness | User picks "International ID" on the KYC region step and uploads the document (PNG/JPG, 2MB) |
| NGN beneficiary name lookup | Monnify sandbox (v2 account validate) | Working |
| NGN payouts | Monnify sandbox single transfer | Working: payouts complete without a manual step |
| USD pay-in via pay link | PayPal sandbox Orders v2 (checkout + capture) | Working: a $2,500 sandbox payment captured and split 20% / 80% |
| USD payouts | PayPal sandbox Payouts | Built and tested from the API; not yet exercised from the UI |
| Emails | Resend | Working (sandbox sender `onboarding@resend.dev`) |

"Simulate salary" on the dashboard (sandbox only) injects a pay-in through the same code path as a provider webhook, for demos where no real pay-in arrives.

### Known limitations
- **Monnify transfer OTP.** Monnify holds disbursements at `PENDING_AUTHORIZATION` until a merchant OTP is entered, unless they switch it off for the account. It is switched off for this sandbox account (Dec 2026), so payouts complete on their own. The app still handles the held state: such transfers show on Admin → "Transfers awaiting Monnify OTP", where the code can be entered or resent.
- **Sandbox KYC is relaxed on purpose.** Dojah's sandbox returns one fixed test identity for every number, so the name check is skipped when `DOJAH_BASE_URL` is the sandbox (production sends a mismatch to manual review). International ID uploads go to Dojah's document analysis; the sandbox approves any document, while production sends an invalid document or a name mismatch to manual review.
- **Monnify reserved accounts** need a verified BVN/NIN, so each user's collection account is created right after KYC.

## How it works

```
Salary ──► Monnify reserved account ──webhook──► pay_in (unique provider ref)
                                                    │  ledger: provider clearing → user collection
                                                    ▼
                         pay cycle = "each pay-in"  or  "fixed day" (scheduler, user timezone)
                                                    ▼
                    split_run (unique run_key) ─► planSplit(base, rules)   (pure, deterministic)
                                                    │
                   ┌────────────────────────────────┴───────────────────────────────┐
              wallet rule                                                  beneficiary rule
     ledger: collection → wallet (instant)                ledger: collection → transit (hold)
                                                          PaymentProvider.transfer(reference)
                                                          success → transit → clearing (settle)
                                                          failed  → transit → collection (release, retry later)
```

### Money correctness
- **Integer minor units everywhere** (`bigint` in Postgres, safe integers in TS). Percentages are basis points; `percentOf` uses BigInt and floors.
- **Double-entry, append-only ledger.** `post_journal()` (Postgres) rejects unbalanced or multi-currency entries and is idempotent on its key. Update/delete on journal rows raises. Balances come from the `account_balances` view, never from a mutable column. Admin → Settings shows the trial balance (must sum to 0).
- **Allocation engine** (`src/lib/core/split-engine.ts`): rules run by priority (then creation time, then id, so the plan is deterministic). Fixed amounts are exact; percentages are a share of the pay-in, rounded down. If income is short, the rule that crosses the line gets what is left and later rules are skipped. The rounding remainder stays in the salary (spend) account. Save-time validation rejects >100% or more than the monthly salary.

### Idempotency, retries, concurrency
- One run per pay-in / cycle / manual request: `split_runs.run_key` is unique (`payin:<id>`, `cycle:<user>:<YYYY-MM>`, `manual:<user>:<uuid>`).
- Pay-ins are claimed with a conditional update (`held → splitting`), so two runs can't take the same money.
- Transfers are unique per `(run, rule)`. Each provider attempt gets a fresh reference (Monnify rejects reused references with D05) recorded in `transfer_attempts`; late events for old attempts are logged as reconciliation issues, not applied.
- Terminal states are set with conditional updates (`… where status in ('pending','retrying')`), and every ledger post is keyed (`xfer:<id>:settle`, `…:release:<n>`), so webhook + reconciliation + retry racing each other can never double-pay or double-refund.
- Partial splits: one failed transfer never blocks the others; only the failed one is retried (auto, with backoff, up to 4 attempts, or manually from its receipt).
- Webhooks are stored first (`unique(provider, event_id)`), then processed; failures return 500 so the provider retries.

### Scheduling & reconciliation
`/api/cron/tick` (Bearer `CRON_SECRET`) runs every 15 minutes from GitHub Actions (Vercel Hobby crons are daily only; a daily Vercel cron is a backup). Each tick: runs due fixed-day cycles with catch-up for missed days, releases pay-ins held for KYC, retries failed transfers, sends "split tomorrow" reminders, and reconciles in-flight transfers against the provider's status API.

### Security
Supabase Auth (email + password, email confirmation, reset). The browser never talks to the database: all reads/writes go through server code using a verified user id; RLS is enabled on every table as defense in depth. Service-role key and provider secrets are server-only. Zod validation on every input. Postgres-backed rate limits on login, signup, reset, KYC, account lookup and run-now. Only the last 4 digits of NIN/BVN are stored; the full number lives in a 15-minute httpOnly cookie between the ID and selfie steps. Audit log (immutable) for logins, rule changes, disbursements, KYC and admin actions. Security headers, CSV formula-injection escaping, structured logs with no PII.

### KYC & regions
`VerificationProvider` and `PaymentProvider` ports with a region router (`src/lib/providers`). Nigeria: Dojah NIN/BVN lookup + selfie match, Monnify reserved account + single transfers. International ID: Dojah document analysis on an uploaded passport or driver's licence photo, then a Dojah liveness selfie. Payments outside Nigeria: PayPal (USD) behind the same interface. PayPal pay-ins come through each user's public pay link (`/pay/<id>`, PayPal Checkout with `custom_id` = user, captured on return and via the `PAYMENT.CAPTURE.COMPLETED` webhook, deduplicated on the capture id). Payouts use the Payouts API to the beneficiary's PayPal email with `sender_batch_id` = attempt reference, so a retry can't pay twice. Webhooks at `/api/webhooks/paypal` are verified with PayPal's verify-webhook-signature (`PAYPAL_WEBHOOK_ID`). The engine, ledger and scheduler never import a vendor SDK. Tiers: 0 = unverified (can set up, can't disburse), 1 = ID verified, 2 = ID + liveness; daily outbound limits per tier.

## Running locally

```bash
npm ci --legacy-peer-deps
cp .env.example .env.local      # fill in Supabase keys; leave PAYMENTS_PROVIDER/KYC_PROVIDER=mock to start
# apply supabase/migrations/*.sql in the Supabase SQL editor (or `supabase db push`)
npm run dev
```

With the mock providers you can do the full flow: sign up → KYC (NIN `70123456789`, any selfie) → setup checklist → "Simulate salary" on the dashboard. Beneficiary accounts ending in `0000` fail and ones ending in `1111` stay pending until reconciliation, to demo retries.

Promote yourself to admin with `supabase/seed-admin.sql`.

```bash
npm test          # split engine, money, cycles, and the SQL ledger (runs the real migration in PGlite)
npm run lint && npm run typecheck && npm run build
```

## Deploying
1. Vercel: import the repo, set the env vars from `.env.example`.
2. Supabase Auth → URL config: site URL = your Vercel URL, redirect `https://<app>/auth/callback`.
3. Monnify dashboard → Developer → Webhooks: `https://<app>/api/webhooks/monnify` for **Transaction completion** and **Disbursement**.
   PayPal developer dashboard → app → Webhooks: `https://<app>/api/webhooks/paypal` (events `PAYMENT.CAPTURE.COMPLETED`, `PAYMENT.PAYOUTS-ITEM.*`), then set `PAYPAL_WEBHOOK_ID`.
4. GitHub → Settings → Variables `APP_URL`, Secrets `CRON_SECRET` (enables the 15-minute scheduler).

## Layout
```
src/lib/core        pure money, split engine, pay-cycle maths (unit tested)
src/lib/providers   payments (monnify, mock, paypal), kyc (dojah, mock), email (resend)
src/lib/server      ledger, split runner, webhooks, scheduler, queries, auth, audit, notify, rate limit
src/app             routes: (marketing) (auth) (app) admin, api/*, server actions in app/actions
supabase/migrations schema, ledger functions, RLS, auth trigger
public/openapi.yaml HTTP API reference
docs/TOOL_CHOICES.md required tool-choice writeup
```
