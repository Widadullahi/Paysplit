import { db } from "@/lib/server/supabase";
export const dynamic = "force-dynamic";
export async function GET() {
  const started = Date.now();
  try {
    const { error } = await db().from("profiles").select("id", { head: true, count: "exact" }).limit(1);
    if (error) throw error;
    return Response.json({ status: "ok", db: "ok", latencyMs: Date.now() - started });
  } catch {
    return Response.json({ status: "degraded", db: "unreachable" }, { status: 503 });
  }
}
