export interface Profile {
  id: string; email: string; first_name: string; last_name: string; phone: string | null; country: string; currency: "NGN" | "USD";
  role: "user" | "admin"; kyc_status: "not_started" | "pending" | "in_review" | "approved" | "rejected"; tier: number;
  employer: string | null; monthly_salary_minor: number; payday_day: number; pay_cycle_mode: "each_payin" | "fixed_day";
  timezone: string; notif_prefs: NotifPrefs; created_at: string;
}
export interface Wallet { id: string; user_id: string; ledger_account_id: string; name: string; category: string; color: string; target_minor: number | null; archived: boolean; created_at: string }
export interface Beneficiary { id: string; user_id: string; name: string; kind: string; bank_code: string; bank_name: string; account_number: string; account_name: string; category: string; narration?: string | null; archived: boolean; created_at: string }
export interface SplitRule { id: string; user_id: string; name: string; priority: number; dest_type: "wallet" | "beneficiary"; wallet_id: string | null; beneficiary_id: string | null; method: "fixed" | "percent"; value: number; active: boolean; draft: boolean; created_at: string }
export interface Transfer { id: string; user_id: string; run_id: string; rule_id: string | null; rule_name: string; dest_type: "wallet" | "beneficiary"; wallet_id: string | null; beneficiary_id: string | null; dest_label: string; category: string; amount_minor: number; status: "pending" | "success" | "failed" | "retrying"; attempts: number; reference: string; provider_ref: string | null; last_error: string | null; created_at: string; updated_at: string }
export interface PayIn { id: string; user_id: string; amount_minor: number; currency: string; source: string; provider: string; provider_ref: string; status: "held" | "splitting" | "split"; received_at: string; split_run_id: string | null }
export interface SplitRun { id: string; user_id: string; run_key: string; trigger: string; base_minor: number; status: string; summary: Record<string, unknown>; created_at: string; finished_at: string | null }
export interface Notification { id: string; type: string; title: string; body: string; read_at: string | null; created_at: string }

export type NotifTopic = "salary" | "receipts" | "summaries";
export type NotifChannel = "email" | "push" | "sms";
export interface NotifPrefs { email: boolean; push: boolean; sms: boolean; topics?: Partial<Record<NotifChannel, Partial<Record<NotifTopic, boolean>>>> }
