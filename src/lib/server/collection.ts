import "server-only";
import type { IdType } from "@/lib/providers/kyc";
import { paymentsFor } from "@/lib/providers/payments";
import { audit } from "./audit";
import { db } from "./supabase";

/** Create the user's dedicated collection account once their identity is verified (idempotent). */
export async function ensureCollectionAccount(userId: string, id?: { t: IdType; n: string }) {
  const { data: existing } = await db().from("virtual_accounts").select("user_id").eq("user_id", userId).maybeSingle();
  if (existing) return;
  const { data: p } = await db().from("profiles").select("*").eq("id", userId).single();
  const provider = paymentsFor(p.country);
  const acct = await provider.createCollectionAccount({
    accountRef: userId, name: `${p.first_name} ${p.last_name}`.trim() || "PaySplit User", email: p.email,
    bvn: id?.t === "BVN" ? id.n : undefined, nin: id?.t === "NIN" ? id.n : undefined,
  });
  await db().from("virtual_accounts").insert({ user_id: userId, provider: provider.name, provider_ref: acct.providerRef, account_number: acct.accountNumber, account_name: acct.accountName, bank_name: acct.bankName });
  await audit(userId, "collection_account.created", "virtual_account", userId, { provider: provider.name });
}
