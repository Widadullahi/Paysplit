import "server-only";

const opt = (k: string) => process.env[k] || undefined;
export const env = {
  appUrl: opt("APP_URL") ?? "http://localhost:3000",
  supabaseUrl: opt("NEXT_PUBLIC_SUPABASE_URL"),
  supabaseAnon: opt("NEXT_PUBLIC_SUPABASE_ANON_KEY"),
  // Prefer the Supabase secret key (sb_secret_…, set by the Vercel–Supabase integration); fall back to the legacy service-role JWT.
  supabaseService: opt("SUPABASE_SECRET_KEY") ?? opt("SUPABASE_SERVICE_ROLE_KEY"),
  cronSecret: opt("CRON_SECRET"),
  paymentsProvider: (opt("PAYMENTS_PROVIDER") ?? "mock") as "mock" | "monnify",
  kycProvider: (opt("KYC_PROVIDER") ?? "mock") as "mock" | "dojah",
  sandboxTools: opt("ENABLE_SANDBOX_TOOLS") !== "false",
  monnify: {
    baseUrl: opt("MONNIFY_BASE_URL") ?? "https://sandbox.monnify.com",
    apiKey: opt("MONNIFY_API_KEY"),
    secretKey: opt("MONNIFY_SECRET_KEY"),
    contractCode: opt("MONNIFY_CONTRACT_CODE"),
    walletAccount: opt("MONNIFY_WALLET_ACCOUNT_NUMBER"),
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
  resendKey: opt("RESEND_API_KEY"),
  emailFrom: opt("EMAIL_FROM") ?? "PaySplit <onboarding@resend.dev>",
};

export function required<T>(v: T | undefined, name: string): T {
  if (v === undefined || v === null || v === "") throw new Error(`Missing configuration: ${name}`);
  return v;
}
