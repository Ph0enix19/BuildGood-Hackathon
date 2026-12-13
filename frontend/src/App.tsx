import { createContext, useContext, useEffect, useState, type FormEvent, type ReactNode } from "react";

// Only the standalone Vite design mode mounts the prototype routes below.
// Connected.tsx and Review.tsx reuse the same controls with the real API.
const Prototype = createContext("");
const PRODUCT_IMAGE = "/assets/43072199ba4db11a.png";
const ALT_ONE = "/assets/f5b936f96151b05e.png";
const ALT_TWO = "/assets/8500f79343bb9d68.png";
const BARCODE = "9556153001245";
const ASSET = "/assets";
const icons = {
  card: `${ASSET}/071a18c9059dff8f.svg`,
  cardActive: `${ASSET}/3e8f953e21a7ade0.svg`,
  history: `${ASSET}/ee36c6a2068c3447.svg`,
  historyActive: `${ASSET}/beaae743fead8d5d.svg`,
  flag: `${ASSET}/bc7442df46fee543.svg`,
  flagActive: `${ASSET}/b23252ab265a1bde.svg`,
  about: `${ASSET}/7a677575918a0007.svg`,
  aboutActive: `${ASSET}/a841b1bc29608a1a.svg`,
  hexagon: `${ASSET}/baf13ff1e607a4a4.svg`,
  barcode: `${ASSET}/0300da5ec9f0a7e8.svg`,
  back: `${ASSET}/09b19911c8141821.svg`,
  cardHeader: `${ASSET}/93bf0efdece6c4c8.svg`,
  home: `${ASSET}/b39f75790cdda8b4.svg`,
  reticle: `${ASSET}/89bdae96fcd2a4d3.svg`,
  keyboard: `${ASSET}/6e6e2eae242bb6b9.svg`,
  gallery: `${ASSET}/a09b980f8ee035e7.svg`,
  camera: `${ASSET}/d7985a3e8dc5300e.svg`,
  close: `${ASSET}/8cda7a723d684403.svg`,
  cameraOff: `${ASSET}/64cc3280debb47d2.svg`,
  pin: `${ASSET}/3b7377db3c539a9b.svg`,
  chevron: `${ASSET}/278466f01642a648.svg`,
  source: `${ASSET}/8e009bf6ca482305.svg`,
  external: `${ASSET}/adcaaf98ebedd400.svg`,
  shield: `${ASSET}/d7ad2025c3de8118.svg`,
  check: `${ASSET}/b8240f70de93dbed.svg`,
  clock: `${ASSET}/8d52ec4926aeab98.svg`,
  keyboardDark: `${ASSET}/85a5cf10acf5838c.svg`,
  dotGreen: `${ASSET}/361c218966f00d71.svg`,
  dotAmber: `${ASSET}/b8ddc30ac51e7fb4.svg`,
  dotGray: `${ASSET}/c93fbe3287c34dff.svg`,
  dotRed: `${ASSET}/5a607d1495a9ecc0.svg`,
  reviewed: `${ASSET}/c7589a82e1c484eb.svg`,
  timelineGreen: `${ASSET}/9543866020a9c4ee.svg`,
  timelineGray: `${ASSET}/2d586c49e05e8fd2.svg`,
  timelineRed: `${ASSET}/e20307ec5e2f8280.svg`,
  raisedScan: `${ASSET}/81f0f9984bfefafa.png`,
};

type Theme = "light" | "dark";
type Sheet = "evidence" | "alternatives" | null;

function go(path: string) {
  if (location.pathname + location.search + location.hash === path) return;
  window.scrollTo(0, 0);
  window.history.pushState({}, "", path);
  window.dispatchEvent(new PopStateEvent("popstate"));
}

function AssetIcon({ src, className = "" }: { src: string; className?: string }) {
  return <img className={`asset-icon ${className}`} src={src} alt="" aria-hidden="true" />;
}

