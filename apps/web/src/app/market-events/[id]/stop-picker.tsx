import { Card } from "@bhini/ui";

import { type Board, plural, type Stop } from "@/lib/market";

/** One tap for car and pickup point; the phone remembers it for this market day. */
export function StopPicker({ board, onChoose }: { board: Board; onChoose: (s: Stop) => void }) {
  return (
    <Card>
      <h2 className="font-display text-xl font-bold">Where are you today?</h2>
      <p className="mt-1 text-base text-grey-600">Tap your pickup point. This phone remembers it.</p>
      <div className="mt-4 space-y-4" data-testid="stop-picker">
        {board.routes.map((r) => {
          const points = board.pickupPoints.filter((p) => p.routeId === r.id);
          if (!points.length) return null;
          return (
            <div key={r.id}>
              <h3 className="text-base font-semibold">{r.name}{r.closedAt ? " (closed)" : ""}</h3>
              <div className="mt-2 grid gap-2 sm:grid-cols-2">
                {points.map((p) => (
                  <button key={p.id} type="button" onClick={() => onChoose({ routeId: r.id, pickupPointId: p.id })} className="bh-press flex min-h-16 flex-col items-start justify-center rounded-[18px] border border-leaf-700 bg-white px-4 py-2 text-left">
                    <b className="text-lg">{p.name}</b>
                    <span className="text-base text-grey-600">{[p.pickupTime, plural(p.openPreOrders, "pre-order")].filter(Boolean).join(" · ")}</span>
                  </button>
                ))}
              </div>
            </div>
          );
        })}
      </div>
    </Card>
  );
}
