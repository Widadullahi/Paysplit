import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { VerifyEmailForm } from "@/components/auth/AuthForms";
import { supabaseServer } from "@/lib/server/supabase";

export const metadata = { title: "Verify your email" };
export default async function Page() {
  const sb = await supabaseServer();
  const { data } = await sb.auth.getUser();
  if (!data.user) redirect("/login");
  if (!data.user.app_metadata?.email_otp) redirect("/welcome");
  const sandboxCode = (await cookies()).get("ps_sandbox_code")?.value;
  return <VerifyEmailForm email={data.user.email ?? ""} sandboxCode={sandboxCode} />;
}
