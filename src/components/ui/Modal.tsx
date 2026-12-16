"use client";
import { X } from "lucide-react";
import { useEffect, useRef, type ReactNode } from "react";

/** Desktop: centred card with the banded header. Phone: Figma bottom sheet (6479:13414) with textured header, close-circle and DM Sans title. */
export function Modal({ open, onClose, title, subtitle, children, width = "max-w-[560px]" }: { open: boolean; onClose: () => void; title: string; subtitle?: string; children: ReactNode; width?: string }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current; if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);
  return (
    <dialog ref={ref} onClose={onClose} onClick={(e) => e.target === ref.current && onClose()} aria-labelledby="modal-title"
      className={`modal-shadow m-auto max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] ${width} overflow-y-auto rounded-[20px] bg-white p-0 max-md:mb-0 max-md:mt-auto max-md:max-h-[calc(100dvh-24px)] max-md:w-full max-md:max-w-none max-md:rounded-b-none max-md:rounded-t-[32px] max-md:bg-[#fbfbfb] max-md:backdrop:bg-[#0000000d] max-md:backdrop:backdrop-blur-[2.5px]`}>
      {open && (
        <div className="relative">
          {/* phone header */}
          <div className="relative h-[96px] bg-white bg-[url(/figma/sheet-header.png)] bg-[length:100%_100%] md:hidden">
            <button type="button" onClick={onClose} aria-label="Close" className="absolute right-[21px] top-3 rounded-[20px] bg-[#ffffff80] p-[10px]">
              <svg width="24" height="24" viewBox="10 10 24 24" fill="none" aria-hidden><path d="M22 32C27.5 32 32 27.5 32 22C32 16.5 27.5 12 22 12C16.5 12 12 16.5 12 22C12 27.5 16.5 32 22 32Z" stroke="#464646" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" /><path d="M19.17 24.83L24.83 19.17M24.83 24.83L19.17 19.17" stroke="#464646" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" /></svg>
            </button>
            <h2 id="modal-title" className="absolute inset-x-4 top-[44px] text-center font-[family-name:var(--font-display)] text-[20px] font-semibold leading-7 text-[#101828]">{title}</h2>
          </div>
          {subtitle && <p className="-mt-2 px-4 text-center text-[14px] leading-5 text-[#475467] md:hidden">{subtitle}</p>}
          {/* desktop header */}
          <div className="modal-band border-b border-ink-100 px-6 pb-7 pt-11 text-center max-md:hidden sm:px-[52px]">
            <button type="button" onClick={onClose} aria-label="Close" className="absolute right-5 top-5 rounded-lg p-1 text-ink-700 hover:bg-ink-50"><X size={20} /></button>
            <h2 aria-hidden className="font-[family-name:var(--font-display)] text-2xl font-semibold text-ink-850">{title}</h2>
            {subtitle && <p className="mt-1 text-sm text-ink-700">{subtitle}</p>}
          </div>
          <div className="px-6 pb-6 pt-5 max-md:px-4 max-md:pb-[39px] max-md:pt-7 sm:px-[52px]">{children}</div>
        </div>
      )}
    </dialog>
  );
}
