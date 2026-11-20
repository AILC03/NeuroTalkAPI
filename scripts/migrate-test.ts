import "dotenv/config";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const connection = process.env.TEST_DATABASE_URL;
let valid = false;
try {
  const url = new URL(connection ?? "");
  valid = ["postgres:", "postgresql:"].includes(url.protocol) && /_test$/i.test(url.pathname);
  const development = process.env.DATABASE_URL;
  if (development) {
    const dev = new URL(development);
    if (url.hostname.toLowerCase() === dev.hostname.toLowerCase()
      && (url.port || "5432") === (dev.port || "5432") && url.pathname === dev.pathname) valid = false;
  }
} catch { /* No imprimir URL ni secretos al fallar. */ }

if (!valid || !connection) {
  console.error("Configura TEST_DATABASE_URL con una base dedicada cuyo nombre termine en _test. No se ejecutó ninguna migración.");
  process.exitCode = 1;
} else {
  const cli = fileURLToPath(new URL("../node_modules/prisma/build/index.js", import.meta.url));
  const result = spawnSync(process.execPath, [cli, "migrate", "deploy"], {
    stdio: "inherit", env: { ...process.env, DATABASE_URL: connection },
  });
  process.exitCode = result.status ?? 1;
}
