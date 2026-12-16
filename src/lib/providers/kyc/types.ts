// Verification port: one normalised status set across providers.
export type KycStatus = "pending" | "in_review" | "approved" | "rejected";
export type IdType = "NIN" | "BVN" | "PASSPORT" | "DRIVERS_LICENSE" | "NATIONAL_ID";

export interface IdentityResult {
  status: KycStatus;
  providerRef?: string;
  /** names returned by the registry, used to cross-check the profile */
  firstName?: string;
  lastName?: string;
  reason?: string;
}
export interface VerificationProvider {
  readonly name: string;
  /** documentBase64: photo of the ID's front (international track), base64 without data: prefix */
  verifyIdentity(input: { idType: IdType; idNumber: string; firstName: string; lastName: string; country: string; documentBase64?: string }): Promise<IdentityResult & { documentNumber?: string }>;
  /** selfie is a base64 JPEG/PNG without data: prefix */
  verifyLiveness(input: { idType: IdType; idNumber: string; selfieBase64: string }): Promise<IdentityResult & { confidence?: number }>;
  handleWebhook?(rawBody: string, headers: Headers): Promise<{ providerRef: string; status: KycStatus } | null>;
}
