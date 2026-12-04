"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState, type CSSProperties } from "react";

import { BhiniLogo } from "@bhini/ui/brand";

import { chat, contact, contactRows, quickLinks, site, social, waLink } from "../../content/shop.config";
import { c } from "@/lib/c";
import { items } from "@/lib/format";
import { Back, Bag, ChatI, FacebookI, GridI, Heart, HomeI, InfoI, InstaI, PhoneI, Search, StarI, User } from "./icons";
import { bagLabel, useBag, useWishlist } from "./store";

export function PromoStrip() {
  return (
    <div style={{ background: c.leaf7, color: c.white, overflow: "hidden", height: 34, display: "flex", alignItems: "center", fontSize: 13, fontWeight: 500, flex: "none" }} data-testid="promo">
      <div className="bx-marquee" style={{ display: "flex", gap: 44, whiteSpace: "nowrap", paddingLeft: 24, width: "max-content" }}>
        {/* The row repeats so the strip can loop by half its width; only the first copy is read out. */}
        {[0, 1, 2, 3].map((copy) => (
          <span key={copy} aria-hidden={copy > 0 || undefined} style={{ display: "flex", gap: 44 }}>
            {site.promo.map((t) => (
              <span key={t} style={{ display: "flex", gap: 44 }}>
                <span>{t}</span>
                <span aria-hidden="true" style={{ color: c.leaf2 }}>✦</span>
              </span>
            ))}
          </span>
        ))}
      </div>
    </div>
  );
}

/** The official logo (TASK-19), ink on light. `height` is the logo's height in px. */
export function Logo({ height = 44, className }: { height?: number; className?: string }) {
  return (
    <Link href="/" className={className} style={{ display: "flex", alignItems: "center", textDecoration: "none", color: c.ink, minHeight: 44 }}>
      <BhiniLogo height={height} />
    </Link>
  );
}

/** Main menu from Amrita's sketch (TASK-19): categories stay on the Shop page as chips and filters. */
export type NavKey = "home" | "shop" | "about" | "contact";
const nav: { label: string; short: string; href: string; key: NavKey }[] = [
  { label: "Home", short: "Home", href: "/", key: "home" },
  { label: "Shop", short: "Shop", href: "/shop", key: "shop" },
  { label: "Our Story", short: "Our Story", href: "/about", key: "about" },
  { label: "Contact", short: "Contact", href: "/contact", key: "contact" },
];

function SearchForm({ placeholder, initial = "" }: { placeholder: string; initial?: string }) {
  const router = useRouter();
  return (
    <form
      role="search" action="/shop" className="bx-search bx-field"
      onSubmit={(e) => {
        e.preventDefault();
        const q = String(new FormData(e.currentTarget).get("q") ?? "").trim();
        router.push(q ? `/shop?q=${encodeURIComponent(q)}` : "/shop");
      }}
      style={{ display: "flex", alignItems: "center", gap: 6, background: c.white, border: `1px solid ${c.line}`, borderRadius: 999, padding: "0 4px 0 16px", height: 46, margin: 0 }}
    >
      <label htmlFor="q" className="bx-sr">Search products</label>
      <input key={initial} id="q" name="q" defaultValue={initial} maxLength={80} placeholder={placeholder} enterKeyHint="search" autoComplete="off" style={{ border: 0, background: "transparent", outline: "none", font: "inherit", fontSize: 15, width: "100%", minWidth: 0, height: 44, color: c.ink }} />
      <button type="submit" aria-label="Search" className="bx-hit" style={{ width: 38, height: 38, borderRadius: 999, border: 0, background: c.leaf7, display: "grid", placeItems: "center", flex: "none" }}><Search /></button>
    </form>
  );
}

const headerStyle: CSSProperties = { position: "sticky", top: 0, zIndex: 8, background: "rgba(246,241,231,0.92)", backdropFilter: "blur(12px)", borderBottom: `1px solid ${c.line}`, flex: "none" };

/**
 * TASK-19 header (Amrita's sketch): logo centred; search top left on desktop, its own row on phones and tablets;
 * wishlist, Login and the bag top right; main menu Home · Shop · Our Story · Contact under the logo on desktop.
 * `variant` keeps the product page's back button and the active menu item; `active` is a NavKey or a category.
 */
