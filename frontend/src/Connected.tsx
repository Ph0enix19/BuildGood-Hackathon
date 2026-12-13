import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import { Barcode, Receipt, RequestInput, Revision, type LookupResponse,
  type Pack, type RequestStatus } from "../../src/contracts";
import { About, AppBar, AssetIcon, Badge, Button, Info, Intro, Page, go, icons, type Theme } from "./App";
import { Review } from "./Review";
import * as api from "./api";

function productPath(pack: Pick<Pack, "barcode" | "market">) {
  return "/p/" + pack.barcode + "?market=" + pack.market;
}

function currentPath() {
  return location.pathname + location.search + location.hash;
}

function Scan() {
  return (
    <Page className="scan-page">
      <header className="scan-appbar">
        <AssetIcon src={icons.barcode} />
        <strong>Barakah Scan</strong>
        <AssetIcon src={icons.home} />
      </header>
      <section className="camera">
        <div className="camera-copy scanner-instruction">
          <div className="eyebrow">PACK LOOKUP</div>
          <h1>Check a product</h1>
          <p>Use the digits printed under the barcode.</p>
        </div>
        <button className="reticle" onClick={() => go("/manual")} aria-label="Enter barcode">
          <AssetIcon src={icons.reticle} />
        </button>
        <div className="scan-actions">
          <button onClick={() => go("/manual")}>
            <AssetIcon src={icons.keyboard} />
            Enter barcode or product name
          </button>
          <button onClick={() => go("/review")}>Reviewer sign-in</button>
        </div>
      </section>
    </Page>
  );
}

function Manual() {
  const [matches, setMatches] = useState<Pack[]>();
  const [search, setSearch] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    setMatches(undefined);
    if (search) return;
    let active = true;
    api.examples().then(data => { if (active) setMatches(data.examples); })
      .catch(e => { if (active) setError(api.message(e)); });
    return () => { active = false; };
  }, [search]);

  async function find(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    const market = String(form.get("market")).trim().toUpperCase();
    const value = String(form.get("query")).trim();
    if (!search) {
      const barcode = Barcode.safeParse(value);
      if (!barcode.success) return setError("Check the printed digits. Enter a valid 8, 12 or 13 digit barcode.");
      go(productPath({ barcode: barcode.data, market }));
      return;
    }
    setBusy(true);
    setError("");
    try {
      const result = await api.lookup({ name: value, market });
      if (result.kind === "known") go(productPath(result.pack));
      else setMatches(result.kind === "choose" ? result.options : []);
    } catch (e) { setError(api.message(e)); }
    finally { setBusy(false); }
  }
  return (
    <Page>
      <AppBar title="Find a product" back />
      <div className="content">
        <Intro eyebrow="MANUAL LOOKUP" title="Find a product">
          Use the barcode on the individual pack or look up a reviewed product by name.
        </Intro>
        <form className="form-grid" onSubmit={find}>
          <label className="wide barcode-field">
            {search ? "Brand or product name" : "Barcode number"}
            <div className="barcode-input">
              <AssetIcon src={icons.barcode} />
              <input key={String(search)} name="query" required inputMode={search ? "text" : "numeric"}
                maxLength={search ? 120 : 64} />
            </div>
          </label>
          <label className="wide">Country of sale, two letters
            <input name="market" required pattern="[A-Za-z]{2}" defaultValue="MY" />
          </label>
          <div className="wide">
            <Button type="submit" disabled={busy}>{busy ? "Searching…" : "Look up product"}</Button>
            <Button kind="link" disabled={busy} onClick={() => { setSearch(!search); setError(""); }}>
              {search ? "Enter a barcode" : "Search by name"}
            </Button>
          </div>
        </form>
        {error && <p role="alert">{error}</p>}
        {(!search || matches) && <section className="matches">
          <h3>{search ? "Matching products" : "Reviewed products"}</h3>
          {!matches && !error && <p role="status">Loading reviewed products…</p>}
          {matches?.length === 0 && <p>No reviewed products found. Enter a barcode to request research.</p>}
          {matches?.map(pack => (
            <article key={pack.id}>
              <div><strong>{api.packTitle(pack)}</strong><small>{pack.barcode}</small></div>
              <button onClick={() => go(productPath(pack))}>Select</button>
            </article>
          ))}
        </section>}
      </div>
    </Page>
  );
}

