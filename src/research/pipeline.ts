import { ResearchDraft, Topic, WorkerResult, type PackIdentity } from "@/contracts";
import { ExtractionOutput, geminiExtract, tavilySearch } from "./providers";
import { buildSources, countryName, issuerDomains } from "./sources";
import { ResearchError, type Deps, type SearchRequest } from "./types";
import { validateRows } from "./validate";

/** Total stays under the backend's 60 second attempt limit. */
export const DEADLINE_MS = 52_000;

export const defaultDeps: Deps = {
  search: tavilySearch,
  extract: geminiExtract,
  today: () => new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Kuala_Lumpur" }),
};

export function searchRequests(pack: PackIdentity): SearchRequest[] {
  const country = countryName(pack.market);
  const exact = `${pack.brand} ${pack.name} ${pack.variant} ${pack.size}`;
  return [
    { query: `${exact} ${country} halal certificate issuer register ${pack.barcode}`, includeDomains: issuerDomains(pack.market) },
    { query: `${exact} ${country} manufacturer supplier sourcing ownership` },
  ];
}

const fail = (code: string, reason: string): WorkerResult => ({ ok: false, code, reason });

export async function runResearch(pack: PackIdentity, deps: Deps = defaultDeps): Promise<WorkerResult> {
  const signal = AbortSignal.timeout(DEADLINE_MS);
  try {
    const today = deps.today();
    const requests = searchRequests(pack);
    const results = await Promise.all(requests.map(r => deps.search(r, signal)));
    const sources = buildSources(results.flatMap((hits, i) => hits.map(hit => ({ hit, query: requests[i].query }))), pack, today);

    let proposed: ExtractionOutput["rows"] = [];
    if (sources.length) {
      const raw = await deps.extract(pack, sources, signal);
      // Models sometimes return the bare array instead of { rows }.
      const out = ExtractionOutput.safeParse(Array.isArray(raw) ? { rows: raw } : raw);
      if (!out.success) throw new ResearchError("invalid_response", "The extraction did not match the required structure.");
      proposed = out.data.rows.filter((r, i, all) => all.findIndex(x => x.topic === r.topic) === i) as typeof proposed;
    }
    const rows = sources.length ? validateRows(proposed, pack, sources, today)
      : Topic.options.map(topic => ({ topic, proposedStatus: "Not checked" as const,
        reason: "The searches returned no usable source text.", mismatchFlags: ["no_sources"] }));

    const result = WorkerResult.safeParse({ ok: true, draft: { draftOrigin: "ai_draft", sources, rows } });
    if (!result.success) return fail("invalid_result", "The validated draft did not satisfy the shared contract.");
    return result.data;
  } catch (e) {
    if (e instanceof ResearchError) return fail(e.code, e.reason);
    return fail("provider_error", "Research failed unexpectedly.");
  }
}
type ExtractionOutput = ReturnType<typeof ExtractionOutput.parse>;
