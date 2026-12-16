// Payments port. The split engine, ledger and scheduler only ever see these types.
export type TransferStatus = "pending" | "success" | "failed";

export interface CollectionAccount { providerRef: string; accountNumber: string; accountName: string; bankName: string }
export interface TransferRequest {
  reference: string; // unique per attempt
  amountMinor: number;
  currency: "NGN" | "USD";
  narration: string;
  destination: { bankCode: string; accountNumber: string; accountName: string };
}
export interface TransferResult { status: TransferStatus; providerRef?: string; error?: string }

export type PaymentEvent =
  | { type: "payin"; eventId: string; providerRef: string; accountRef: string; amountMinor: number; currency: "NGN" | "USD"; payerName?: string }
  | { type: "transfer"; eventId: string; reference: string; status: TransferStatus | "reversed"; error?: string }
  | { type: "ignored"; eventId: string; raw: string };

export interface Bank { code: string; name: string }

export interface PaymentProvider {
  readonly name: string;
  readonly currency: "NGN" | "USD";
  createCollectionAccount(input: { accountRef: string; name: string; email: string; bvn?: string; nin?: string }): Promise<CollectionAccount>;
  transfer(req: TransferRequest): Promise<TransferResult>;
  getTransferStatus(reference: string): Promise<TransferResult & { found: boolean }>;
  /** verify signature + normalise. Throws on bad signature. */
  parseWebhook(rawBody: string, headers: Headers): Promise<PaymentEvent[]>;
  listBanks(): Promise<Bank[]>;
  resolveAccount(bankCode: string, accountNumber: string): Promise<{ accountName: string }>;
  /** Providers that hold transfers for a one-time code (Monnify 2FA): approve one with the emailed code. */
  authorizeTransfer?(reference: string, code: string): Promise<TransferResult>;
  resendAuthorization?(reference: string): Promise<void>;
}
export const AWAITING_OTP = "Awaiting OTP authorization";