export function Header({ variant = "home", active, q }: { variant?: "home" | "shop" | "product"; active?: string; q?: string }) {
  const { count } = useBag();
  const wish = useWishlist();
  const placeholder = variant === "home" ? "Search henna, hair oil, lip balm…" : "Search products";
  const on: NavKey | undefined = active === "home" || active === "about" || active === "contact" ? active : variant === "shop" || variant === "product" ? "shop" : active === "shop" ? "shop" : undefined;
  const round: CSSProperties = { width: 44, height: 44, borderRadius: 999, display: "grid", placeItems: "center", textDecoration: "none", color: c.ink };
  return (
    <header style={headerStyle}>
      <div className="bx-wrap bx-hd" style={{ paddingTop: 10, paddingBottom: 10 }}>
        <div className="bx-hd-b">
          {variant === "product" && (
            <Link href={active ? `/shop?cat=${active}` : "/shop"} className="bx-narrow-only" aria-label="Back" style={{ width: 44, height: 44, borderRadius: 999, background: c.white, border: `1px solid ${c.line}`, alignItems: "center", justifyContent: "center" }}><Back /></Link>
          )}
        </div>
        <div className="bx-hd-s"><SearchForm placeholder={placeholder} initial={q} /></div>
        <Logo className="bx-hd-l bx-hd-logo" />
        <div className="bx-hd-a" style={{ display: "flex", gap: 4, alignItems: "center" }}>
          <Link href="/shop?wish=1" className="bx-wide" aria-label={wish.length ? `Wishlist, ${items(wish.length)}` : "Wishlist"} style={round}>
            <Heart fill={wish.length ? c.sand2 : "none"} />
          </Link>
          <Link href="/account" aria-label="Login: track my order" data-testid="login-link" style={round}><User size={22} /></Link>
          <Link href="/checkout" data-testid="bag-pill" aria-label={`Bag, ${items(count)}`} style={{ height: 44, padding: "0 16px", borderRadius: 999, background: c.sand, color: c.ink, display: "flex", alignItems: "center", gap: 8, textDecoration: "none", fontWeight: 700, fontSize: 14 }}><Bag />{count}</Link>
        </div>
        <nav className="bx-wide bx-hd-n" aria-label="Main" style={{ display: "flex", justifyContent: "center", gap: 32, fontSize: 15, fontWeight: 600 }}>
          {nav.map((n) => (
            <Link key={n.key} href={n.href} aria-current={on === n.key ? "page" : undefined} className="bx-hit" style={{ textDecoration: "none", color: on === n.key ? c.leaf7 : c.ink, ...(on === n.key ? { borderBottom: `2px solid ${c.sand}`, paddingBottom: 2 } : {}) }}>{n.label}</Link>
          ))}
        </nav>
      </div>
    </header>
  );
}

export function BagBar({ note = true }: { note?: boolean }) {
  const { count, total, priced } = useBag();
  if (!count) return null;
  return (
    <div className="bx-bagbar bx-up bx-dark" data-testid="bag-bar" style={{ padding: "0 12px" }}>
      <Link href="/checkout" style={{ flex: 1, height: 54, borderRadius: 16, background: c.leaf7, color: c.white, display: "flex", alignItems: "center", justifyContent: "space-between", padding: "0 16px", textDecoration: "none", boxShadow: "0 14px 30px -14px rgba(31,29,26,.6)" }}>
        <span style={{ display: "flex", flexDirection: "column", lineHeight: 1.2 }}>
          <b style={{ fontSize: 14 }}>{bagLabel(count, total, priced)}</b>
          {note && <span style={{ fontSize: 11, color: c.leaf2 }}>Delivery charges at checkout</span>}
        </span>
        <b style={{ fontSize: 15 }}>View bag →</b>
      </Link>
    </div>
  );
}

/**
 * Phone and tablet bottom bar (TASK-19): Home · Shop · About · Contact. The bag and Login are in the top bar.
 * `tabletOnly`: pages with their own sticky button on phones (the installed app still shows the tabs).
 */
export function TabBar({ active, tabletOnly = false }: { active?: NavKey | "account" | "bag"; tabletOnly?: boolean }) {
  const tab = (on: boolean): CSSProperties => ({ display: "flex", flexDirection: "column", alignItems: "center", gap: 2, textDecoration: "none", color: on ? c.leaf7 : c.grey6, fontSize: 11, fontWeight: on ? 800 : 600, minHeight: 48, justifyContent: "center" });
  const ic = (on: boolean) => ({ size: 22, w: 2, stroke: on ? c.leaf7 : c.grey6, fill: on ? c.leaf2 : "none" });
  const icons = { home: HomeI, shop: GridI, about: InfoI, contact: PhoneI } as const;
  return (
    <nav className={tabletOnly ? "bx-tabbar bx-wide" : "bx-tabbar"} aria-label="App navigation" style={{ background: c.white, borderTop: `1px solid ${c.line}`, padding: "6px 4px 10px" }}>
      {nav.map(({ key, href, short }) => {
        const Icon = icons[key];
        return <Link key={key} href={href} aria-current={active === key ? "page" : undefined} style={tab(active === key)}><Icon {...ic(active === key)} />{short}</Link>;
      })}
    </nav>
  );
}