function AppBar({
  title,
  back = false,
  trailing,
}: {
  title: string;
  back?: boolean;
  trailing?: ReactNode;
}) {
  return (
    <header className={`appbar ${back ? "has-back" : ""}`}>
      {back ? (
        <button className="icon-button" onClick={() => window.history.back()} aria-label="Go back">
          <AssetIcon src={icons.back} />
        </button>
      ) : null}
      <strong>{title}</strong>
      <span className="appbar-trailing">{trailing}</span>
    </header>
  );
}

function BottomNav() {
  const prototype = useContext(Prototype);
  const card = prototype || sessionStorage.getItem("barakah-card") || "/manual";
  const receipt = sessionStorage.getItem("barakah-receipt");
  const path = window.location.pathname;
  const cardActive =
    /^\/p\/[^/]+(?:\/integrity)?$/.test(path) || path === "/manual" || (!!prototype && path === "/request");
  const historyActive = path.endsWith("/history");
  const item = (href: string, icon: string, activeIcon: string, label: string, active: boolean) => (
    <button className={active ? "active" : ""} onClick={() => go(href)}>
      <span className="nav-icon">
        <AssetIcon src={active ? activeIcon : icon} />
      </span>
      <span>{label}</span>
    </button>
  );
  return (
    <nav className="bottom-nav" aria-label="Main navigation">
      {item(card, icons.card, icons.cardActive, "Card", cardActive)}
      {prototype ? item(card + "/history", icons.history, icons.historyActive, "History", historyActive) :
        item(receipt ? "/request#" + receipt : "/request", icons.history, icons.historyActive, "Receipt", path === "/request")}
      <button className={path === "/scan" ? "scan active" : "scan"} aria-label="Product lookup" onClick={() => go("/scan")}>
        <span className="scan-orb">
          <AssetIcon src={icons.raisedScan} className="flattened-scan" />
        </span>
      </button>
      {prototype ? item("/flag", icons.flag, icons.flagActive, "Flag", path === "/flag") :
        item("/review", icons.flag, icons.flagActive, "Review", path === "/review")}
      {item("/about", icons.about, icons.aboutActive, "About", path === "/about")}
    </nav>
  );
}

function Page({
  children,
  nav = true,
  className = "",
}: {
  children: ReactNode;
  nav?: boolean;
  className?: string;
}) {
  return (
    <div className={`page ${className}`}>
      <main>{children}</main>
      {nav && <BottomNav />}
    </div>
  );
}

function Intro({
  eyebrow,
  title,
  children,
}: {
  eyebrow: string;
  title: string;
  children?: ReactNode;
}) {
  return (
    <section className="intro">
      <div className="eyebrow">{eyebrow}</div>
      <h1>{title}</h1>
      {children && <div className="lede">{children}</div>}
    </section>
  );
}

function Badge({
  tone = "green",
  children,
}: {
  tone?: "green" | "amber" | "gray" | "red";
  children: ReactNode;
}) {
  const dot =
    tone === "amber"
      ? icons.dotAmber
      : tone === "gray"
        ? icons.dotGray
        : tone === "red"
          ? icons.dotRed
          : icons.dotGreen;
  return (
    <span className={`badge ${tone}`}>
      <AssetIcon src={dot} />
      {children}
    </span>
  );
}

function Button({
  children,
  kind = "primary",
  onClick,
  type = "button",
  disabled = false,
}: {
  children: ReactNode;
  kind?: "primary" | "secondary" | "link";
  onClick?: () => void;
  type?: "button" | "submit";
  disabled?: boolean;
}) {
  return (
    <button type={type} disabled={disabled} className={`button ${kind}`} onClick={onClick}>
      {children}
    </button>
  );
}

