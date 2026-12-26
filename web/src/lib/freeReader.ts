// The free order reader: plain rules, no AI and no server. Runs in the browser on text from a
// pasted chat and from screenshots (read by tesseract.js). It knows the usual shapes of Filipino
// order messages and GCash / Maya / bank receipts. A person always checks the result.
import { emptyDraft, emptyItem, normalizePhone, type Draft, type ProductOption } from "./encode.ts";

export type FreeReadResult = { draft: Draft; warnings: string[]; paid: string; reference: string };

const PROVINCES = [
  "Abra", "Agusan del Norte", "Agusan del Sur", "Aklan", "Albay", "Antique", "Apayao", "Aurora", "Basilan", "Bataan",
  "Batanes", "Batangas", "Benguet", "Biliran", "Bohol", "Bukidnon", "Bulacan", "Cagayan", "Camarines Norte",
  "Camarines Sur", "Camiguin", "Capiz", "Catanduanes", "Cavite", "Cebu", "Cotabato", "Davao de Oro", "Davao del Norte",
  "Davao del Sur", "Davao Occidental", "Davao Oriental", "Dinagat Islands", "Eastern Samar", "Guimaras", "Ifugao",
  "Ilocos Norte", "Ilocos Sur", "Iloilo", "Isabela", "Kalinga", "La Union", "Laguna", "Lanao del Norte", "Lanao del Sur",
  "Leyte", "Maguindanao", "Marinduque", "Masbate", "Metro Manila", "Misamis Occidental", "Misamis Oriental",
  "Mountain Province", "Negros Occidental", "Negros Oriental", "Northern Samar", "Nueva Ecija", "Nueva Vizcaya",
  "Occidental Mindoro", "Oriental Mindoro", "Palawan", "Pampanga", "Pangasinan", "Quezon", "Quirino", "Rizal", "Romblon",
  "Samar", "Sarangani", "Siquijor", "Sorsogon", "South Cotabato", "Southern Leyte", "Sultan Kudarat", "Sulu",
  "Surigao del Norte", "Surigao del Sur", "Tarlac", "Tawi-Tawi", "Zambales", "Zamboanga del Norte",
  "Zamboanga del Sur", "Zamboanga Sibugay", "NCR",
];
const NCR = [
  "Caloocan", "Las Piñas", "Las Pinas", "Makati", "Malabon", "Mandaluyong", "Manila", "Marikina", "Muntinlupa",
  "Navotas", "Parañaque", "Paranaque", "Pasay", "Pasig", "Pateros", "Quezon City", "San Juan", "Taguig", "Valenzuela",
];
const CITIES = [
  ...NCR, "Antipolo", "Cainta", "Taytay", "Rodriguez", "San Mateo", "Bacoor", "Imus", "Dasmariñas", "Dasmarinas",
  "General Trias", "Calamba", "Santa Rosa", "Biñan", "Binan", "San Pedro", "Cabuyao", "Lucena", "Batangas City", "Lipa",
  "Tanauan", "Malolos", "Meycauayan", "San Jose del Monte", "Marilao", "Angeles", "San Fernando", "Mabalacat",
  "Tarlac City", "Olongapo", "Cabanatuan", "Dagupan", "Baguio", "Cebu City", "Mandaue", "Lapu-Lapu", "Talisay",
  "Davao City", "Tagum", "Iloilo City", "Bacolod", "Cagayan de Oro", "Iligan", "Zamboanga City", "General Santos",
  "Butuan", "Tacloban", "Ormoc", "Legazpi", "Naga", "Puerto Princesa", "Dumaguete", "Roxas City", "Koronadal",
];

const TAGALOG_NUM: Record<string, number> = {
  isa: 1, isang: 1, dalawa: 2, dalawang: 2, tatlo: 3, tatlong: 3, apat: 4, "apat na": 4, lima: 5, limang: 5,
  anim: 6, "anim na": 6, pito: 7, pitong: 7, walo: 8, walong: 8, siyam: 9, "siyam na": 9, sampu: 10, sampung: 10,
  one: 1, two: 2, three: 3, four: 4, five: 5, six: 6,
};

