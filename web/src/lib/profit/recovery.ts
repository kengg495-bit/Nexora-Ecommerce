// Money recovery: labels, the claim message, and the totals. Pure, so it can be tested.
// The cases come from the database (recovery_cases); a person files each claim and records the result.

import { formatPeso } from "../money.ts";

export type RecoveryKind = "unpaid" | "underpaid" | "lost_return" | "damaged_return" | "return_late" | "fee_overcharged" | "double_fee";
export const RECOVERY_KINDS: RecoveryKind[] = ["unpaid", "underpaid", "lost_return", "damaged_return", "return_late", "fee_overcharged", "double_fee"];
export type ClaimStatus = "filed" | "won" | "lost" | "dismissed";

export type RecoveryCase = {
  order_id: string;
  external_ref: string | null;
  channel: string;
  courier: string | null;
  tracking_number: string | null;
  order_date: string;
  customer_name: string | null;
  kind: RecoveryKind;
  amount_centavos: number;
  expected_centavos: number | null;
  settled_centavos: number | null;
  settled_on: string | null;
  delivered_on: string | null;
  claim_status: ClaimStatus | null;
  claim_amount_centavos: number | null;
  claim_note: string | null;
  claim_updated_at: string | null;
};

export const KIND_LABEL: Record<RecoveryKind, string> = {
  unpaid: "Delivered, not paid out",
  underpaid: "Paid less than it should",
  lost_return: "Return was lost",
  damaged_return: "Return came back damaged",
  return_late: "Return not back yet",
  fee_overcharged: "COD fee higher than agreed",
  double_fee: "Fee charged twice",
};

export const KIND_HELP: Record<RecoveryKind, string> = {
  unpaid: "The parcel was delivered but the courier or platform has not paid you yet.",
  underpaid: "The payout is lower than the order minus the COD fee.",
  lost_return: "The courier lost the parcel on its way back. Ask them to pay its cost.",
  damaged_return: "The item came back damaged. Ask the courier to pay its cost.",
  return_late: "The parcel was returned but has not reached you. Ask the courier where it is.",
  fee_overcharged: "The courier's COD fee in the remittance report is higher than the rate in Settings → Estimate rules.",
  double_fee: "The remittance report charged a fee for this order on more than one line.",
};

export const STATUS_LABEL: Record<ClaimStatus, string> = {
  filed: "Filed, waiting",
  won: "Won, money back",
  lost: "Not approved",
  dismissed: "Not claiming",
};

const CHANNEL_NAME: Record<string, string> = {
  shopee: "Shopee", lazada: "Lazada", tiktok: "TikTok Shop", facebook: "Facebook", instagram: "Instagram",
  website: "website", other: "",
};

/** Who to send the claim to: the marketplace for its orders, else the courier. */
export function claimTo(c: Pick<RecoveryCase, "channel" | "courier">): string {
  if (["shopee", "lazada", "tiktok"].includes(c.channel)) return CHANNEL_NAME[c.channel];
  return c.courier?.trim() || "the courier";
}

const ymdLong = (iso: string | null) =>
  iso ? new Date(`${iso.slice(0, 10)}T00:00:00+08:00`).toLocaleDateString("en-PH", { month: "long", day: "numeric", year: "numeric", timeZone: "Asia/Manila" }) : "";

/** A short, polite claim message, ready to paste into the courier's or platform's support chat or form. */
export function claimMessage(c: RecoveryCase, businessName: string): string {
  const ref = c.external_ref ? `order ${c.external_ref}` : "this order";
  const tracking = c.tracking_number ? ` (tracking ${c.tracking_number})` : "";
  const amount = formatPeso(c.amount_centavos);
  const to = claimTo(c);
  const lines = [`Hi ${to} support,`, ""];
  switch (c.kind) {
    case "unpaid":
      lines.push(
        `We have not received the payout for ${ref}${tracking}. It was delivered on or before ${ymdLong(c.delivered_on)}.`,
        `Amount due to us: ${amount} (COD amount minus your fee).`,
        "Please check and include it in our next remittance, or tell us the remittance date and reference.",
      );
      break;
    case "underpaid":
      lines.push(
        `The payout for ${ref}${tracking} on ${ymdLong(c.settled_on)} was ${formatPeso(c.settled_centavos ?? 0)}, but it should be ${formatPeso(c.expected_centavos ?? 0)}.`,
        `Please pay the difference of ${amount}, or send the breakdown of the deductions.`,
      );
      break;
    case "lost_return":
      lines.push(
        `${ref[0].toUpperCase()}${ref.slice(1)}${tracking} was returned to us but the parcel was lost and never arrived.`,
        `We are claiming ${amount}, the cost of the item. Please tell us what proof you need.`,
      );
      break;
    case "damaged_return":
      lines.push(
        `${ref[0].toUpperCase()}${ref.slice(1)}${tracking} came back to us damaged. We have photos of the parcel and the item.`,
        `We are claiming ${amount}, the cost of the item. Please tell us how to send the photos.`,
      );
      break;
    case "return_late":
      lines.push(
        `${ref[0].toUpperCase()}${ref.slice(1)}${tracking} was marked for return, but we have not received it yet.`,
        `Please tell us where the parcel is. If it is lost, we are claiming ${amount}, the cost of the item.`,
      );
      break;
    case "fee_overcharged":
      lines.push(
        `The remittance for ${ref}${tracking} deducted a COD fee higher than our agreed rate.`,
        `Please refund the extra ${amount}, or send the rate you used.`,
      );
      break;
    case "double_fee":
      lines.push(
        `Your remittance report charged a fee for ${ref}${tracking} on more than one line.`,
        `Please refund the extra ${amount}.`,
      );
      break;
  }
  lines.push("", "Thank you,", businessName);
  return lines.join("\n");
}

export type RecoveryTotals = { toDoCentavos: number; toDoCount: number; filedCentavos: number; filedCount: number; wonCentavos: number };

/** Money still to claim (no claim yet), waiting on a reply, and already won back. */
export function recoveryTotals(cases: RecoveryCase[]): RecoveryTotals {
  const t: RecoveryTotals = { toDoCentavos: 0, toDoCount: 0, filedCentavos: 0, filedCount: 0, wonCentavos: 0 };
  for (const c of cases) {
    const amount = Number(c.amount_centavos);
    if (!c.claim_status) {
      t.toDoCentavos += amount;
      t.toDoCount += 1;
    } else if (c.claim_status === "filed") {
      t.filedCentavos += amount;
      t.filedCount += 1;
    } else if (c.claim_status === "won") {
      t.wonCentavos += Number(c.claim_amount_centavos ?? amount);
    }
  }
  return t;
}