function Scan() {
  const [denied, setDenied] = useState(false);
  if (denied)
    return (
      <Page nav={false} className="camera-denied">
        <header className="denied-bar">
          <button className="denied-close" onClick={() => setDenied(false)}>
            <AssetIcon src={icons.close} />
          </button>
        </header>
        <section className="center-state">
          <div className="large-icon">
            <AssetIcon src={icons.cameraOff} />
          </div>
          <h1>Camera access needed</h1>
          <p>Allow camera access in Settings so barcodes can be scanned.</p>
          <Button onClick={() => setDenied(false)}>Try again</Button>
          <Button kind="secondary">Open settings</Button>
          <Button kind="secondary" onClick={() => go("/manual")}>
            Manual entry
          </Button>
        </section>
      </Page>
    );
  return (
    <Page className="scan-page">
      <header className="scan-appbar">
        <AssetIcon src={icons.barcode} />
        <strong>Barakah Scan</strong>
        <AssetIcon src={icons.home} />
      </header>
      <section className="camera">
        <div className="camera-copy scanner-instruction">
          <div className="eyebrow">LIVE CAMERA</div>
          <h1>Align the barcode</h1>
        </div>
        <button
          className="reticle"
          onClick={() => go(`/p/${BARCODE}`)}
          aria-label="Simulate scanning a known product"
        >
          <AssetIcon src={icons.reticle} />
        </button>
        <div className="scan-actions">
          <button onClick={() => go("/manual")}>
            <AssetIcon src={icons.keyboard} />
            Type barcode instead
          </button>
          <button onClick={() => setDenied(true)}>
            <AssetIcon src={icons.gallery} />
            Analyze image from gallery
          </button>
          <button onClick={() => go("/p/unknown")}>Demo: scan unknown product</button>
        </div>
      </section>
    </Page>
  );
}

const rows = [
  {
    title: "Halal certification",
    text: "JAKIM directory listing, valid to 30 Jun 2027",
    badge: "Verified",
    tone: "green" as const,
  },
  {
    title: "Sourcing",
    text: "Zaytoun says these dates come from Palestinian farmers in the Jordan Valley",
    badge: "Manufacturer claim",
    tone: "amber" as const,
  },
  {
    title: "Wages",
    text: "No wage audit covers these growers",
    badge: "Not checked",
    tone: "gray" as const,
  },
  {
    title: "Corporate financing",
    text: "Financing evidence not yet reviewed",
    badge: "Not checked",
    tone: "gray" as const,
  },
  {
    title: "Campaign match",
    text: "Matched: direct target, BDS list vDec 2024",
    badge: "Verified",
    tone: "green" as const,
  },
];

function ProductIdentity({ cached = false }: { cached?: boolean }) {
  return (
    <>
      {cached && <p className="cache-caption">Saved copy · cached 18 Feb, 09:12</p>}
      <article className="product-card">
        <div className="product-photo">
          <img src={PRODUCT_IMAGE} alt="BOH Cameronian Gold Blend tea box" />
          <span className="reviewed">
            <AssetIcon src={icons.reviewed} />
            REVIEWED PRODUCT
          </span>
        </div>
        <div>
          <h1>BOH Cameronian Gold Blend, 20 sachets</h1>
          <p>BOH · 20 sachets · 40 g</p>
        </div>
      </article>
    </>
  );
}

function EvidenceCard({ state, setSheet }: { state: string; setSheet: (s: Sheet) => void }) {
  const cached = state === "offline";
  const expired = state === "expired";
  const disputed = state === "disputed";
  const displayRows = rows.map((row, i) => {
    if (expired && i === 0)
      return {
        ...row,
        text: "Certification expired. Previous evidence remains in revision history.",
        badge: "Expired 30 Jun 2026, recheck due",
        tone: "amber" as const,
      };
    if (disputed && i === 4)
      return {
        ...row,
        text: "A reported mismatch in the campaign citation is under review.",
        badge: "Under review",
        tone: "red" as const,
      };
    return row;
  });
  return (
    <>
      <ProductIdentity cached={cached} />
      <section className="priorities">
        <strong>
          <AssetIcon src={icons.pin} />
          Pin your 2 priorities
        </strong>
        <div>
          <span>Certification</span>
          <span>Campaign</span>
        </div>
      </section>
      <div className="section-heading">
        <div className="eyebrow">THE EVIDENCE</div>
        <h2>Five product checks</h2>
      </div>
      <section className="evidence-list">
        {displayRows.map((row, i) => (
          <button
            className="evidence-row"
            key={row.title}
            onClick={() => i === 0 && setSheet("evidence")}
          >
            <span className="row-top">
              <strong>{row.title}</strong>
              <AssetIcon src={icons.chevron} />
            </span>
            <p>{row.text}</p>
            <Badge tone={row.tone}>{row.badge}</Badge>
            {i === 4 && !disputed && (
              <span
                className="mini-action"
                onClick={(e) => {
                  e.stopPropagation();
                  setSheet("alternatives");
                }}
              >
                See ethical alternatives
              </span>
            )}
          </button>
        ))}
      </section>
      {disputed && (
        <button className="text-link" onClick={() => go(`/p/${BARCODE}/history`)}>
          View correction in revision history &nbsp;→
        </button>
      )}
      <button className="text-link" onClick={() => go(`/p/${BARCODE}/integrity`)}>
        View integrity record &nbsp;→
      </button>
      <p className="fine-print">Illustrative evidence only. Not a verified assessment of BOH.</p>
    </>
  );
}

