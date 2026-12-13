import { pathToFileURL } from "node:url";
import { resolve } from "node:path";
import type { ResearchPack } from "@/contracts";
import { closeDatabase } from "@/server/db";
import { runOne } from "@/server/worker";

const provider: ResearchPack = async pack => {
  const entry = pathToFileURL(resolve("src/research/index.ts")).href;
  const module = await import(entry).catch(() => null);
  if (typeof module?.researchPack !== "function") {
    return { ok: false, code: "provider_unavailable", reason: "Cannot load the research module." };
  }
  return module.researchPack(pack);
};

try {
  console.log(await runOne(provider));
} catch {
  console.error("Worker failed. Check database configuration and migration status.");
  process.exitCode = 1;
} finally {
  await closeDatabase();
}
// End the one-job process even if a timed-out provider left sockets open.
process.exit(process.exitCode ?? 0);
