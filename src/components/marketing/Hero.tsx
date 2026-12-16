import { Arimo, Poppins } from "next/font/google";
import Image from "next/image";
import { MarketingNav } from "./MarketingNav";

const arimo = Arimo({ subsets: ["latin"], weight: "400", variable: "--font-arimo" });
const poppins = Poppins({ subsets: ["latin"], weight: ["400", "500"], variable: "--font-poppins" });

// Figma "Paysplit Cover" (node 6418:11665), 1440 × 873: top bar + 801px hero.
// The laptop artwork sits on an "artboard" that is the hero minus its first 80px (1360 × 801);
// every layer below is placed in percentages of that artboard so it scales on smaller screens.
const art = {
  macbook: { left: "13.994%", top: "21.122%", width: "74.214%", height: "76.527%" },
  screen: { left: "39.279%", top: "22.584%", width: "47.871%", height: "69.948%" },
  platform: { left: "0%", top: "83.693%", width: "100%", height: "16.307%" },
};

const coverBg = [
  "radial-gradient(37% 110% at 13% 115%, rgba(51,167,245,.31) 0%, rgba(51,167,245,0) 100%)",
  "radial-gradient(31% 106% at 67% 112%, rgba(51,167,245,.23) 0%, rgba(51,167,245,.172) 45%, rgba(51,167,245,0) 100%)",
  "linear-gradient(90deg, #000 0%, #121212 100%)",
].join(", ");

function StoreBadge({ icon, iconSize, label, className }: { icon: string; iconSize: number; label: string; className: string }) {
  return (
    <span className={`flex items-center justify-center gap-[6px] rounded-[20px] bg-[#121212] ${className}`}>
      <Image src={icon} alt="" width={iconSize} height={iconSize} className="shrink-0" />
      <span className="flex w-[100px] flex-col font-[family-name:var(--font-poppins)]">
        <span className="text-[11px] leading-[1.3] text-[#b3b3b3]">Download on the</span>
        <span className="h-[24.49px] text-[16px] font-medium leading-[1.5] text-white">{label}</span>
      </span>
    </span>
  );
}

function Artboard() {
  return (
    <div aria-hidden className="absolute inset-0">
      <div className="absolute" style={art.macbook}><Image src="/hero/macbook.png" alt="" fill priority sizes="(min-width:1024px) 1010px, 120vw" className="object-cover" /></div>
      <div className="absolute" style={art.screen}><Image src="/hero/dashboard.png" alt="" fill priority sizes="(min-width:1024px) 652px, 80vw" className="object-cover" /></div>
      <div className="absolute min-[1441px]:[mask-image:linear-gradient(to_left,transparent,#000_180px)]" style={art.platform}><Image src="/hero/platform.png" alt="" fill sizes="(min-width:1024px) 1360px, 160vw" className="object-cover" /></div>
    </div>
  );
}

export function Hero() {
  return (
    <div className={`${arimo.variable} ${poppins.variable} fixed inset-0 isolate flex h-dvh w-full flex-col overflow-hidden`} style={{ backgroundImage: coverBg }}>
      <MarketingNav />
      {/* space for the fixed top bar (72px, as in the design) so the hero sits exactly where it does in Figma */}
      <div aria-hidden className="h-[72px] shrink-0" />

      {/* The section is a size container capped at 1440px. From lg up, every hero measurement is the design's
          pixel value in container units (n/14.4 cqw), so at 1440 it's pixel-exact and below that it scales as one piece. */}
      <section id="main" className="@container relative z-[1] mx-auto flex min-h-0 w-full max-w-[1440px] flex-1 flex-col overflow-hidden">
        <div className="relative flex min-h-0 flex-1 flex-col justify-between lg:block lg:h-full lg:max-h-[calc(801cqw/14.4)]">
          <div className="absolute bottom-0 top-0 hidden lg:left-[calc(80cqw/14.4)] lg:block lg:w-[calc(1360cqw/14.4)]"><Artboard /></div>
          <div aria-hidden className="absolute hidden rounded-full bg-[#121212cc] lg:left-[calc(620cqw/14.4)] lg:top-[calc(497cqw/14.4)] lg:block lg:size-[calc(720cqw/14.4)] lg:blur-[calc(97.05cqw/14.4)]" />

          <div className="relative z-[1] flex flex-col items-start gap-[24px] px-6 pt-8 sm:gap-[33px] sm:pt-12 lg:absolute lg:left-[calc(56cqw/14.4)] lg:top-[calc(150cqw/14.4)] lg:gap-[calc(33cqw/14.4)] lg:px-0 lg:pt-0">
            <h1 className="max-w-[493px] font-[family-name:var(--font-arimo)] text-[40px] leading-[38px] text-white [text-box:trim-both_cap_alphabetic] sm:text-[56px] sm:leading-[50px] lg:w-[calc(493cqw/14.4)] lg:max-w-none lg:text-[calc(70cqw/14.4)] lg:leading-[calc(61cqw/14.4)]">
              We automate salary partitions that ignite financial clarity.
            </h1>
            <div className="flex flex-wrap items-start gap-[8px]">
              <StoreBadge icon="/hero/apple.png" iconSize={28} label="App Store" className="w-[178px] px-[20px] py-[10px]" />
              <StoreBadge icon="/hero/google-play.png" iconSize={24} label="Google play" className="w-[173px] p-[10px]" />
            </div>
          </div>

          {/* below lg: same artboard, scaled and shifted so the laptop stays in view */}
          <div className="relative -ml-[55%] mt-auto aspect-[1360/801] w-[160%] shrink-0 lg:hidden"><Artboard /></div>
        </div>
      </section>
    </div>
  );
}