const PHONE_RE = /(?:\+?63|0)?[\s-]?9\d{2}[\s-]?\d{3}[\s-]?\d{4}\b/g;
const ADDRESS_HINT = /\b(st\.?|street|ave\.?|avenue|rd\.?|road|brgy\.?|barangay|bgy\.?|purok|blk\.?|block|lot|phase|subd\.?|subdivision|village|vill\.?|zone|sitio|bldg\.?|building|unit|floor|compound|homes|hts\.?|heights|ext\.?|extension)\b|#\s?\d/i;
const LABEL_RE = /^\s*(name|pangalan|full name|recipient|receiver|contact(?: no\.?| number)?|cp(?: no\.?)?|cel(?:l)?(?:phone)?(?: no\.?)?|mobile(?: no\.?)?|number|phone|address|addr|complete address|city|municipality|province|prov|barangay|brgy|landmark|note|notes|order|orders|item|items|payment|mop|mode of payment)\s*[:=\-–]\s*(.+)$/i;
const MONEY_RE = /(?:₱|php|p)\s?([0-9][0-9,]*(?:\.\d{1,2})?)/gi;

const clean = (s: string) => s.replace(/\s+/g, " ").replace(/^[\s,.;:-]+|[\s,.;:-]+$/g, "").trim();
const pesos = (s: string) => {
  const n = Number(s.replace(/,/g, ""));
  return Number.isFinite(n) ? n.toFixed(2) : "";
};
const lower = (s: string) => s.toLowerCase();

function findPlace(parts: string[], list: string[]) {
  for (const p of parts) {
    const hit = list.find((x) => lower(p) === lower(x) || lower(p) === lower(`${x} City`) || lower(p) === lower(`City of ${x}`));
    if (hit) return { part: p, name: hit };
  }
  return null;
}

/** The place a text ends with: "Brgy Uno Pasig City" -> "Pasig". Never the name right after "Brgy" or "Purok". */
function placeAtEnd(text: string, list: string[]) {
  const t = lower(text).replace(/ city$/, "");
  for (const name of [...list].sort((a, b) => b.length - a.length)) {
    const n = lower(name).replace(/ city$/, "");
    if (t === n) return { name, rest: "" };
    if (!t.endsWith(` ${n}`)) continue;
    const rest = clean(text.slice(0, t.length - n.length)).replace(/(^|\s)city of$/i, "").trim();
    if (!/(^|\s)(brgy|barangay|bgy|purok|sitio|zone|subd|village|sto|sta|santo|santa|san)\.?$/i.test(rest)) return { name, rest };
  }
  return null;
}

/**
 * "12 Rosas St, Brgy Uno, Pasig City" -> the street part, the city and the province, read from the end:
 * a barangay may share its name with a city or a province. "" for what it does not know; a person checks it.
 */
export function splitAddress(full: string) {
  let parts = full.replace(/[\s,]+(philippines|ph)[\s,.]*$/i, "").replace(/\bq\.?c\b\.?(?=[\s,]*(\d{4})?[\s,]*((metro manila|ncr)[\s,]*(\d{4})?)?[\s,.]*$)/i, "Quezon City").split(",").map(clean).filter(Boolean);
  let zip = "";
  const takeZip = () => {
    const m = (parts.at(-1) ?? "").match(/^(.*?)\s*\b(\d{4})$/);
    if (!m || zip || (parts.length === 1 && !m[1])) return;
    zip = m[2];
    parts = [...parts.slice(0, -1), m[1]].filter(Boolean);
  };
  takeZip();
  const take = (list: string[]) => {
    const hit = placeAtEnd(parts.at(-1) ?? "", list);
    if (hit) parts = [...parts.slice(0, -1), hit.rest].filter(Boolean);
    return hit?.name ?? "";
  };
  let province = / city$/i.test(parts.at(-1) ?? "") ? "" : take(PROVINCES);
  takeZip();
  let city = take(CITIES);
  if (!city && parts.length > 1 && / city$/i.test(parts.at(-1) ?? "")) city = parts.pop() ?? "";
  if (province === "NCR" || (!province && NCR.some((n) => lower(n) === lower(city)))) province = "Metro Manila";
  const street = parts.join(", ");
  return { address: [street || clean(full), street && zip].filter(Boolean).join(" "), city, province };
}

