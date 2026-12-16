import { useId } from "react";

// Paysplit brand mark from the Figma file (vuesax "forbidden" shape): a blue octagon cut by a
// diagonal slash that runs past the octagon at both ends. Drawn on a 30×30 grid like the design.
const OCTAGON = "M9 2.5h12l6.5 6.5v12L21 27.5H9L2.5 21V9z";
const SLASH = { x1: 27.4, y1: 2.2, x2: 4.4, y2: 27.6 };

export function LogoMark({ className = "h-7 w-7", dark = false }: { className?: string; dark?: boolean }) {
  const id = useId().replace(/:/g, "");
  const fill = dark ? "#111" : "#33A7F5";
  return (
    <svg viewBox="0 0 30 30" className={className} aria-hidden>
      <defs>
        {/* cut the slash out of the octagon */}
        <mask id={`${id}-cut`} maskUnits="userSpaceOnUse" x="0" y="0" width="30" height="30">
          <rect width="30" height="30" fill="#fff" />
          <line {...SLASH} stroke="#000" strokeWidth="2.2" strokeLinecap="round" />
        </mask>
        {/* show the slash only where it leaves the octagon */}
        <mask id={`${id}-out`} maskUnits="userSpaceOnUse" x="0" y="0" width="30" height="30">
          <rect width="30" height="30" fill="#fff" />
          <path d={OCTAGON} fill="#000" />
        </mask>
      </defs>
      <path d={OCTAGON} fill={fill} mask={`url(#${id}-cut)`} />
      <line {...SLASH} stroke={fill} strokeWidth="1.6" strokeLinecap="round" mask={`url(#${id}-out)`} />
    </svg>
  );
}

export function Logo({ light = false }: { light?: boolean }) {
  return (
    <span className="inline-flex items-center gap-[9px]">
      <LogoMark className="h-[30px] w-[30px]" />
      <span className={`text-[16px] font-medium ${light ? "text-white" : "text-ink-850"}`}>Paysplit</span>
    </span>
  );
}
