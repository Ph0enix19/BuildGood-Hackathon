import { useEffect, useState } from "react";
import { Revision, type LookupResponse, type RevisionHistory } from "../../src/contracts";
import { Badge, Button, Info, Intro } from "./ui";
import { checks, unavailable, verifyRevision, type Check } from "./verify";
import * as api from "./api";

type Card = Extract<LookupResponse, { kind: "known" }>;

function timeline(card: Card, downloads: RevisionHistory) {
  return downloads.map((file, i) => {
    const revision = Revision.parse(JSON.parse(file.canonicalJson));
    if (revision.pack.id !== card.pack.id || (!i && revision.revisionId !== card.revisionId) ||
        revision.priorDigest !== (downloads[i + 1]?.digestHex ?? null)) {
      throw new Error("Broken history");
    }
    return { revision, file };
  });
}

export function History({ card }: { card: Card }) {
  const [entries, setEntries] = useState<ReturnType<typeof timeline>>();
  const [key, setKey] = useState("");
  const [serverKey, setServerKey] = useState("");
  const [results, setResults] = useState<Check[]>();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [checkError, setCheckError] = useState("");

  useEffect(() => {
    let active = true;
    setError("");
    setEntries(undefined);
    setResults(undefined);
    api.history(card.revisionId).then(files => {
      if (active) setEntries(timeline(card, files));
    }).catch(() => { if (active) setError("Could not load a complete publication record. Reopen the card and try again."); });
    api.publisherKey().then(value => {
      if (!active) return;
      setServerKey(value);
      setKey(previous => previous || value);
    }).catch(() => {}); // A separate trusted key still works if the server key is unavailable.
    return () => { active = false; };
  }, [card]);

  async function verify() {
    if (!entries) return;
    setBusy(true);
    setCheckError("");
    try {
      setResults(await Promise.all(entries.map(({ file }) => verifyRevision(file, key.trim()))));
    } catch { setCheckError(unavailable); }
    finally { setBusy(false); }
  }

  const trimmedKey = key.trim();
  const usingServerKey = Boolean(serverKey && trimmedKey === serverKey);
  const usingCustomKey = Boolean(trimmedKey && trimmedKey !== serverKey);

  return (
    <>
      <Intro eyebrow="PUBLICATION RECORD" title="Revision history">{api.packTitle(card.pack)}</Intro>
      {error ? <p role="alert">{error}</p> : !entries ? <p role="status">Loading revisions…</p> : <>
        <section className="record">
          <h2>Check signatures</h2>
          <p>Compare the key below with a copy you trust. A match confirms who signed these bytes only if you trust the key. Check the sources separately.</p>
          <label>Publisher public key
            <textarea className="mono-key" spellCheck={false} disabled={busy} value={key}
              placeholder="64 lowercase hexadecimal characters"
              onChange={e => { setKey(e.target.value); setResults(undefined); setCheckError(""); }} />
          </label>
          {usingServerKey && (
            <div className="key-trust">
              <Badge tone="amber">Server-supplied key</Badge>
              <p>This site supplied this key. For an independent check, replace it with a key obtained separately.</p>
            </div>
          )}
          {usingCustomKey && (
            <div className="key-trust">
              <Badge tone="green">Custom key entered</Badge>
              <p>Checking against your entered key instead of the server-supplied key.</p>
            </div>
          )}
          <Button disabled={busy || !trimmedKey} onClick={verify}>{busy ? "Checking…" : "Verify all revisions"}</Button>
          {checkError && <p role="alert">{checkError}</p>}
          {results && (
            <p role="status">
              {results.filter(v => v === "valid").length} of {results.length} signatures match this key.
              {entries.length > 1 && results.every(v => v === "valid")
                ? ` Signed prior-digest chain intact across all ${entries.length} revisions.`
                : ""}
            </p>
          )}
          <a className="text-link" href="/verify.html" download>Download offline verifier</a>
        </section>
        {entries.map(({ revision, file }, i) => (
          <section className="record" key={revision.revisionId}>
            <h2>Revision {entries.length - i}{i === 0 && !file.nextRevisionUrl ? " · Current" : ""}</h2>
            {results && <Badge tone={results[i] === "valid" ? "green" : "red"}>{checks[results[i]]}</Badge>}
            <Info label="Publisher" value={revision.publisher} />
            <Info label="Published" value={new Date(revision.publishedAt).toLocaleString()} />
            {revision.correctionReason && <Info label="Correction" value={revision.correctionReason} />}
            <details>
              <summary>Signed findings and digest</summary>
              {revision.findings.map(row => <Info key={row.topic} label={api.topics[row.topic] + " · " + row.status}
                value={row.status === "Not checked" ? row.reason : row.statement} />)}
              <Info label="SHA-256" value={file.digestHex} />
              {revision.priorDigest && <Info label="Previous digest" value={revision.priorDigest} />}
            </details>
            <a className="text-link" href={"/api/revisions/" + revision.revisionId}
              download={"revision-" + revision.revisionId + ".json"}>Download signed revision</a>
          </section>
        ))}
      </>}
    </>
  );
}
