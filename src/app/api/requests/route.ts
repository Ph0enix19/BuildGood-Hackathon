import { RequestInput } from "@/contracts";
import { invalid, json, withStorage } from "@/server/http";
import { submit } from "@/server/requests";
import { scheduleResearch } from "@/server/schedule-research";

export const maxDuration = 300;

export async function POST(request: Request) {
  if (request.headers.get("content-type")?.split(";")[0].trim() !== "application/json") return invalid();
  const input = RequestInput.safeParse(await request.json().catch(() => null));
  if (!input.success) return invalid();
  return withStorage(async () => {
    const result = await submit(input.data, request.headers);
    if (result?.status === "pending") scheduleResearch(result.receipt);
    return result ? json(result) : json({ error: "rate_limited" }, 429);
  });
}
