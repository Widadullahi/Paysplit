import type { EmailOtpType } from "@supabase/supabase-js";
import { NextResponse } from "next/server";
import { supabaseServer } from "@/lib/server/supabase";

// Email links (signup confirmation, password reset, email change) point here with a token hash.
// Unlike the PKCE ?code= flow, this works even when the email is opened in a different browser or device.
const TYPES: EmailOtpType[] = ["signup", "email", "recovery", "invite", "magiclink", "email_change"];

export async function GET(req: Request) {
  const url = new URL(req.url);
  const tokenHash = url.searchParams.get("token_hash");
  const type = url.searchParams.get("type") as EmailOtpType | null;
  const fallback = type === "recovery" ? "/reset-password" : "/onboarding";
  const next = url.searchParams.get("next") ?? fallback;
  const safeNext = next.startsWith("/") && !next.startsWith("//") ? next : fallback;
  if (tokenHash && type && TYPES.includes(type)) {
    const sb = await supabaseServer();
    const { error } = await sb.auth.verifyOtp({ type, token_hash: tokenHash });
    if (!error) return NextResponse.redirect(new URL(safeNext, url.origin));
  }
  return NextResponse.redirect(new URL(type === "recovery" ? "/forgot-password?error=expired" : "/login?error=link", url.origin));
}
