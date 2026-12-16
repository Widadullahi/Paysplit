import { env } from "@/lib/server/env";
import { dojahKyc } from "./dojah";
import { mockKyc } from "./mock";
import type { VerificationProvider } from "./types";
export type { IdType, KycStatus, VerificationProvider } from "./types";

/** Region router: Dojah covers both the NG (NIN/BVN) and the global (document) track. */
export function kycFor(country: string): VerificationProvider {
  void country; // Dojah serves both tracks; the router keeps the seam for a second provider
  return env.kycProvider === "dojah" ? dojahKyc : mockKyc;
}