type Card = Extract<LookupResponse, { kind: "known" }>;
type Sourced = Exclude<Card["findings"][number], { status: "Not checked" }>;

function EvidenceCard({ card }: { card: Card }) {
  const [sheet, setSheet] = useState<Sourced>();
  const { pack, findings } = card;
  return (
    <>
      <article className="product-card">
        <div>
          <Badge>Reviewed product</Badge>
          <h1>{pack.brand} {pack.name}</h1>
          <p>{pack.variant} · {pack.size} · {pack.market} · {pack.barcode}</p>
        </div>
      </article>
      <div className="section-heading">
        <div className="eyebrow">THE EVIDENCE</div>
        <h2>Five product checks</h2>
      </div>
      <section className="evidence-list">
        {findings.map(row => {
          const gap = row.status === "Not checked";
          const stale = !gap && row.freshness !== "current";
          return (
            <button className="evidence-row" key={row.topic} disabled={gap}
              onClick={() => !gap && setSheet(row)}>
              <span className="row-top">
                <strong>{api.topics[row.topic]}</strong>
                {!gap && <AssetIcon src={icons.chevron} />}
              </span>
              <p>{gap ? row.reason : row.statement}</p>
              <Badge tone={gap ? "gray" : stale || row.status === "Manufacturer claim" ? "amber" : "green"}>
                {stale ? "Recheck needed" : row.status}
              </Badge>
            </button>
          );
        })}
      </section>
      <button className="text-link" onClick={() => go("/p/" + pack.barcode + "/history?market=" + pack.market)}>
        View publication record
      </button>
      {sheet && (
        <div className="sheet-backdrop" onClick={() => setSheet(undefined)}>
          <section className="sheet" role="dialog" aria-label="Source details" onClick={e => e.stopPropagation()}>
            <div className="handle" />
            <button className="sheet-close" aria-label="Close" onClick={() => setSheet(undefined)}>×</button>
            <div className="eyebrow">EVIDENCE DETAIL</div>
            <h1>{api.topics[sheet.topic]}</h1>
            <p>{sheet.statement}</p>
            <div className="facts">
              <p><span>Source</span><strong>{sheet.source.publisher}</strong></p>
              <p><span>Scope</span><strong>{sheet.source.scope}</strong></p>
              <p><span>Checked</span><strong>{sheet.source.checkedOn}</strong></p>
              {sheet.source.expiresOn && <p><span>Expires</span>{sheet.source.expiresOn}</p>}
              {sheet.source.reviewDueOn && <p><span>Review by</span>{sheet.source.reviewDueOn}</p>}
            </div>
            {sheet.freshness !== "current" && <p>Recheck needed. This is a dated finding.</p>}
            {sheet.source.searchSteps?.map((step, i) => <p key={i}>{step}</p>)}
            <a className="button" href={sheet.source.url} rel="noreferrer" target="_blank">Open original source</a>
          </section>
        </div>
      )}
    </>
  );
}

