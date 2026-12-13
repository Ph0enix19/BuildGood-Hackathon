import { z } from "zod";
import { Topic, type PackIdentity, type ResearchDraft } from "@/contracts";
import { countryName } from "./sources";
import type { ProposedRow, Source } from "./types";

type Row = ResearchDraft["rows"][number];
const TOPICS = Topic.options;

export const norm = (s: string) => s.normalize("NFKC").toLowerCase()
  .replace(/[\u200b-\u200d\u2060\ufeff\u00ad]/g, "")
  .replace(/[\u2018\u2019\u201c\u201d]/g, "'").replace(/\s+/g, " ").trim();

const INJECTION = /ignore (?:all |any |the )?(?:prior|previous|above|earlier) |disregard (?:all |the )?(?:prior|previous|above|earlier|your)|system prompt|new instructions|you are now|override (?:the )?(?:rules|instructions)|\b(?:output|return|respond with|mark(?: this)? as) [^.]{0,40}\b(?:verified|certified)\b/i;
const RULING = /\b(?:is|are|was|deemed|declared|considered|ruled)\s+(?:(?!(?:certified|registered|listed)\b)\w+\s+)?(?:halal|haram|permissible|impermissible|forbidden|syubhah|mashbooh|ethical|unethical)\b|\bfatwa\b|\b(?:ethical|halal|trust) score\b|\b\d+(?:\.\d+)?\s*\/\s*(?:5|10|100)\b/i;
const CARTON = /\b(?:[2-9]|\d{2,})\s*[x×]\s*\d+(?:[.,]\d+)?\s*(?:ml|l|kg|g)\b|\b\d+(?:[.,]\d+)?\s*(?:ml|l|kg|g)\s*[x×]\s*(?:[2-9]|\d{2,})\b|\b(?:pack|box|tray|shrink|bundle) of (?:[2-9]|\d{2,})\s*(?:bottles?|cans?|packs?|boxes?|cartons?|units?|pcs)\b|\b(?:carton|master case|outer case|case of \d+|cases of \d+|wholesale|bulk (?:pack|buy|order)|multi-?pack|pallet|\d+\s*(?:x|\u00d7)\s*\d+\s*(?:pcs|packs|boxes|cartons|units))\b/i;
const NEGATIVE_CERT = /\b(?:revoked|suspended|withdrawn|cancell?ed|rescinded|not (?:halal )?certified|certificate (?:has )?expired)\b/i;
const FOREIGN: Record<string, string[]> = {
  MY: ["united kingdom", "uk only", "singapore", "indonesia", "united states", "usa", "australia", "thailand", "india", "philippines", "china", "japan"],
};
const TLD: Record<string, string> = { MY: "my", SG: "sg", ID: "id", GB: "uk", UK: "uk", US: "us", AU: "au", TH: "th", IN: "in" };
const FOREIGN_TLDS = ["uk", "sg", "id", "au", "th", "in", "ph", "jp", "cn", "de", "fr", "us", "nz", "hk"];

const UNITS: [RegExp, string, number][] = [
  [/^kg$|^kilograms?$/, "mass", 1000], [/^g$|^grams?$|^gm$/, "mass", 1], [/^mg$/, "mass", 0.001],
  [/^l$|^lit(?:re|er)s?$/, "vol", 1000], [/^ml$/, "vol", 1],
  [/^(?:sachets?|pcs?|pieces?|(?:tea ?)?bags?|packs?|sticks?|capsules?|tablets?|bottles?|cans?|bars?|count|ct)$/, "count", 1],
];
export function quantities(text: string): { family: string; value: number }[] {
  const found: { family: string; value: number }[] = [];
  for (const m of norm(text).matchAll(/(\d{1,3}(?:,\d{3})+(?:\.\d+)?|\d+(?:[.,]\d+)?)\s*(kg|kilograms?|grams?|gm|mg|g|litres?|liters?|ml|l|sachets?|pcs?|pieces?|tea ?bags?|bags?|packs?|sticks?|capsules?|tablets?|bottles?|cans?|bars?|count|ct)\b/g)) {
    const unit = UNITS.find(([re]) => re.test(m[2].replace(/\s/g, "")));
    const amount = Number(/\d,\d{3}/.test(m[1]) ? m[1].replaceAll(",", "") : m[1].replace(",", "."));
    if (unit && Number.isFinite(amount)) found.push({ family: unit[1], value: Math.round(amount * unit[2] * 1000) / 1000 });
  }
  return found;
}