/** Instagram and Facebook links from config; an empty link is left out. */
export function SocialLinks({ tone = "light", size = 44 }: { tone?: "light" | "dark"; size?: number }) {
  const list = [
    { href: social.instagram, label: "Bhini Naturals on Instagram (opens in a new tab)", Icon: InstaI, key: "instagram" },
    { href: social.facebook, label: "Bhini Naturals on Facebook (opens in a new tab)", Icon: FacebookI, key: "facebook" },
  ].filter((s) => s.href);
  const st: CSSProperties = tone === "light"
    ? { width: size, height: size, borderRadius: 999, background: c.white, border: `1px solid ${c.line}`, display: "grid", placeItems: "center" }
    : { width: size, height: size, borderRadius: 999, border: `1px solid ${c.lineDark}`, display: "grid", placeItems: "center" };
  return (
    <>
      {list.map(({ href, label, Icon, key }) => (
        <a key={key} href={href} target="_blank" rel="noopener noreferrer" aria-label={label} data-testid={`social-${key}`} style={st}><Icon stroke={tone === "light" ? c.leaf7 : c.white} /></a>
      ))}
    </>
  );
}

/**
 * Fixed elements from Amrita's sketch (TASK-19 B2): Reviews tab on the left edge, Instagram and Facebook at the bottom
 * left, Chat at the bottom right. Not on checkout, payment or billing. The CSS keeps them above the tab bar,
 * the bag bar and sticky buttons (one offset variable, safe area included).
 */
export function FloatingDock() {
  const wa = waLink(chat.whatsapp);
  return (
    <div className="bx-dock" data-testid="dock">
      <Link href="/policies/testimonials" className="bx-reviews" data-testid="reviews-tab" aria-label="Reviews: what customers say">
        <StarI size={16} /><span aria-hidden="true">Reviews</span>
      </Link>
      <div className="bx-social bx-float-b" data-testid="dock-social"><SocialLinks /></div>
      {wa && (
        <a href={wa} target="_blank" rel="noopener noreferrer" className="bx-chat bx-float-b" data-testid="chat" aria-label="Chat with us on WhatsApp (opens in a new tab)">
          <ChatI size={22} /><span>Chat</span>
        </a>
      )}
    </div>
  );
}

/**
 * TASK-21 B2 (C3, contact part): "Contact us" in the footer opens a dialog (a bottom sheet on phones) with email,
 * phone and address from config, each with a copy button and a mailto:/tel:/map link. Native modal dialog:
 * focus stays inside, Esc closes, focus returns to the button.
 */
export function ContactButton() {
  const ref = useRef<HTMLDialogElement>(null);
  const [copied, setCopied] = useState("");
  const copy = async (label: string, value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(`${label} copied`);
    } catch {
      setCopied(`Copy not available: select the ${label.toLowerCase()} instead`);
    }
  };
  const rows = contactRows(contact);
  return (
    <>
      <button type="button" data-testid="contact-button" aria-haspopup="dialog" onClick={() => { setCopied(""); ref.current?.showModal(); }}
        style={{ alignSelf: "flex-start", height: 44, padding: "0 18px", borderRadius: 999, border: 0, background: c.sand, color: c.ink, fontWeight: 700, fontSize: 14 }}>
        Contact us
      </button>
      <dialog ref={ref} className="bx-cdialog" aria-labelledby="contact-dialog-h" data-testid="contact-dialog" onClick={(e) => { if (e.target === e.currentTarget) e.currentTarget.close(); }}>
        <div style={{ padding: "18px 20px 20px", display: "flex", flexDirection: "column", gap: 12 }}>
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12 }}>
            <h2 id="contact-dialog-h" className="bx-display" style={{ margin: 0, fontSize: 22, fontWeight: 800 }}>Contact us</h2>
            <button type="button" aria-label="Close" onClick={() => ref.current?.close()} style={{ width: 44, height: 44, borderRadius: 999, border: `1px solid ${c.line}`, background: c.white, fontSize: 20, lineHeight: 1 }}>×</button>
          </div>
          {rows.map((r) => (
            <div key={r.label} style={{ display: "flex", flexDirection: "column", gap: 6, padding: "10px 0", borderTop: `1px solid ${c.line}` }}>
              <span style={{ fontSize: 12, fontWeight: 700, color: c.leaf7, letterSpacing: "0.06em", textTransform: "uppercase" }}>{r.label}</span>
              <span data-testid={`contact-${r.label.toLowerCase()}`} style={{ fontSize: 15, overflowWrap: "anywhere" }}>{r.value}</span>
              <span style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                <button type="button" onClick={() => void copy(r.label, r.value)} aria-label={`Copy ${r.label.toLowerCase()}`} style={{ height: 44, padding: "0 14px", borderRadius: 999, border: `1px solid ${c.line}`, background: c.white, color: c.ink, fontWeight: 700, fontSize: 13 }}>Copy</button>
                {r.href && <a href={r.href} {...(r.label === "Address" ? { target: "_blank", rel: "noopener noreferrer" } : {})} aria-label={`${r.link}: ${r.label.toLowerCase()}`} style={{ height: 44, padding: "0 14px", borderRadius: 999, background: c.leaf7, color: c.white, fontWeight: 700, fontSize: 13, display: "inline-flex", alignItems: "center", textDecoration: "none" }}>{r.link}</a>}
              </span>
            </div>
          ))}
          <p role="status" aria-live="polite" style={{ margin: 0, minHeight: 20, fontSize: 13, color: c.leaf7, fontWeight: 600 }}>{copied}</p>
        </div>
      </dialog>
    </>
  );
}

