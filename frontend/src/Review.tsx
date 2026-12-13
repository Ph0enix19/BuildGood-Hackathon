import { useEffect, useState, type FormEvent } from "react";
import type { Finding, ReviewDetail, ReviewQueue } from "../../src/contracts";
import { AppBar, Badge, Button, Info, Intro, Page, go } from "./ui";
import * as api from "./api";

export function Review() {
  const [token, setToken] = useState("");
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const id = location.pathname.replace(/\/+$/, "").split("/")[2];
  async function login(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    setBusy(true);
    setError("");
    try {
      setToken(await api.signIn(String(form.get("email")).trim(), String(form.get("password"))));
    } catch (e) { setError(api.message(e)); }
    finally { setBusy(false); }
  }
  function finish(text: string) {
    setNotice(text);
    go("/review");
  }
  return (
    <Page nav={false}>
      <AppBar title="Reviewer workspace" back backTo={id ? "/review" : "/scan"} />
      <div className="content">
        {!token ? (
          <form onSubmit={login}>
            <Intro eyebrow="PRIVATE REVIEW" title="Sign in">Use your reviewer or judge account.</Intro>
            <label>Email<input name="email" type="email" autoComplete="username" required /></label>
            <label>Password<input name="password" type="password" autoComplete="current-password" required /></label>
            {error && <p role="alert">{error}</p>}
            <Button type="submit" disabled={busy}>{busy ? "Signing in…" : "Sign in"}</Button>
          </form>
        ) : (
          <>
            {notice && !id && <p role="status" className="callout">{notice}</p>}
            <Workspace key={id || "queue"} token={token} id={id} finish={finish} />
            <Button kind="link" onClick={() => { setToken(""); finish(""); }}>Sign out</Button>
          </>
        )}
        <Button kind="link" onClick={() => go("/manual")}>Return to lookup</Button>
      </div>
    </Page>
  );
}

function Workspace({ token, id, finish }: { token: string; id?: string; finish: (text: string) => void }) {
  const [data, setData] = useState<ReviewQueue | ReviewDetail>();
  const [error, setError] = useState("");
  const [version, setVersion] = useState(0);
  useEffect(() => {
    let active = true;
    setError("");
    setData(undefined);
    const request = id ? api.detail(token, id) : api.queue(token);
    request.then(result => { if (active) setData(result); })
      .catch(e => { if (active) setError(api.message(e)); });
    return () => { active = false; };
  }, [id, token, version]);
  const reload = () => setVersion(v => v + 1);
  return (
    <>
      {error ? (
        <>
          <p role="alert">{error}</p>
          <Button kind="secondary" onClick={reload}>Try again</Button>
        </>
      ) : !data ? <p role="status">Loading review…</p> : (
        <>
          {data.scope === "sandbox" ?
            <Badge tone="amber">Judge sandbox · Fictional data</Badge> : <Badge>Public catalogue</Badge>}
          {"items" in data ? (
            <section className="matches">
              <h1>Review queue</h1>
              {!data.items.length && <p>No packs to review.</p>}
              {data.items.map(item => (
                <article key={item.pack.id}>
                  <div><strong>{api.packTitle(item.pack)}</strong>
                    <small>{item.job?.status.replaceAll("_", " ") ?? "Published"}</small></div>
                  <button onClick={() => go("/review/" + item.pack.id)}>Open</button>
                </article>
              ))}
            </section>
          ) : <Decision key={version} record={data} token={token} finish={finish} reload={reload} />}
        </>
      )}
      {id ? <Button kind="link" onClick={() => finish("")}>Back to queue</Button> :
        <Button kind="secondary" onClick={reload}>Refresh queue</Button>}
    </>
  );
}

