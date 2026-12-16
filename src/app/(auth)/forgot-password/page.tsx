import { ForgotForm } from "@/components/auth/AuthForms";
export const metadata = { title: "Forgot password" };
export default async function Page({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const sp = await searchParams;
  return <ForgotForm expired={sp.error === "expired"} />;
}
