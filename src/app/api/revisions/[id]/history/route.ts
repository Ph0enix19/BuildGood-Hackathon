import { z } from "zod";
import { revisionHistory } from "@/server/catalogue";
import { json, withStorage } from "@/server/http";

export async function GET(_request: Request, context: { params: Promise<{ id: string }> }) {
  const id = z.uuid().safeParse((await context.params).id);
  const missing = () => json({ error: "not_found" }, 404);
  if (!id.success) return missing();
  return withStorage(async () => {
    const revisions = await revisionHistory(id.data);
    return revisions ? json(revisions) : missing();
  });
}