function UnknownProduct() {
  const offline = !navigator.onLine;
  return (
    <>
      <section className="unknown-id">
        <div className="barcode-icon">▥</div>
        <div>
          <h2>No reviewed card yet</h2>
          <p>
            955 6153 00124 5 &nbsp; <Badge tone="gray">Unknown</Badge>
          </p>
        </div>
      </section>
      <section className="empty-state">
        <div className="large-icon">⌕</div>
        <h1>This product hasn’t been researched yet</h1>
        <p>
          Send us the label and we’ll look for sources. Until then, we can’t confirm any of the five
          checks.
        </p>
        <Button onClick={() => go("/request")}>Request research</Button>
        {offline && (
          <p className="offline-note">You’re offline, request will send when you reconnect</p>
        )}
        <Button kind="secondary" onClick={() => go("/manual")}>
          Enter details manually
        </Button>
      </section>
    </>
  );
}

function EvidenceRoute() {
  const barcode = window.location.pathname.split("/")[2] || "unknown";
  const params = new URLSearchParams(window.location.search);
  const state = params.get("state") || (barcode === "unknown" ? "unknown" : "known");
  const [sheet, setSheet] = useState<Sheet>(null);
  if (state === "loading")
    return (
      <Page>
        <AppBar title="Product evidence" trailing={<AssetIcon src={icons.cardHeader} />} />
        <div className="content skeleton">
          {Array.from({ length: 5 }).map((_, i) => (
            <div key={i} />
          ))}
        </div>
      </Page>
    );
  return (
    <Page>
      <AppBar title="Product evidence" trailing={<AssetIcon src={icons.cardHeader} />} />
      <div className="content">
        {state === "unknown" ? (
          <UnknownProduct />
        ) : (
          <EvidenceCard state={state} setSheet={setSheet} />
        )}
      </div>
      {sheet && <BottomSheet type={sheet} close={() => setSheet(null)} />}
    </Page>
  );
}

function BottomSheet({ type, close }: { type: Exclude<Sheet, null>; close: () => void }) {
  return (
    <div className="sheet-backdrop" onClick={close}>
      <section className="sheet" onClick={(e) => e.stopPropagation()}>
        <div className="handle" />
        <button className="sheet-close" onClick={close}>
          ×
        </button>
        {type === "evidence" ? (
          <>
            <div className="eyebrow">01 / EVIDENCE DETAIL</div>
            <h1>Halal certification</h1>
            <div className="facts">
              <p>
                <span>Issuer</span>
                <strong>JAKIM</strong>
              </p>
              <p>
                <span>Scope</span>
                <strong>This product family, this site</strong>
              </p>
              <p>
                <span>As of</span>
                <strong>18 Feb 2026</strong>
              </p>
              <p>
                <span>Status</span>
                <Badge>Verified</Badge>
              </p>
            </div>
            <p>The directory entry covers this product family at the listed manufacturing site.</p>
            <Button>Open original source</Button>
            <p className="fine-print">Research guidance, not a religious ruling.</p>
          </>
        ) : (
          <>
            <div className="eyebrow">CAMPAIGN MATCH</div>
            <h1>Ethical alternatives</h1>
            <p>Compare other teas with evidence for this pack size.</p>
            <Alternative
              image={ALT_ONE}
              name="Meranti Breakfast Tea"
              detail="20 sachets · 40 g"
              copy="Muslim-owned, JAKIM certified, no campaign match."
            />
            <Alternative
              image={ALT_TWO}
              name="Purnama Black Tea"
              detail="25 sachets · 50 g"
              copy="JAKIM certified, with no match on the reviewed campaign list."
            />
            <p className="fine-print centered">Illustrative products and evidence for this demo.</p>
          </>
        )}
      </section>
    </div>
  );
}

