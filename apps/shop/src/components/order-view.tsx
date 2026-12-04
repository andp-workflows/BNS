import { c } from "@/lib/c";
import { inr, placedText } from "@/lib/format";
import type { OrderView } from "@/lib/types";

const payPill: Record<OrderView["paymentStatus"], { text: string; bg: string; fg: string }> = {
  PAID: { text: "✓ Paid", bg: c.leaf2, fg: c.leaf7 },
  PARTIAL: { text: "Part paid", bg: c.sand1, fg: c.sand7 },
  UNPAID: { text: "Payment pending", bg: c.sand1, fg: c.sand7 },
};

/** Order number, payment status, timeline and items. No name, phone or address. */
export function OrderCard({ order }: { order: OrderView }) {
  const p = payPill[order.paymentStatus];
  const last = order.steps.filter((s) => s.done).length - 1;
  return (
    <section data-testid="order" aria-label={`Order ${order.number}`} style={{ background: c.white, border: `1px solid ${c.line}`, borderRadius: 20, padding: 18, display: "flex", flexDirection: "column", gap: 16, textAlign: "left" }}>
      <div style={{ display: "flex", justifyContent: "space-between", gap: 10, flexWrap: "wrap", alignItems: "center" }}>
        <div style={{ display: "flex", flexDirection: "column", gap: 2 }}>
          <span style={{ fontSize: 13, color: c.grey6 }}>Order number</span>
          <b data-testid="order-number" className="bx-display" style={{ fontSize: 26, fontWeight: 800, letterSpacing: "0.02em" }}>{order.number}</b>
          <span style={{ fontSize: 13, color: c.grey6 }}>Placed {placedText(order.placedAt)}</span>
        </div>
        <span data-testid="pay-status" style={{ background: p.bg, color: p.fg, border: `1px solid ${order.paymentStatus === "PAID" ? c.leaf2 : c.sand2}`, borderRadius: 999, padding: "8px 14px", fontSize: 14, fontWeight: 800 }}>{p.text}</span>
      </div>
      {order.cancelled ? (
        <span style={{ alignSelf: "flex-start", background: c.ink, color: c.white, borderRadius: 999, padding: "8px 14px", fontWeight: 700, fontSize: 14 }}>✕ Cancelled</span>
      ) : (
        <ol aria-label="Order status" style={{ display: "grid", gridTemplateColumns: "repeat(5, minmax(0, 1fr))", listStyle: "none", margin: 0, padding: 0 }}>
          {order.steps.map((s, i) => (
            <li key={s.label} data-done={s.done} aria-current={i === last ? "step" : undefined} style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 6, position: "relative", fontSize: "clamp(9px, 2.8cqw, 12px)", fontWeight: i === last ? 800 : 600, color: s.done ? c.leaf7 : c.grey6, textAlign: "center", minWidth: 0 }}>
              {i > 0 && <span aria-hidden="true" style={{ position: "absolute", top: 13, right: "50%", width: "100%", height: 2, zIndex: 0, background: s.done ? c.leaf : c.line }} />}
              <span aria-hidden="true" style={{ position: "relative", zIndex: 1, width: 28, height: 28, borderRadius: 999, background: s.done ? c.leaf : c.line, color: c.ink, display: "grid", placeItems: "center", fontSize: 13 }}>{s.done ? "✓" : i + 1}</span>
              <span style={{ whiteSpace: "nowrap" }}>{s.label}<span className="bx-sr">{s.done ? ", done" : ", not yet"}</span></span>
            </li>
          ))}
        </ol>
      )}
      <div style={{ display: "flex", flexDirection: "column", gap: 8, borderTop: `1px solid ${c.line}`, paddingTop: 14, fontSize: 14 }}>
        {order.items.map((i, n) => (
          <div key={n} style={{ display: "flex", justifyContent: "space-between", gap: 12 }}><span><b>{i.quantity} ×</b> {i.name} · {i.size}</span><span>{inr(i.price * i.quantity)}</span></div>
        ))}
        <div style={{ display: "flex", justifyContent: "space-between", fontSize: 19, fontWeight: 800, paddingTop: 8, borderTop: `1px dashed ${c.sand}` }}><span>Total</span><span data-testid="order-total">{inr(order.total)}</span></div>
      </div>
    </section>
  );
}
