/* eslint-disable @typescript-eslint/ban-ts-comment */
// @ts-ignore — generated during `opennextjs-cloudflare build`
import handler from "./.open-next/worker.js";

type ScheduledController = { cron: string; scheduledTime: number };
type ExecutionContext = { waitUntil(promise: Promise<unknown>): void; passThroughOnException(): void };
type WorkerEnv = { CRON_SECRET?: string; APP_URL?: string; [key: string]: unknown };

const worker = {
  fetch: handler.fetch,
  async scheduled(_controller: ScheduledController, env: WorkerEnv, ctx: ExecutionContext): Promise<void> {
    const base = (env.APP_URL || "https://paysplit.local").replace(/\/$/, "");
    const headers: Record<string, string> = {};
    if (env.CRON_SECRET) headers.Authorization = `Bearer ${env.CRON_SECRET}`;
    ctx.waitUntil(
      handler.fetch(new Request(`${base}/api/cron/tick`, { method: "POST", headers }), env, ctx)
    );
  },
};

export default worker;
