import { Briefcase, GraduationCap, HeartPulse, Home, PiggyBank, Plane, ShoppingBag } from "lucide-react";
import { cx } from "@/components/ui";

const tones: Record<string, { soft: string; solid: string; bar: string }> = {
  green: { soft: "bg-gradient-to-b from-[#E8F8EC] to-white", solid: "bg-[#1F9D3A]", bar: "bg-[#1F9D3A]" },
  orange: { soft: "bg-gradient-to-b from-[#FFEDE4] to-white", solid: "bg-[#FF5A1F]", bar: "bg-[#FF5A1F]" },
  purple: { soft: "bg-gradient-to-b from-[#F1E8FF] to-white", solid: "bg-[#8B3DFF]", bar: "bg-[#8B3DFF]" },
  blue: { soft: "bg-gradient-to-b from-brand-50 to-white", solid: "bg-brand-500", bar: "bg-brand-500" },
  pink: { soft: "bg-gradient-to-b from-[#FFE8F3] to-white", solid: "bg-[#E5307C]", bar: "bg-[#E5307C]" },
};
export const walletTone = (c: string) => tones[c] ?? tones.blue;
const icons: Record<string, typeof Plane> = { Vacation: Plane, Emergency: HeartPulse, Investment: ShoppingBag, Rent: Home, Education: GraduationCap, Savings: PiggyBank, Other: Briefcase };
export function WalletIcon({ w, size = "md" }: { w: { color: string; category: string }; size?: "md" | "lg" }) {
  const I = icons[w.category] ?? PiggyBank;
  return <span aria-hidden className={cx("grid shrink-0 place-items-center rounded-lg text-white", walletTone(w.color).solid, size === "lg" ? "h-12 w-12" : "h-10 w-10")}><I size={size === "lg" ? 24 : 20} /></span>;
}
