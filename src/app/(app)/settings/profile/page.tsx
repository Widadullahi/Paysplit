import { ProfileForm } from "@/components/app/SettingsForms";
import { MHeader } from "@/components/mobile/Mobile";
import { requireUser } from "@/lib/server/auth";

export const metadata = { title: "Profile Details" };

export default async function ProfileDetails() {
  const me = await requireUser();
  return (
    <div className="mx-auto max-w-2xl max-md:-mx-4 max-md:min-h-dvh max-md:bg-[#F6F7F9] max-md:px-4 max-md:pb-32 md:pt-6">
      {/* Figma Profile Details 6572:11224 */}
      <MHeader title="Profile Details" back="/settings" className="pb-[32px] pt-[17px]" />
      <div className="mb-6 flex flex-col items-center gap-2">
        <span aria-hidden className="grid size-[100px] place-items-center rounded-full bg-[#33a7f5] text-[32px] font-medium text-white">{(me.first_name[0] ?? "U").toUpperCase()}{(me.last_name[0] ?? "").toUpperCase()}</span>
        <p className="text-[16px] font-semibold md:block max-md:hidden">{me.first_name} {me.last_name}</p>
      </div>
      <ProfileForm p={me} />
    </div>
  );
}
