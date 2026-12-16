import { env } from "@/lib/server/env";
import { mockProvider } from "./mock";
import { monnifyProvider } from "./monnify";
import { paypalProvider } from "./paypal";
import type { PaymentProvider } from "./types";

export type { PaymentProvider } from "./types";
const byName: Record<string, PaymentProvider> = { mock: mockProvider, monnify: monnifyProvider, paypal: paypalProvider };

/** Region router: Nigerian users use the NGN rail (Monnify, or the local mock until keys exist); others PayPal. */
export function paymentsFor(country: string): PaymentProvider {
  if (country !== "NG") return paypalProvider;
  return env.paymentsProvider === "monnify" ? monnifyProvider : mockProvider;
}
export const providerByName = (name: string) => byName[name];
