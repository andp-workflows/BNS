import { c } from "@/lib/c";

/** Quotes from the config: placeholders until Amrita sends real ones (D79). On Home and on the Testimonials page. */
export function Testimonials({ list }: { list: { quote: string; name: string }[] }) {
  return (
    <div data-testid="testimonials" style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(240px, 100%), 1fr))", gap: 14 }}>
      {list.map((t, i) => (
        <figure key={t.name} className={["bx-leafpat", "bx-grain", "bx-tri"][i % 3]} style={{ margin: 0, borderRadius: 22, padding: 20, backgroundColor: [c.leaf1, c.sand1, c.paper][i % 3], border: `1px solid ${c.line}`, display: "flex", flexDirection: "column", gap: 12 }}>
          <blockquote style={{ margin: 0, fontSize: 17, lineHeight: 1.55, fontWeight: 600 }}>“{t.quote}”</blockquote>
          <figcaption style={{ fontSize: 13, color: c.grey7 }}>{t.name}</figcaption>
        </figure>
      ))}
    </div>
  );
}
