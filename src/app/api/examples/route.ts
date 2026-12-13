import { examples } from "@/server/catalogue";
import { json, withStorage } from "@/server/http";

export const dynamic = "force-dynamic";

export function GET() {
  return withStorage(async () => json(await examples()));
}
