import { Eye } from "lucide-react";
import Link from "next/link";
import { Badge, cx, Empty, PageHeader, Panel, statusLabel, statusTone, Td, Th } from "@/components/ui";
import { requireAdmin } from "@/lib/server/auth";
import { db } from "@/lib/server/supabase";

export const metadata = { title: "Manage users" };
export default async function Users({ searchParams }: { searchParams: Promise<{ q?: string; kyc?: string; page?: string }> }) {
  await requireAdmin();
  const sp = await searchParams;
  const page = Math.max(1, Number(sp.page) || 1), size = 20;
  let q = db().from("profiles").select("id, first_name, last_name, email, country, kyc_status, tier, created_at, role", { count: "exact" });
  if (sp.kyc === "in_review") q = q.in("kyc_status", ["pending", "in_review"]); else if (sp.kyc) q = q.eq("kyc_status", sp.kyc);
  const term = (sp.q ?? "").replace(/[%,()]/g, "").trim();
  if (term) q = q.or(`first_name.ilike.%${term}%,last_name.ilike.%${term}%,email.ilike.%${term}%`);
  const { data, count } = await q.order("created_at", { ascending: false }).range((page - 1) * size, page * size - 1);
  const tab = (k: string, l: string) => <Link href={k ? `/admin/users?kyc=${k}` : "/admin/users"} className={cx("rounded-lg px-3 py-1.5", (sp.kyc ?? "") === k ? "bg-white shadow-sm" : "text-ink-700")}>{l}</Link>;
  return (
    <div className="pt-6">
      <PageHeader title="Manage Users" crumbs={[{ label: "Overview", href: "/admin" }, { label: "Manage Users" }]} />
      <Panel title={`Users (${count ?? 0})`} action={<div className="flex gap-2"><form role="search"><label htmlFor="uq" className="sr-only">Search users</label><input id="uq" name="q" defaultValue={sp.q} placeholder="Search" className="h-10 rounded-xl border border-ink-150 bg-white px-3 text-sm" /></form><nav className="flex rounded-xl bg-ink-50 p-1 text-sm">{tab("", "All")}{tab("approved", "Verified")}{tab("in_review", "Pending")}{tab("rejected", "Rejected")}</nav></div>}>
        {!data?.length ? <Empty title="No users found" /> : (
          <div className="overflow-x-auto"><table className="w-full min-w-[760px]"><thead className="border-b border-ink-100"><tr><Th>User</Th><Th>Country</Th><Th>Joined</Th><Th>Verification</Th><Th>Tier</Th><Th>Role</Th><Th><span className="sr-only">View</span></Th></tr></thead>
            <tbody>{data.map((u) => (
              <tr key={u.id} className="border-b border-ink-50 last:border-0"><Td>{u.first_name} {u.last_name}<span className="block text-xs text-ink-600">{u.email}</span></Td><Td>{u.country}</Td><Td>{new Date(u.created_at).toLocaleDateString("en-GB", { dateStyle: "medium" })}</Td><Td><Badge tone={statusTone(u.kyc_status)}>{statusLabel(u.kyc_status)}</Badge></Td><Td>{u.tier}</Td><Td>{u.role}</Td><Td><Link href={`/admin/users/${u.id}`} aria-label={`View ${u.email}`}><Eye size={18} /></Link></Td></tr>
            ))}</tbody></table></div>
        )}
      </Panel>
      <div className="mt-3 flex justify-end gap-2 text-sm">
        {page > 1 && <Link href={`/admin/users?${new URLSearchParams({ ...(sp.kyc ? { kyc: sp.kyc } : {}), ...(sp.q ? { q: sp.q } : {}), page: String(page - 1) })}`} className="rounded-lg border px-3 py-1.5">Previous</Link>}
        {(count ?? 0) > page * size && <Link href={`/admin/users?${new URLSearchParams({ ...(sp.kyc ? { kyc: sp.kyc } : {}), ...(sp.q ? { q: sp.q } : {}), page: String(page + 1) })}`} className="rounded-lg border px-3 py-1.5">Next</Link>}
      </div>
    </div>
  );
}
