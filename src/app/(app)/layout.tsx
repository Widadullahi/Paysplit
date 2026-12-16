import { AppHeader } from "@/components/app/AppHeader";
import { requireUser } from "@/lib/server/auth";
import { getNotifications } from "@/lib/server/queries";
import { db } from "@/lib/server/supabase";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const me = await requireUser();
  const [notifications, va] = await Promise.all([getNotifications(me.id, 10), db().from("virtual_accounts").select("account_number, account_name, bank_name").eq("user_id", me.id).maybeSingle()]);
  return (
    <>
      <AppHeader name={me.first_name || me.email.split("@")[0]} fullName={[me.first_name, me.last_name].filter(Boolean).join(" ") || me.email} email={me.email}
        kyc={me.kyc_status} account={va.data ?? null} notifications={notifications} isAdmin={me.role === "admin"} />
      <main id="main" className="mx-auto max-w-[1440px] px-4 pb-32 md:px-9 md:pb-16">{children}</main>
    </>
  );
}
