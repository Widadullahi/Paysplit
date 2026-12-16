"use client";
import { Children, useRef, useState, type ReactNode } from "react";
import { cx } from "@/components/ui";

/** Horizontal snap carousel with the Figma pager dots (30px black active, 12px faint others). */
export function MCarousel({ children, gap = 16, className }: { children: ReactNode; gap?: number; className?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const [active, setActive] = useState(0);
  const n = Children.count(children);
  const onScroll = () => {
    const el = ref.current; if (!el) return;
    const kids = [...el.children] as HTMLElement[];
    const x = el.scrollLeft + 16;
    let i = kids.findIndex((k) => k.offsetLeft + k.offsetWidth / 2 > x);
    if (el.scrollLeft + el.clientWidth >= el.scrollWidth - 2) i = n - 1;
    setActive(Math.max(0, i));
  };
  return (
    <div className={cx("flex w-full flex-col items-center gap-3", className)}>
      <div ref={ref} onScroll={onScroll} className="flex w-full snap-x snap-mandatory overflow-x-auto px-4 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden" style={{ gap, scrollPaddingInline: 16 }}>
        {children}
      </div>
      {n > 1 && <div aria-hidden className="flex gap-[1.5px]">{Array.from({ length: n }, (_, i) => <i key={i} className={cx("h-1 rounded-full transition-all", i === active ? "w-[30px] bg-black" : "w-3 bg-[#0000001a]")} />)}</div>}
    </div>
  );
}
