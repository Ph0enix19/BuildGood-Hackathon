import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import { Barcode, Receipt, RequestInput, type LookupResponse,
  type Pack, type RequestStatus } from "../../src/contracts";
import { About, AppBar, AssetIcon, Badge, Button, Intro, Page, go, icons, type Theme } from "./ui";
import { History } from "./History";
import { Scan } from "./Scanner";
import { Review } from "./Review";
import * as api from "./api";

function productPath(pack: Pick<Pack, "barcode" | "market">) {
  return "/p/" + encodeURIComponent(pack.barcode) + "?market=" + encodeURIComponent(pack.market);
}

function currentPath() {
  return location.pathname + location.search + location.hash;
}

function barcodeHint(raw: string) {
  const cleaned = raw.replace(/[ -]/g, "");
  if (cleaned.length === 14) {
    return "14-digit carton codes are not supported. Enter the 8, 12 or 13 digit barcode on the individual retail pack.";
  }
  return "Check the printed digits. Enter a valid 8, 12 or 13 digit barcode.";
}

function Manual() {
  const scan = Barcode.safeParse(new URLSearchParams(location.search).get("scan")).data;
  const [digits, setDigits] = useState(scan ?? "");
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
    if (!/^[A-Z]{2}$/.test(market)) {
      return setError("Enter a two-letter country code such as MY.");
    }
    if (!search) {
      const barcode = Barcode.safeParse(value);
      if (!barcode.success) return setError(barcodeHint(value));
      setError("");
      go(productPath({ barcode: barcode.data, market }));
      return;
    }
    if (!value) return setError("Enter a brand or product name.");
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
      <AppBar title="Find a product" back backTo="/scan" />
      <div className="content">
        <Intro eyebrow={scan ? "SCANNED BARCODE" : "MANUAL LOOKUP"} title={scan ? "Confirm the digits" : "Find a product"}>
          {scan ? "Check every digit against the printed barcode before lookup." : "Use the barcode on the individual pack or look up a reviewed product by name."}
        </Intro>
        <form className="form-grid" onSubmit={find}>
          <label className="wide barcode-field">
            {search ? "Brand or product name" : "Barcode number"}
            <div className="barcode-input">
              <AssetIcon src={icons.barcode} />
              <input key={String(search)} name="query" required inputMode={search ? "text" : "numeric"}
                {...(!search && { value: digits, onChange: e => { setDigits(e.target.value); if (error) setError(""); } })}
                onInput={() => { if (search && error) setError(""); }}
                maxLength={search ? 120 : 64} />
            </div>
          </label>
          {!search && scan?.length === 13 && scan.startsWith("0") &&
            <div className="wide"><Button kind="link" onClick={() => setDigits(digits === scan ? scan.slice(1) : scan)}>
              {digits === scan ? "Printed code has 12 digits? Use UPC-A" : "Use all 13 scanned digits"}
            </Button></div>}
          <label className="wide">Country of sale, two letters
            <input name="market" required pattern="[A-Za-z]{2}" defaultValue="MY"
              onInput={() => { if (error) setError(""); }} />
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
  useEffect(() => {
    if (!sheet) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") setSheet(undefined); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [sheet]);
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
          const datedNote = !gap && row.freshness === "expired" && row.source.expiresOn
            ? `Expired ${row.source.expiresOn} · Previously ${row.status}`
            : !gap && row.freshness === "review_overdue" && row.source.reviewDueOn
              ? `Review due ${row.source.reviewDueOn} · Previously ${row.status}`
              : "";
          return (
            <button className="evidence-row" key={row.topic} disabled={gap}
              onClick={() => !gap && setSheet(row)}>
              <span className="row-top">
                <strong>{api.topics[row.topic]}</strong>
                {!gap && <AssetIcon src={icons.chevron} />}
              </span>
              <p>{gap ? row.reason : row.statement}</p>
              {datedNote && <p className="evidence-dated">{datedNote}</p>}
              <Badge tone={gap ? "gray" : stale || row.status === "Manufacturer claim" ? "amber" : "green"}>
                {stale ? "Recheck needed" : row.status}
              </Badge>
            </button>
          );
        })}
      </section>
      <button className="text-link" onClick={() => go("/p/" + encodeURIComponent(pack.barcode) + "/history?market=" + encodeURIComponent(pack.market))}>
        View publication record
      </button>
      <p className="fine-print">Research guidance based on cited sources, not a religious ruling.</p>
      {sheet && (
        <div className="sheet-backdrop" onClick={() => setSheet(undefined)}>
          <section className="sheet" role="dialog" aria-modal="true" aria-label="Source details" onClick={e => e.stopPropagation()}>
            <div className="handle" />
            <button className="sheet-close" aria-label="Close" onClick={() => setSheet(undefined)}>×</button>
            <div className="eyebrow">EVIDENCE DETAIL</div>
            <h1>{api.topics[sheet.topic]}</h1>
            <p>{sheet.statement}</p>
            <div className="facts">
              <p><span>Source</span><strong>{sheet.source.publisher}</strong></p>
              <p><span>Scope</span><strong>{sheet.source.scope}</strong></p>
              <p><span>Checked</span><strong>{sheet.source.checkedOn}</strong></p>
              {sheet.source.expiresOn && <p><span>Expires</span><strong>{sheet.source.expiresOn}</strong></p>}
              {sheet.source.reviewDueOn && <p><span>Review by</span><strong>{sheet.source.reviewDueOn}</strong></p>}
            </div>
            {sheet.freshness === "expired" && (
              <p role="status">Expired{sheet.source.expiresOn ? ` on ${sheet.source.expiresOn}` : ""}. Recheck needed. This is a dated finding.</p>
            )}
            {sheet.freshness === "review_overdue" && (
              <p role="status">Review overdue{sheet.source.reviewDueOn ? ` since ${sheet.source.reviewDueOn}` : ""}. Recheck needed. This is a dated finding.</p>
            )}
            {sheet.source.searchSteps?.map((step, i) => <p key={i}>{step}</p>)}
            <a className="button" href={sheet.source.url} rel="noreferrer" target="_blank">Open original source</a>
          </section>
        </div>
      )}
    </>
  );
}

