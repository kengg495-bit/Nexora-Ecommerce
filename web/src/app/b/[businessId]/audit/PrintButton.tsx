"use client";

/** Opens the browser's print dialog, where the owner can also "Save as PDF". */
export function PrintButton() {
  return (
    <button type="button" className="btn noprint" onClick={() => window.print()}>
      Print or save as PDF
    </button>
  );
}
