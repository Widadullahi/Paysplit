import { AppHeader } from "@/components/app/AppHeader";
import { requireAdmin } from "@/lib/server/auth";
import { getNotifications } from "@/lib/server/queries";

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const me = await requireAdmin();
  return (
    <>
      <AppHeader admin isAdmin name={me.first_name || "Admin"} notifications={await getNotifications(me.id, 10)} />
      <main id="main" className="mx-auto max-w-[1440px] px-4 pb-16 sm:px-9">{children}</main>
    </>
  );
}
