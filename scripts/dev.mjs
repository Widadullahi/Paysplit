import { spawn } from "node:child_process";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const nextBin = require.resolve("next/dist/bin/next");

const args = process.argv.slice(2);
let port = process.env.PORT || "3000";
let host = process.env.HOSTNAME || "0.0.0.0";

for (let i = 0; i < args.length; i++) {
  const a = args[i];
  if ((a === "-p" || a === "--port") && args[i + 1]) {
    port = args[++i];
  } else if (a.startsWith("--port=")) {
    port = a.slice("--port=".length);
  } else if ((a === "-H" || a === "--host" || a === "--hostname") && args[i + 1]) {
    host = args[++i];
  } else if (a.startsWith("--host=")) {
    host = a.slice("--host=".length);
  } else if (a.startsWith("--hostname=")) {
    host = a.slice("--hostname=".length);
  }
}

const child = spawn(process.execPath, [nextBin, "dev", "-p", port, "-H", host], {
  stdio: "inherit",
  env: process.env,
});

for (const sig of ["SIGINT", "SIGTERM"]) {
  process.on(sig, () => {
    child.kill(sig);
  });
}

child.on("exit", (code, signal) => {
  if (signal) process.kill(process.pid, signal);
  process.exit(code ?? 0);
});
