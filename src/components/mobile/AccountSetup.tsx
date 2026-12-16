"use client";
import { ArrowRight2 } from "iconsax-reactjs";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { cx } from "@/components/ui";

// Figma: onboarding card 6699:10553; overlay "Complete Account Setup" 6279:7468 (34%), 6713:11186 (50%), 6713:11281 (100%).
type Props = { kycDone: boolean; setupDone: boolean };

export function AccountSetupCard(p: Props) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" onClick={() => setOpen(true)}
        className="flex w-full items-center justify-between rounded-[16px] border-[0.5px] border-[#c2e5fc] p-3 text-left"
        style={{ backgroundImage: "linear-gradient(90deg, rgba(255,255,255,0.05) 0%, rgba(51,167,245,0.05) 100%), linear-gradient(90deg,#fff,#fff)" }}>
        <span className="flex min-w-0 items-center gap-3">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/figma/onboarding-badge.png" alt="" width={24} height={30} className="h-[30px] w-6 shrink-0" />
          <span className="flex min-w-0 flex-col gap-2">
            <b className="w-fit bg-gradient-to-r from-[#33a7f5] to-black bg-clip-text text-[14px] font-semibold leading-[1.5] text-transparent">Complete Onboarding</b>
            <span className="max-w-[250px] text-[12px] leading-4 text-[#101010]">{p.kycDone ? "Add your salary source and set your first split rule" : "Verify your account to unlock splitting and get a dedicated account number"}</span>
          </span>
        </span>
        <ArrowRight2 size={18} color="#33a7f5" className="shrink-0" />
      </button>
      <AccountSetupModal {...p} open={open} onClose={() => setOpen(false)} />
    </>
  );
}

const STAR = "M6.65741 0L8.87924 3.94192L13.3148 4.83688L10.2524 8.16808L10.7719 12.6631L6.65741 10.78L2.54291 12.6631L3.06242 8.16808L1.38283e-05 4.83688L4.43558 3.94192L6.65741 0Z";
const TICK = "M7 1.16663C3.78583 1.16663 1.16666 3.78579 1.16666 6.99996C1.16666 10.2141 3.78583 12.8333 7 12.8333C10.2142 12.8333 12.8333 10.2141 12.8333 6.99996C12.8333 3.78579 10.2142 1.16663 7 1.16663ZM9.78833 5.65829L6.48083 8.96579C6.39916 9.04746 6.28833 9.09413 6.17166 9.09413C6.055 9.09413 5.94416 9.04746 5.8625 8.96579L4.21166 7.31496C4.0425 7.14579 4.0425 6.86579 4.21166 6.69663C4.38083 6.52746 4.66083 6.52746 4.83 6.69663L6.17166 8.03829L9.17 5.03996C9.33916 4.87079 9.61917 4.87079 9.78833 5.03996C9.9575 5.20913 9.9575 5.48329 9.78833 5.65829Z";

// Figma pie: 118px, ring #D6EDFD (outer r 59, inner r 37.58), blue arc from 12 o'clock clockwise.
function Pie({ pct }: { pct: number }) {
  const r = (59 + 37.58) / 2, w = 59 - 37.58, c = 2 * Math.PI * r;
  return (
    <div className="relative size-[118px]">
      <svg width="118" height="118" viewBox="0 0 118 118" aria-hidden>
        <circle cx="59" cy="59" r={r} fill="none" stroke="#d6edfd" strokeWidth={w} />
        <circle cx="59" cy="59" r={r} fill="none" stroke="#33a7f5" strokeWidth={w} strokeDasharray={`${(pct / 100) * c} ${c}`} transform="rotate(-90 59 59)" />
      </svg>
      <span className="absolute inset-0 grid place-items-center text-[17.48px] font-medium leading-[1.2] text-black">{pct}%</span>
    </div>
  );
}

