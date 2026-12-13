import { z } from "zod";
import { invalid, json, withStorage } from "@/server/http";

const Login = z.strictObject({ email: z.email(), password: z.string().min(1) });
const Session = z.object({ access_token: z.string().min(1) });

// Exchange credentials only at the configured Supabase instance. The existing
// reviewer guard still verifies each bearer token and looks up its role.
export async function POST(request: Request) {
  if (request.headers.get("content-type")?.split(";")[0].trim() !== "application/json") return invalid();
  const input = Login.safeParse(await request.json().catch(() => null));
  if (!input.success) return invalid();
  return withStorage(async () => {
    const { SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY: apikey } = process.env;
    if (!SUPABASE_URL || !apikey) return json({ error: "auth_unavailable" }, 503);
    const response = await fetch(new URL("/auth/v1/token?grant_type=password", SUPABASE_URL), {
      method: "POST", headers: { apikey, "content-type": "application/json" },
      body: JSON.stringify(input.data), cache: "no-store", redirect: "error",
      signal: AbortSignal.timeout(8000),
    });
    if (response.status === 429) return json({ error: "rate_limited" }, 429);
    if (response.status >= 500) return json({ error: "auth_unavailable" }, 503);
    if (!response.ok) return json({ error: "unauthorized" }, 401);
    return json(Session.parse(await response.json()));
  });
}
