"use client";

import { useTransition } from "react";
import { hideChecklist } from "./checklist-actions";

export function HideChecklistButton({ businessId }: { businessId: string }) {
  const [pending, start] = useTransition();
  return (
    <button type="button" className="btn small" disabled={pending} onClick={() => start(() => hideChecklist(businessId))}>
      Hide
    </button>
  );
}
