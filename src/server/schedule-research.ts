import "server-only";
import { after } from "next/server";
import type { Receipt } from "@/contracts";
import { provider } from "./provider";
import { runOne } from "./worker";

export function scheduleResearch(receipt: Receipt) {
  try {
    after(async () => {
      try {
        await runOne(provider, { receipt });
      } catch {
        console.error("Research worker failed. Check database connectivity and migrations.");
      }
    });
  } catch (error) {
    // Direct route tests have no Next.js request scope. Never run the provider inline.
    if (error instanceof Error && error.message.includes("outside a request scope")) return;
    // The submission already committed. Preserve the receipt if scheduling failed.
    console.error("Could not schedule the pending research job.");
  }
}