export function AccountSetupModal({ kycDone, setupDone, open, onClose }: Props & { open: boolean; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => { const d = ref.current; if (!d) return; if (open && !d.open) d.showModal(); if (!open && d.open) d.close(); }, [open]);
  const done = [true, kycDone, kycDone && setupDone];
  const pct = done[2] ? 100 : done[1] ? 50 : 34; // Figma's three states
  const steps = [
    { t: "Sign up Account", s: "Create your Paysplit account" },
    { t: "Profile & Identity Verification", s: "Verify using a government-issued ID" },
    { t: "Setup Checklist", s: "Add salary source and set your first rule." },
  ];
  const cta = !kycDone ? { href: "/kyc", l: "Continue to KYC" } : !setupDone ? { href: "/onboarding", l: "Continue to Setup Checklist" } : { href: "/dashboard", l: "Go To Dashboard" };
  return (
    <dialog ref={ref} onClose={onClose} onClick={(e) => e.target === ref.current && onClose()} aria-labelledby="setup-title"
      className="m-auto h-[min(798px,calc(100dvh-46px))] w-full max-w-[390px] overflow-hidden rounded-[32px] bg-[#fbfbfb] p-0 backdrop:bg-[#0000000d] backdrop:backdrop-blur-[2.5px] max-md:mb-0 max-md:rounded-b-none">
      {open && (
        <div className="relative flex h-full flex-col overflow-y-auto">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/figma/setup-rays.svg" alt="" aria-hidden className="pointer-events-none absolute left-1/2 top-0 h-[564px] w-[390px] max-w-none -translate-x-1/2" />
          <button type="button" onClick={onClose} aria-label="Close" className="absolute left-[330px] top-[21px] z-10 rounded-[20px] bg-[#ffffff80] p-[10px]">
            <svg width="24" height="24" viewBox="10 10 24 24" fill="none" aria-hidden><path d="M22 32C27.5 32 32 27.5 32 22C32 16.5 27.5 12 22 12C16.5 12 12 16.5 12 22C12 27.5 16.5 32 22 32Z" stroke="#464646" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" /><path d="M19.17 24.83L24.83 19.17M24.83 24.83L19.17 19.17" stroke="#464646" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" /></svg>
          </button>
          <div className="relative mx-auto mt-[47px] shrink-0" role="img" aria-label={`${pct}% complete`}><Pie pct={pct} /></div>
          <div className="relative mx-4 mt-4 flex flex-col items-center gap-5">
            <div className="flex flex-col items-center gap-1 text-center">
              <h2 id="setup-title" className="text-[20px] font-semibold leading-7 text-[#101828]">Complete Account Setup</h2>
              <p className="max-w-[329px] text-[14px] leading-5 text-[#475467]">Verify your account to upgrade to a Tier 2. Unlock splitting and get a dedicated account number</p>
            </div>
            <ol className="flex w-full flex-col items-center gap-[2px]">
              {steps.map((st, i) => {
                const blue = done[i] || (i === 1);
                return (
                  <li key={st.t} className="flex w-full flex-col items-center gap-[2px]">
                    {i > 0 && <span aria-hidden className="h-4 border-l-2 border-dotted border-[#33a7f5]" />}
                    <div className={cx("flex w-full flex-col gap-[6px] rounded-[20px] border bg-white", blue ? "border-[#c2e5fc] p-3" : "border-[#e4e4e4] p-4")}>
                      <div className="flex items-start justify-between">
                        <span className={cx("flex items-center gap-[10px] rounded-[50px] px-3 py-2 text-[12px] leading-none tracking-[0.3px] text-white", done[i] ? "bg-[#33a7f5]" : "bg-[#c9c9c9]")}>
                          <svg width="14" height="13" viewBox="0 0 14 13" aria-hidden><path d={STAR} fill="#fff" /></svg>Step {i + 1}
                        </span>
                        {done[i] && (
                          <span className="flex w-[65px] items-center justify-center gap-1 rounded-[12px] border border-white bg-[#34c759] px-2 py-[6px] text-[10px] leading-none text-white drop-shadow-[0_2px_2.5px_#34c75933]">
                            <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden><path d={TICK} fill="#fff" /></svg>Done
                          </span>
                        )}
                      </div>
                      <p className="text-[16px] font-semibold leading-5 tracking-[0.3px] text-[#121212]">{st.t}</p>
                      <p className="text-[14px] leading-6 text-[#4f4e55]">{st.s}</p>
                    </div>
                  </li>
                );
              })}
            </ol>
          </div>
          <div className="relative mt-auto px-4 pb-8 pt-6">
            <Link href={cta.href} onClick={onClose} className="flex h-[50px] w-full items-center justify-center rounded-[12px] bg-[#33a7f5] px-[18px] py-[10px] text-[16px] font-medium leading-6 text-white">{cta.l}</Link>
          </div>
        </div>
      )}
    </dialog>
  );
}
