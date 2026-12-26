import type { Metadata } from "next";
import Link from "next/link";
import { CardActions, CourierList, PackingPhoto } from "./BoardForms";
import { BookJt } from "./BookJt";
import { ShipDetailsForm } from "../../settings/ShipDetailsForm";
import { CAN_WRITE, requireMembership } from "@/lib/auth";
import { SHIP_DAYS } from "@/lib/attention";
import { canBookJt, jtBooking } from "@/lib/jtBooking";
import { formatPeso } from "@/lib/money";
import { PHOTO_BUCKET } from "@/lib/packingPhoto";
import { parcelGrams, readShipDetails, SHIP_COLS, type ShipRow } from "@/lib/shipDetails";
import { ageDays, laneOf, LANES, RTS_LABEL, RTS_STATUSES, type Lane, type RtsStatus } from "@/lib/orderFlow";

export const metadata: Metadata = { title: "Orders board" };

type Row = {
  id: string; external_ref: string | null; order_date: string; channel: string; status: string;
  customer_name: string | null; customer_phone: string | null; address: string | null; city: string | null; province: string | null;
  payment_method: string; collect_amount_centavos: number; courier: string | null; tracking_number: string | null;
  returned_at: string | null; return_condition: string | null; notes: string | null; packing_photo_path: string | null;
  order_items: { product_id: string | null; product_name: string; quantity: number; unit_price_centavos: number }[];
};

const COLS =
  "id, external_ref, order_date, channel, status, customer_name, customer_phone, address, city, province, payment_method, " +
  "collect_amount_centavos, courier, tracking_number, returned_at, return_condition, notes, packing_photo_path, order_items(product_id, product_name, quantity, unit_price_centavos)";
const PAY: Record<string, string> = { cod: "COD", cop: "Pay on pickup", prepaid: "Paid", marketplace: "Marketplace", credit_terms: "Pay later", other: "Other" };

const RECENT_DAYS = 45;

/** Today in Manila and the time 7 days ago (kept out of the component: reading the clock is not pure). */
function dates() {
  return {
    today: new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Manila" }),
    weekAgo: new Date(Date.now() - 7 * 86_400_000).toISOString(),
    // Shipped orders and returns older than this are history (often imported), not work to do.
    since: new Date(Date.now() - RECENT_DAYS * 86_400_000).toLocaleDateString("en-CA", { timeZone: "Asia/Manila" }),
  };
}

const DONE: Record<string, { text: string; ok: boolean }> = {
  confirm: { text: "Confirmed. It is in To pack and ship.", ok: true },
  cancel: { text: "Order cancelled.", ok: true },
  book: { text: "Saved the courier and tracking number. Press Shipped when the courier has the parcel.", ok: true },
  ship: { text: "Shipped. It is in On the way.", ok: true },
  deliver: { text: "Delivered. 🎉", ok: true },
  rts: { text: "Marked as returning. It is in Coming back.", ok: true },
  got_back: { text: "Saved the return.", ok: true },
  stale: { text: "Someone already moved that order. This is the latest board.", ok: false },
};

