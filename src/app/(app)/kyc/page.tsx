import { cookies } from "next/headers";
import { KycWizard } from "@/components/app/KycWizard";
import { PageHeader } from "@/components/ui";
import { requireUser } from "@/lib/server/auth";
import { env } from "@/lib/server/env";
import { db } from "@/lib/server/supabase";

export const metadata = { title: "Complete KYC" };
export default async function KycPage() {
  const me = await requireUser();
  const hasId = !!(await cookies()).get("ps_kyc_id");
  let underReview = false;
  if (me.kyc_status === "in_review" && !hasId) {
    const { data } = await db().from("kyc_verifications").select("step,status").eq("user_id", me.id).order("created_at", { ascending: false }).limit(1).maybeSingle();
    underReview = data?.step === "liveness" && data.status === "approved";
  }
  const step = me.kyc_status === "approved" ? 4 : underReview ? 5 : !me.phone || me.kyc_status === "not_started" ? 1 : me.kyc_status === "in_review" && hasId ? 3 : 2;
  return (
    <div className="pt-6">
      <PageHeader title="Complete KYC" crumbs={[{ label: "Dashboard", href: "/dashboard" }, { label: "Onboarding" }]} />
      <KycWizard initialStep={step as 1 | 2 | 3 | 4 | 5} country={me.country} phone={me.phone ?? ""} status={me.kyc_status} sandbox={env.sandboxTools && /sandbox/i.test(env.dojah.baseUrl)} />
    </div>
  );
}
