import { c } from "@/lib/c";

/** Paper and line coloured placeholders, the same shapes as the real page (no layout jump). */
const Bar = ({ h, w, r = 16 }: { h: number; w?: number | string; r?: number }) => <div className="bx-skel" style={{ height: h, width: w ?? "100%", borderRadius: r }} />;

function Frame({ children }: { children: React.ReactNode }) {
  return (
    <div className="bx-page bx-paper" aria-busy="true">
      <span className="bx-sr" role="status">Loading</span>
      <div style={{ borderBottom: `1px solid ${c.line}`, height: 67, flex: "none" }}>
        <div className="bx-wrap" style={{ paddingTop: 10, display: "flex", gap: 18, alignItems: "center" }}><Bar h={44} w={120} r={12} /><Bar h={46} r={999} /><Bar h={44} w={80} r={999} /></div>
      </div>
      <main id="main" className="bx-wrap" style={{ width: "100%", paddingTop: 20, paddingBottom: 48 }}>{children}</main>
    </div>
  );
}

export function CardGridSkeleton({ n = 8 }: { n?: number }) {
  return (
    <div className="bx-grid">
      {Array.from({ length: n }, (_, i) => (
        <div key={i} className="bx-skel-paper" style={{ borderRadius: 22, overflow: "hidden" }}>
          <div className="bx-pimg bx-skel" style={{ borderRadius: 0 }} />
          <div style={{ padding: 12, display: "flex", flexDirection: "column", gap: 8 }}><Bar h={16} w="80%" r={8} /><Bar h={12} w="60%" r={8} /><Bar h={38} r={12} /></div>
        </div>
      ))}
    </div>
  );
}

export const HomeSkeleton = () => (
  <Frame>
    <div className="bx-bento" style={{ marginBottom: 40 }}>
      <div className="bx-bento-main bx-skel" style={{ borderRadius: 28 }} /><div className="bx-skel" style={{ borderRadius: 28 }} /><div className="bx-skel" style={{ borderRadius: 28 }} /><div className="bx-bento-wide bx-skel" style={{ borderRadius: 28 }} />
    </div>
    <CardGridSkeleton />
  </Frame>
);
export const ShopSkeleton = () => (
  <Frame>
    <Bar h={40} w={220} r={12} /><div style={{ height: 24 }} />
    <div className="bx-plp"><div className="bx-filters bx-skel" style={{ height: 480, borderRadius: 20 }} /><CardGridSkeleton n={9} /></div>
  </Frame>
);
export const ProductSkeleton = () => (
  <Frame>
    <div className="bx-pdp">
      <div className="bx-gallery bx-skel" />
      <div style={{ display: "flex", flexDirection: "column", gap: 15 }}><Bar h={14} w={90} r={8} /><Bar h={46} w="70%" r={12} /><Bar h={30} w={120} r={8} /><Bar h={64} r={16} /><Bar h={70} r={18} /><Bar h={56} r={999} /></div>
    </div>
  </Frame>
);
