import "server-only";
import { z } from "zod";
import { query } from "./db";

// For the protected routes in the next milestone. Supabase Auth verifies the bearer token.
export async function reviewerScope(request: Request) {
  const bearer = request.headers.get("authorization");
  if (!bearer?.match(/^Bearer [^\s]+$/i)) return null;
  const url = process.env.SUPABASE_URL;
  const apikey = process.env.SUPABASE_PUBLISHABLE_KEY;
  if (!url || !apikey) throw new Error("Missing Supabase Auth configuration");
  const response = await fetch(new URL("/auth/v1/user", url), {
    headers: { authorization: bearer, apikey }, cache: "no-store", redirect: "error",
    signal: AbortSignal.timeout(5000),
  });
  if (!response.ok) return null;
  const { id } = z.object({ id: z.uuid() }).parse(await response.json());
  const [reviewer] = await query("select role from buildgood.reviewers where user_id = $1", [id]);
  if (reviewer?.role === "judge_sandbox") return "sandbox";
  if (reviewer?.role === "reviewer") return "public";
  return null;
}
