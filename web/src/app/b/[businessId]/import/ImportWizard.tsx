"use client";

import Link from "next/link";
import Papa from "papaparse";
import { useMemo, useState, useTransition } from "react";
import { loadSavedMapping, runImport, type ImportResult } from "./actions";
import {
  AD_PLATFORMS,
  guessMapping,
  headerKey,
  KINDS,
  ORDER_STATUSES,
  PAYMENT_DEFAULTS,
  SOURCES,
  STATUS_LABEL,
  statusWords,
  type ImportKind,
  type Mapping,
  type OrderStatus,
} from "@/lib/imports.ts";
import { assistMapping, type MoveInResult } from "@/lib/moveIn.ts";
import { exportGuides, suggestKind } from "@/lib/exportGuides.ts";

type Parsed = { fileName: string; headers: string[]; rows: unknown[][] };

const KIND_ORDER: ImportKind[] = ["orders", "settlement", "products", "ad_spend"];
const SAMPLES: Record<ImportKind, string> = {
  orders: "/samples/sample-orders.csv",
  settlement: "/samples/sample-courier-remittance.csv",
  products: "/samples/sample-products-costs.csv",
  ad_spend: "/samples/sample-meta-ad-spend.csv",
};

async function readFile(file: File): Promise<Parsed> {
  const name = file.name.toLowerCase();
  if (name.endsWith(".xlsx")) {
    const { readSheet } = await import("read-excel-file/browser");
    const data = (await readSheet(file)) as unknown[][];
    const [head = [], ...rows] = data;
    return { fileName: file.name, headers: head.map((h) => String(h ?? "").trim()), rows };
  }
  if (name.endsWith(".xls")) throw new Error("Old Excel files (.xls) are not supported. Open the file and save it as .xlsx or .csv.");
  const text = await file.text();
  const out = Papa.parse<string[]>(text.replace(/^﻿/, ""), { skipEmptyLines: "greedy" });
  if (out.errors.length && out.data.length === 0) throw new Error(out.errors[0].message);
  const [head = [], ...rows] = out.data;
  return { fileName: file.name, headers: head.map((h) => String(h ?? "").trim()), rows };
}

