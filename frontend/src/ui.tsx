import { createContext, useContext, type ReactNode } from "react";

export const Prototype = createContext("");

const ASSET = "/assets";
export const icons = {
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

export type Theme = "light" | "dark";

export function go(path: string) {
  if (location.pathname + location.search + location.hash === path) return;
  window.scrollTo(0, 0);
  window.history.pushState({ barakah: true }, "", path);
  window.dispatchEvent(new PopStateEvent("popstate"));
}

export function AssetIcon({ src, className = "" }: { src: string; className?: string }) {
  return <img className={`asset-icon ${className}`} src={src} alt="" aria-hidden="true" />;
}

export function AppBar({
  title,
  back = false,
  backTo = "/scan",
  trailing,
}: {
  title: string;
  back?: boolean;
  backTo?: string;
  trailing?: ReactNode;
}) {
  function navigateBack() {
    if (window.history.state && typeof window.history.state === "object" && "barakah" in window.history.state) {
      window.history.back();
    } else {
      go(backTo);
    }
  }
  return (
    <header className={`appbar ${back ? "has-back" : ""}`}>
      {back ? (
        <button className="icon-button" onClick={navigateBack} aria-label="Go back">
          <AssetIcon src={icons.back} />
        </button>
      ) : null}
      <strong>{title}</strong>
      <span className="appbar-trailing">{trailing}</span>
    </header>
  );
}

export function BottomNav() {
  const prototype = useContext(Prototype);
  const card = prototype || sessionStorage.getItem("barakah-card") || "/manual";
  const receipt = sessionStorage.getItem("barakah-receipt");
  const path = window.location.pathname.replace(/\/+$/, "") || "/";
  const cardActive =
    /^\/p\/[^/]+(?:\/(?:integrity|history))?$/.test(path) || path === "/manual" || (!!prototype && path === "/request");
  const historyActive = path.endsWith("/history");
  const scanActive = path === "/scan" || path === "/";
  const reviewActive = path === "/review" || path.startsWith("/review/");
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
      {item(card, icons.card, icons.cardActive, "Card", prototype ? cardActive && !historyActive : cardActive)}
      {prototype ? item(card + "/history", icons.history, icons.historyActive, "History", historyActive) :
        item(receipt ? "/request#" + receipt : "/request", icons.history, icons.historyActive, "Receipt", path === "/request")}
      <button className={scanActive ? "scan active" : "scan"} aria-label="Product lookup" onClick={() => go("/scan")}>
        <span className="scan-orb">
          <AssetIcon src={icons.raisedScan} className="flattened-scan" />
        </span>
      </button>
      {prototype ? item("/flag", icons.flag, icons.flagActive, "Flag", path === "/flag") :
        item("/review", icons.flag, icons.flagActive, "Review", reviewActive)}
      {item("/about", icons.about, icons.aboutActive, "About", path === "/about")}
    </nav>
  );
}

export function Page({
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

export function Intro({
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

export function Badge({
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

export function Button({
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

export function Info({ label, value }: { label: string; value: string }) {
  return (
    <div className="info">
      <small>{label}</small>
      <strong>{value}</strong>
    </div>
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

export function About({ theme, setTheme }: { theme: Theme; setTheme: (t: Theme) => void }) {
  return (
    <Page>
      <AppBar
        title="About"
        trailing={
          <button
            className="theme-toggle"
            onClick={() => setTheme(theme === "light" ? "dark" : "light")}
            aria-label={theme === "light" ? "Switch to dark theme" : "Switch to light theme"}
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