function Alternative({
  image,
  name,
  detail,
  copy,
}: {
  image: string;
  name: string;
  detail: string;
  copy: string;
}) {
  return (
    <article className="alternative">
      <img src={image} alt="" />
      <div>
        <h3>{name}</h3>
        <p>{detail}</p>
        <Badge>Verified</Badge>
        <small>{copy}</small>
      </div>
    </article>
  );
}

function Field({ label, value, wide = false }: { label: string; value: string; wide?: boolean }) {
  return (
    <label className={wide ? "wide" : ""}>
      {label}
      <input defaultValue={value} />
    </label>
  );
}

function Manual() {
  return (
    <Page>
      <AppBar title="Enter barcode" back />
      <div className="content">
        <Intro eyebrow="MANUAL LOOKUP" title="Find a product">
          Type the barcode or use the details printed on the pack.
        </Intro>
        <div className="form-grid">
          <label className="wide barcode-field">
            Barcode number
            <div className="barcode-input">
              <AssetIcon src={icons.barcode} />
              <input defaultValue="955 6153 00124 5" />
            </div>
          </label>
          <small className="wide keypad-hint">
            <AssetIcon src={icons.keyboardDark} />
            Numeric keypad · enter 8–14 digits
          </small>
          <Field label="Brand" value="BOH" />
          <Field label="Size" value="Any size" />
          <Field wide label="Product" value="Cameronian Gold Blend" />
        </div>
        <section className="matches">
          <h3>2 matching products</h3>
          <p>Choose the size that matches your pack.</p>
          {["20 sachets · 40 g", "60 sachets · 120 g"].map((x, i) => (
            <article key={x}>
              <div>
                <strong>Cameronian Gold Blend, {x.split(" · ")[0]}</strong>
                <small>BOH · {x.split(" · ")[1]}</small>
              </div>
              <button onClick={() => go(i ? "/p/unknown" : `/p/${BARCODE}`)}>Select</button>
            </article>
          ))}
        </section>
      </div>
    </Page>
  );
}

function Request() {
  const [submitted, setSubmitted] = useState(false);
  const [queued, setQueued] = useState(false);
  const offline = !navigator.onLine;
  if (submitted)
    return (
      <Page>
        <AppBar title="Research status" back />
        <div className="content">
          <section className="status-hero">
            <div className="eyebrow">REQUEST BS–2846</div>
            <h1>Research is underway</h1>
            <p>BOH Cameronian Gold Blend · 60 sachets</p>
          </section>
          <section className="progress-card">
            <h2>Sources found · awaiting review</h2>
            <div className="progress">
              <AssetIcon
                src={icons.timelineGreen}
                className="timeline-dot"
              />
              <i />
              <i />
              <i />
            </div>
            {["Request received", "Sources found", "Evidence review", "Card published"].map(
              (x, i) => (
                <p className={i < 2 ? "done" : ""} key={x}>
                  <span>{i < 2 ? "✓" : "○"}</span>
                  {x}
                </p>
              ),
            )}
            <small>Last updated 19 Feb 2026 · 10:30 MYT</small>
          </section>
          <section className="callout">
            <h3>Previously published card</h3>
            <p>
              The 20-sachet pack has a published card. Its evidence does not automatically apply to
              the 60-sachet pack.
            </p>
            <button className="text-link" onClick={() => go(`/p/${BARCODE}`)}>
              View the 20-sachet card &nbsp;→
            </button>
          </section>
        </div>
      </Page>
    );
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (offline) setQueued(true);
    else setSubmitted(true);
  };
  return (
    <Page>
      <AppBar title="Request research" back />
      <form className="content request-form" onSubmit={submit}>
        <Intro eyebrow="PRODUCT RESEARCH" title="Help us find the facts">
          Add what you can read on the label. A photo can help us confirm the exact product.
        </Intro>
        <div className="form-grid">
          <Field wide label="Brand" value="BOH" />
          <Field wide label="Product name" value="Cameronian Gold Blend" />
          <Field label="Size" value="60 sachets" />
          <Field label="Country of sale" value="Malaysia" />
        </div>
        <button type="button" className="photo-upload">
          <AssetIcon src={icons.camera} />
          <b>
            Add label photo<small>Optional · front or back of pack</small>
          </b>
        </button>
        <Button type="submit">{offline ? "Queue request" : "Submit request"}</Button>
        {offline && (
          <p className="offline-note">You’re offline, request will send when you reconnect</p>
        )}
        {queued && (
          <p className="queue-confirm">Request saved on this device. It has not been sent yet.</p>
        )}
      </form>
    </Page>
  );
}

