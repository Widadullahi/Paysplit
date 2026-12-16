# Tool choices

| Area | Choice | Why |
|---|---|---|
| Language | TypeScript (strict) | One language across UI, API and engine; types catch money/units mistakes at the boundary. |
| Framework | Next.js 16 App Router | One deployable for web + API; Server Actions give session-bound, CSRF-protected mutations without a hand-rolled REST layer; React Server Components keep data access on the server. |
| Styling | Tailwind CSS v4 with tokens from the Figma style guide | Fast to match the design precisely; tokens (brand blues, greys, accents) live in one `@theme` block. |
| Database | Supabase Postgres | Free tier, real Postgres: constraints, partial unique indexes, PL/pgSQL for an atomic balanced-entry function, RLS. Money logic that must be atomic lives in the database. |
| Auth | Supabase Auth | Free, email+password with confirmation and reset, JWT sessions verified server-side; chosen over Clerk to keep auth and data in one place. |
| Payments (NG) | Monnify sandbox | Reserved (virtual) accounts per user for salary collection, single disbursements, HMAC-signed webhooks: exactly the collection-account model the brief asks for, without debiting the user's bank. |
| Payments (global) | PayPal sandbox | Chosen over Stripe because Stripe Treasury (the account-holding product) is US-only. Pay-ins come through a per-user pay link (Orders v2, `custom_id` = user); payouts use the Payouts API with `sender_batch_id` = attempt reference, so a retry can't pay twice. USD, behind the same `PaymentProvider` port. |
| KYC (NG) | Dojah sandbox | NIN and BVN lookups plus a selfie match against the registry photo, for the Nigerian liveness requirement. |
| KYC (international) | Dojah document analysis + liveness | One KYC vendor for both tracks: the user uploads a passport or driver's licence photo, Dojah reads and validates it, then a liveness selfie. Stripe Identity was tried and dropped: going live needs a business registered in a Stripe Identity country, and a second vendor added cost and complexity. |
| Email | Resend | Free tier, simple HTTPS API; adapter falls back to logging when no key is set. |
| Hosting | Vercel Hobby | Free, native Next.js. |
| Scheduler | GitHub Actions every 15 min + Vercel daily cron | Hobby crons are daily only; Actions gives frequent, free, idempotent ticks for retries and reconciliation. |
| Validation | Zod | Parses every form/action input into typed values. |
| Tests | Vitest + PGlite | Pure-function tests for the engine and the real SQL migration executed in an in-process Postgres to prove the ledger rejects unbalanced or mutated entries. |

## Trade-offs
- **Monnify over Paystack.** Monnify reserved accounts give each user a real NUBAN to receive salary into, which is the collection-account model in the brief. The cost is the merchant OTP on disbursements, which needs a request to Monnify to turn off.
- **Server Actions instead of a public REST API.** Simpler and safer for a single web client; the mobile app would need a JSON API, documented as the next step in `public/openapi.yaml`.
- **Percentages on the gross pay-in, remainder to spend balance.** Predictable for users ("10% tithe is 10% of my salary") and easy to audit.
- **Wallets are internal ledger accounts**, so moving to savings is instant and can't fail; only beneficiary payouts touch the provider.
- **In-flight money is visible** in a per-user transit account, which makes reconciliation a simple comparison.
