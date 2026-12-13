import { before, test } from "node:test";
import assert from "node:assert/strict";
import { db, setupDatabase } from "./local";
import { RequestInput, WorkerResult, PublishAction } from "@/contracts";
import { provider } from "@/server/provider";
import { submit, progress } from "@/server/requests";
import { runOne } from "@/server/worker";
import { proposedFindings } from "../../frontend/src/api";
import request from "../fixtures/fictional/request.json";

const pack = RequestInput.parse(request);
before(setupDatabase);

test("the worker loads the real research module and stores validated private evidence for review", async t => {
  process.env.TAVILY_API_KEY = "mock";
  process.env.GEMINI_API_KEY = "mock";
  delete process.env.GEMINI_MODEL;
  const passage = "Fictional Orchard packs Plain Example tea in Malaysia in boxes of 20 sachets.";
  const searches: string[][] = [];
  let extracts = 0;
  t.mock.method(globalThis, "fetch", async (url: string, init: RequestInit) => {
    const body = JSON.parse(String(init.body));
    assert.equal(init.method, "POST");
    assert.ok(init.signal);
    if (url === "https://api.tavily.com/search") {
      searches.push(body.include_domains ?? []);
      assert.match(body.query, /Fictional Orchard Example tea Plain 20 sachets Malaysia/);
      return Response.json({ results: body.include_domains ? [] : [
        { title: pack.name, url: "https://fictionalorchard.example/tea", raw_content: passage },
      ] });
    }
    assert.equal(url, "https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent");
    extracts++;
    assert.ok(body.contents[0].parts[0].text.includes(passage));
    const text = JSON.stringify([{ topic: "sourcing", proposedStatus: "Verified", sourceId: "s1",
      statement: "The manufacturer reports packing in Malaysia.", passage, scope: "Packing only" }]);
    return Response.json({ candidates: [{ content: { parts: [{ text }] } }] });
  });
  const ticket = await submit(pack, new Headers());
  assert.ok(ticket && ticket.status === "pending");
  const { receipt } = ticket;
  assert.equal(await runOne(provider, { receipt }), "awaiting_review");
  assert.equal(await runOne(provider, { receipt }), "idle");
  assert.equal(searches.length, 2);
  assert.ok(searches.some(domains => domains.includes("halal.gov.my")));
  assert.ok(searches.some(domains => !domains.length));
  assert.equal(extracts, 1);
  assert.deepEqual(await progress(receipt), { status: "awaiting_review", receipt });
  const { rows: [record] } = await db.query(`select d.id, d.draft from buildgood.research_drafts d
    join buildgood.research_jobs j on d.job_id = j.id where j.receipt = $1`, [receipt]);
  const result = WorkerResult.parse({ ok: true, draft: record.draft });
  assert.ok(result.ok);
  assert.equal(result.draft.sources[0].fetchedText, passage);
  const findings = proposedFindings(result.draft);
  assert.equal(findings.filter(r => r.status === "Not checked").length, 4);
  assert.equal(findings.find(r => r.topic === "sourcing")?.status, "Manufacturer claim");
  const action = PublishAction.parse({ draftId: record.id, expectedRevision: null, findings });
  assert.doesNotMatch(JSON.stringify(action), /fetchedText|passage|sourceId|mismatchFlags|query/);
});

test("the real provider reports missing credentials, rate limits and timeouts without leaking details", async t => {
  delete process.env.TAVILY_API_KEY;
  delete process.env.GEMINI_API_KEY;
  let failure = "missing_credentials";
  const calls = t.mock.method(globalThis, "fetch", async () => {
    if (failure === "timeout") throw new DOMException("private", "TimeoutError");
    return new Response("private", { status: 429 });
  });
  for (failure of ["missing_credentials", "quota_exhausted", "timeout"]) {
    const result = await provider(pack);
    assert.ok(!result.ok);
    assert.equal(result.code, failure);
    assert.doesNotMatch(result.reason, /private/);
    if (failure === "missing_credentials") {
      assert.equal(calls.mock.callCount(), 0);
      process.env.TAVILY_API_KEY = "mock";
      process.env.GEMINI_API_KEY = "mock";
    }
  }
});