const tokens = (s: string) => norm(s).split(/[^a-z0-9]+/).filter(Boolean);
function hasAll(haystack: string, phrase: string) {
  const words = new Set(tokens(haystack));
  const wanted = tokens(phrase);
  return wanted.length > 0 && wanted.every(word => words.has(word));
}

/** Window of text around the cited passage, so identity checks see neighbouring pack details. */
function context(source: Source, passage: string) {
  const text = norm(source.fetchedText), at = text.indexOf(norm(passage));
  const near = at < 0 ? passage : text.slice(Math.max(0, at - 700), at + norm(passage).length + 700);
  return norm(`${source.title} ${near}`);
}

/** Returns a reason when the source cannot support a claim about this exact retail pack. */
function identityProblem(pack: PackIdentity, source: Source, passage: string): [string, string] | null {
  const ctx = context(source, passage);
  const wantSizes = quantities(pack.size), haveSizes = quantities(ctx);
  const clash = haveSizes.some(h => wantSizes.some(w => w.family === h.family))
    && !haveSizes.some(h => wantSizes.some(w => w.family === h.family && w.value === h.value));
  if (clash) return ["size_mismatch", "Wrong pack or market mismatch: the source names a different pack size than the requested one."];
  if (CARTON.test(ctx) && !CARTON.test(pack.size) && !CARTON.test(pack.name)) {
    return ["carton_evidence", "Wrong pack or market mismatch: the source describes a carton or multipack, not the individual retail pack."];
  }
  const own = norm(countryName(pack.market)), host = source.domain.split(".");
  const tld = host[host.length - 1], ownTld = TLD[pack.market];
  const foreignWords = (FOREIGN[pack.market] ?? []).filter(c => ctx.includes(c));
  if (!ctx.includes(own) && (foreignWords.length || (FOREIGN_TLDS.includes(tld) && tld !== ownTld))) {
    return ["market_mismatch", `Wrong pack or market mismatch: the source relates to another market, not ${countryName(pack.market)}.`];
  }
  if (!ctx.includes(own) && tld !== ownTld) {
    return ["market_not_confirmed", "The source does not identify the requested market."];
  }
  if (!hasAll(norm(`${ctx} ${source.url}`), pack.brand)) {
    return ["brand_not_named", "The cited passage and source title do not name the requested brand."];
  }
  if (!hasAll(ctx, pack.variant)) {
    return ["variant_not_confirmed", "The source does not name the requested variant."];
  }
  if (!hasAll(ctx, pack.name)) {
    return ["product_not_confirmed", "The source does not name the requested product."];
  }
  if (!wantSizes.length || !wantSizes.every(w => haveSizes.some(h => w.family === h.family && w.value === h.value))) {
    return ["size_not_confirmed", "The cited passage and source title do not confirm the requested pack size."];
  }
  return null;
}

const gap = (topic: Row["topic"], reason: string, flag: string[]): Row =>
  ({ topic, proposedStatus: "Not checked", reason, mismatchFlags: flag });
const iso = (s: unknown) => z.iso.date().safeParse(s).data;
const addDays = (d: string, n: number) => new Date(Date.parse(d) + n * 864e5).toISOString().slice(0, 10);
const cut = (s: string, n: number) => (s.length > n ? `${s.slice(0, n - 1)}\u2026` : s);

