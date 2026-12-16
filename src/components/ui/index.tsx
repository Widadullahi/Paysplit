import clsx from "clsx";
import Link from "next/link";
import type { ComponentProps, ReactNode } from "react";

export const cx = clsx;

type BtnVariant = "primary" | "outline" | "ghost" | "danger" | "dark";
const btn: Record<BtnVariant, string> = {
  primary: "bg-brand-500 text-white hover:bg-brand-600 disabled:bg-brand-200",
  outline: "border border-brand-500 text-brand-500 bg-white hover:bg-brand-50 disabled:opacity-50",
  ghost: "text-ink-800 hover:bg-ink-50 border border-ink-100 bg-white disabled:opacity-50 max-md:border-[#d6edfd] max-md:text-[#33a7f5]",
  danger: "bg-danger text-white hover:brightness-95 disabled:opacity-50",
  dark: "btn-glass text-white",
};
const size = { sm: "h-9 px-3 text-sm rounded-lg", md: "h-12 px-5 text-[15px] rounded-[12px]", lg: "h-[60px] px-6 text-base rounded-[12px] max-md:h-[50px] max-md:px-[18px]" };
export function Button({ variant = "primary", size: s = "md", className, ...p }: ComponentProps<"button"> & { variant?: BtnVariant; size?: keyof typeof size }) {
  return <button className={cx("inline-flex items-center justify-center gap-2 font-medium transition-colors disabled:cursor-not-allowed", btn[variant], size[s], className)} {...p} />;
}
export function ButtonLink({ variant = "primary", size: s = "md", className, ...p }: ComponentProps<typeof Link> & { variant?: BtnVariant; size?: keyof typeof size }) {
  return <Link className={cx("inline-flex items-center justify-center gap-2 font-medium transition-colors", btn[variant], size[s], className)} {...p} />;
}

export function Field({ label, error, hint, children, htmlFor }: { label: string; error?: string; hint?: string; children: ReactNode; htmlFor: string }) {
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={htmlFor} className="text-sm font-medium text-ink-850 max-md:leading-5 max-md:text-[#344054]">{label}</label>
      {children}
      {hint && !error && <p className="text-xs text-ink-600">{hint}</p>}
      {error && <p className="text-xs text-danger" role="alert">{error}</p>}
    </div>
  );
}
const inputCls = "h-[60px] w-full rounded-[12px] border border-[#D0D5DD] bg-white px-4 text-[15px] text-ink-850 placeholder:text-ink-500 focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-100 disabled:bg-ink-50 max-md:h-[50px] max-md:border-[#ededed] max-md:px-[14px] max-md:text-[16px] max-md:text-black max-md:placeholder:text-[#667085]";
export const Input = ({ className, ...p }: ComponentProps<"input">) => <input className={cx(inputCls, className)} {...p} />;
export const Select = ({ className, ...p }: ComponentProps<"select">) => <select className={cx(inputCls, "appearance-none bg-[url('data:image/svg+xml;utf8,<svg xmlns=%22http://www.w3.org/2000/svg%22 width=%2216%22 height=%2216%22 viewBox=%220 0 24 24%22 fill=%22none%22 stroke=%22%23414141%22 stroke-width=%222%22><path d=%22m6 9 6 6 6-6%22/></svg>')] bg-[right_1rem_center] bg-no-repeat pr-10 ps-select", className)} {...p} />;

/** Two buttons side by side under a divider (modal footers). */
export function ButtonRow({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cx("-mx-6 mt-2 grid grid-cols-2 gap-3 border-t border-ink-100 px-6 pt-5 sm:-mx-[52px] sm:px-[52px] max-md:mx-0 max-md:gap-4 max-md:border-0 max-md:px-0 max-md:pt-3", className)}>{children}</div>;
}

