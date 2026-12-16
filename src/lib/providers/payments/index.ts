import { env } from "@/lib/server/env";
import { hepaidProvider } from "./hepaid";
import { mockProvider } from "./mock";
import { paypalProvider } from "./paypal";
import type { PaymentProvider } from "./types";

export type { PaymentProvider } from "./types";
const byName: Record<string, PaymentProvider> = { mock: mockProvider, hepaid: hepaidProvider, paypal: paypalProvider };

/** Region router: Nigerian users use the NGN rail (HePaid or local mock); others PayPal. */
export function paymentsFor(country: string): PaymentProvider {
  if (country !== "NG") return paypalProvider;
  if (env.paymentsProvider === "hepaid") return hepaidProvider;
  return mockProvider;
}
export const providerByName = (name: string) => byName[name];
