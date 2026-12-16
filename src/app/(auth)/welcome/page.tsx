import { WelcomeModal } from "@/components/auth/AuthForms";
import { requireUser } from "@/lib/server/auth";

export const metadata = { title: "Welcome to PaySplit" };
export default async function Page() {
  const me = await requireUser();
  return <WelcomeModal firstName={me.first_name ?? ""} />;
}