export default async function OrdersBoard({ params, searchParams }: PageProps<"/b/[businessId]/orders/board">) {
  const { businessId } = await params;
  const done = DONE[String((await searchParams).done ?? "")];
  const { supabase, role, business } = await requireMembership(businessId);
  const base = `/b/${business.id}`;
  const canMove = CAN_WRITE.includes(role);
  const { today, weekAgo, since } = dates();

  // Open orders oldest first (they need you first); returns not back yet; delivered in the last 7 days.
  const [open, onTheWay, back, recent, shipRow] = await Promise.all([
    supabase.from("orders").select(COLS).eq("business_id", business.id)
      .in("status", ["pending", "confirmed"]).order("order_date").limit(300),
    supabase.from("orders").select(COLS).eq("business_id", business.id)
      .eq("status", "shipped").gte("order_date", since).order("order_date").limit(300),
    supabase.from("orders").select(COLS).eq("business_id", business.id)
      .in("status", [...RTS_STATUSES]).is("returned_at", null).is("return_condition", null).gte("order_date", since).order("order_date").limit(200),
    supabase.from("orders").select(COLS).eq("business_id", business.id)
      .eq("status", "delivered").gte("delivered_at", weekAgo).order("delivered_at", { ascending: false }).limit(100),
    canMove ? supabase.from("businesses").select(SHIP_COLS).eq("id", business.id).maybeSingle<ShipRow>() : null,
  ]);
  const rows = [...(open.data ?? []), ...(onTheWay.data ?? []), ...(back.data ?? []), ...(recent.data ?? [])] as unknown as Row[];
  const byLane = new Map<Lane, Row[]>(LANES.map((l) => [l.key, []]));
  for (const r of rows) {
    const lane = laneOf(r);
    if (lane) byLane.get(lane)!.push(r);
  }
  // What the shop answered once. Verity asks the owner here while it is missing and there is a parcel to book.
  const ship = readShipDetails(shipRow?.data ?? null);
  const toBook = canMove ? byLane.get("ship")!.filter(canBookJt) : [];
  const askShip = !ship && Boolean(shipRow?.data) && toBook.length > 0 && (role === "owner" || role === "admin");
  const weight = new Map<string, number>();
  const ids = [...new Set(toBook.flatMap((o) => o.order_items.map((i) => i.product_id)).filter((id): id is string => Boolean(id)))];
  for (let i = 0; ship && i < ids.length; i += 100) {
    const { data } = await supabase.from("products").select("id, weight_grams").eq("business_id", business.id).in("id", ids.slice(i, i + 100)).not("weight_grams", "is", null);
    for (const p of data ?? []) weight.set(p.id, p.weight_grams);
  }
  // Packing photos: links that work for one hour, made in one request. None when storage is not set up.
  const paths = rows.map((r) => r.packing_photo_path).filter((p): p is string => Boolean(p));
  const photoUrl = new Map<string, string>();
  if (paths.length) {
    const { data } = await supabase.storage.from(PHOTO_BUCKET).createSignedUrls(paths, 3600);
    for (const s of data ?? []) if (s.path && s.signedUrl) photoUrl.set(s.path, s.signedUrl);
  }

  return (
    <div className="stack">
      <div className="row between">
        <div>
          <h1 style={{ margin: 0 }}>Orders board</h1>
          <p className="muted small" style={{ margin: "4px 0 0" }}>
            Move each order to the next step. Orders older than {SHIP_DAYS} days that are not shipped are marked late.
          </p>
        </div>
        <div className="row">
          <Link className="btn small" href={`${base}/orders`}>List view</Link>
          {canMove && <Link className="btn small pri" href={`${base}/orders/new`}>+ Encode an order</Link>}
        </div>
      </div>
      {done && <p className={`notice${done.ok ? " ok" : ""}`} role="status">{done.text}</p>}
      {askShip && <ShipDetailsForm businessId={business.id} shopName={business.name} ship={null} asking />}
      <CourierList />
      <div className="board">
        {LANES.map((lane) => {
          const list = byLane.get(lane.key)!;
          return (
            <section key={lane.key} className="board-lane" aria-label={lane.title}>
              <header>
                <h2>{lane.title} <span className="muted">{list.length}</span></h2>
                <p className="small muted">{lane.help}</p>
              </header>
              {list.length === 0 && <p className="small muted board-empty">Nothing here.</p>}
              {list.map((o) => {
                const age = ageDays(o.order_date, today);
                const booking = canMove && lane.key === "ship" && canBookJt(o) ? jtBooking(o, business.id) : null;
                const late = (lane.key === "confirm" || lane.key === "ship") && age > SHIP_DAYS;
                return (
                  <article key={o.id} data-order-id={o.id} className={`board-card${late ? " late" : ""}`}>
                    <div className="row between" style={{ gap: 6 }}>
                      <b>{o.external_ref ?? "No order no."}</b>
                      <span className={`pill${late ? " warn" : ""}`}>{age === 0 ? "today" : `${age}d`}{late ? " · late" : ""}</span>
                    </div>
                    <div className="small">{o.customer_name ?? "No name"}{o.customer_phone ? ` · ${o.customer_phone}` : ""}</div>
                    {(o.address || o.city) && <div className="small muted">{[o.address, o.city].filter(Boolean).join(", ")}</div>}
                    <ul className="small board-items">
                      {o.order_items.map((i, n) => <li key={n}>{i.quantity} × {i.product_name}</li>)}
                    </ul>
                    <div className="small">
                      {PAY[o.payment_method] ?? o.payment_method}
                      {Number(o.collect_amount_centavos) > 0 ? ` · collect ${formatPeso(o.collect_amount_centavos)}` : ""}
                    </div>
                    {o.courier && <div className="small muted">{o.courier}{o.tracking_number ? ` · ${o.tracking_number}` : ""}</div>}
                    {lane.key === "returning" && <div className="small muted">{RTS_LABEL[o.status as RtsStatus]}</div>}
                    {o.notes && <div className="small muted">Note: {o.notes}</div>}
                    {o.packing_photo_path && photoUrl.has(o.packing_photo_path) && (
                      <a href={photoUrl.get(o.packing_photo_path)} target="_blank" rel="noreferrer" title="Open the packing photo">
                        {/* eslint-disable-next-line @next/next/no-img-element -- a private link that expires; next/image cannot cache it */}
                        <img className="board-photo" src={photoUrl.get(o.packing_photo_path)} alt={`Packing photo of ${o.external_ref ?? "this order"}`} loading="lazy" />
                      </a>
                    )}
                    {canMove && lane.key === "ship" && (
                      <PackingPhoto businessId={business.id} orderId={o.id} hasPhoto={Boolean(o.packing_photo_path)} />
                    )}
                    {booking && (
                      <BookJt booking={booking} ship={ship && {
                        sender: ship.sender, category: ship.category,
                        ...parcelGrams(o.order_items.map((i) => ({ ...i, weight: weight.get(i.product_id ?? "") ?? null })), ship.weightGrams),
                      }} />
                    )}
                    {canMove && lane.key !== "delivered" && (
                      <CardActions businessId={business.id} orderId={o.id} lane={lane.key} courier={o.courier} tracking={o.tracking_number} />
                    )}
                  </article>
                );
              })}
            </section>
          );
        })}
      </div>
    </div>
  );
}
