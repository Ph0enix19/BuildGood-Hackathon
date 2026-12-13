import { z } from "zod";

const text = z.string().trim().min(1).max(2000).refine(s => !s.includes("\0"));
const label = text.max(120);
const date = z.iso.date();
const market = z.string().regex(/^[A-Za-z]{2}$/).toUpperCase();
const id = z.uuid();

export const Barcode = z.string().max(64).transform(s => s.replace(/[ -]/g, ""))
  .refine(s => s.length !== 14, "14-digit codes are unsupported")
  .refine(s => /^(?:[0-9]{8}|[0-9]{12,13})$/.test(s) &&
    Array.from(s).reverse().reduce((sum, d, i) => sum + Number(d) * (i % 2 ? 3 : 1), 0) % 10 === 0,
    "Expected an EAN-8, UPC-A or EAN-13 with a valid check digit");

export const PackIdentity = z.strictObject({
  brand: label, name: label, variant: label, size: label,
  market, barcode: Barcode, unitType: z.literal("retail_pack"),
});
export type PackIdentity = z.infer<typeof PackIdentity>;
export const RequestInput = PackIdentity;
export type RequestInput = z.infer<typeof RequestInput>;
export const Pack = PackIdentity.extend({ id });
export type Pack = z.infer<typeof Pack>;

export const LookupQuery = z.union([
  z.strictObject({ barcode: Barcode, market }),
  z.strictObject({ name: label, market }),
  z.strictObject({ packId: id, market: market.optional() }),
]);
export type LookupQuery = z.infer<typeof LookupQuery>;

export const Topic = z.enum(["certification", "sourcing", "wages", "financing", "campaign"]);
export type Topic = z.infer<typeof Topic>;
const supported = z.enum(["Verified", "Manufacturer claim"]);
const gap = z.literal("Not checked");
export const FindingStatus = z.union([supported, gap]);
export type FindingStatus = z.infer<typeof FindingStatus>;
const dates = { checkedOn: date, expiresOn: date.optional(), reviewDueOn: date.optional() };
const url = z.url({ protocol: /^https?$/ }).max(2048)
  .refine(value => { const u = new URL(value); return !u.username && !u.password; });
export const PublicSource = z.strictObject({
  publisher: label, url, scope: text, ...dates, searchSteps: z.array(text).min(1).optional(),
});
export type PublicSource = z.infer<typeof PublicSource>;

const sourced = z.strictObject({ topic: Topic, status: supported, statement: text, source: PublicSource });
const unchecked = z.strictObject({ topic: Topic, status: gap, reason: text });
export const Finding = z.discriminatedUnion("status", [sourced, unchecked]);
export type Finding = z.infer<typeof Finding>;
function five<T extends z.ZodType<{ topic: Topic }>>(schema: T) {
  return z.array(schema).length(5).refine(
    rows => new Set(rows.map(row => row.topic)).size === 5, "Supply each topic exactly once",
  );
}
export const Findings = five(Finding);
const freshness = z.enum(["current", "expired", "review_overdue"]);
export const LookupResponse = z.discriminatedUnion("kind", [
  z.strictObject({ kind: z.literal("known"), pack: Pack, revisionId: id,
    findings: five(z.discriminatedUnion("status", [sourced.extend({ freshness }), unchecked])) }),
  z.strictObject({ kind: z.literal("choose"), options: z.array(Pack).min(2) }),
  z.strictObject({ kind: z.literal("unknown") }),
]);
export type LookupResponse = z.infer<typeof LookupResponse>;
export const Examples = z.strictObject({ examples: z.array(Pack) });
export type Examples = z.infer<typeof Examples>;

export const Receipt = z.string().regex(/^[a-f0-9]{48}$/);
export type Receipt = z.infer<typeof Receipt>;
const open = z.enum(["pending", "researching", "awaiting_review", "needs_attention"]);
const cardUrl = z.string().regex(/^\/api\/lookup\?packId=[a-f0-9-]{36}$/);
const published = z.strictObject({ status: z.literal("published"), cardUrl });
export const RequestResponse = z.union([
  z.strictObject({ receipt: Receipt, status: open, statusUrl: z.string().regex(/^\/api\/requests\/[a-f0-9]{48}$/) }),
  published,
]);
export type RequestResponse = z.infer<typeof RequestResponse>;
export const RequestStatus = z.union([
  z.strictObject({ receipt: Receipt, status: z.union([open, z.literal("rejected")]) }),
  published.extend({ receipt: Receipt }),
]);
export type RequestStatus = z.infer<typeof RequestStatus>;