function Integrity() {
  const [anchored, setAnchored] = useState(
    new URLSearchParams(location.search).get("state") === "anchored",
  );
  return (
    <Page>
      <AppBar title="Product evidence" back />
      <div className="content">
        <Intro eyebrow="PUBLICATION RECORD" title="Integrity record">
          BOH Cameronian Gold Blend · 20 sachets
        </Intro>
        <section className="record">
          <div className="digest">
            <span>
              <small>Revision digest · SHA-256</small>
              <strong>3a1f8c7d2e94…b6e5a0219f4c</strong>
            </span>
            <AssetIcon src={icons.shield} />
          </div>
          <span className="record-badge">
            <AssetIcon src={icons.check} />
            Publisher signature verified
          </span>
          <br />
          <span className={`record-badge ${anchored ? "" : "pending"}`}>
            <AssetIcon src={anchored ? icons.check : icons.clock} />
            {anchored ? "Anchored on Base Sepolia" : "Public anchor pending"}
          </span>
          {anchored ? (
            <div className="anchor-details">
              <small>Transaction ID</small>
              <strong>0xaf09c17d8b2e…a20d1e7c639f</strong>
              <small>Block number</small>
              <strong>23,845,726</strong>
            </div>
          ) : (
            <p>The signed report is available. Its public timestamp has not been posted yet.</p>
          )}
          <hr />
          <Info label="Published timestamp" value="18 Feb 2026 · 09:15 MYT" />
          <div className="two-col">
            <Info label="Publisher" value="Barakah Research" />
            <Info label="Rubric version" value="v1.4" />
          </div>
        </section>
        <Button kind="secondary">
          <AssetIcon src={icons.external} />
          Verify independently
        </Button>
        <Button onClick={() => setAnchored(!anchored)}>
          Demo: show {anchored ? "pending" : "anchored"} state
        </Button>
        <p>This report was published on 18 Feb 2026 and has not been modified since.</p>
        <p className="fine-print">Example verification data for this design.</p>
      </div>
    </Page>
  );
}

function Info({ label, value }: { label: string; value: string }) {
  return (
    <div className="info">
      <small>{label}</small>
      <strong>{value}</strong>
    </div>
  );
}

const revisions = [
  [
    "Version 1.4",
    "Latest",
    "18 Feb 2026 · Amina Rahman",
    "Refreshed the JAKIM listing and confirmed the expiry date.",
  ],
  [
    "Version 1.3",
    "Superseded",
    "11 Feb 2026 · Yusuf Ismail",
    "Updated the sourcing note to attribute it to the manufacturer.",
  ],
  [
    "Version 1.2",
    "",
    "4 Feb 2026 · Nadia Hamid",
    "A reported mismatch in the campaign citation is under review.",
  ],
  [
    "Version 1.1",
    "Superseded",
    "28 Jan 2026 · Amina Rahman",
    "Published the initial five-row evidence card.",
  ],
];
function History() {
  return (
    <Page>
      <AppBar title="Revision history" />
      <div className="content">
        <Intro eyebrow="PUBLIC EDITS" title="Revision history">
          BOH Cameronian Gold Blend · 20 sachets
        </Intro>
        <section className="timeline">
          {revisions.map((r, i) => (
            <article key={r[0]}>
              <i />
              <div>
                <h3>
                  {r[0]} {r[1] && <Badge tone={i ? "gray" : "green"}>{r[1]}</Badge>}
                </h3>
                <small>{r[2]}</small>
                <p>{r[3]}</p>
                {i === 2 && (
                  <>
                    <Badge tone="red">Disputed, under review</Badge>
                    <button className="text-link">View correction &nbsp;→</button>
                  </>
                )}
              </div>
            </article>
          ))}
        </section>
      </div>
    </Page>
  );
}