function EvidenceRoute() {
  let code = location.pathname.split("/")[2] ?? "";
  try { code = decodeURIComponent(code); } catch { /* keep raw invalid code so validation reports it */ }
  const market = (new URLSearchParams(location.search).get("market") || "MY").trim().toUpperCase();
  const record = /\/(integrity|history)$/.test(location.pathname.replace(/\/+$/, ""));
  const [data, setData] = useState<LookupResponse>();
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let active = true;
    setError("");
    setData(undefined);
    const parsed = Barcode.safeParse(code);
    if (!parsed.success) {
      setError(barcodeHint(code));
      return () => { active = false; };
    }
    if (!/^[A-Z]{2}$/.test(market)) {
      setError("Enter a two-letter country code such as MY.");
      return () => { active = false; };
    }
    api.lookup({ barcode: parsed.data, market }).then(card => {
      if (!active) return;
      setData(card);
      if (card.kind === "known") sessionStorage.setItem("barakah-card", productPath(card.pack));
    }).catch(e => { if (active) setError(api.message(e)); });
    return () => { active = false; };
  }, [code, market, attempt]);
  return (
    <Page>
      <AppBar
        title={record ? "Publication record" : "Product evidence"}
        back
        backTo={record ? productPath({ barcode: code, market }) : "/manual"}
        trailing={record ? undefined : <AssetIcon src={icons.cardHeader} />}
      />
      <div className="content">
        {error ? (
          <>
            <p role="alert">{error}</p>
            <Button onClick={() => setAttempt(a => a + 1)}>Try again</Button>
            <Button kind="secondary" onClick={() => go("/manual")}>Return to lookup</Button>
          </>
        ) : !data ? (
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
        ) : (
          <>
            <Intro eyebrow="MULTIPLE PACKS" title="Choose your exact pack">
              Select the product variant and pack size that match your item.
            </Intro>
            {data.options.map(pack => <Button key={pack.id} onClick={() => go(productPath(pack))}>{api.packTitle(pack)}</Button>)}
          </>
        )}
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
    let timer: ReturnType<typeof setTimeout> | undefined;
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
    const raw = Object.fromEntries(new FormData(e.currentTarget));
    const barcode = Barcode.safeParse(String(raw.barcode ?? ""));
    if (!barcode.success) return setError(barcodeHint(String(raw.barcode ?? "")));
    const pack = RequestInput.safeParse({ ...raw, unitType: "retail_pack" });
    if (!pack.success) return setError("Check the country code and all four pack details.");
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
      <AppBar title={receipt ? "Research status" : "Request research"} back backTo="/manual" />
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
            {ticket?.status === "published" ? (
              <Button onClick={() => openCard(ticket.cardUrl)}>Open reviewed card</Button>
            ) : ticket?.status === "rejected" ? (
              <>
                <Button onClick={() => go("/request")}>Submit a new request</Button>
                <Button kind="secondary" onClick={() => go("/manual")}>Return to lookup</Button>
              </>
            ) : (
              <Button kind="secondary" onClick={() => setRefresh(refresh + 1)}>Refresh status</Button>
            )}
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
  useEffect(() => {
    document.documentElement.classList.toggle("dark", theme === "dark");
  }, [theme]);
  const setTheme = (next: Theme) => {
    localStorage.setItem("barakah-theme", next);
    setThemeState(next);
  };
  const screen = window.location.pathname.replace(/\/+$/, "") || "/";
  let route: ReactNode;
  if (screen === "/scan" || screen === "/") route = <Scan />;
  else if (screen === "/manual") route = <Manual key={path} />;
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
