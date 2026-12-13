import {
  Examples, LookupResponse, PublishAction, RejectAction, RequestInput, RequestResponse, RequestStatus,
  ReviewDecision, ReviewDetail, ReviewQueue, RevisionHistory, TrustedPublicKey, type Finding, type Pack, type ResearchDraft, type Topic,
} from "../../src/contracts";

export function packTitle(pack: Pack) {
  return [pack.brand, pack.name, pack.variant, pack.size, pack.market].join(" · ");
}

export const topics: Record<Topic, string> = {
  certification: "Halal certification", sourcing: "Sourcing", wages: "Wages",
  financing: "Corporate financing", campaign: "Campaign match",
};

export class RequestError extends Error {
  constructor(readonly status: number) {
    const messages: Record<number, string> = {
      400: "Check the fields and try again.",
      401: "Sign in again. Check your email and password.",
      403: "This account cannot review these records.",
      404: "We could not find this record.",
      409: "Someone changed this record. Reload the queue before deciding.",
      429: "Too many requests. Wait a minute and try again.",
    };
    super(messages[status] ?? "The service is unavailable. Please try again.");
  }
}

export function message(error: unknown) {
  return error instanceof RequestError ? error.message : "Could not complete this request. Check your connection and try again.";
}

async function api<T>(path: string, schema: { parse: (input: unknown) => T }, token?: string, body?: unknown) {
  const headers = new Headers();
  if (token) headers.set("Authorization", "Bearer " + token);
  if (body) headers.set("Content-Type", "application/json");
  const response = await fetch("/api/" + path, {
    method: body ? "POST" : "GET", cache: "no-store", redirect: "error", headers, body: JSON.stringify(body),
  });
  if (!response.ok) throw new RequestError(response.status);
  return schema.parse(await response.json());
}

export const examples = () => api("examples", Examples);
export const lookup = (params: Record<string, string>) =>
  api("lookup?" + new URLSearchParams(params), LookupResponse);
export const submit = (pack: RequestInput) => api("requests", RequestResponse, undefined, RequestInput.parse(pack));
export const progress = (receipt: string) => api("requests/" + receipt, RequestStatus);
export const history = (id: string) => api("revisions/" + id + "/history", RevisionHistory);
export const publisherKey = () => api("publisher-key", TrustedPublicKey);
export const signIn = (email: string, password: string) => api("review/session", {
  parse(value) {
    if (!value || typeof value !== "object" || !("access_token" in value) ||
      typeof value.access_token !== "string" || !value.access_token) throw new Error("Missing session");
    return value.access_token;
  },
}, undefined, { email, password });
export const queue = (token: string) => api("review", ReviewQueue, token);
export const detail = (token: string, packId: string) =>
  api("review/" + encodeURIComponent(packId), ReviewDetail, token);
export const retry = (token: string, id: string, jobId: string) =>
  api("review/" + id + "/retry", { parse: () => undefined }, token, { jobId });
export const publish = (token: string, id: string, action: PublishAction) =>
  api("review/" + id + "/publish", ReviewDecision, token, PublishAction.parse(action));
export const reject = (token: string, id: string, action: RejectAction) =>
  api("review/" + id + "/reject", ReviewDecision, token, RejectAction.parse(action));

// Public findings must never include the private source, passage, query, or mismatch flags.
export function proposedFindings(draft: ResearchDraft): Finding[] {
  return draft.rows.map(row => {
    const { topic } = row;
    if (row.proposedStatus === "Not checked") return { topic, status: row.proposedStatus, reason: row.reason };
    const source = draft.sources.find(s => s.id === row.sourceId)!;
    const { scope, checkedOn, expiresOn, reviewDueOn } = row;
    return { topic, status: row.proposedStatus, statement: row.statement,
      source: { publisher: source.publisher, url: source.url, scope, checkedOn, expiresOn, reviewDueOn } };
  });
}