function Flag() {
  const [receipt, setReceipt] = useState(false);
  if (receipt)
    return (
      <Page>
        <AppBar title="Flag a concern" back />
        <div className="content">
          <section className="empty-state">
            <div className="large-icon">✓</div>
            <div className="eyebrow">REPORT RC–1048</div>
            <h1>Concern received</h1>
            <p>
              A moderator will review the campaign-match evidence. Keep this receipt number for
              reference.
            </p>
            <Button onClick={() => go(`/p/${BARCODE}`)}>Return to product card</Button>
          </section>
        </div>
      </Page>
    );
  return (
    <Page>
      <AppBar title="Flag a concern" back />
      <form
        className="content"
        onSubmit={(e) => {
          e.preventDefault();
          setReceipt(true);
        }}
      >
        <Intro eyebrow="REPORT A CORRECTION" title="Flag a concern">
          Tell us which evidence needs a second look.
        </Intro>
        <section className="callout">
          <div className="eyebrow">PRODUCT CARD · V1.4</div>
          <h3>BOH Cameronian Gold Blend</h3>
          <p>20 sachets · Published 18 Feb 2026</p>
        </section>
        <label>
          Which row are you reporting?
          <div className="choice-row">
            {rows.map((r, i) => (
              <button type="button" className={i === 4 ? "selected" : ""} key={r.title}>
                {r.title}
              </button>
            ))}
          </div>
        </label>
        <label>
          Reason
          <textarea defaultValue="The campaign citation appears to refer to a different parent company." />
        </label>
        <label>
          Source link · optional
          <input placeholder="Paste a link to the original source" />
        </label>
        <Button type="submit">Submit report</Button>
        <p className="fine-print">A moderator will review this. You’ll get a receipt.</p>
      </form>
    </Page>
  );
}

function About({ theme, setTheme }: { theme: Theme; setTheme: (t: Theme) => void }) {
  return (
    <Page>
      <AppBar
        title="About"
        trailing={
          <button
            className="theme-toggle"
            onClick={() => setTheme(theme === "light" ? "dark" : "light")}
            aria-label="Toggle theme"
          >
            {theme === "light" ? "◐" : "○"}
          </button>
        }
      />
      <div className="content">
        <section className="status-hero">
          <div className="eyebrow">HOW BARAKAH SCAN WORKS</div>
          <h1>About &amp; methodology</h1>
          <p>
            Scan a barcode to see what has been verified, what comes from the manufacturer, and what
            still needs checking.
          </p>
        </section>
        <section className="guidance">
          <strong>Each finding covers one question. This card gives no religious ruling.</strong>
        </section>
        <section className="method-card">
          <h2>What we check</h2>
          {[
            ["Halal certification", "Which issuer lists the product and what the listing covers."],
            ["Sourcing", "Where ingredients come from, when sources identify their origin."],
            ["Wages", "Whether an audit or other evidence covers the workers involved."],
            ["Corporate financing", "What public documents show about financing relationships."],
            [
              "Campaign match",
              "Whether the company matches a named campaign’s published target list.",
            ],
          ].map((x) => (
            <div key={x[0]}>
              <h3>{x[0]}</h3>
              <p>{x[1]}</p>
            </div>
          ))}
        </section>
        <section className="method-card">
          <h2>How to read the statuses</h2>
          <StatusExplain
            badge="Verified"
            text="A reviewer checked a source that directly supports the claim."
          />
          <StatusExplain
            badge="Manufacturer claim"
            tone="amber"
            text="The manufacturer made the statement. We have no independent confirmation."
          />
          <StatusExplain
            badge="Not checked"
            tone="gray"
            text="We haven’t reviewed enough relevant evidence to make a finding."
          />
        </section>
        <section className="method-card">
          <h2>What the public record proves</h2>
          <p>
            BuildGood signs each revision. You can check the signed download for changes.
            Read the source to judge the evidence.
          </p>
        </section>
      </div>
    </Page>
  );
}
function StatusExplain({
  badge,
  tone = "green",
  text,
}: {
  badge: string;
  tone?: "green" | "amber" | "gray" | "red";
  text: string;
}) {
  return (
    <div className="status-explain">
      <Badge tone={tone}>{badge}</Badge>
      <p>{text}</p>
    </div>
  );
}

