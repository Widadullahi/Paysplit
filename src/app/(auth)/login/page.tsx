import { LoginForm } from "@/components/auth/AuthForms";
export const metadata = { title: "Log in" };
export default async function Page({ searchParams }: { searchParams: Promise<{ next?: string; error?: string }> }) {
  const sp = await searchParams;
  return <LoginForm next={sp.next} linkError={sp.error === "link"} />;
}