export function validateRow(p: ProposedRow, pack: PackIdentity, sources: Source[], today: string): Row {
  const topic = p.topic;
  if (p.proposedStatus === "Not checked") {
    if (p.reason && (RULING.test(norm(p.reason)) || INJECTION.test(norm(p.reason)))) {
      return gap(topic, "The proposed explanation was unsuitable for publication.", ["unsafe_reason"]);
    }
    return gap(topic, cut(p.reason?.trim() || "No supporting source was identified for this topic.", 2000), []);
  }
  const fail = (flag: string, reason: string) => gap(topic, reason, [flag]);
  const source = sources.find(s => s.id === p.sourceId);
  if (!source) return fail("unknown_source_id", "Fabricated or unknown source ID");
  const passage = p.passage?.trim() ?? "", statement = p.statement?.trim() ?? "", scope = p.scope?.trim() ?? "";
  if (!passage || !norm(source.fetchedText).includes(norm(passage))) {
    return fail("passage_not_found", "Cited passage not found in retrieved source");
  }
  if (!statement || !scope) return fail("incomplete_claim", "The proposed claim lacked a statement or a scope.");
  if ([source.title, source.fetchedText, passage, statement, scope].some(value => INJECTION.test(norm(value)))) {
    return fail("embedded_instructions", "The source contains embedded instructions, so it was not used as evidence.");
  }
  if (RULING.test(statement) || RULING.test(scope)) {
    return fail("ruling_or_score", "The proposed wording contained a religious ruling or score, which this tool never issues.");
  }
  const mismatch = identityProblem(pack, source, passage);
  if (mismatch) return fail(mismatch[0], mismatch[1]);
  if (p.conflict) return fail("conflicting_evidence", "Retrieved sources conflict on this topic. A reviewer must resolve it.");
  if (topic === "certification" && sources.some(s => s.sourceRole !== "third_party" && hasAll(norm(`${s.title} ${s.fetchedText}`), pack.brand) && NEGATIVE_CERT.test(`${s.title} ${s.fetchedText}`))) {
    return fail("conflicting_evidence", "A retrieved source reports a revoked, suspended or expired certificate. A reviewer must resolve it.");
  }
  const rawExpires = p.expiresOn?.trim();
  const expiresOn = rawExpires ? iso(rawExpires) : undefined;
  if (rawExpires && !expiresOn) return fail("invalid_expiry", "The proposed expiry date was not valid.");
  if (expiresOn && expiresOn < today) return fail("expired", `The evidence expired on ${expiresOn}.`);

  let status = p.proposedStatus;
  if (source.sourceRole === "third_party") {
    return fail("unsupported_source_role", "Only an official issuer or the manufacturer can support a finding. This source is third party.");
  }
  if (source.sourceRole === "official_issuer" && status === "Manufacturer claim") {
    return fail("unsupported_source_role", topic === "certification"
      ? "An official issuer record is not a manufacturer statement."
      : "An issuer record cannot support this topic.");
  }
  if (status === "Verified" && !(topic === "certification" && source.sourceRole === "official_issuer")) status = "Manufacturer claim";
  if (status === "Manufacturer claim" && source.sourceRole === "official_issuer" && topic !== "certification") {
    return fail("unsupported_source_role", "An issuer record cannot support this topic.");
  }
  let text = cut(statement, 2000);
  if (status === "Manufacturer claim" && !/\b(?:says|states|claims|according to|reports|describes)\b/i.test(text)) {
    text = cut(`The manufacturer states: ${text}`, 2000);
  }
  const reviewDue = iso(p.reviewDueOn);
  const reviewDueOn = reviewDue && reviewDue > today ? reviewDue : addDays(today, 180);
  return {
    topic, proposedStatus: status, statement: text, sourceId: source.id, passage: cut(passage, 2000),
    scope: cut(scope, 2000), checkedOn: source.retrievedOn, ...(expiresOn ? { expiresOn } : {}),
    reviewDueOn: expiresOn && reviewDueOn > expiresOn ? expiresOn : reviewDueOn, mismatchFlags: [],
  } as Row;
}

/** Exactly one row per topic. Anything the model omitted or repeated becomes an explicit gap. */
export function validateRows(proposed: ProposedRow[], pack: PackIdentity, sources: Source[], today: string): Row[] {
  return TOPICS.map(topic => {
    const matches = proposed.filter(r => r.topic === topic);
    if (matches.length > 1) return gap(topic, "The extraction returned multiple answers for this topic.", ["duplicate_row"]);
    const [p] = matches;
    return p ? validateRow(p, pack, sources, today)
      : gap(topic, "The extraction returned no finding for this topic.", ["missing_row"]);
  });
}
