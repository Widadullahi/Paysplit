import { NotificationPrefs } from "@/components/app/SettingsForms";
import { MHeader } from "@/components/mobile/Mobile";
import { requireUser } from "@/lib/server/auth";

export const metadata = { title: "Notification Preference" };

export default async function NotificationSettings() {
  const me = await requireUser();
  return (
    <div className="mx-auto max-w-2xl max-md:-mx-4 max-md:min-h-dvh max-md:bg-[#F6F7F9] max-md:px-4 max-md:pb-32 md:pt-6">
      <MHeader title="Notification" back="/settings" className="pb-[39px] pt-[17px]" />
      <NotificationPrefs prefs={me.notif_prefs} />
    </div>
  );
}
