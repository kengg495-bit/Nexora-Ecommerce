"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { loadSampleShop, removeSampleShop } from "./sample-actions";

/** "Try with a sample shop" on an empty business. Opens the Profit Leak Audit when done. */
export function TrySampleButton({ businessId }: { businessId: string }) {
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const router = useRouter();
  return (
    <>
      <button type="button" className="btn" disabled={pending}
        onClick={() => start(async () => {
          setError(null);
          const r = await loadSampleShop(businessId);
          if (r.ok) router.push(`/b/${businessId}/audit`);
          else setError(r.error);
        })}>
        {pending ? "Loading the sample shop…" : "Try with a sample shop"}
      </button>
      {error && <p className="notice error" role="alert">{error}</p>}
    </>
  );
}

/** The banner shown while sample data is in the business. */
export function SampleBanner({ businessId, canRemove }: { businessId: string; canRemove: boolean }) {
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const router = useRouter();
  return (
    <div className="notice warn sample-banner noprint" role="status">
      <span>
        <b>Sample shop.</b> These orders, products and reports are made up, so you can see how Verity works.
        {canRemove ? " Remove them before you upload your own." : ""}
      </span>
      {canRemove && (
        <button type="button" className="btn small" disabled={pending}
          onClick={() => start(async () => {
            setError(null);
            const r = await removeSampleShop(businessId);
            if (r.ok) router.push(`/b/${businessId}`);
            else setError(r.error);
          })}>
          {pending ? "Removing…" : "Remove sample data"}
        </button>
      )}
      {error && <span className="bad small" role="alert">{error}</span>}
    </div>
  );
}