export function Footer() {
  const a: CSSProperties = { color: c.line, textDecoration: "none" };
  const col: CSSProperties = { display: "flex", flexDirection: "column", gap: 8, fontSize: 14 };
  return (
    <footer className="bx-dark" style={{ background: c.ink, color: c.line, flex: "none" }}>
      <div className="bx-wrap" style={{ paddingTop: 40, paddingBottom: 20, display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(170px, 1fr))", gap: 26 }}>
        <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
          <span style={{ color: c.white }}><BhiniLogo height={48} /></span>
          <span style={{ fontSize: 14, lineHeight: 1.6 }}>Natural care, made by hand in Pune.</span>
          <div style={{ display: "flex", gap: 10 }}><SocialLinks tone="dark" /></div>
        </div>
        <div style={col} className="bx-linklist"><b style={{ color: c.white }}>Shop</b><Link href="/shop" style={a}>All products</Link><Link href="/shop?cat=soaps" style={a}>Soaps</Link><Link href="/shop?cat=hair-care" style={a}>Hair care &amp; dye</Link><Link href="/shop?cat=face-body" style={a}>Face, body &amp; lips</Link><Link href="/about" style={a}>Our Story</Link><Link href="/about#founder" style={a}>Meet the founder →</Link></div>
        <nav aria-label="Quick links" style={col} className="bx-linklist"><b style={{ color: c.white }}>Quick links</b><Link href="/account" style={a}>Track my order</Link>{quickLinks.map((q) => (q.external ? <a key={q.label} href={q.href} target="_blank" rel="noopener noreferrer" style={a}>{q.label} ↗</a> : <Link key={q.label} href={q.href} style={a}>{q.label}</Link>))}</nav>
        <div style={col} className="bx-linklist"><b style={{ color: c.white }}>Contact</b><span>{contact.phone}</span><span>{contact.email}</span><span>{contact.address}</span><Link href="/contact" style={a}>Contact page</Link><ContactButton /></div>
        {/* Room for the email sign-up (P3, after the scope OK). Nothing visible until then. */}
      </div>
      <div className="bx-wrap" style={{ paddingTop: 14, paddingBottom: 22, borderTop: `1px solid ${c.lineDark}`, fontSize: 13, color: c.grey3, display: "flex", justifyContent: "space-between", flexWrap: "wrap", gap: 10 }}><span>© 2026 Bhini Naturals</span><span>Secure payments by {site.gateway}</span></div>
    </footer>
  );
}

/** Page frame: skip link, optional promo strip and header, main, footer, bag bar, tab bar, fixed dock. */
export function Page({
  children, header, promo = false, footer = true, tab, bagBar = true, bagNote = true, tabletTabs = false, dock = true,
}: {
  children: React.ReactNode; header?: React.ReactNode; promo?: boolean; footer?: boolean; tab?: NavKey | "account" | "bag" | "none"; bagBar?: boolean; bagNote?: boolean; tabletTabs?: boolean; dock?: boolean;
}) {
  return (
    <div className="bx-page bx-paper">
      <a href="#main" className="bx-skip">Skip to content</a>
      {promo && <PromoStrip />}
      {header}
      <main id="main" tabIndex={-1} style={{ outline: "none" }}>{children}</main>
      {footer && <Footer />}
      {bagBar && <BagBar note={bagNote} />}
      {tab && <TabBar active={tab === "none" ? undefined : tab} tabletOnly={tabletTabs} />}
      {dock && <FloatingDock />}
    </div>
  );
}
