import { cronAuthorized } from "@/lib/server/cron-auth";
import { tick } from "@/lib/server/scheduler";
export const dynamic = "force-dynamic";
export const maxDuration = 60;
async function handle(req: Request) {
  if (!cronAuthorized(req)) return new Response("unauthorized", { status: 401 });
  return Response.json(await tick());
}
export const GET = handle;
export const POST = handle;
