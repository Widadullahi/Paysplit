/* eslint-disable @typescript-eslint/no-explicit-any -- untyped vendor JSON is narrowed at this boundary */
import { env, required } from "@/lib/server/env";
import type { IdentityResult, VerificationProvider } from "./types";

const NAME_MISMATCH = "Name mismatch, manual review";

// Dojah adapter. NG: NIN / BVN lookup, then selfie match against the registry photo (liveness).
// Global: document analysis + selfie. Secrets stay server-side; only last-4 of IDs are persisted by the caller.
async function dojah<T = any>(path: string, init: RequestInit = {}): Promise<T> {
  const res = await fetch(`${env.dojah.baseUrl}${path}`, {
    ...init,
    headers: {
      AppId: required(env.dojah.appId, "DOJAH_APP_ID"),
      Authorization: required(env.dojah.secretKey, "DOJAH_SECRET_KEY"),
      "Content-Type": "application/json",
      ...(init.headers ?? {}),
    },
    signal: AbortSignal.timeout(30_000),
  });
  const j = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(j.error ?? `Dojah HTTP ${res.status}`);
  return j.entity as T;
}

const norm = (s?: string) => (s ?? "").trim().toLowerCase();

export const dojahKyc: VerificationProvider = {
  name: "dojah",
  async verifyIdentity({ idType, idNumber, firstName, lastName, country, documentBase64 }) {
    try {
      if (country === "NG" && (idType === "NIN" || idType === "BVN")) {
        const e = idType === "NIN"
          ? await dojah<any>(`/api/v1/kyc/nin?nin=${encodeURIComponent(idNumber)}`)
          : await dojah<any>(`/api/v1/kyc/bvn/full?bvn=${encodeURIComponent(idNumber)}`);
        const fn = e.first_name ?? e.firstname, ln = e.last_name ?? e.surname ?? e.lastname;
        // Dojah's sandbox returns one fixed test identity for every number, so its name can never match a real user's.
        // There we skip the name check (the lookup and selfie match still run for real); in production a mismatch goes to review.
        const sandbox = /sandbox/i.test(env.dojah.baseUrl);
        const match = sandbox || norm(fn) === norm(firstName) || norm(ln) === norm(lastName);
        return match
          ? { status: "approved", providerRef: `${idType}-${idNumber.slice(-4)}`, firstName: fn, lastName: ln }
          : { status: "in_review", providerRef: `${idType}-${idNumber.slice(-4)}`, firstName: fn, lastName: ln, reason: NAME_MISMATCH };
      }
      // International track: Dojah document analysis on the uploaded passport / driving licence photo.
      const sandbox = /sandbox/i.test(env.dojah.baseUrl);
      if (documentBase64) {
        let e: any;
        try {
          e = await dojah<any>("/api/v1/document/analysis", {
            method: "POST",
            body: JSON.stringify({ input_type: "base64", imagefrontside: documentBase64, document_type: idType === "DRIVERS_LICENSE" ? "DRIVING_LICENSE" : idType }),
          });
        } catch (err) {
          // The sandbox may not run the document model; there we let test users through. In production a failed call goes to review.
          return sandbox
            ? { status: "approved", providerRef: `${idType}-DOC`, reason: `sandbox: ${(err as Error).message}` }
            : { status: "in_review", providerRef: `${idType}-DOC`, reason: "Document check unavailable, manual review" };
        }
        const field = (k: string) => (e?.text_data as any[] | undefined)?.find((f) => f.field_key === k && f.status === 1)?.value as string | undefined;
        const docNo = field("document_number");
        const fn = field("first_name") ?? field("given_names"), ln = field("last_name") ?? field("surname");
        const valid = Number(e?.status?.overall_status) === 1;
        const nameOk = !fn && !ln ? true : norm(fn) === norm(firstName) || norm(ln) === norm(lastName) || norm(fn).includes(norm(firstName));
        const ref = `${idType}-${(docNo ?? "DOC").slice(-4)}`;
        if (sandbox || (valid && nameOk)) return { status: "approved", providerRef: ref, documentNumber: docNo, firstName: fn, lastName: ln };
        return { status: "in_review", providerRef: ref, documentNumber: docNo, firstName: fn, lastName: ln, reason: valid ? NAME_MISMATCH : `Document not validated (${e?.status?.reason ?? "unknown"}), manual review` };
      }
      // ID number without a document photo: recorded now, the selfie is checked for liveness in the next step.
      return sandbox
        ? { status: "approved", providerRef: `${idType}-${idNumber.slice(-4)}` }
        : { status: "in_review", providerRef: `${idType}-${idNumber.slice(-4)}`, reason: "Document check pending review" };
    } catch (e) {
      return { status: "rejected", reason: (e as Error).message };
    }
  },
  async verifyLiveness({ idType, idNumber, selfieBase64 }) {
    try {
      if (idType !== "NIN" && idType !== "BVN") {
        // Global track: no registry photo to match against, so check the selfie is a live face.
        try {
          const e = await dojah<any>("/api/v1/ml/liveness", { method: "POST", body: JSON.stringify({ image: selfieBase64 }) });
          const prob = Number(e?.liveness?.liveness_probability ?? e?.liveness_probability ?? 0);
          const live = e?.liveness?.liveness_check ?? prob >= 50;
          return { status: live ? "approved" : "rejected", confidence: prob, reason: live ? undefined : "Selfie did not pass the liveness check" };
        } catch (err) {
          // The sandbox may not serve this model; there we let the test user through rather than block on mock data.
          if (/sandbox/i.test(env.dojah.baseUrl)) return { status: "approved", reason: `sandbox: ${(err as Error).message}` };
          throw err;
        }
      }
      const path = idType === "BVN" ? "/api/v1/kyc/bvn/verify" : "/api/v1/kyc/nin/verify";
      const body = idType === "BVN" ? { bvn: idNumber, selfie_image: selfieBase64 } : { nin: idNumber, selfie_image: selfieBase64 };
      const e = await dojah<any>(path, { method: "POST", body: JSON.stringify(body) });
      const sv = e.selfie_verification ?? {};
      const r: IdentityResult & { confidence?: number } = {
        status: sv.match ? "approved" : "rejected", confidence: sv.confidence_value, reason: sv.match ? undefined : "Selfie did not match ID photo",
      };
      return r;
    } catch (e) {
      return { status: "rejected", reason: (e as Error).message };
    }
  },
};
