import { execFileSync } from "node:child_process";
import { existsSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";

export function localDatabase() {
  const output = execFileSync(process.execPath, ["node_modules/supabase/dist/supabase.js", "status", "-o", "env"], {
    encoding: "utf8", stdio: ["ignore", "pipe", "ignore"],
  });
  const value = output.match(/^DB_URL="([^"]+)"\s*$/m)?.[1];
  if (!value) throw new Error("Start the local database with npm run db:local");
  const url = new URL(value);
  if (!["127.0.0.1", "localhost"].includes(url.hostname) || url.port !== "54322" ||
      url.pathname !== "/postgres" || url.search || !["postgres:", "postgresql:"].includes(url.protocol)) {
    throw new Error("Expected the local Supabase database on port 54322");
  }
  return url;
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  if (existsSync(".env.local")) {
    console.log("Kept the existing .env.local. Check DATABASE_URL before running the app.");
  } else {
    writeFileSync(".env.local", "DATABASE_URL=" + localDatabase().href + "\n", { flag: "wx", mode: 0o600 });
    console.log("Configured the local database in .env.local.");
  }
}
