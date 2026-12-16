import "server-only";
import { timingSafeEqual } from "node:crypto";
import { env } from "./env";
export function cronAuthorized(req: Request) {
  const got = req.headers.get("authorization")?.replace(/^Bearer /, "") ?? "";
  const want = env.cronSecret ?? "";
  return !!want && got.length === want.length && timingSafeEqual(Buffer.from(got), Buffer.from(want));
}
