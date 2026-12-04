import type { Metadata } from "next";

import { chat, contact, waLink } from "../../../content/shop.config";
import { Header, Page, SocialLinks } from "@/components/chrome";
import { MapI } from "@/components/icons";
import { c } from "@/lib/c";

export const metadata: Metadata = { title: "Contact", description: "Phone, email, WhatsApp and address of Bhini Naturals." };

/** Contact details from config (D80 placeholders). No form (D82). Nothing about the farmers market (TASK-21, D86). */
export default function ContactPage() {
  const card = { background: c.white, border: `1px solid ${c.line}`, borderRadius: 22, padding: "20px 22px" } as const;
  const row = { display: "flex", flexDirection: "column", gap: 2, padding: "10px 0", borderBottom: `1px solid ${c.line}` } as const;
  const label = { fontSize: 12, fontWeight: 700, color: c.leaf7, letterSpacing: "0.06em", textTransform: "uppercase" } as const;
  const wa = waLink(chat.whatsapp);
  return (
    <Page header={<Header active="contact" />} tab="contact">
      <div className="bx-wrap" style={{ paddingTop: 28, paddingBottom: 64, maxWidth: 760 }}>
        <h1 className="bx-display bx-h2" style={{ margin: "0 0 18px", fontWeight: 800, letterSpacing: "-0.03em" }}>Contact us</h1>
        <section aria-labelledby="reach" style={card}>
          <h2 id="reach" className="bx-display" style={{ margin: 0, fontSize: 20, fontWeight: 800 }}>Reach us</h2>
          <div style={row}><span style={label}>Phone</span><span data-testid="contact-phone">{contact.phone}</span></div>
          <div style={row}><span style={label}>Email</span><span>{contact.email}</span></div>
          <div style={row}><span style={label}>Address</span><span>{contact.address}</span></div>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 10, paddingTop: 14, alignItems: "center" }}>
            {wa && <a href={wa} target="_blank" rel="noopener noreferrer" style={{ height: 48, padding: "0 18px", borderRadius: 999, background: c.leaf7, color: c.white, fontWeight: 700, display: "inline-flex", alignItems: "center", textDecoration: "none" }}>WhatsApp us</a>}
            {contact.mapUrl && <a href={contact.mapUrl} target="_blank" rel="noopener noreferrer" data-testid="map-link" style={{ height: 48, padding: "0 18px", borderRadius: 999, border: `1px solid ${c.line}`, color: c.ink, fontWeight: 700, display: "inline-flex", alignItems: "center", gap: 6, textDecoration: "none" }}><MapI />Open map</a>}
            <SocialLinks />
          </div>
        </section>
      </div>
    </Page>
  );
}
