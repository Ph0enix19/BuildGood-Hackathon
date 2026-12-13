import { LookupQuery } from "@/contracts";
import { lookup } from "@/server/catalogue";
import { invalid, json, withStorage } from "@/server/http";

export function GET(request: Request) {
  const params = new URL(request.url).searchParams;
  if (params.size !== new Set(params.keys()).size) return invalid();
  const input = LookupQuery.safeParse(Object.fromEntries(params));
  if (!input.success) return invalid();
  return withStorage(async () => json(await lookup(input.data)));
}
