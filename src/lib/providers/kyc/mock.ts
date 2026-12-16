import type { VerificationProvider } from "./types";
// Local sandbox. Mirrors Dojah's sandbox convention: the documented test IDs approve; IDs starting 000 reject.
export const mockKyc: VerificationProvider = {
  name: "mock",
  async verifyIdentity({ idNumber, firstName, lastName }) {
    if (idNumber.startsWith("000")) return { status: "rejected", reason: "ID not found in registry (sandbox)" };
    return { status: "approved", providerRef: `MOCKID-${idNumber.slice(-4)}`, firstName, lastName };
  },
  async verifyLiveness({ selfieBase64 }) {
    if (selfieBase64.length < 1000) return { status: "rejected", reason: "No face detected" };
    return { status: "approved", confidence: 92, providerRef: "MOCKLIVE" };
  },
};