function Decision({ record, token, finish, reload }: {
  record: ReviewDetail; token: string; finish: (text: string) => void; reload: () => void;
}) {
  const { pack, job, draft, expectedRevision, currentRevision, scope } = record;
  const draftId = job?.status === "awaiting_review" ? job.draftId : null;
  const initial = draftId && draft ? api.proposedFindings(draft) : currentRevision?.findings ?? [];
  const [rows, setRows] = useState<Finding[]>(initial);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [conflict, setConflict] = useState(false);
  function change(i: number, finding: Finding) {
    setRows(rows.map((row, index) => i === index ? finding : row));
  }
  async function act(kind: "publish" | "reject" | "retry") {
    if (busy) return;
    if ((kind === "reject" || (kind === "publish" && expectedRevision)) && !reason.trim()) {
      return setError("Enter a reason before continuing.");
    }
    if (kind === "publish" && rows.some(r => !(r.status === "Not checked" ? r.reason : r.statement).trim())) {
      return setError("Supply a statement or gap reason for each topic.");
    }
    if (kind === "publish" && rows.some(r => r.status !== "Not checked" && !r.source.scope.trim())) {
      return setError("Supply a scope for each sourced finding.");
    }
    setError("");
    setConflict(false);
    setBusy(true);
    try {
      if (kind === "retry" && job) {
        await api.retry(token, pack.id, job.jobId);
        finish("Research queued again.");
      } else if (kind === "reject" && draftId) {
        await api.reject(token, pack.id, { draftId, expectedRevision, reason });
        finish("Draft rejected. The reason stays private.");
      } else if (kind === "publish") {
        const action = expectedRevision ? { draftId, expectedRevision, findings: rows, reason } :
          { draftId: draftId!, expectedRevision: null, findings: rows };
        await api.publish(token, pack.id, action);
        finish(scope === "sandbox" ? "Saved in the judge sandbox only." : "Card published. Look up the same barcode to see it.");
      }
    } catch (e) {
      setError(api.message(e));
      if (e instanceof api.RequestError && e.status === 409) setConflict(true);
    } finally { setBusy(false); }
  }
  const reasonLabel = expectedRevision && draftId
    ? "Reason (public for correction, private if rejecting draft)"
    : expectedRevision
      ? "Public correction reason"
      : "Private reason if rejecting";
  return (
    <>
      <Intro eyebrow={job?.status.replaceAll("_", " ") ?? "Published"} title={api.packTitle(pack)}>
        Retail barcode {pack.barcode}
      </Intro>
      {scope === "public" && currentRevision && (
        <Button kind="secondary" onClick={() => go("/p/" + encodeURIComponent(pack.barcode) + "?market=" + encodeURIComponent(pack.market))}>
          Open public card
        </Button>
      )}
      {record.failure && <p role="alert">{record.failure.reason}</p>}
      {scope === "public" && job?.status === "needs_attention" &&
        <Button disabled={busy} onClick={() => act("retry")}>Retry research</Button>}
      {draft && <details className="record">
        <summary>Retrieved sources · {draft.sources.length}</summary>
        {draft.sources.map(s => <details key={s.id}>
          <summary>{s.id} · {s.title}</summary>
          <a className="text-link" href={s.url} rel="noreferrer" target="_blank">{s.url}</a>
          <p>{s.sourceRole.replaceAll("_", " ")} · Retrieved {s.retrievedOn}</p>
          <blockquote>{s.fetchedText}</blockquote>
        </details>)}
      </details>}
      {rows.map((row, i) => {
        const proposal = draftId && draft?.rows.find(r => r.topic === row.topic);
        const matchedSource = proposal && "sourceId" in proposal
          ? draft?.sources.find(s => s.id === proposal.sourceId)
          : undefined;
        const claim = initial[i];
        return (
          <section className="record" key={row.topic}>
            <h2>{api.topics[row.topic]}</h2>
            <Badge tone={row.status === "Not checked" ? "gray" : row.status === "Verified" ? "green" : "amber"}>
              {row.status}
            </Badge>
            {proposal && "passage" in proposal && (
              <blockquote><small>Cited passage · {proposal.sourceId}</small>{proposal.passage}</blockquote>
            )}
            {matchedSource && (
              <details className="inline-source">
                <summary>Compare with fetched text · {matchedSource.id}</summary>
                <p>{matchedSource.sourceRole.replaceAll("_", " ")} · {matchedSource.domain} · Retrieved {matchedSource.retrievedOn}</p>
                <blockquote>{matchedSource.fetchedText}</blockquote>
              </details>
            )}
            {proposal && proposal.mismatchFlags.length > 0 && (
              <div className="mismatch-flags" aria-label="Validation flags">
                {proposal.mismatchFlags.map(flag => <Badge key={flag} tone="red">{flag}</Badge>)}
              </div>
            )}
            {claim.status !== "Not checked" && (
              <>
                <a className="text-link" href={claim.source.url} target="_blank" rel="noreferrer">{claim.source.publisher}</a>
                <Info label="Checked" value={claim.source.checkedOn} />
                {claim.source.expiresOn && <Info label="Expires" value={claim.source.expiresOn} />}
                {row.status !== "Not checked" ? (
                  <label>Source scope
                    <input maxLength={2000} disabled={busy} value={row.source.scope}
                      onChange={e => change(i, { ...row, source: { ...row.source, scope: e.target.value } })} />
                  </label>
                ) : (
                  <Info label="Original scope" value={claim.source.scope} />
                )}
                <Button kind="secondary" disabled={busy} onClick={() => change(i, row.status === "Not checked" ?
                  claim : { topic: row.topic, status: "Not checked", reason: "" })}>
                  {row.status === "Not checked" ? "Restore original claim" : "Mark as not checked"}
                </Button>
              </>
            )}
            <label>{row.status === "Not checked" ? "Public gap reason" : "Public statement"}
              <textarea maxLength={2000} disabled={busy} value={row.status === "Not checked" ? row.reason : row.statement}
                onChange={e => change(i, row.status === "Not checked" ?
                  { ...row, reason: e.target.value } : { ...row, statement: e.target.value })} />
            </label>
          </section>
        );
      })}
      {rows.length > 0 && (
        <>
          <label>{reasonLabel}
            <textarea maxLength={2000} value={reason} onChange={e => setReason(e.target.value)} />
          </label>
          <Button disabled={busy} onClick={() => act("publish")}>
            {expectedRevision ? "Publish correction" : scope === "sandbox" ? "Publish in sandbox" : "Approve and publish"}
          </Button>
          {draftId && <Button disabled={busy} kind="secondary" onClick={() => act("reject")}>Reject draft</Button>}
        </>
      )}
      {error && <p role="alert">{error}</p>}
      {conflict && <Button kind="secondary" onClick={reload}>Reload latest record</Button>}
    </>
  );
}
