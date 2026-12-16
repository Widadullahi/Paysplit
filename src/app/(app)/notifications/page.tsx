import { Empty, PageHeader } from "@/components/ui";
import { MEmpty, MHeader, MTabs } from "@/components/mobile/Mobile";
import { requireUser } from "@/lib/server/auth";
import { getNotifications } from "@/lib/server/queries";

export const metadata = { title: "Notifications" };

const HEX_OUT = "M12 0C18.6278 0 24 5.37225 24 12C24 18.6278 18.6278 24 12 24C5.37225 24 0 18.6278 0 12C0 5.37225 5.37225 0 12 0Z";
// Figma 6579:14275 (money in), 6579:14325 (red), 6579:14333 (blue)
function NotifIcon({ type }: { type: string }) {
  if (type.startsWith("payin") || type.startsWith("split")) return (
    <svg width="30" height="30" viewBox="0 0 30 30" aria-hidden className="shrink-0"><path d="M15 0C23.2847 0 30 6.71531 30 15C30 23.2847 23.2847 30 15 30C6.71531 30 0 23.2847 0 15C0 6.71531 6.71531 0 15 0ZM15 5.625L13.3134 6.61406L8.71875 9.32344L7.03125 10.3125V19.6875L8.71781 20.6766L13.3556 23.3859L15.0422 24.375L16.7288 23.3859L21.2822 20.6766L22.9688 19.6875V10.3125L21.2822 9.32344L16.6866 6.61406L15 5.625ZM15 9.58125L19.5956 12.2906V17.7094L15 20.4188L10.4044 17.7094V12.2906L15 9.58125Z" fill="#CCEAFF" /><path d="M15 5.625L13.3134 6.61406L8.71875 9.32344L7.03125 10.3125V19.6875L8.71781 20.6766L13.3556 23.3859L15.0422 24.375L16.7288 23.3859L21.2822 20.6766L22.9688 19.6875V10.3125L21.2822 9.32344L16.6866 6.61406L15 5.625ZM19.5956 12.2906L15 9.58125L10.4044 12.2906V17.7094L15 20.4188L19.5956 17.7094V12.2906Z" fillRule="evenodd" fill="#004EFF" /></svg>
  );
  const bad = type.includes("rejected") || type.includes("failed") || type === "insufficient_funds";
  return <svg width="24" height="24" viewBox="0 0 24 24" aria-hidden className="shrink-0"><path d={HEX_OUT} fill={bad ? "#FF383C" : "#33A7F5"} /></svg>;
}
const dayKey = (iso: string) => {
  const d = new Date(iso), now = new Date();
  const k = (x: Date) => x.toLocaleDateString("en-CA", { timeZone: "Africa/Lagos" });
  const y = new Date(now); y.setDate(now.getDate() - 1);
  return k(d) === k(now) ? "Today" : k(d) === k(y) ? "Yesterday" : d.toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "Africa/Lagos" });
};

export default async function Notifications({ searchParams }: { searchParams: Promise<{ f?: string }> }) {
  const [{ f }, me] = await Promise.all([searchParams, requireUser()]);
  const all = await getNotifications(me.id, 100);
  const tab = f === "unread" || f === "read" ? f : "all";
  const list = all.filter((n) => tab === "all" || (tab === "unread" ? !n.read_at : !!n.read_at));
  const groups = list.reduce<[string, typeof list][]>((acc, n) => { const k = dayKey(n.created_at); const last = acc.at(-1); if (last && last[0] === k) last[1].push(n); else acc.push([k, [n]]); return acc; }, []);
  return (
    <>
      {/* phone: Figma Notifications 6579:13919 */}
      <div className="-mx-4 min-h-dvh bg-[#F6F7F9] md:hidden">
        <div className="bg-white px-[18px] pb-[21px] pt-6">
          <MHeader title="Notifications" back="/dashboard" className="pb-[10px]" />
          <MTabs active={tab} items={[{ key: "all", label: "All", href: "/notifications" }, { key: "unread", label: "Unread", href: "/notifications?f=unread" }, { key: "read", label: "Read", href: "/notifications?f=read" }]} />
        </div>
        {groups.length === 0 ? <div className="pt-36"><MEmpty title="No Notification Yet" /></div> : (
          <div className="mx-auto mt-[5px] flex w-[358px] max-w-[calc(100%-32px)] flex-col gap-3 pb-28">
            {groups.map(([k, items]) => (
              <section key={k} className="flex flex-col gap-[10px]">
                <h2 className="font-[family-name:var(--font-display)] text-[16px] font-medium leading-[1.6] text-[#323232]">{k}</h2>
                <ul className="flex flex-col gap-3">
                  {items.map((n) => (
                    <li key={n.id} className="flex items-start gap-3 rounded-[16px] bg-white p-3">
                      <NotifIcon type={n.type} />
                      <div className="flex min-w-0 flex-1 flex-col gap-1">
                        <p className="text-[16px] font-semibold leading-[1.2] text-[#323232]">{n.title}</p>
                        <p className="text-[14px] font-medium leading-[1.6] text-[#7c7c7c]">{n.body}</p>
                      </div>
                    </li>
                  ))}
                </ul>
              </section>
            ))}
          </div>
        )}
      </div>
      <div className="pt-6 max-md:hidden">
        <PageHeader title="Notifications" crumbs={[{ label: "Dashboard", href: "/dashboard" }, { label: "Notifications" }]} />
        <ul className="divide-y divide-ink-100 rounded-[20px] bg-white elev-1">
          {all.length === 0 && <li><Empty title="No notifications yet" body="Split results, failed transfers and security alerts show up here." /></li>}
          {all.map((n) => (
            <li key={n.id} className="flex gap-4 px-6 py-4">
              <span aria-hidden className={`mt-2 h-2 w-2 shrink-0 rounded-full ${n.read_at ? "bg-ink-200" : "bg-brand-500"}`} />
              <div className="flex-1"><p className="font-medium">{n.title}</p><p className="text-sm text-ink-700">{n.body}</p></div>
              <time className="shrink-0 text-xs text-ink-500" dateTime={n.created_at}>{new Date(n.created_at).toLocaleString()}</time>
            </li>
          ))}
        </ul>
      </div>
    </>
  );
}