const privateSource = z.strictObject({
  id: label, title: text, publisher: label, url, domain: label,
  sourceRole: z.enum(["official_issuer", "manufacturer", "third_party"]),
  retrievedOn: date, query: text, fetchedText: z.string().min(1).max(200000).refine(s => !!s.trim() && !s.includes("\0")),
});
const draftRow = z.discriminatedUnion("proposedStatus", [
  z.strictObject({ topic: Topic, proposedStatus: supported, statement: text,
    sourceId: label, passage: text, scope: text, ...dates, mismatchFlags: z.array(label).max(0) }),
  z.strictObject({ topic: Topic, proposedStatus: gap, reason: text, mismatchFlags: z.array(label) }),
]);
export const ResearchDraft = z.strictObject({
  draftOrigin: z.enum(["ai_draft", "manual"]), sources: z.array(privateSource).max(20), rows: five(draftRow),
}).refine(({ sources, rows }) => {
  const ids = new Set(sources.map(s => s.id));
  return ids.size === sources.length && rows.every(r => !("sourceId" in r) || ids.has(r.sourceId));
}, "Use unique source IDs and cite only listed sources");
export type ResearchDraft = z.infer<typeof ResearchDraft>;
export const WorkerResult = z.discriminatedUnion("ok", [
  z.strictObject({ ok: z.literal(true), draft: ResearchDraft }),
  z.strictObject({ ok: z.literal(false), code: label, reason: text }),
]);
export type WorkerResult = z.infer<typeof WorkerResult>;
export type ResearchPack = (pack: PackIdentity) => Promise<WorkerResult>;

const decision = { draftId: id, expectedRevision: id.nullable() };
export const PublishAction = z.union([
  // Accept the original approval note, but never sign it as a correction.
  z.strictObject({ draftId: id, expectedRevision: z.null(), findings: Findings, reason: text.nullish() }),
  z.strictObject({ draftId: id.nullable(), expectedRevision: id, findings: Findings, reason: text }),
]);
export type PublishAction = z.infer<typeof PublishAction>;
export const RejectAction = z.strictObject({ ...decision, reason: text });
export type RejectAction = z.infer<typeof RejectAction>;
export const RetryAction = z.strictObject({ jobId: id });
export type RetryAction = z.infer<typeof RetryAction>;

const hex32 = z.string().regex(/^[0-9a-f]{64}$/);
export const TrustedPublicKey = hex32;
export const Revision = z.strictObject({
  schemaVersion: z.literal(1), rubricVersion: z.literal(1), revisionId: id,
  pack: Pack, findings: Findings, publisher: label, publishedAt: z.iso.datetime(),
  correctionReason: text.nullable(), priorDigest: hex32.nullable(),
}).refine(r => (r.priorDigest === null) === (r.correctionReason === null),
  "Only corrections have a reason and a prior digest");
export type Revision = z.infer<typeof Revision>;
export const SignedDownload = z.strictObject({
  canonicalJson: z.string().min(1), digestHex: hex32, signatureBase64: z.base64().length(88).endsWith("=="),
  nextRevisionUrl: z.string().regex(/^\/api\/revisions\/[a-f0-9-]{36}$/).nullable(),
});
export type SignedDownload = z.infer<typeof SignedDownload>;

export const RevisionHistory = z.array(SignedDownload).min(1);
export type RevisionHistory = z.infer<typeof RevisionHistory>;

const scope = z.enum(["public", "sandbox"]);
const reviewItem = z.strictObject({
  pack: Pack, expectedRevision: id.nullable(),
  job: z.strictObject({
    jobId: id, status: z.union([open, z.literal("published"), z.literal("rejected")]),
    createdAt: z.iso.datetime(), draftId: id.nullable(),
  }).nullable(),
});
export const ReviewQueue = z.strictObject({ scope, items: z.array(reviewItem) });
export type ReviewQueue = z.infer<typeof ReviewQueue>;
export const ReviewDetail = reviewItem.extend({
  scope, draft: ResearchDraft.nullable(),
  failure: z.strictObject({ ok: z.literal(false), code: label, reason: text }).nullable(),
  rejectionReason: text.nullable(), currentRevision: Revision.nullable(),
});
export type ReviewDetail = z.infer<typeof ReviewDetail>;
export const ReviewDecision = z.discriminatedUnion("status", [
  z.strictObject({ status: z.literal("published"), revisionId: id }),
  z.strictObject({ status: z.literal("rejected") }),
]);
export type ReviewDecision = z.infer<typeof ReviewDecision>;
export const ReviewConflict = z.strictObject({ error: z.literal("conflict"), currentRevision: id.nullable() });
export type ReviewConflict = z.infer<typeof ReviewConflict>;
