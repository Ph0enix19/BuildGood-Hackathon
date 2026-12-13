import type { PackIdentity, Topic } from "@/contracts";

export type SourceRole = "official_issuer" | "manufacturer" | "third_party";

/** A retrieved page. Everything here is untrusted data. */
export type Source = {
  id: string; title: string; publisher: string; url: string; domain: string;
  sourceRole: SourceRole; retrievedOn: string; query: string; fetchedText: string;
};

export type SearchHit = { title: string; url: string; text: string };
export type SearchRequest = { query: string; includeDomains?: string[] };

/** Failure with a stable code. Reasons are fixed strings and never carry provider output. */
export class ResearchError extends Error {
  constructor(readonly code: string, readonly reason: string) { super(reason); }
}

/** Raw proposal from the model, before deterministic validation. */
export type ProposedRow = {
  topic: Topic; proposedStatus: "Verified" | "Manufacturer claim" | "Not checked";
  statement?: string | null; sourceId?: string | null; passage?: string | null;
  scope?: string | null; reason?: string | null; expiresOn?: string | null;
  reviewDueOn?: string | null; conflict?: boolean | null;
};

export type Deps = {
  search: (request: SearchRequest, signal: AbortSignal) => Promise<SearchHit[]>;
  extract: (pack: PackIdentity, sources: Source[], signal: AbortSignal) => Promise<unknown>;
  today: () => string;
};
