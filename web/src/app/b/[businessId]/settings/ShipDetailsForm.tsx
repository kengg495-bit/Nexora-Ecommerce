"use client";

import { useActionState } from "react";
import { saveShipDetails } from "./actions";
import { FormMessage } from "@/components/FormMessage";
import { SubmitButton } from "@/components/SubmitButton";
import { JT_CATEGORIES } from "@/lib/jtBooking";
import type { ShipDetails } from "@/lib/shipDetails";

/** Verity asks this once. Shown in Settings, and on the Orders board until it is answered. */
export function ShipDetailsForm({ businessId, shopName, ship, asking = false }: { businessId: string; shopName: string; ship: ShipDetails | null; asking?: boolean }) {
  const [state, action] = useActionState(saveShipDetails, undefined);
  const s = ship?.sender;
  const box = (key: string, label: string, value: string, hint: string, autoComplete: string, wide = 1) => (
    <div style={{ flex: `${wide} 1 ${wide * 170}px` }}>
      <label htmlFor={key}>{label}</label>
      <input id={key} name={key} type="text" defaultValue={state?.values?.[key] ?? value} placeholder={hint} autoComplete={autoComplete} required />
    </div>
  );
  return (
    <form action={action} id="shipping" className="card stack">
      <h2>{asking ? "Where do your parcels come from?" : "Shipping details"}</h2>
      <p className="muted small">
        {asking
          ? "Answer once. After this, Book in J&T fills everything by itself for every order. You can change it in Settings."
          : "Verity uses these for every courier booking, so nobody types them again."}
      </p>
      <input type="hidden" name="business_id" value={businessId} />
      <div className="row" style={{ alignItems: "flex-end" }}>
        {box("ship_name", "Sender name or shop", s?.name ?? shopName, "Shop name", "organization")}
        {box("ship_phone", "Mobile number", s?.phone ?? "", "09XXXXXXXXX", "tel-national")}
      </div>
      <div className="row" style={{ alignItems: "flex-end" }}>
        {box("ship_street", "Street and barangay", s?.street ?? "", "123 Sample St, Brgy. Poblacion", "street-address", 2)}
        {box("ship_city", "City", s?.city ?? "", "Makati City", "address-level2")}
        {box("ship_province", "Province", s?.province ?? "", "Metro Manila", "address-level1")}
      </div>
      <div className="row" style={{ alignItems: "flex-end" }}>
        {box("ship_weight", "Usual parcel weight (kg)", ship ? String(ship.weightGrams / 1000) : "", "0.5", "off")}
        <div style={{ flex: "1 1 170px" }}>
          <label htmlFor="ship_category">What do you usually send?</label>
          <select key={state?.values?.ship_category} id="ship_category" name="ship_category" defaultValue={state?.values?.ship_category ?? ship?.category ?? "PARCEL"}>
            {JT_CATEGORIES.map((c) => <option key={c} value={c}>{c[0] + c.slice(1).toLowerCase()}</option>)}
          </select>
        </div>
      </div>
      <p className="muted small">Some products heavier than others? Add their weight on the Products page and Verity adds them up.</p>
      <FormMessage state={state} />
      <div><SubmitButton className="btn pri" pendingText="Saving…">Save shipping details</SubmitButton></div>
    </form>
  );
}
