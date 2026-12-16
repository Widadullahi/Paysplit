import Link from "next/link";
import { CreateAccountButton } from "@/components/app/SettingsForms";
import { MHeader } from "@/components/mobile/Mobile";
import { MCopy } from "@/components/mobile/Menus";
import { env } from "@/lib/server/env";
import { requireUser } from "@/lib/server/auth";
import { getMain } from "@/lib/server/queries";

export const metadata = { title: "Account Details" };

/** Figma Profile > Account Details: the salary account to give an employer. */
export default async function AccountDetails() {
  const me = await requireUser();
  const main = await getMain(me);
  const a = main.account;
  const payLink = `${env.appUrl}/pay/${me.id}`;
  return (
    <div className="mx-auto max-w-xl max-md:-mx-4 max-md:min-h-dvh max-md:bg-[#F6F7F9] max-md:px-4 max-md:pb-32 md:pt-6">
      <MHeader title="Account Details" back="/settings" className="pb-[32px] pt-[17px]" />
      {/* Figma Account Details 6389:17534 */}
      {a ? (
        <div className="flex flex-col leading-normal">
          <div className="flex flex-col gap-3 rounded-t-[16px] border-x border-t border-[#ebf6fe] px-3 py-[10px]" style={{ backgroundImage: "linear-gradient(183deg, #eaf6ff 27.5%, rgba(234,246,255,0) 98.9%), linear-gradient(#fff, #fff)" }}>
            <div className="flex items-center gap-[67px] text-[14px] text-[#171918]">{a.bank_name === "PayPal" ? "Your PayPal pay link" : "Account Number"}<MCopy text={a.bank_name === "PayPal" ? payLink : a.account_number} label={a.bank_name === "PayPal" ? "pay link" : "account number"} /></div>
            {a.bank_name === "PayPal"
              ? <p className="break-all font-[family-name:var(--font-greet)] text-[18px] font-bold text-[#171918]">{payLink}</p>
              : <p className="font-[family-name:var(--font-greet)] text-[36px] font-bold text-[#171918]">{a.account_number}</p>}
          </div>
          <div className="flex flex-col gap-[10px] rounded-b-[16px] border-x border-b border-[#ebf6fe] bg-white px-4 py-2">
            <div className="flex flex-col gap-[6px]"><p className="text-[12px] text-[#8e8e8e]">Account Name</p><p className="text-[14px] font-medium text-[#171918]">{a.account_name}</p></div>
            <div className="flex flex-col leading-[1.45]"><p className="text-[12px] text-[#888]">Bank Name:</p><p className="text-[14px] text-black">{a.bank_name === "PayPal" ? "PayPal (USD)" : a.bank_name}</p></div>
          </div>
        </div>
      ) : (
        <div className="rounded-[16px] bg-white p-4">
          {me.kyc_status === "approved" ? <><p className="mb-3 text-[14px] text-[#555653]">Your dedicated salary account hasn&apos;t been created yet.</p><CreateAccountButton /></>
            : <p className="text-[14px] text-[#555653]">Your dedicated salary account is created after you <Link href="/kyc" className="text-brand-500 underline">verify your identity</Link>.</p>}
        </div>
      )}
      <p className="mt-4 text-[13px] text-[#6b6b6b]">Give these details to your employer. Salary paid here is split by your rules.</p>
    </div>
  );
}
