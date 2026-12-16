import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

const PROTECTED = ["/dashboard", "/onboarding", "/kyc", "/transactions", "/destinations", "/split-rules", "/settings", "/analytics", "/notifications", "/admin", "/verify-email", "/welcome"];

// Refreshes the Supabase session cookie and keeps signed-out users out of app routes.
export async function proxy(req: NextRequest) {
  let res = NextResponse.next({ request: req });
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL, key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  const path = req.nextUrl.pathname;
  if (!url || !key) {
    const hasLocalSession = !!req.cookies.get("ps_local_session")?.value;
    if (!hasLocalSession && PROTECTED.some((p) => path === p || path.startsWith(p + "/"))) {
      const to = req.nextUrl.clone();
      to.pathname = "/login";
      to.search = `?next=${encodeURIComponent(path)}`;
      return NextResponse.redirect(to);
    }
    if (hasLocalSession && (path === "/login" || path === "/signup")) {
      const to = req.nextUrl.clone(); to.pathname = "/dashboard"; to.search = "";
      return NextResponse.redirect(to);
    }
    return res;
  }
  const sb = createServerClient(url, key, {
    cookies: {
      getAll: () => req.cookies.getAll(),
      setAll: (list) => {
        list.forEach(({ name, value }) => req.cookies.set(name, value));
        res = NextResponse.next({ request: req });
        list.forEach(({ name, value, options }) => res.cookies.set(name, value, options));
      },
    },
  });
  // Supabase sends failed email links back with ?error_code=… (e.g. otp_expired). Show a useful page instead.
  const errCode = req.nextUrl.searchParams.get("error_code");
  if (errCode && !path.startsWith("/auth/")) {
    const to = req.nextUrl.clone();
    to.pathname = errCode === "otp_expired" ? "/forgot-password" : "/login";
    to.search = errCode === "otp_expired" ? "?error=expired" : "?error=link";
    return NextResponse.redirect(to);
  }
  const { data } = await sb.auth.getUser();
  if (!data.user && PROTECTED.some((p) => path === p || path.startsWith(p + "/"))) {
    const to = req.nextUrl.clone();
    to.pathname = "/login";
    to.search = `?next=${encodeURIComponent(path)}`;
    return NextResponse.redirect(to);
  }
  // New sign-ups must enter the emailed code before using the app.
  if (data.user?.app_metadata?.email_otp && path !== "/verify-email" && PROTECTED.some((p) => path === p || path.startsWith(p + "/"))) {
    const to = req.nextUrl.clone(); to.pathname = "/verify-email"; to.search = "";
    return NextResponse.redirect(to);
  }
  if (data.user && (path === "/login" || path === "/signup")) {
    const to = req.nextUrl.clone(); to.pathname = "/dashboard"; to.search = "";
    return NextResponse.redirect(to);
  }
  return res;
}
export const config = { matcher: ["/((?!_next/static|_next/image|favicon.ico|api/webhooks|api/cron|api/health|.*\\.(?:svg|png|jpg|jpeg|webp)$).*)"] };
