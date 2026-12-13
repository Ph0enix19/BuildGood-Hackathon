import assert from "node:assert/strict";
import { test } from "node:test";
import { POST } from "@/app/api/review/session/route";

test("review sign-in exchanges only email and password and never returns refresh tokens or provider errors", async t => {
  process.env.SUPABASE_URL = "http://localhost:54321";
  process.env.SUPABASE_PUBLISHABLE_KEY = "test";
  const login = { email: "reviewer@example.invalid", password: "test" };
  const send = (body: unknown) => POST(new Request("http://localhost/api/review/session", {
    method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body),
  }));
  let status = 200;
  const auth = t.mock.method(globalThis, "fetch", async (url: URL, init: RequestInit) => {
    assert.equal(url.href, "http://localhost:54321/auth/v1/token?grant_type=password");
    assert.equal(init.redirect, "error");
    assert.deepEqual(JSON.parse(String(init.body)), login);
    return Response.json({ access_token: "test", refresh_token: "private", message: "private" }, { status });
  });
  assert.equal((await send({ ...login, scope: "sandbox" })).status, 400);
  assert.equal(auth.mock.callCount(), 0);
  const session = await send(login);
  assert.match(session.headers.get("cache-control") ?? "", /no-store/);
  assert.deepEqual(await session.json(), { access_token: "test" });
  for (const [failure, expected] of [[400, 401], [429, 429], [500, 503]]) {
    status = failure;
    const response = await send(login);
    assert.equal(response.status, expected);
    assert.doesNotMatch(await response.text(), /private|test/);
  }
});
