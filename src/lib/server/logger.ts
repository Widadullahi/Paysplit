// Structured JSON logs. Never pass PII (account numbers, NIN/BVN, emails) in `fields`.
type Level = "debug" | "info" | "warn" | "error";
function write(level: Level, msg: string, fields: Record<string, unknown> = {}) {
  const line = JSON.stringify({ level, msg, time: new Date().toISOString(), ...fields });
  (level === "error" ? console.error : level === "warn" ? console.warn : console.log)(line);
}
export const log = {
  debug: (m: string, f?: Record<string, unknown>) => write("debug", m, f),
  info: (m: string, f?: Record<string, unknown>) => write("info", m, f),
  warn: (m: string, f?: Record<string, unknown>) => write("warn", m, f),
  error: (m: string, f?: Record<string, unknown>) => write("error", m, f),
};
export const errMsg = (e: unknown) => (e instanceof Error ? e.message : String(e));
export const mask = (s: string | null | undefined, keep = 4) => (s ? `${"*".repeat(Math.max(0, s.length - keep))}${s.slice(-keep)}` : "");
