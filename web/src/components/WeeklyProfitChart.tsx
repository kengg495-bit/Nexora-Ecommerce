"use client";

import { useState } from "react";
import { formatPeso, formatPesoShort } from "@/lib/money";
import { shortDate } from "@/lib/period";

export type Week = {
  week_start: string;
  orders_count: number;
  orders_profit_centavos: number;
  ad_spend_centavos: number;
  expenses_centavos: number;
  estimated_profit_centavos: number;
};

// Diverging pair checked for color blindness and contrast on the white panel (#ffffff).
const GAIN = "#5148f0";
const LOSS = "#d6304b";

const W = 640;
const H = 220;
const PAD = { top: 16, right: 12, bottom: 28, left: 56 };

function niceStep(max: number) {
  const raw = max / 3;
  const pow = 10 ** Math.floor(Math.log10(raw || 1));
  return [1, 2, 2.5, 5, 10].map((m) => m * pow).find((s) => s >= raw) ?? raw;
}

/** Profit per week after ads and expenses. Columns grow up for profit and down for loss. */
export function WeeklyProfitChart({ weeks }: { weeks: Week[] }) {
  const [hover, setHover] = useState<number | null>(null);
  const values = weeks.map((w) => Number(w.estimated_profit_centavos));
  const hi = Math.max(0, ...values);
  const lo = Math.min(0, ...values);
  const step = niceStep(Math.max(hi - lo, 1));
  const top = Math.ceil(hi / step) * step || step;
  const bottom = Math.floor(lo / step) * step;
  const plotW = W - PAD.left - PAD.right;
  const plotH = H - PAD.top - PAD.bottom;
  const y = (v: number) => PAD.top + ((top - v) / (top - bottom)) * plotH;
  const band = plotW / Math.max(weeks.length, 1);
  const barW = Math.min(24, band * 0.6);
  const ticks: number[] = [];
  for (let t = bottom; t <= top + 1; t += step) ticks.push(t);
  const labelEvery = Math.ceil(weeks.length / 8);

  function bar(v: number, cx: number) {
    const x = cx - barW / 2;
    const y0 = y(0);
    const y1 = y(v);
    const h = Math.abs(y1 - y0);
    if (h < 0.5) return <rect x={x} y={y0 - 1} width={barW} height={2} fill="var(--line)" />;
    const r = Math.min(4, h, barW / 2);
    // Rounded at the data end, square at the baseline.
    const d =
      v >= 0
        ? `M${x},${y0} V${y1 + r} Q${x},${y1} ${x + r},${y1} H${x + barW - r} Q${x + barW},${y1} ${x + barW},${y1 + r} V${y0} Z`
        : `M${x},${y0} V${y1 - r} Q${x},${y1} ${x + r},${y1} H${x + barW - r} Q${x + barW},${y1} ${x + barW},${y1 - r} V${y0} Z`;
    return <path d={d} fill={v >= 0 ? GAIN : LOSS} />;
  }

  const hw = hover !== null ? weeks[hover] : null;
  return (
    <figure style={{ margin: 0 }}>
      <div style={{ position: "relative" }}>
        <svg viewBox={`0 0 ${W} ${H}`} width="100%" role="img"
          aria-label="Profit per week after ads and expenses. The table below has the numbers." onMouseLeave={() => setHover(null)}>
          {ticks.map((t) => (
            <g key={t}>
              <line x1={PAD.left} x2={W - PAD.right} y1={y(t)} y2={y(t)}
                stroke={t === 0 ? "var(--muted)" : "var(--line)"} strokeWidth={t === 0 ? 1 : 0.5} />
              <text x={PAD.left - 8} y={y(t) + 4} textAnchor="end" fontSize={11} fill="var(--muted)">{formatPesoShort(t)}</text>
            </g>
          ))}
          {weeks.map((w, i) => {
            const cx = PAD.left + band * i + band / 2;
            return (
              <g key={w.week_start}>
                {hover === i && <rect x={cx - band / 2} y={PAD.top} width={band} height={plotH} fill="var(--panel2)" />}
                {bar(values[i], cx)}
                {i % labelEvery === 0 && (
                  <text x={cx} y={H - 8} textAnchor="middle" fontSize={11} fill="var(--muted)">{shortDate(w.week_start)}</text>
                )}
                {/* Hit target: the whole column band, larger than the bar. */}
                <rect x={cx - band / 2} y={PAD.top} width={band} height={plotH} fill="transparent"
                  onMouseEnter={() => setHover(i)} onFocus={() => setHover(i)} tabIndex={0}
                  aria-label={`Week of ${shortDate(w.week_start)}: ${formatPeso(values[i], { whole: true })}`} />
              </g>
            );
          })}
        </svg>
        {hw && hover !== null && (
          <div role="status" style={{
            position: "absolute", top: 0,
            left: `${Math.min(70, Math.max(0, ((PAD.left + band * hover + band / 2) / W) * 100 - 10))}%`,
            background: "var(--panel)", border: "1px solid var(--line)", borderRadius: 10, padding: "8px 10px", boxShadow: "0 6px 20px rgba(17,24,47,.10)",
            fontSize: 13, pointerEvents: "none", minWidth: 190,
          }}>
            <div className="muted">Week of {shortDate(hw.week_start)}</div>
            <div style={{ fontWeight: 600 }}>
              <span aria-hidden="true" style={{ display: "inline-block", width: 8, height: 8, borderRadius: 2, marginRight: 6, background: values[hover] >= 0 ? GAIN : LOSS }} />
              {values[hover] >= 0 ? "Profit" : "Loss"} {formatPeso(Math.abs(values[hover]), { whole: true })}
            </div>
            <div className="muted">{hw.orders_count} {hw.orders_count === 1 ? "order" : "orders"} · {formatPeso(hw.orders_profit_centavos, { whole: true })} from orders</div>
            <div className="muted">Ads {formatPeso(hw.ad_spend_centavos, { whole: true })} · Expenses {formatPeso(hw.expenses_centavos, { whole: true })}</div>
          </div>
        )}
      </div>
      <figcaption className="small muted">
        <span aria-hidden="true" style={{ display: "inline-block", width: 8, height: 8, borderRadius: 2, background: GAIN, marginRight: 4 }} />profit
        <span aria-hidden="true" style={{ display: "inline-block", width: 8, height: 8, borderRadius: 2, background: LOSS, margin: "0 4px 0 12px" }} />loss
        {" "}· weeks start on Monday · open orders counted at the expected delivery rate
      </figcaption>
      <details style={{ marginTop: 8 }}>
        <summary className="small muted" style={{ cursor: "pointer" }}>Show as a table</summary>
        <div className="tablewrap">
          <table>
            <thead><tr><th>Week of</th><th>Orders</th><th>From orders</th><th>Ads</th><th>Expenses</th><th>Profit</th></tr></thead>
            <tbody>
              {weeks.map((w) => (
                <tr key={w.week_start}>
                  <td>{shortDate(w.week_start)}</td>
                  <td>{w.orders_count}</td>
                  <td>{formatPeso(w.orders_profit_centavos)}</td>
                  <td>{formatPeso(w.ad_spend_centavos)}</td>
                  <td>{formatPeso(w.expenses_centavos)}</td>
                  <td>{formatPeso(w.estimated_profit_centavos)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </figure>
  );
}
