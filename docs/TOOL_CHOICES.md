# Tool choices

| Area | Choice | Why |
|---|---|---|
| Language | TypeScript (strict) | One language across UI, API and engine; types catch money/units mistakes at the boundary. |
| Framework | Next.js 16 App Router | One deployable for web + API; Server Actions give session-bound, CSRF-protected mutations without a hand-rolled REST layer; React Server Components keep data access on the server. |
| Styling | Tailwind CSS v4 with tokens from the Figma style guide | Fast to match the design precisely; tokens (brand blues, greys, accents) live in one `@theme` block. |
| Database | Supabase Postgres | Free tier, real Postgres: constraints, partial unique indexes, PL/pgSQL for an atomic balanced-entry function, RLS. Money logic that must be atomic lives in the database. |
| Auth | Supabase Auth | Free, email+password with confirmation and reset, JWT sessions verified server-side; chosen over Clerk to keep auth and data in one place. |
| Payments (NG) | HePaid sandbox | Reserved (virtual) accounts per user for salary collection, bank list/resolution, single payouts, HMAC-SHA256 webhooks (`HePaid-Signature`): matches the brief's HePaid sandbox gateway without debiting the user's bank. |
| Payments (global) | PayPal sandbox | Chosen over Stripe because Stripe Treasury (the account-holding product) is US-only. Pay-ins come through a per-user pay link (Orders v2, `custom_id` = user); payouts use the Payouts API with `sender_batch_id` = attempt reference, so a retry can't pay twice. USD, behind the same `PaymentProvider` port. |
| KYC (NG) | Dojah sandbox | NIN and BVN lookups plus a selfie match against the registry photo, for the Nigerian liveness requirement. |
| KYC (international) | Dojah document analysis + liveness | One KYC vendor for both tracks: the user uploads a passport or driver's licence photo, Dojah reads and validates it, then a liveness selfie. Stripe Identity was tried and dropped: going live needs a business registered in a Stripe Identity country, and a second vendor added cost and complexity. |
| Email | Cloudflare Email Service (ZeptoMail HTTPS optional) | Native HTTPS REST API (`email/sending/send`) integrated with domain SPF/DKIM/DMARC, with an optional ZeptoMail HTTPS API (`ZEPTOMAIL_TOKEN`) fallback since Workers do not support raw SMTP sockets; falls back to logging when unconfigured. |
| Hosting | Cloudflare Workers (`@opennextjs/cloudflare`) | Global edge/Node-compat runtime for Next.js App Router, Server Actions, and static assets. |
| Scheduler | Cloudflare Cron Triggers (`*/15 * * * *`) | Native 15-minute `scheduled()` handler in `custom-worker.ts` invoking `/api/cron/tick` for retries and reconciliation. |
| Validation | Zod | Parses every form/action input into typed values. |
| Tests | Vitest + PGlite | Pure-function tests for the engine, PDF/webhook tests, and the real SQL migrations executed in an in-process Postgres to prove the ledger and constraint invariants. |

## Trade-offs
- **HePaid for NGN collection & payouts.** HePaid provides virtual accounts, NGN bank resolution, transfers, and signed webhooks behind the `PaymentProvider` interface; `PAYMENTS_PROVIDER=hepaid` activates it while preserving `mock` for local testing.
- **Server Actions instead of a public REST API.** Simpler and safer for a single web client; the mobile app would need a JSON API, documented as the next step in `public/openapi.yaml`.
- **Full-or-skip execution on percentages/fixed rules, remainder to spend balance.** Percentages and fixed rules execute cleanly against the confirmed base; if a rule cannot be funded in full it is skipped (`Skipped — Insufficient Funds`) so lower-priority rules can still run rather than splitting partially.
- **Wallets are internal ledger accounts**, so moving to savings is instant and can't fail; only beneficiary payouts touch the provider.
- **In-flight money is visible** in a per-user transit account, which makes reconciliation a simple comparison.
