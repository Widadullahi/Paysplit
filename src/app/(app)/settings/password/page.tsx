import { ChangePasswordForm } from "@/components/app/SettingsForms";
import { MHeader } from "@/components/mobile/Mobile";
import { requireUser } from "@/lib/server/auth";

export const metadata = { title: "Change Password" };

/** Figma Change Password 6389:17022. */
export default async function PasswordSettings() {
  await requireUser();
  return (
    <div className="mx-auto max-w-xl max-md:-mx-4 max-md:min-h-dvh max-md:bg-[#F6F7F9] max-md:px-4 max-md:pb-32 md:pt-6">
      <MHeader title="Password" back="/settings" className="pb-[39px] pt-[17px]" />
      <ChangePasswordForm />
    </div>
  );
}
