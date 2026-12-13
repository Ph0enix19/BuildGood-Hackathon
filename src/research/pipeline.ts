import { Topic, WorkerResult, type PackIdentity } from "@/contracts";
import { checkCredentials, ExtractionOutput, geminiExtract, tavilySearch } from "./providers";
import { buildSources, countryName, issuerDomains, manufacturerDomains } from "./sources";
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
  const manufacturer = manufacturerDomains(pack);
  return [
    { query: `${exact} ${country} halal certificate issuer register ${pack.barcode}`, includeDomains: issuerDomains(pack.market) },
    manufacturer ? { query: `${exact} ${country}`, includeDomains: manufacturer }
      : { query: `${exact} ${country} manufacturer supplier sourcing ownership` },
  ];
}

const fail = (code: string, reason: string): WorkerResult => ({ ok: false, code, reason });

export async function runResearch(pack: PackIdentity, deps: Deps = defaultDeps): Promise<WorkerResult> {
  const signal = AbortSignal.timeout(DEADLINE_MS);
  try {
    if (deps === defaultDeps) checkCredentials();
    const today = deps.today();
    const requests = searchRequests(pack);
    const results = await Promise.all(requests.map(r => deps.search(r, signal)));
    // Interleave both searches so the issuer list cannot crowd out the brand.
    const hits = Array.from({ length: Math.max(...results.map(r => r.length)) }, (_, i) =>
      results.flatMap((list, j) => list[i] ? [{ hit: list[i], query: requests[j].query }] : []));
    const sources = buildSources(hits.flat(), pack, today);

    let proposed: ExtractionOutput["rows"] = [];
    if (sources.length) {
      const raw = await deps.extract(pack, sources, signal);
      // Models sometimes return the bare array instead of { rows }.
      const out = ExtractionOutput.safeParse(Array.isArray(raw) ? { rows: raw } : raw);
      if (!out.success) throw new ResearchError("invalid_response", "The extraction did not match the required structure.");
      proposed = out.data.rows;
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
