/**
 * Purchase invoice photo scan (owner 2027-01-01): photograph the
 * supplier invoice, AI extracts supplier + lines, owner reviews
 * every line on an editable screen, then the EXISTING purchase
 * draft+confirm path adds stock. Never silent stock add: a
 * misread qty/price/expiry is money. Missing batch/expiry/price
 * is flagged, never invented. Pure logic here.
 */
import { piecesPerStrip } from "@/lib/strip-pricing";
import { matchVisionMedicine, type VisionCandidate } from "@/lib/vision-scan";

export type InvoiceUnit = "strip" | "pcs" | "box" | "bottle" | "unknown";

export type ScannedInvoiceItem = {
  brand: string | null;
  strength: string | null;
  generic: string | null;
  company: string | null;
  form: string | null;
  qty: number | null;
  unit: InvoiceUnit;
  /** Pieces per strip/box as printed, when the invoice says. */
  packSize: number | null;
  batchNo: string | null;
  /** YYYY-MM-DD (last day of printed month when only MM/YY). */
  expiryDate: string | null;
  /** Purchase price per printed unit (per strip/pcs/box). */
  purchasePrice: number | null;
  /** MRP / selling price per printed unit, when printed. */
  sellingPrice: number | null;
  lineTotal: number | null;
  confidence: number;
};

export type ScannedInvoice = {
  supplierName: string | null;
  supplierPhone: string | null;
  invoiceNo: string | null;
  invoiceDate: string | null;
  items: ScannedInvoiceItem[];
  subtotal: number | null;
  discount: number | null;
  total: number | null;
  due: number | null;
  confidence: number;
};

export const INVOICE_SCAN_DAILY_CAP = 100;
export const INVOICE_SCAN_REREAD_DAILY_CAP = 15;
export const INVOICE_SCAN_MAX_PAGES = 4;

const num = (v: unknown): number | null => {
  if (v === null || v === undefined || v === "") return null;
  const n = typeof v === "number" ? v : Number(String(v).replace(/,/g, ""));
  return Number.isFinite(n) ? n : null;
};
const str = (v: unknown): string | null =>
  typeof v === "string" && v.trim() ? v.trim() : null;
const clamp01 = (v: unknown) => {
  const n = num(v);
  return n === null ? 0 : Math.min(1, Math.max(0, n));
};
const money = (v: unknown) => {
  const n = num(v);
  return n === null || n < 0 ? null : Math.round(n * 100) / 100;
};

function normUnit(v: unknown): InvoiceUnit {
  const u = String(v ?? "").toLowerCase();
  if (/strip|pata|blister/.test(u)) return "strip";
  if (/box|carton|pack/.test(u)) return "box";
  if (/bottle|vial|tube|jar/.test(u)) return "bottle";
  if (/pcs|piece|tab|cap|unit|nos|qty/.test(u)) return "pcs";
  return "unknown";
}

/** Normalise printed expiry: YYYY-MM-DD, MM/YYYY, MM/YY -> month end. */
export function normaliseExpiry(v: unknown): string | null {
  const s = str(v);
  if (!s) return null;
  const iso = s.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (iso) return s;
  const my = s.match(/^(\d{1,2})[/-](\d{2,4})$/);
  if (!my) return null;
  const month = Number(my[1]);
  let year = Number(my[2]);
  if (year < 100) year += 2000;
  if (month < 1 || month > 12) return null;
  const last = new Date(Date.UTC(year, month, 0)).getUTCDate();
  return `${year}-${String(month).padStart(2, "0")}-${last}`;
}

