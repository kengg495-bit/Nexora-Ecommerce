"use client";

import { VIEW_COOKIE, viewCookie, VIEWS } from "@/lib/viewAs";

/** Saves the choice for this browser session, then opens the business home fresh (the page in view may not be open to that role). */
function pick(businessId: string, value: string) {
  document.cookie = value
    ? `${VIEW_COOKIE}=${viewCookie(businessId, value)}; path=/; samesite=lax`
    : `${VIEW_COOKIE}=; path=/; max-age=0; samesite=lax`;
  // A full load on purpose: pages already opened as another role must not come back from the browser's memory.
  // eslint-disable-next-line @next/next/no-location-assign-relative-destination
  window.location.assign(`/b/${businessId}`);
}

/** Owner only: use this business the way each role does, without a second account. */
export function ViewAsSelect({ businessId, value }: { businessId: string; value: string }) {
  return (
    <label className="viewas small">
      View as
      <select value={value} onChange={(e) => pick(businessId, e.target.value)}>
        <option value="">Owner (you)</option>
        {VIEWS.map((v) => <option key={v.value} value={v.value}>{v.label}</option>)}
      </select>
    </label>
  );
}

export function ViewAsBanner({ businessId, label }: { businessId: string; label: string }) {
  return (
    <div className="notice sample-banner noprint" role="status">
      <span>
        <b>Viewing as {label}.</b> You see and can change only what this role can. Changes are saved for real, under your name.
      </span>
      <button type="button" className="btn small" onClick={() => pick(businessId, "")}>Back to Owner</button>
    </div>
  );
}
