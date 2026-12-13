import { z } from "zod";
import { downloadRevision } from "@/server/catalogue";
import { json, withStorage } from "@/server/http";

export async function GET(_request: Request, context: { params: Promise<{ id: string }> }) {
  const id = z.uuid().safeParse((await context.params).id);
  const missing = () => json({ error: "not_found" }, 404);
  if (!id.success) return missing();
  return withStorage(async () => {
    const download = await downloadRevision(id.data);
    return download ? json(download) : missing();
  });
}