function EvidenceRoute() {
  const code = location.pathname.split("/")[2];
  const market = new URLSearchParams(location.search).get("market") || "MY";
  const record = /\/(integrity|history)$/.test(location.pathname);
  const [data, setData] = useState<LookupResponse>();
  const [error, setError] = useState("");
  useEffect(() => {
    let active = true;
    api.lookup({ barcode: code, market }).then(card => {
      if (!active) return;
      setData(card);
      if (card.kind === "known") sessionStorage.setItem("barakah-card", productPath(card.pack));
    }).catch(e => { if (active) setError(api.message(e)); });
    return () => { active = false; };
  }, [code, market]);
  return (
    <Page>
      <AppBar title="Product evidence" back trailing={<AssetIcon src={icons.cardHeader} />} />
      <div className="content">
        {error ? <p role="alert">{error}</p> : !data ? (
          <div className="skeleton" role="status" aria-label="Looking up product">
            {Array.from({ length: 5 }, (_, i) => <div key={i} />)}
          </div>
        ) : data.kind === "known" ? (
          record ? <History card={data} /> : <EvidenceCard card={data} />
        ) : data.kind === "unknown" ? (
          <>
            <section className="unknown-id">
              <AssetIcon src={icons.barcode} />
              <div><h2>No reviewed card yet</h2><p>{code} · {market}</p></div>
            </section>
            <section className="empty-state">
              <h1>Request research for this pack</h1>
              <p>We can look for evidence. A reviewer checks the findings before anyone can see them.</p>
              <Button onClick={() => go("/request?" + new URLSearchParams({ barcode: code, market }))}>
                Request research
              </Button>
              <Button kind="secondary" onClick={() => go("/manual")}>Enter another barcode</Button>
            </section>
          </>
        ) : data.options.map(pack => <Button key={pack.id} onClick={() => go(productPath(pack))}>{api.packTitle(pack)}</Button>)}
      </div>
    </Page>
  );
}

function Request() {
  const params = new URLSearchParams(location.search);
  const receipt = Receipt.safeParse(location.hash.slice(1)).data;
  const [ticket, setTicket] = useState<RequestStatus>();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [refresh, setRefresh] = useState(0);

  useEffect(() => {
    if (!receipt) return;
    let active = true;
    let timer: ReturnType<typeof setTimeout>;
    async function poll(id: string) {
      try {
        const status = await api.progress(id);
        if (!active) return;
        setTicket(status);
        setError("");
        if (!["published", "rejected", "needs_attention"].includes(status.status)) {
          timer = setTimeout(() => poll(id), status.status === "awaiting_review" ? 5000 : 2000);
        }
      } catch (e) { if (active) setError(api.message(e)); }
    }
    void poll(receipt);
    return () => { active = false; clearTimeout(timer); };
  }, [receipt, refresh]);

  async function openCard(cardUrl: string) {
    try {
      const id = new URL(cardUrl, location.origin).searchParams.get("packId")!;
      const result = await api.lookup({ packId: id });
      if (result.kind === "known") go(productPath(result.pack));
      else setError("The card is unavailable. Check the receipt again.");
    } catch (e) { setError(api.message(e)); }
  }
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const pack = RequestInput.safeParse({ ...Object.fromEntries(new FormData(e.currentTarget)), unitType: "retail_pack" });
    if (!pack.success) return setError("Check the barcode, country code and all four pack details.");
    setBusy(true);
    setError("");
    try {
      const result = await api.submit(pack.data);
      if (result.status === "published") await openCard(result.cardUrl);
      else {
        sessionStorage.setItem("barakah-receipt", result.receipt);
        go("/request#" + result.receipt);
      }
    } catch (e) { setError(api.message(e)); }
    finally { setBusy(false); }
  }

  const states = {
    pending: "Request received", researching: "Checking sources", awaiting_review: "Awaiting human review",
    needs_attention: "Research paused. A reviewer can retry.", rejected: "The reviewer declined this draft.",
    published: "Card published",
  };
  const step = ["pending", "researching", "awaiting_review", "published"].indexOf(ticket?.status ?? "");
  return (
    <Page>
      <AppBar title={receipt ? "Research status" : "Request research"} back />
      <div className="content">
        {receipt ? (
          <>
            <section className="status-hero">
              <div className="eyebrow">RESEARCH RECEIPT</div>
              <h1 role="status">{ticket ? states[ticket.status] : "Checking status…"}</h1>
              <p>{receipt}</p>
              <p>Bookmark this page to check the result later.</p>
            </section>
            {step >= 0 && <section className="progress-card">
              {["Request received", "Research", "Human review", "Card published"].map((name, i) =>
                <p className={i <= step ? "done" : ""} key={name}>{i + 1}. {name}{i === step ? " · Current" : ""}</p>)}
            </section>}
            {ticket?.status === "published" ?
              <Button onClick={() => openCard(ticket.cardUrl)}>Open reviewed card</Button> :
              <Button kind="secondary" onClick={() => setRefresh(refresh + 1)}>Refresh status</Button>}
          </>
        ) : (
          <form className="request-form" onSubmit={submit}>
            <Intro eyebrow="PRODUCT RESEARCH" title="Help us find the facts">
              Copy the details on this retail pack. Use the country where you bought it.
            </Intro>
            <div className="form-grid">
              <label className="wide">Barcode<input name="barcode" inputMode="numeric" required defaultValue={params.get("barcode") ?? ""} /></label>
              {Object.entries({ brand: "Brand", name: "Product name", variant: "Variant", size: "Pack size or count" }).map(([key, label]) =>
                <label key={key} className="wide">{label}<input name={key} required maxLength={120} /></label>)}
              <label className="wide">Country of sale, two letters
                <input name="market" pattern="[A-Za-z]{2}" required defaultValue={params.get("market") || "MY"} />
              </label>
            </div>
            <Button type="submit" disabled={busy}>{busy ? "Submitting…" : "Submit request"}</Button>
          </form>
        )}
        {error && <p role="alert">{error}</p>}
      </div>
    </Page>
  );
}