export function ImportWizard({ businessId, canImportAds, moveInOn = true }: { businessId: string; canImportAds: boolean; moveInOn?: boolean }) {
  const [how, setHow] = useState<MoveInResult["how"]>({});
  const [kind, setKind] = useState<ImportKind>("orders");
  const [source, setSource] = useState("shopee");
  const [reportName, setReportName] = useState("");
  const [platform, setPlatform] = useState("meta");
  const [defaultPayment, setDefaultPayment] = useState("cod");
  const [dayFirst, setDayFirst] = useState(false);
  const [parsed, setParsed] = useState<Parsed | null>(null);
  const [lastFile, setLastFile] = useState<File | null>(null);
  const [fields, setFields] = useState<Record<string, string>>({});
  const [statusValues, setStatusValues] = useState<Record<string, OrderStatus>>({});
  const [remembered, setRemembered] = useState(false);
  const [fileError, setFileError] = useState<string | null>(null);
  const [result, setResult] = useState<ImportResult | null>(null);
  const [pending, startTransition] = useTransition();

  const def = KINDS[kind];
  const kinds = KIND_ORDER.filter((k) => k !== "ad_spend" || canImportAds);
  const words = useMemo(
    () => (parsed && fields.status ? statusWords(parsed.headers, parsed.rows, fields.status) : []),
    [parsed, fields.status],
  );
  const missingRequired = def.fields.filter((f) => f.required && !fields[f.key]);
  const unknownWords = words.filter((w) => !statusValues[w.key] && !w.guess);
  const looksLike = parsed ? suggestKind(kind, parsed.headers) : null;
  const guides = exportGuides(kind, source, platform);

  function reset(nextKind?: ImportKind) {
    if (nextKind) setKind(nextKind);
    setParsed(null);
    setLastFile(null);
    setFields({});
    setStatusValues({});
    setResult(null);
    setFileError(null);
    setRemembered(false);
    setHow({});
  }

  async function onFile(file: File | undefined, forKind: ImportKind = kind) {
    setResult(null);
    setFileError(null);
    if (!file) return;
    try {
      const p = await readFile(file);
      if (p.headers.filter(Boolean).length === 0) throw new Error("The first row should have the column names.");
      if (p.rows.length === 0) throw new Error("The file has column names but no rows.");
      setParsed(p);
      setLastFile(file);
      const kind = forKind;
      const saved = await loadSavedMapping(businessId, kind, headerKey(p.headers));
      if (saved?.fields) {
        setFields(Object.fromEntries(Object.entries(saved.fields).filter(([, col]) => p.headers.includes(col))));
        setStatusValues(saved.statusValues ?? {});
        setRemembered(true);
        setHow({});
      } else if (moveInOn) {
        // Move-in Assistant: names, similar and Taglish names, then what the cells look like.
        const r = assistMapping(kind, p.headers, p.rows);
        setFields(r.fields);
        setHow(r.how);
        setStatusValues({});
        setRemembered(false);
      } else {
        setFields(guessMapping(kind, p.headers));
        setHow({});
        setStatusValues({});
        setRemembered(false);
      }
    } catch (e) {
      setParsed(null);
      setFileError(e instanceof Error ? e.message : "Could not read the file.");
    }
  }

  function submit() {
    if (!parsed) return;
    const used = [...new Set(Object.values(fields).filter(Boolean))];
    const idx = used.map((c) => parsed.headers.indexOf(c));
    // Send only the columns that are used, as plain values.
    const rows = parsed.rows.map((r) => idx.map((i) => {
      const v = r[i];
      return v instanceof Date ? v.toISOString().slice(0, 10) : v ?? null;
    }));
    // The host accepts about 4.5 MB per request; stop early with a clear message instead of a failed upload.
    if (new Blob([JSON.stringify(rows)]).size > 3_800_000) {
      setResult({ ok: false, error: "This file is too big to upload at once. Split it into smaller files (for example one per week) and upload each." });
      return;
    }
    const mapping: Mapping = { fields, statusValues };
    startTransition(async () => {
      try {
        const res = await runImport({
          businessId,
          kind,
          fileName: parsed.fileName,
          headerKey: headerKey(parsed.headers),
          columns: used,
          rows,
          mapping,
          options: {
            source: kind === "orders" ? source : kind === "settlement" ? reportName || parsed.fileName : undefined,
            platform: kind === "ad_spend" ? platform : undefined,
            defaultPayment,
            dayFirst,
          },
        });
        setResult(res);
      } catch {
        setResult({ ok: false, error: "The upload did not finish. If the file is very large, split it and try again." });
      }
    });
  }

  if (result?.ok) return <ResultView businessId={businessId} result={result} onAgain={() => reset()} />;

  return (
    <div className="stack">
      <div className="card stack">
        <h2>1. What are you uploading?</h2>
        <div className="tiles" role="group" aria-label="File type">
          {kinds.map((k) => (
            <button key={k} type="button" className="tile" aria-pressed={kind === k} onClick={() => reset(k)}>
              <b>{KINDS[k].title}</b>
              <span className="muted small">{KINDS[k].help}</span>
            </button>
          ))}
        </div>

        <div className="row" style={{ alignItems: "flex-end" }}>
          {kind === "orders" && (
            <>
              <div style={{ flex: "1 1 200px" }}>
                <label htmlFor="source">Where are these orders from?</label>
                <select id="source" value={source} onChange={(e) => setSource(e.target.value)}>
                  {SOURCES.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
                </select>
              </div>
              {!SOURCES.find((s) => s.value === source)?.marketplace && (
                <div style={{ flex: "1 1 240px" }}>
                  <label htmlFor="payment">If payment is blank, it was</label>
                  <select id="payment" value={defaultPayment} onChange={(e) => setDefaultPayment(e.target.value)}>
                    {PAYMENT_DEFAULTS.map((p) => <option key={p.value} value={p.value}>{p.label}</option>)}
                  </select>
                </div>
              )}
            </>
          )}
          {kind === "settlement" && (
            <div style={{ flex: "1 1 260px" }}>
              <label htmlFor="report">Report name (saved as proof)</label>
              <input id="report" type="text" value={reportName} maxLength={120}
                placeholder="e.g. J&T remittance Dec 10" onChange={(e) => setReportName(e.target.value)} />
            </div>
          )}
          {kind === "ad_spend" && (
            <div style={{ flex: "1 1 240px" }}>
              <label htmlFor="platform">Ad platform</label>
              <select id="platform" value={platform} onChange={(e) => setPlatform(e.target.value)}>
                {AD_PLATFORMS.map((p) => <option key={p.value} value={p.value}>{p.label}</option>)}
              </select>
            </div>
          )}
        </div>

        <div className="field">
          <label htmlFor="file">File (.csv or .xlsx)</label>
          <input id="file" type="file" accept=".csv,.xlsx,text/csv"
            onChange={(e) => onFile(e.target.files?.[0])} style={{ color: "var(--muted)" }} />
          <p className="small muted" style={{ marginTop: 6 }}>
            No file yet? <a href={SAMPLES[kind]} download>Download a sample {KINDS[kind].title.toLowerCase()} file</a> to try it.
          </p>
        </div>
        <details className="guide" open={!parsed}>
          <summary>How to get this file</summary>
          {guides.map((g) => (
            <div key={g.title} className="guide-block">
              <b>{g.title}</b>
              <ol>{g.steps.map((s) => <li key={s}>{s}</li>)}</ol>
              {g.note && <p className="small muted">{g.note}</p>}
            </div>
          ))}
          <p className="small muted">Menu names change sometimes. If you can&apos;t find a step, look for Export or Download.</p>
        </details>
        {fileError && <p className="notice error" role="alert">{fileError}</p>}
      </div>

      {parsed && (
        <div className="card stack">
          <div className="row between">
            <h2 style={{ margin: 0 }}>2. Match the columns</h2>
            <span className="small muted">{parsed.fileName} · {parsed.rows.length.toLocaleString()} rows</span>
          </div>
          {looksLike && (
            <div className="notice warn row between" role="alert">
              <span>
                This looks like a <b>{KINDS[looksLike].title.toLowerCase()}</b> file, not {KINDS[kind].title.toLowerCase()}.
              </span>
              {kinds.includes(looksLike) && lastFile && (
                <button type="button" className="btn small" onClick={() => {
                  const f = lastFile;
                  reset(looksLike);
                  void onFile(f, looksLike);
                }}>
                  Upload it as {KINDS[looksLike].title.toLowerCase()}
                </button>
              )}
            </div>
          )}
          {remembered ? (
            <p className="notice ok">We remembered how you matched this file last time. Check and continue.</p>
          ) : Object.keys(how).length > 0 ? (
            <p className="notice">
              <b>Move-in Assistant</b> matched {Object.keys(how).length} of {def.fields.length} columns
              {Object.values(how).some((h) => h.by !== "name") ? ", some by what the cells contain" : ""}. Check each one and fix any that are wrong.
              Next time, a file with the same columns is matched for you.
            </p>
          ) : (
            <p className="muted small">We guessed the columns. Fix any that are wrong. Next time, a file with the same columns is matched for you.</p>
          )}
          <div className="tablewrap">
            <table>
              <thead><tr><th>Verity needs</th><th>Column in your file</th><th>First row</th></tr></thead>
              <tbody>
                {def.fields.map((f) => {
                  const col = fields[f.key] ?? "";
                  const sample = col ? parsed.rows[0]?.[parsed.headers.indexOf(col)] : undefined;
                  return (
                    <tr key={f.key}>
                      <td>
                        {f.label} {f.required && <span className="pill brand">required</span>}
                        {f.help && <div className="small muted">{f.help}</div>}
                      </td>
                      <td style={{ minWidth: 200 }}>
                        <select aria-label={f.label} value={col}
                          onChange={(e) => {
                            const v = e.target.value;
                            setFields((m) => ({ ...m, [f.key]: v }));
                            setHow((h) => Object.fromEntries(Object.entries(h).filter(([k]) => k !== f.key)));
                          }}>
                          <option value="">— not in this file —</option>
                          {parsed.headers.map((h, i) => h && <option key={`${h}-${i}`} value={h}>{h}</option>)}
                        </select>
                        {how[f.key] && how[f.key].by !== "name" && col === fields[f.key] && (
                          <div className="small muted" style={{ marginTop: 4 }}>Matched because {how[f.key].why}.</div>
                        )}
                      </td>
                      <td className="small muted" style={{ maxWidth: 220, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                        {sample instanceof Date ? sample.toISOString().slice(0, 10) : String(sample ?? "")}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          {def.fields.some((f) => f.type === "date") && (
            <label className="check">
              <input type="checkbox" checked={dayFirst} onChange={(e) => setDayFirst(e.target.checked)} />
              Dates like 01/12/2026 mean 1 December (day first)
            </label>
          )}

          {words.length > 0 && (
            <div className="stack">
              <h3>What do these status words mean?</h3>
              <div className="tablewrap">
                <table>
                  <thead><tr><th>In your file</th><th>Rows</th><th>Means</th></tr></thead>
                  <tbody>
                    {words.map((w) => (
                      <tr key={w.key}>
                        <td>{w.word}</td>
                        <td className="muted small">{w.count}</td>
                        <td>
                          <select aria-label={`Status for ${w.word}`} value={statusValues[w.key] ?? w.guess ?? ""}
                            onChange={(e) => setStatusValues((m) => ({ ...m, [w.key]: e.target.value as OrderStatus }))}>
                            <option value="">Choose…</option>
                            {ORDER_STATUSES.map((s) => <option key={s} value={s}>{STATUS_LABEL[s]}</option>)}
                          </select>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {missingRequired.length > 0 && (
            <p className="notice warn">Choose a column for: {missingRequired.map((f) => f.label).join(", ")}.</p>
          )}
          {unknownWords.length > 0 && (
            <p className="notice warn">Choose what {unknownWords.map((w) => `"${w.word}"`).join(", ")} means, or those rows will be skipped.</p>
          )}
          {result && !result.ok && <p className="notice error" role="alert">{result.error}</p>}
          <div>
            <button type="button" className="btn pri" disabled={pending || missingRequired.length > 0} onClick={submit}>
              {pending ? "Saving…" : `Import ${parsed.rows.length.toLocaleString()} rows`}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

const SUMMARY_LABEL: Record<string, string> = {
  orders_created: "New orders",
  orders_updated: "Orders updated",
  lines: "Order lines",
  products_created: "New products",
  matched: "Orders matched",
  settled: "Marked as paid out",
  created: "Added",
  updated: "Updated",
};

function ResultView({ businessId, result, onAgain }: { businessId: string; result: Extract<ImportResult, { ok: true }>; onAgain: () => void }) {
  const base = `/b/${businessId}`;
  return (
    <div className="card stack">
      <h2>{result.errors.length ? "Imported, with some rows skipped" : "Imported"} ✓</h2>
      <div className="grid">
        {Object.entries(result.summary).map(([k, v]) => (
          <div key={k}>
            <div className="small muted">{SUMMARY_LABEL[k] ?? k}</div>
            <div style={{ fontSize: 24, fontWeight: 600 }}>{v.toLocaleString()}</div>
          </div>
        ))}
        <div>
          <div className="small muted">Skipped</div>
          <div style={{ fontSize: 24, fontWeight: 600 }} className={result.errors.length ? "bad" : undefined}>{result.errors.length}</div>
        </div>
      </div>
      {result.errors.length > 0 && (
        <div className="tablewrap">
          <table>
            <thead><tr><th>Row</th><th>Order / item</th><th>Why it was skipped</th></tr></thead>
            <tbody>
              {result.errors.slice(0, 100).map((e, i) => (
                <tr key={i}><td>{e.row}</td><td>{e.ref ?? ""}</td><td>{e.message}</td></tr>
              ))}
            </tbody>
          </table>
          {result.errors.length > 100 && <p className="small muted">Showing the first 100.</p>}
        </div>
      )}
      <div className="row">
        <Link className="btn pri" href={base}>See profit</Link>
        <Link className="btn" href={`${base}/orders`}>See orders</Link>
        <button type="button" className="btn" onClick={onAgain}>Upload another file</button>
      </div>
    </div>
  );
}
