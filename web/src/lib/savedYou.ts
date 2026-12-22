// "Verity saved you" on Home: money the seller got back or did not lose because of Verity,
// counted only from things a person recorded. Nothing here is a guess dressed up as a fact:
// an estimate says it is one, and a line we cannot price shows a count only.

export type SavedLine = {
  key: "claims" | "cod";
  label: string;
  count: number;
  /** null = we cannot put a peso amount on it yet (the detail says why). */
  centavos: number | null;
  detail: string;
};

export type SavedYou = { totalCentavos: number; lines: SavedLine[]; empty: boolean };

export type SavedInput = {
  /** Claims marked "won" in the period, with the amount the person recorded. */
  wonClaims: { amount_centavos: number }[];
  /** Orders flagged by the COD Risk Check in the period that were cancelled before shipping. */
  codStopped: number;
  /** Average forward shipping cost of the shop's recent shipped orders, or null when unknown. */
  avgShippingCentavos: number | null;
  /** Return shipping as a share of forward shipping (businesses.rts_fee_bps, 10000 = 100%). */
  rtsFeeBps: number;
};

/** Shipping lost on one refused COD parcel: the trip out plus the trip back. Goods come back, so they are not counted. */
export function refusedParcelLoss(avgShippingCentavos: number, rtsFeeBps: number) {
  return avgShippingCentavos + Math.round((avgShippingCentavos * rtsFeeBps) / 10000);
}

export function buildSavedYou(input: SavedInput): SavedYou {
  const lines: SavedLine[] = [];

  const won = input.wonClaims.reduce((t, c) => t + Math.max(0, Number(c.amount_centavos) || 0), 0);
  if (input.wonClaims.length > 0) {
    lines.push({
      key: "claims",
      label: "Claims won from couriers and platforms",
      count: input.wonClaims.length,
      centavos: won,
      detail: "The amounts you recorded as won in Money recovery.",
    });
  }

  if (input.codStopped > 0) {
    const avg = input.avgShippingCentavos;
    const priced = avg !== null && avg > 0;
    lines.push({
      key: "cod",
      label: "Risky COD orders stopped before shipping",
      count: input.codStopped,
      centavos: priced ? input.codStopped * refusedParcelLoss(avg, input.rtsFeeBps) : null,
      detail: priced
        ? "Estimate: shipping out and back that a refused parcel would cost, from your average shipping cost. Only orders the COD Risk Check flagged and you cancelled."
        : "Not priced yet: add shipping costs to your orders and Verity estimates the shipping you did not lose.",
    });
  }

  const totalCentavos = lines.reduce((t, l) => t + (l.centavos ?? 0), 0);
  return { totalCentavos, lines, empty: lines.length === 0 };
}

/** Average of the positive shipping costs, or null when there are none. */
export function averageShipping(rows: { shipping_cost_centavos: number }[]) {
  const vals = rows.map((r) => Number(r.shipping_cost_centavos) || 0).filter((v) => v > 0);
  if (vals.length === 0) return null;
  return Math.round(vals.reduce((t, v) => t + v, 0) / vals.length);
}