// Lookup returns the latest revision. Older saved URLs retain their own signed bytes.
function History({ card }: { card: Card }) {
  const [revision, setRevision] = useState<Revision>();
  const [error, setError] = useState("");
  useEffect(() => {
    api.download(card.revisionId).then(data => setRevision(Revision.parse(JSON.parse(data.canonicalJson))))
      .catch(e => setError(api.message(e)));
  }, [card.revisionId]);
  return (
    <>
      <Intro eyebrow="PUBLICATION RECORD" title="Current revision">{api.packTitle(card.pack)}</Intro>
      {error ? <p role="alert">{error}</p> : !revision ? <p>Loading revision…</p> :
        <section className="record">
          <Info label="Publisher" value={revision.publisher} />
          <Info label="Published" value={revision.publishedAt} />
          {revision.correctionReason && <Info label="Correction" value={revision.correctionReason} />}
          {revision.priorDigest && <Info label="Previous digest" value={revision.priorDigest} />}
          <a className="text-link" href={"/api/revisions/" + revision.revisionId} download>Download signed revision</a>
          <p>Use the publisher's public key to verify the download. This screen does not verify it.</p>
        </section>}
    </>
  );
}

function App() {
  const [path, setPath] = useState(currentPath);
  const [theme, setThemeState] = useState<Theme>(
    () => (localStorage.getItem("barakah-theme") as Theme) || "light",
  );
  useEffect(() => {
    const update = () => setPath(currentPath());
    window.addEventListener("popstate", update);

    return () => window.removeEventListener("popstate", update);
  }, []);
  const setTheme = (next: Theme) => {
    localStorage.setItem("barakah-theme", next);
    setThemeState(next);
  };
  const screen = window.location.pathname;
  let route: ReactNode;
  if (screen === "/scan" || screen === "/") route = <Scan />;
  else if (screen === "/manual") route = <Manual />;
  else if (screen === "/request") route = <Request key={path} />;
  else if (screen === "/about") route = <About theme={theme} setTheme={setTheme} />;
  else if (/^\/review(?:\/[^/]+)?$/.test(screen)) route = <Review />;
  else if (/^\/p\/[^/]+(?:\/(?:history|integrity))?$/.test(screen)) route = <EvidenceRoute key={path} />;
  else
    route = (
      <Page nav={false}>
        <div className="content">
          <Intro eyebrow="404" title="Page not found" />
          <Button onClick={() => go("/scan")}>Return to scan</Button>
        </div>
      </Page>
    );
  return <div className={theme}>{route}</div>;
}

export default App;