export function Card({ className, ...p }: ComponentProps<"div">) {
  return <div className={cx("rounded-2xl border border-ink-100 bg-white", className)} {...p} />;
}
export function Panel({ title, action, children, className }: { title: ReactNode; action?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={cx("rounded-2xl bg-[#F6F7F9] p-2", className)}>
      <div className="flex flex-wrap items-center justify-between gap-3 px-3 py-2"><h2 className="text-lg text-ink-850">{title}</h2>{action}</div>
      <div className="rounded-xl border border-ink-100 bg-white">{children}</div>
    </section>
  );
}

const badgeTone = {
  success: "bg-[#E8F8EC] text-[#1F8A3A]", failed: "bg-[#FFEBEB] text-[#D92D20]", pending: "bg-[#FFF4E8] text-[#B54708]",
  retrying: "bg-brand-50 text-brand-700", neutral: "bg-white border border-ink-150 text-ink-850", info: "bg-brand-50 text-brand-700",
};
export function Badge({ tone = "neutral", children }: { tone?: keyof typeof badgeTone; children: ReactNode }) {
  return <span className={cx("inline-flex items-center rounded-md px-2 py-0.5 text-xs font-medium", badgeTone[tone])}>{children}</span>;
}
export const statusTone = (s: string): keyof typeof badgeTone =>
  s === "success" || s === "completed" || s === "approved" || s === "split" ? "success" : s === "failed" || s === "rejected" ? "failed" : s === "retrying" ? "retrying" : s === "pending" || s === "in_review" || s === "partial" || s === "insufficient_funds" || s === "skipped_insufficient" || s === "held" ? "pending" : "neutral";
export const statusLabel = (s: string) => s.replace(/_/g, " ").replace(/^\w/, (c) => c.toUpperCase());

export function PageHeader({ title, crumbs, action }: { title: string; crumbs: { label: string; href?: string }[]; action?: ReactNode }) {
  return (
    <div className="mb-6 flex flex-wrap items-start justify-between gap-4">
      <div>
        <h1 className="text-2xl text-ink-850">{title}</h1>
        <nav aria-label="Breadcrumb" className="mt-2 text-sm">
          <ol className="flex gap-2 text-ink-600">
            {crumbs.map((c, i) => (
              <li key={c.label} className="flex gap-2">
                {i > 0 && <span aria-hidden>/</span>}
                {c.href ? <Link href={c.href} className="text-brand-500 hover:underline">{c.label}</Link> : <span aria-current="page">{c.label}</span>}
              </li>
            ))}
          </ol>
        </nav>
      </div>
      {action}
    </div>
  );
}

export function Empty({ title, body, action }: { title: string; body?: string; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center justify-center gap-2 px-6 py-14 text-center">
      <div aria-hidden className="mb-2 grid h-12 w-12 place-items-center rounded-full bg-brand-50 text-brand-500">◎</div>
      <p className="font-medium text-ink-850">{title}</p>
      {body && <p className="max-w-sm text-sm text-ink-600">{body}</p>}
      {action && <div className="mt-3">{action}</div>}
    </div>
  );
}

export function Alert({ tone = "info", children }: { tone?: "info" | "error" | "success" | "warning"; children: ReactNode }) {
  const t = { info: "bg-brand-50 text-brand-800 border-brand-150", error: "bg-[#FFEBEB] text-[#B42318] border-[#FECDCA]", success: "bg-[#E8F8EC] text-[#1F6B33] border-[#B7EBC6]", warning: "bg-[#FFF4E8] text-[#93370D] border-[#FEDF89]" }[tone];
  return <div role={tone === "error" ? "alert" : "status"} className={cx("rounded-xl border px-4 py-3 text-sm", t)}>{children}</div>;
}

export function Skeleton({ className }: { className?: string }) {
  return <div className={cx("animate-pulse rounded-lg bg-ink-100", className)} />;
}

export const Th = ({ className, ...p }: ComponentProps<"th">) => <th scope="col" className={cx("px-4 py-3 text-left text-xs font-normal text-ink-700", className)} {...p} />;
export const Td = ({ className, ...p }: ComponentProps<"td">) => <td className={cx("px-4 py-3.5 text-sm text-ink-850", className)} {...p} />;
