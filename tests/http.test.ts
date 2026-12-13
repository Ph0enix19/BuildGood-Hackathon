import assert from "node:assert/strict";
import { test } from "node:test";
import { GET as lookup } from "@/app/api/lookup/route";
import { GET as examples } from "@/app/api/examples/route";
import { GET as status } from "@/app/api/requests/[receipt]/route";
import { POST } from "@/app/api/requests/route";
import pack from "./fixtures/fictional/request.json";

test("bad input is 400 and absent storage is 503, never an unknown pack", async () => {
  delete process.env.DATABASE_URL;
  const req = (params: string) => new Request("http://localhost/api/lookup?" + params);
  for (const params of ["barcode=0012345678906&market=MY", "barcode=00012345678905&market=MY",
    "name=tea", "name=a&name=b&market=MY", "packId=123", "packId=abc&name=tea&market=MY",
    "barcode=96385074&market=MY&scope=sandbox"]) {
    assert.equal((await lookup(req(params))).status, 400);
  }
  const post = (body: string) => POST(new Request("http://localhost/api/requests", {
    method: "POST", headers: { "content-type": "application/json" }, body,
  }));
  assert.equal((await post("{")).status, 400);
  assert.equal((await post(JSON.stringify({ ...pack, barcode: 123 }))).status, 400);
  const progress = (receipt: string) => status(req(""), { params: Promise.resolve({ receipt }) });
  assert.equal((await progress("bad")).status, 400);
  for (const response of await Promise.all([lookup(req("name=Tea&market=MY")), examples(),
    progress("aa".repeat(24)), post(JSON.stringify(pack))])) {
    assert.equal(response.status, 503);
    assert.deepEqual(await response.json(), { error: "storage_unavailable" });
  }
});
