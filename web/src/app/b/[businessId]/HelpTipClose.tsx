"use client";

import { useState, useTransition } from "react";
import { closeHelpTip } from "./help-tip-actions";
import type { TipPage } from "@/lib/helpTips";

export function CloseTipButton({ page }: { page: TipPage }) {
  const [pending, start] = useTransition();
  const [gone, setGone] = useState(false);
  return (
    <button type="button" className="btn small" aria-label="Close this tip" disabled={pending || gone} data-gone={gone || undefined}
      onClick={() => { setGone(true); start(() => closeHelpTip(page)); }}>
      Got it
    </button>
  );
}