function Review() {
  const [approved, setApproved] = useState(false);
  return (
    <Page nav={false}>
      <AppBar title="Reviewer workspace" back trailing={<Badge tone="amber">Internal</Badge>} />
      <div className="content">
        <Intro
          eyebrow="DRAFT CLAIM · CR–0684"
          title={approved ? "Claim published" : "Review a claim"}
        >
          {approved
            ? "The approved claim is ready for the next card revision."
            : "Assigned to Amina Rahman · 18 Feb 2026"}
        </Intro>
        <section className="record">
          <Info label="Subject" value="BOH Cameronian Gold Blend · 20 sachets" />
          <Info label="Pillar" value="Halal certification" />
          <Info label="Claim text" value="JAKIM directory listing, valid to 30 Jun 2027" />
          <hr />
          <div className="eyebrow">CITED PASSAGE</div>
          <blockquote>
            Product family: Cameronian Gold Blend
            <br />
            <mark>“Valid until 30 June 2027”</mark>
            <small>Illustrative directory excerpt</small>
          </blockquote>
          <Info label="Source URL" value="https://www.halal.gov.my/" />
          <div className="two-col">
            <Info label="Issuer" value="JAKIM" />
            <Info label="As of date" value="18 Feb 2026" />
          </div>
          <Info label="Scope" value="This product family at the listed manufacturing site" />
          <Info label="Expiry date" value="30 Jun 2027" />
        </section>
        {!approved && (
          <>
            <Button onClick={() => setApproved(true)}>Approve and publish</Button>
            <Button kind="secondary">Request changes</Button>
          </>
        )}
      </div>
    </Page>
  );
}

function App() {
  const [path, setPath] = useState(window.location.pathname);
  const [theme, setThemeState] = useState<Theme>(
    () => (localStorage.getItem("barakah-theme") as Theme) || "light",
  );
  useEffect(() => {
    const update = () => setPath(window.location.pathname);
    window.addEventListener("popstate", update);
    if (path === "/") go("/scan");
    return () => window.removeEventListener("popstate", update);
  }, [path]);
  const setTheme = (next: Theme) => {
    localStorage.setItem("barakah-theme", next);
    setThemeState(next);
  };
  let route: ReactNode;
  if (path === "/scan" || path === "/") route = <Scan />;
  else if (path === "/manual") route = <Manual />;
  else if (path === "/request") route = <Request />;
  else if (path === "/flag") route = <Flag />;
  else if (path === "/about") route = <About theme={theme} setTheme={setTheme} />;
  else if (/^\/review\/[^/]+$/.test(path)) route = <Review />;
  else if (/^\/p\/[^/]+\/integrity$/.test(path)) route = <Integrity />;
  else if (/^\/p\/[^/]+\/history$/.test(path)) route = <History />;
  else if (/^\/p\/[^/]+$/.test(path)) route = <EvidenceRoute />;
  else
    route = (
      <Page nav={false}>
        <div className="content">
          <Intro eyebrow="404" title="Page not found" />
          <Button onClick={() => go("/scan")}>Return to scan</Button>
        </div>
      </Page>
    );
  return <Prototype.Provider value={`/p/${BARCODE}`}><div className={theme}>
    <p role="status">Design preview only. All products and decisions are illustrative.</p>
    {route}
  </div></Prototype.Provider>;
}

export { About, AppBar, AssetIcon, Badge, Button, Info, Intro, Page, go, icons, type Theme };
export default App;
