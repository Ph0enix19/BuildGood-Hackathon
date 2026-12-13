import { Receipt } from "@/contracts";
import { invalid, json, withStorage } from "@/server/http";
import { progress } from "@/server/requests";

export async function GET(_request: Request, context: { params: Promise<{ receipt: string }> }) {
  const input = Receipt.safeParse((await context.params).receipt);
  if (!input.success) return invalid();
  return withStorage(async () => {
    const result = await progress(input.data);
    return result ? json(result) : json({ error: "not_found" }, 404);
  });
}
