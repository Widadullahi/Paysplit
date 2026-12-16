"use client";
import Link from "next/link";
import { useEffect, useRef } from "react";

// Rays from the Figma overlays (6279:7532 / 6565:10060), drawn around (195.07, 105.96) at scale 1.
const RAYS = [
  "M502.965 15.8029C521.376 76.6405 521.355 141.568 502.905 202.394L254.393 127.013C257.952 115.281 257.956 102.757 254.405 91.0223L502.965 15.8029Z",
  "M456.048 297.099C418.89 348.669 367.289 388.077 307.758 410.352L216.751 167.127C228.234 162.83 238.187 155.229 245.355 145.282L456.048 297.099Z",
  "M204.058 430.627C140.521 432.416 77.8769 415.347 24.0305 381.572L162.022 161.575C172.409 168.09 184.492 171.382 196.747 171.037L204.058 430.627Z",
  "M-55.046 311.491C-95.0482 262.094 -119.524 201.956 -125.384 138.665L133.203 114.72C134.333 126.929 139.054 138.528 146.77 148.056L-55.046 311.491Z",
  "M-117.717 33.2829C-102.759 -28.4945 -69.839 -84.4575 -23.1099 -127.545L152.931 63.3731C143.918 71.6842 137.568 82.4787 134.683 94.3948L-117.717 33.2829Z",
  "M65.2746 -185.442C123.442 -211.07 187.896 -218.895 250.506 -207.93L205.707 47.87C193.631 45.755 181.198 47.2643 169.979 52.2075L65.2746 -185.442Z",
  "M350.176 -172.861C405.858 -142.206 451.212 -95.7457 480.517 -39.342L250.072 80.3884C244.419 69.5089 235.671 60.5473 224.931 54.6344L350.176 -172.861Z",
];
export function Rays({ cy, scale, height }: { cy: number; scale: number; height: number }) {
  return (
    <svg aria-hidden className="pointer-events-none absolute left-1/2 top-0 -translate-x-1/2" width="390" height={height} viewBox={`0 0 390 ${height}`}>
      <defs><radialGradient id="ray-fade" cx="195.07" cy="105.96" r="320" gradientUnits="userSpaceOnUse"><stop stopColor="#DFDFDF" /><stop offset="0.75" stopColor="#DFDFDF" stopOpacity="0" /></radialGradient></defs>
      <g transform={`translate(195 ${cy}) scale(${scale}) translate(-195.07 -105.96)`} fill="url(#ray-fade)" fillOpacity="0.42">
        {RAYS.map((d) => <path key={d} d={d} />)}
      </g>
    </svg>
  );
}

/** Figma success sheet (6565:9993): rays, gradient check badge, bold title, Close / Go Home. */
export function SuccessSheet({ open, onClose, title, body, homeHref = "/dashboard" }: { open: boolean; onClose: () => void; title: string; body: string; homeHref?: string }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => { const d = ref.current; if (!d) return; if (open && !d.open) d.showModal(); if (!open && d.open) d.close(); }, [open]);
  return (
    <dialog ref={ref} onClose={onClose} onClick={(e) => e.target === ref.current && onClose()} aria-labelledby="success-title"
      className="m-auto w-full max-w-[390px] overflow-hidden rounded-[32px] bg-[#fbfbfb] p-0 backdrop:bg-[#0000000d] backdrop:backdrop-blur-[2.5px] max-md:mb-0 max-md:rounded-b-none">
      {open && (
        <div className="relative h-[399px]">
          <Rays cy={93} scale={0.7714} height={399} />
          <div className="absolute left-1/2 top-[47.5px] flex size-[91.2px] -translate-x-1/2 items-center justify-center rounded-full border-[3.857px] border-white bg-gradient-to-b from-black to-[#33a7f5]">
            <svg width="51" height="39" viewBox="0 0 51 39" fill="none" aria-hidden className="scale-[0.745]"><path d="M6.52002 19.157L19.1606 31.794L44.4312 6.5199" strokeWidth="13.0399" strokeLinecap="round" strokeLinejoin="round" stroke="white" /></svg>
          </div>
          <div className="absolute inset-x-0 top-[200px] flex flex-col items-center gap-[2px] px-4 text-center">
            <h2 id="success-title" className="text-[20px] font-bold leading-[1.2] text-[#323232]">{title}</h2>
            <p className="font-[family-name:var(--font-display)] text-[16px] font-medium leading-[1.6] text-[#7c7c7c]">{body}</p>
          </div>
          <div className="absolute inset-x-4 top-[310px] grid grid-cols-2 gap-4">
            <button type="button" onClick={onClose} className="flex h-[50px] items-center justify-center rounded-[12px] border border-[#d6edfd] bg-white text-[16px] font-medium text-[#33a7f5]">Close</button>
            <Link href={homeHref} onClick={onClose} className="flex h-[50px] items-center justify-center rounded-[12px] bg-[#33a7f5] text-[16px] font-medium text-white">Go Home</Link>
          </div>
        </div>
      )}
    </dialog>
  );
}
