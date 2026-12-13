import type { PackIdentity } from "@/contracts";
import type { SearchHit, Source, SourceRole } from "./types";

export const MAX_SOURCES = 8;
export const MAX_TEXT = 15000;

/** Issuers whose own register can support Verified. Extend deliberately, never from retrieved text. */
const ISSUER_DOMAINS = ["halal.gov.my", "jakim.gov.my", "myehalal.halal.gov.my"];
const COUNTRY: Record<string, string> = { MY: "Malaysia", SG: "Singapore", ID: "Indonesia", GB: "United Kingdom", UK: "United Kingdom", US: "United States", AU: "Australia", TH: "Thailand", IN: "India" };

export const countryName = (market: string) => COUNTRY[market] ?? market;
export const issuerDomains = (market: string) => (market === "MY" ? ISSUER_DOMAINS : []);
const onDomain = (host: string, root: string) => host === root || host.endsWith(`.${root}`);
const squash = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, "");

// Restrict the second search to known Malaysian brand sites where possible.
// These domains only guide retrieval. The same pack and passage checks still apply.
export function manufacturerDomains(pack: PackIdentity) {
  if (pack.market !== "MY") return undefined;
  switch (squash(pack.brand)) {
    case "spritzer": return ["spritzer.com.my"];
    case "farmfresh": return ["farmfresh.com.my"];
    case "boh": return ["bohtea.com"];
  }
}

export function classify(host: string, pack: PackIdentity): SourceRole {
  if (ISSUER_DOMAINS.some(root => onDomain(host, root))) {
    return pack.market === "MY" ? "official_issuer" : "third_party";
  }
  const known = manufacturerDomains(pack);
  if (known) return known.some(root => onDomain(host, root)) ? "manufacturer" : "third_party";
  const brand = squash(pack.brand);
  // A shop subdomain or a prefix on a reseller's domain is not the brand's site.
  // BOH's official shop uses shop.bohtea.com.
  if (brand === "boh" && onDomain(host, "bohtea.com")) return "manufacturer";
  const labels = host.split(".");
  const commercialSuffix = /^(com|co|net|org)$/.test(labels.at(-2) ?? "") && labels.at(-1)?.length === 2;
  const owner = labels.at(commercialSuffix ? -3 : -2);
  return brand.length >= 3 && owner && squash(owner) === brand ? "manufacturer" : "third_party";
}

const clean = (s: string) => s.replaceAll("\0", "").replace(/[\u200b-\u200d\u2060\ufeff\u00ad]/g, "").replace(/\s+/g, " ").trim();

/** Turn search hits into numbered private sources. Skips unusable URLs and empty text. */
export function buildSources(hits: { hit: SearchHit; query: string }[], pack: PackIdentity, today: string): Source[] {
  const seen = new Set<string>();
  const out: Source[] = [];
  for (const { hit, query } of hits) {
    let url: URL;
    try { url = new URL(hit.url); } catch { continue; }
    if (!/^https?:$/.test(url.protocol) || url.username || url.password) continue;
    url.hash = "";
    const key = url.toString();
    const text = clean(hit.text).slice(0, MAX_TEXT);
    if (seen.has(key) || !text || key.length > 2048) continue;
    seen.add(key);
    const host = url.hostname.toLowerCase().replace(/^www\./, "");
    out.push({
      id: `s${out.length + 1}`, title: clean(hit.title).slice(0, 500) || host, publisher: host.slice(0, 120),
      url: key, domain: host.slice(0, 120), sourceRole: classify(host, pack),
      retrievedOn: today, query: query.slice(0, 1000), fetchedText: text,
    });
    if (out.length === MAX_SOURCES) break;
  }
  return out;
}
