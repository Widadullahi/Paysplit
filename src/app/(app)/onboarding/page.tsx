import { SetupChecklist } from "@/components/app/SetupChecklist";
import { formatMoney } from "@/lib/core/money";
import { paymentsFor } from "@/lib/providers/payments";
import { requireUser } from "@/lib/server/auth";
import { getBeneficiaries, getRules, getWallets } from "@/lib/server/queries";

export const metadata = { title: "Setup checklist" };
export default async function Onboarding() {
  const me = await requireUser();
  const [wallets, bens, rules, banks] = await Promise.all([getWallets(me.id), getBeneficiaries(me.id), getRules(me.id), paymentsFor(me.country).listBanks().catch(() => [])]);
  return (
    <div className="py-10">
      <SetupChecklist
        done={[!!me.monthly_salary_minor && !!me.employer, wallets.length > 0, bens.length > 0 || rules.length > 0, rules.length > 0]}
        income={{ employer: me.employer ?? "", salary: me.monthly_salary_minor, payday: me.payday_day, cycle: me.pay_cycle_mode }}
        wallets={wallets.map((w) => ({ id: w.id, label: `${w.name} (current bal: ${formatMoney(w.balance, me.currency)})` }))}
        beneficiaries={bens.map((b) => ({ id: b.id, label: `${b.name} · ${b.bank_name} ****${b.account_number.slice(-4)}` }))}
        banks={banks} currency={me.currency} kycApproved={me.kyc_status === "approved"} />
    </div>
  );
}
