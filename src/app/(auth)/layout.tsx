import { Hero } from "@/components/marketing/Hero";

// Figma "Authentication" (node 6101:33312): every auth step is a modal over the landing page,
// which sits behind a blurred dark scrim.
export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="relative min-h-dvh bg-black">
      <div inert aria-hidden className="pointer-events-none"><Hero /></div>
      <main id="main" className="fixed inset-0 z-40 overflow-y-auto bg-[rgba(23,25,24,.44)] backdrop-blur-[4px]">
        <div className="flex min-h-full items-center justify-center px-4 py-10">{children}</div>
      </main>
    </div>
  );
}