/** Reads one order from chat text (and OCR text of screenshots). Never guesses a value it cannot see. */
export function freeReadOrder(text: string, products: ProductOption[]): FreeReadResult {
  const draft = emptyDraft();
  const warnings: string[] = [];
  const lines = text.split(/\r?\n/).map((l) => l.replace(/\u00a0/g, " ").trim()).filter(Boolean);
  const all = lines.join("\n");
  const low = lower(all);
  const labeled: Record<string, string> = {};
  for (const l of lines) {
    const m = l.match(LABEL_RE);
    if (m) labeled[lower(m[1]).replace(/\s.*$/, "")] ??= clean(m[2]);
  }

  // Phone numbers
  const phones = [...new Set((all.match(PHONE_RE) ?? []).map((p) => normalizePhone(p)).filter((p) => /^09\d{9}$/.test(p)))];
  draft.customer_phone = phones[0] ?? "";
  if (phones.length > 1) warnings.push(`More than one phone number: ${phones.join(", ")}. Check which one is the buyer's.`);

  // Payment, receipt amount and reference number
  const receipt = /\b(gcash|maya|paymaya|instapay|pesonet|bdo|bpi|unionbank|metrobank|landbank|ref(?:erence)?\.?\s*(?:no|number|#)|sent via|you have sent|successfully sent|transfer)/i.test(all);
  const ref = all.match(/ref(?:erence)?\.?\s*(?:no\.?|number|#)?\s*[:.]?\s*([0-9][0-9 ]{7,22}[0-9])/i);
  let paid = "";
  if (receipt) {
    const amt = all.match(/(?:amount|total amount|amount sent|you have sent|sent)\D{0,12}?(?:₱|php|p)?\s?([0-9][0-9,]*(?:\.\d{1,2})?)/i);
    const money = [...all.matchAll(MONEY_RE)].map((m) => Number(m[1].replace(/,/g, ""))).filter((n) => n > 0);
    paid = amt ? pesos(amt[1]) : money.length ? Math.max(...money).toFixed(2) : "";
  }
  if (/\b(cod|cash on delivery)\b/i.test(all)) draft.payment = "cod";
  else if (/\b(cop|cash on pick ?up|pick ?up (?:and|&) pay)\b/i.test(all)) draft.payment = "cop";
  else if (receipt || /\b(bayad na|paid na|paid already|nag ?bayad|sent na|transferred)\b/i.test(all)) draft.payment = "prepaid";
  if (draft.payment === "cod" && receipt) warnings.push("The chat says COD but there is also a payment receipt. Check the payment type.");

  // Address, city and province
  let address = labeled.address ?? labeled.addr ?? labeled.complete ?? "";
  if (!address) {
    const idx = lines.findIndex((l) => ADDRESS_HINT.test(l) && !l.match(PHONE_RE));
    if (idx >= 0) {
      address = lines[idx];
      // A next line that is only "City, Province" belongs to the address.
      const next = lines[idx + 1];
      if (next && !next.match(PHONE_RE) && findPlace(next.split(",").map(clean), [...CITIES, ...PROVINCES])) address += `, ${next}`;
    }
  }
  const parts = address.split(",").map(clean).filter(Boolean);
  let city = labeled.city ?? labeled.municipality ?? "";
  let cityPart = "";
  if (!city) {
    const named = parts.find((p) => / city$/i.test(p));
    const c = findPlace(parts, CITIES) ?? (named ? { part: named, name: named } : null);
    city = c?.name ?? "";
    cityPart = c?.part ?? "";
  }
  // "Quezon City" is a city, not Quezon province: never read the city's own part as the province.
  const prov = labeled.province ?? labeled.prov ?? findPlace(parts.filter((p) => p !== cityPart), PROVINCES)?.name ?? "";
  if (city || prov) {
    const drop = new Set([lower(city), lower(`${city} City`), lower(`City of ${city}`), lower(prov)]);
    address = parts.filter((p) => !drop.has(lower(p))).join(", ");
  }
  draft.address = clean(address);
  draft.city = city;
  draft.province = prov === "NCR" ? "Metro Manila" : prov || (NCR.some((n) => lower(n) === lower(city)) ? "Metro Manila" : "");
  if (draft.address && !/\b(brgy|barangay|bgy)\b/i.test(draft.address + " " + all)) warnings.push("The address has no barangay.");
  if (!draft.address) warnings.push("No address found. Ask the buyer for the complete address.");

  // Name: a label, or the words on the phone's line, or the line just above the phone.
  let name = labeled.name ?? labeled.pangalan ?? labeled.full ?? labeled.recipient ?? labeled.receiver ?? "";
  if (!name && draft.customer_phone) {
    const i = lines.findIndex((l) => l.match(PHONE_RE));
    const rest = clean(lines[i].replace(PHONE_RE, "").replace(/\b(cp|cel|contact|no\.?|number|mobile|phone)\b[:.]?/gi, ""));
    const looksLikeName = (s: string) => /^[A-Za-zÑñ.'\- ]{3,60}$/.test(s) && s.split(" ").length >= 2 && s.split(" ").length <= 5 && !ADDRESS_HINT.test(s);
    if (looksLikeName(rest)) name = rest;
    else if (i > 0 && looksLikeName(clean(lines[i - 1]))) name = clean(lines[i - 1]);
  }
  draft.customer_name = name;
  if (!name) warnings.push("No buyer name found.");

  // Items: lines that name a product, with the quantity on the same line.
  const used = new Set<string>();
  const items = [];
  const qtyOf = (l: string) => {
    const m = l.match(/(\d{1,3})\s*(?:pcs?|pieces?|x\b|bots?|bottles?|box(?:es)?|sets?|packs?|order)/i)
      ?? l.match(/\bx\s*(\d{1,3})\b/i) ?? l.match(/^\s*(\d{1,3})\s+[A-Za-z]/) ?? l.match(/\b(\d{1,3})\s+(?=[A-Za-z])/);
    if (m) return Number(m[1]);
    const t = Object.keys(TAGALOG_NUM).find((w) => new RegExp(`\\b${w}\\b`, "i").test(l));
    return t ? TAGALOG_NUM[t] : 1;
  };
  for (const l of lines) {
    if (l.match(PHONE_RE) || (ADDRESS_HINT.test(l) && !/\b(order|pcs?|x\d)\b/i.test(l))) continue;
    const lw = new Set(lower(l).replace(/[^a-z0-9ñ]+/g, " ").split(" ").filter(Boolean));
    for (const p of products) {
      if (used.has(p.id)) continue;
      const pw = lower(p.name).replace(/[^a-z0-9ñ]+/g, " ").split(" ").filter((w) => w.length > 1 && !/^\d+(ml|g|pcs|pc|pack)?$/.test(w));
      const hit = (p.sku && lw.has(lower(p.sku))) || (pw.length > 0 && pw.filter((w) => lw.has(w)).length / pw.length >= 0.6);
      if (hit) {
        used.add(p.id);
        items.push({ product_id: p.id, product: p.name, qty: String(Math.max(1, Math.min(999, qtyOf(l)))), price: (p.price / 100).toFixed(2) });
      }
    }
  }
  draft.items = items.length ? items : [emptyItem()];
  if (!items.length) warnings.push("No product from your list was found. Pick the items below.");

  // Shipping fee and notes
  const sf = all.match(/\b(?:sf|s\.f\.|shipping(?: fee)?|delivery fee)\s*[:=]?\s*(?:₱|php|p)?\s?([0-9][0-9,]*(?:\.\d{1,2})?)/i);
  if (sf) draft.shipping_fee = pesos(sf[1]);
  const noteLines = lines.filter((l) => /\b(call|text|tawag|pakitawag|before|landmark|near|tapat|katabi|deliver after|after \d|morning|afternoon|gate)\b/i.test(l) && !l.match(PHONE_RE));
  draft.notes = [labeled.landmark ? `Landmark: ${labeled.landmark}` : "", labeled.note ?? labeled.notes ?? "", ...noteLines.filter((l) => !l.includes(labeled.landmark ?? "\u0000"))]
    .filter(Boolean).filter((v, i, a) => a.indexOf(v) === i).join(" · ").slice(0, 1000);
  const reference = ref ? ref[1].replace(/\s/g, "") : "";
  if (reference) draft.notes = [draft.notes, `Payment ref ${reference}`].filter(Boolean).join(" · ");

  // Channel hints from screenshots
  if (/\bshopee\b/.test(low)) draft.channel = "shopee";
  else if (/\blazada\b/.test(low)) draft.channel = "lazada";
  else if (/\btiktok\b/.test(low)) draft.channel = "tiktok";
  else if (/\binstagram\b/.test(low)) draft.channel = "instagram";

  warnings.unshift("Filled in by the free reader (no AI). Check every field before saving.");
  return { draft, warnings, paid, reference };
}
