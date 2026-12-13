import { closeDatabase } from "@/server/db";
import { provider } from "@/server/provider";
import { runOne } from "@/server/worker";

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
