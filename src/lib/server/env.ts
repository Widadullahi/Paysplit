import "server-only";

const opt = (k: string) => process.env[k] || undefined;
export const env = {
  appUrl: opt("APP_URL") ?? "http://localhost:3000",
  supabaseUrl: opt("NEXT_PUBLIC_SUPABASE_URL"),
  supabaseAnon: opt("NEXT_PUBLIC_SUPABASE_ANON_KEY"),
  // Prefer the Supabase secret key (sb_secret_…, set by the Vercel–Supabase integration); fall back to the legacy service-role JWT.
  supabaseService: opt("SUPABASE_SECRET_KEY") ?? opt("SUPABASE_SERVICE_ROLE_KEY"),
  cronSecret: opt("CRON_SECRET"),
  paymentsProvider: (opt("PAYMENTS_PROVIDER") ?? "mock") as "mock" | "hepaid",
  kycProvider: (opt("KYC_PROVIDER") ?? "mock") as "mock" | "dojah",
  sandboxTools: opt("ENABLE_SANDBOX_TOOLS") !== "false",
  hepaid: {
    baseUrl: opt("HEPAID_BASE_URL") ?? "https://hepaid-be-dev-14573850302.europe-west1.run.app/v1",
    secretKey: opt("HEPAID_SECRET_KEY"),
    webhookSecret: opt("HEPAID_WEBHOOK_SECRET"),
  },
  dojah: {
    baseUrl: opt("DOJAH_BASE_URL") ?? "https://sandbox.dojah.io",
    appId: opt("DOJAH_APP_ID"),
    secretKey: opt("DOJAH_SECRET_KEY"),
    webhookSecret: opt("DOJAH_WEBHOOK_SECRET"),
  },
  paypal: {
    baseUrl: opt("PAYPAL_BASE_URL") ?? "https://api-m.sandbox.paypal.com",
    clientId: opt("PAYPAL_CLIENT_ID"),
    secret: opt("PAYPAL_CLIENT_SECRET") ?? opt("PAYPAL_SECRET_KEY"),
    webhookId: opt("PAYPAL_WEBHOOK_ID"),
  },
  cloudflare: {
    accountId: opt("CLOUDFLARE_ACCOUNT_ID"),
    apiToken: opt("CLOUDFLARE_API_TOKEN"),
  },
  zeptomail: {
    token: opt("ZEPTOMAIL_TOKEN"),
  },
  emailFrom: opt("EMAIL_FROM") ?? "PaySplit <noreply@anugadget.africa>",
};

export function required<T>(v: T | undefined, name: string): T {
  if (v === undefined || v === null || v === "") throw new Error(`Missing configuration: ${name}`);
  return v;
}