export function parseScannedInvoice(text: string): ScannedInvoice | null {
  const cleaned = text.replace(/```(?:json)?/gi, "").trim();
  const start = cleaned.indexOf("{");
  const end = cleaned.lastIndexOf("}");
  if (start < 0 || end <= start) return null;
  let raw: Record<string, unknown>;
  try {
    raw = JSON.parse(cleaned.slice(start, end + 1));
  } catch {
    return null;
  }
  const rawItems = Array.isArray(raw.items) ? raw.items : [];
  const items: ScannedInvoiceItem[] = rawItems
    .filter((i): i is Record<string, unknown> => !!i && typeof i === "object")
    .map((i) => ({
      brand: str(i.brand),
      strength: str(i.strength),
      generic: str(i.generic),
      company: str(i.company),
      form: str(i.form),
      qty: num(i.qty),
      unit: normUnit(i.unit),
      packSize: num(i.pack_size ?? i.packSize),
      batchNo: str(i.batch_no ?? i.batchNo),
      expiryDate: normaliseExpiry(i.expiry ?? i.expiry_date ?? i.expiryDate),
      purchasePrice: money(i.purchase_price ?? i.purchasePrice ?? i.rate),
      sellingPrice: money(i.selling_price ?? i.sellingPrice ?? i.mrp),
      lineTotal: money(i.line_total ?? i.lineTotal ?? i.amount),
      confidence: clamp01(i.confidence),
    }))
    .filter((i) => i.brand || i.qty !== null);
  if (items.length === 0 && !str(raw.invoice_no ?? raw.invoiceNo)) return null;
  return {
    supplierName: str(raw.supplier_name ?? raw.supplierName),
    supplierPhone: str(raw.supplier_phone ?? raw.supplierPhone),
    invoiceNo: str(raw.invoice_no ?? raw.invoiceNo),
    invoiceDate: str(raw.invoice_date ?? raw.invoiceDate),
    items,
    subtotal: money(raw.subtotal),
    discount: money(raw.discount),
    total: money(raw.total),
    due: money(raw.due),
    confidence: clamp01(raw.confidence),
  };
}

export function invoiceFromGeminiBody(body: unknown): ScannedInvoice | null {
  const text = (body as { candidates?: { content?: { parts?: { text?: string }[] } }[] })
    ?.candidates?.[0]?.content?.parts?.[0]?.text;
  return typeof text === "string" ? parseScannedInvoice(text) : null;
}

/** Merge pages: header from first page that has it, items appended. */
export function mergeScannedInvoices(pages: ScannedInvoice[]): ScannedInvoice {
  const first = <K extends keyof ScannedInvoice>(k: K) =>
    pages.find((p) => p[k] !== null && p[k] !== undefined)?.[k] ?? null;
  const last = <K extends keyof ScannedInvoice>(k: K) =>
    [...pages].reverse().find((p) => p[k] !== null && p[k] !== undefined)?.[k] ?? null;
  return {
    supplierName: first("supplierName"),
    supplierPhone: first("supplierPhone"),
    invoiceNo: first("invoiceNo"),
    invoiceDate: first("invoiceDate"),
    items: pages.flatMap((p) => p.items),
    subtotal: last("subtotal"),
    discount: last("discount"),
    total: last("total"),
    due: last("due"),
    confidence: pages.length ? Math.min(...pages.map((p) => p.confidence)) : 0,
  };
}

/**
 * Convert a printed line to stock pieces + per-piece prices.
 * strip/box need pieces-per-unit (printed pack_size first, then
 * the matched medicine's pack_size); without it conversion is
 * null and the review screen must ask — never guess.
 */
export function convertScannedLine(
  item: ScannedInvoiceItem,
  medicinePackSize: string | null | undefined,
): { pieces: number; purchasePerPiece: number | null; sellingPerPiece: number | null; perUnit: number } | null {
  if (item.qty === null || item.qty <= 0) return null;
  let perUnit = 1;
  if (item.unit === "strip" || item.unit === "box") {
    const printed = item.packSize && item.packSize > 1 ? Math.round(item.packSize) : null;
    perUnit = printed ?? piecesPerStrip(medicinePackSize) ?? 0;
    if (!perUnit) return null;
  }
  const per = (p: number | null) =>
    p === null ? null : Math.round((Math.round(p * 100) / perUnit)) / 100;
  return {
    pieces: Math.round(item.qty * perUnit),
    purchasePerPiece: per(item.purchasePrice),
    sellingPerPiece: per(item.sellingPrice),
    perUnit,
  };
}

/** Sum of printed line totals (or qty×rate), paisa. */
export function scannedLinesTotalPaisa(inv: ScannedInvoice): number {
  return inv.items.reduce((sum, i) => {
    const line = i.lineTotal ?? (i.qty !== null && i.purchasePrice !== null ? i.qty * i.purchasePrice : 0);
    return sum + Math.round(line * 100);
  }, 0);
}

/** Printed total vs lines: mismatch > ৳1 triggers stronger re-read. */
export function invoiceTotalsMismatch(inv: ScannedInvoice): boolean {
  if (inv.total === null) return false;
  const expected = Math.round(inv.total * 100) + Math.round((inv.discount ?? 0) * 100);
  return Math.abs(scannedLinesTotalPaisa(inv) - expected) > 100;
}

export function needsInvoiceReread(inv: ScannedInvoice): boolean {
  return inv.confidence < 0.8 || invoiceTotalsMismatch(inv) ||
    inv.items.some((i) => i.confidence < 0.7);
}

export type MissingField = "medicine" | "batch" | "expiry" | "qty" | "purchasePrice" | "sellingPrice" | "packSize";
export function missingFields(
  item: ScannedInvoiceItem,
  matched: boolean,
  medicinePackSize: string | null | undefined,
): MissingField[] {
  const out: MissingField[] = [];
  if (!matched && !item.brand) out.push("medicine");
  if (!item.batchNo) out.push("batch");
  if (!item.expiryDate) out.push("expiry");
  if (item.qty === null || item.qty <= 0) out.push("qty");
  if (item.purchasePrice === null) out.push("purchasePrice");
  if (item.sellingPrice === null) out.push("sellingPrice");
  if ((item.unit === "strip" || item.unit === "box") && !convertScannedLine(item, medicinePackSize)) out.push("packSize");
  return out;
}

const norm = (s: string | null | undefined) => (s ?? "").toLowerCase().replace(/[^a-z0-9]/g, "");
export function isDuplicateInvoice(
  existing: { invoiceNo: string; supplierName: string }[],
  invoiceNo: string | null,
  supplierName: string | null,
): boolean {
  if (!invoiceNo) return false;
  return existing.some(
    (e) => norm(e.invoiceNo) === norm(invoiceNo) &&
      (!supplierName || norm(e.supplierName) === norm(supplierName) ||
        norm(e.supplierName).includes(norm(supplierName)) ||
        norm(supplierName).includes(norm(e.supplierName))),
  );
}

export function matchScannedMedicine<T extends VisionCandidate & { packSize?: string | null }>(
  item: ScannedInvoiceItem,
  candidates: T[],
) {
  return matchVisionMedicine(
    { brand: item.brand, strength: item.strength, generic: item.generic, company: item.company, form: item.form,
      pocketsTotalVisible: null, pocketsEmptyOrTorn: null, pocketsUncertain: null,
      qtyRemaining: null, confidence: item.confidence, countConfidence: 0, reasoning: null },
    candidates,
  );
}

export const INVOICE_SCAN_PROMPT = `You are reading a Bangladeshi pharmacy supplier purchase invoice photo. Extract exactly what is printed; never invent missing values — use null.
Header: supplier_name, supplier_phone, invoice_no, invoice_date.
Each item line: brand, strength, generic, company, form (Tablet/Capsule/Syrup/...), qty (number as printed), unit (strip/pcs/box/bottle — as printed; "pata" means strip), pack_size (pieces per strip/box ONLY if printed, e.g. 10 from "10's" or "1x10"; else null), batch_no, expiry (as printed MM/YY or date), purchase_price (rate per printed unit), selling_price (MRP per printed unit if printed, else null), line_total, confidence 0-1.
Totals: subtotal, discount, total, due (null when not printed).
Bangla digits convert to English digits. Prices in taka as numbers without commas.
Return ONLY JSON: {supplier_name, supplier_phone, invoice_no, invoice_date, items:[...], subtotal, discount, total, due, confidence}.`;
