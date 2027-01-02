"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Camera, CircleAlert, Loader2, Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { PremiumSelect } from "@/components/ui/premium-select";
import { ExpiryMonthYearField } from "@/components/inventory/expiry-month-year-field";
import { useLanguage } from "@/lib/i18n/language-context";
import { formatBDT } from "@/lib/money";
import { medicineDisplayName } from "@/lib/search";
import {
  convertScannedLine, matchScannedMedicine, missingFields,
  type ScannedInvoice, type ScannedInvoiceItem,
} from "@/lib/invoice-scan";
import { confirmScannedPurchaseAction, scanPurchaseInvoiceAction } from "@/lib/server/invoice-scan-actions";
import { takePendingInvoicePages } from "@/lib/invoice-scan-handoff";
import type { BranchRow, MedicineRow, SupplierRow } from "@/lib/supabase/database.types";

/**
 * Purchase invoice scan (owner 2027-01-01): photo(s) of the
 * supplier invoice -> items read -> editable review -> confirm
 * adds stock through the existing purchase path. Nothing is
 * saved before confirm; cancel discards; photo never stored.
 */
type Row = {
  item: ScannedInvoiceItem;
  medicineId: string; // "" = create new from scanned name
  batchNo: string; expiryDate: string;
  quantity: string; purchasePrice: string; sellingPrice: string;
};

async function downscale(file: File): Promise<Blob> {
  // Always re-encode to a bounded JPEG: a raw phone photo can
  // exceed the server-action body limit or arrive in a format
  // the reader rejects, which made scan fail before reading.
  try {
    const bmp = await createImageBitmap(file).catch(async () => {
      const url = URL.createObjectURL(file);
      try {
        const img = new Image();
        await new Promise<void>((res, rej) => { img.onload = () => res(); img.onerror = () => rej(new Error("decode")); img.src = url; });
        return img;
      } finally { setTimeout(() => URL.revokeObjectURL(url), 1000); }
    });
    const w = "width" in bmp ? bmp.width : 0;
    const h = "height" in bmp ? bmp.height : 0;
    if (!w || !h) return file;
    for (const [max, q] of [[1600, 0.85], [1280, 0.78], [1024, 0.7]] as const) {
      const scale = Math.min(1, max / Math.max(w, h));
      const canvas = document.createElement("canvas");
      canvas.width = Math.round(w * scale);
      canvas.height = Math.round(h * scale);
      canvas.getContext("2d")?.drawImage(bmp as CanvasImageSource, 0, 0, canvas.width, canvas.height);
      const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, "image/jpeg", q));
      if (blob && blob.size < 900_000) return blob;
      if (blob && max === 1024) return blob;
    }
    return file;
  } catch { return file; }
}

export function InvoiceScan({ suppliers, branches, medicines }: {
  suppliers: SupplierRow[]; branches: BranchRow[]; medicines: MedicineRow[];
}) {
  const { t, locale } = useLanguage();
  const p = t.purchases;
  const router = useRouter();
  const fileRef = useRef<HTMLInputElement>(null);
  const [pages, setPages] = useState<File[]>([]);
  const [invoice, setInvoice] = useState<ScannedInvoice | null>(null);
  const [duplicate, setDuplicate] = useState(false);
  const [force, setForce] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [rows, setRows] = useState<Row[]>([]);
  const [supplierId, setSupplierId] = useState("");
  const [branchId, setBranchId] = useState(branches.find((b) => b.is_default)?.id ?? branches[0]?.id ?? "");
  const [invoiceNo, setInvoiceNo] = useState("");
  const [invoiceTotal, setInvoiceTotal] = useState("");
  const [pending, start] = useTransition();

  // Photos captured in the Purchases-page camera dialog arrive
  // here for review; read them at once. Direct visits find
  // nothing pending and use the capture button below.
  const pendingChecked = useRef(false);
  useEffect(() => {
    if (pendingChecked.current) return;
    pendingChecked.current = true;
    const files = takePendingInvoicePages();
    if (files.length) {
      start(() => {
        setPages(files);
        void scan(files);
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const candidates = medicines.map((m) => ({
    ...m, id: m.id, brandName: m.brand_name, strength: m.strength,
    genericName: m.generic_name, manufacturer: m.manufacturer,
    dosageForm: m.dosage_form, packSize: m.pack_size,
  }));

  function buildRows(inv: ScannedInvoice): Row[] {
    return inv.items.map((item) => {
      const match = matchScannedMedicine(item, candidates);
      const med = match?.clear ? match.entry : null;
      const conv = convertScannedLine(item, med?.pack_size);
      return {
        item, medicineId: med?.id ?? "",
        batchNo: item.batchNo ?? "", expiryDate: item.expiryDate ?? "",
        quantity: conv ? String(conv.pieces) : item.qty ? String(item.qty) : "",
        purchasePrice: conv?.purchasePerPiece != null ? String(conv.purchasePerPiece)
          : item.purchasePrice != null ? String(item.purchasePrice) : "",
        sellingPrice: conv?.sellingPerPiece != null ? String(conv.sellingPerPiece)
          : item.sellingPrice != null ? String(item.sellingPrice)
          : item.purchasePrice != null ? String(item.purchasePrice) : "",
      };
    });
  }

  async function scan(files: File[]) {
    setError(null);
    const fd = new FormData();
    for (const f of files.slice(0, 4)) {
      const small = await downscale(f);
      fd.append("image", new File([small], "invoice.jpg", { type: "image/jpeg" }));
    }
    let result = await scanPurchaseInvoiceAction(fd).catch(() => ({ ok: false as const, code: "failed" as const }));
    if (!result.ok && result.code === "failed") {
      // One automatic retry: a lost response / transient reader
      // error should not make the owner photograph again.
      result = await scanPurchaseInvoiceAction(fd).catch(() => ({ ok: false as const, code: "failed" as const }));
    }
    if (!result.ok) {
      setError(result.code === "not_configured" ? p.scanNotConfigured
        : result.code === "quota" || result.code === "daily_cap" ? p.scanQuota
        : result.code === "unreadable" ? p.scanUnreadable : p.scanFailed);
      return;
    }
    const inv = result.invoice;
    setInvoice(inv); setDuplicate(result.duplicate); setForce(false);
    setRows(buildRows(inv));
    setInvoiceNo(inv.invoiceNo ?? "");
    setInvoiceTotal(inv.total != null ? String(inv.total) : "");
    const sup = suppliers.find((s) => inv.supplierName &&
      s.name.toLowerCase().includes(inv.supplierName.toLowerCase().slice(0, 6)));
    setSupplierId(sup?.id ?? "");
  }

  const linesTotal = rows.reduce((s, r) => s + (Number(r.quantity) || 0) * (Number(r.purchasePrice) || 0), 0);
  const rowMissing = (r: Row) => {
    const med = medicines.find((m) => m.id === r.medicineId);
    const miss = missingFields({ ...r.item, batchNo: r.batchNo || null, expiryDate: r.expiryDate || null,
      qty: Number(r.quantity) || null, purchasePrice: r.purchasePrice === "" ? null : Number(r.purchasePrice),
      sellingPrice: r.sellingPrice === "" ? null : Number(r.sellingPrice), unit: "pcs" },
      Boolean(med), med?.pack_size);
    return miss;
  };
  const canConfirm = invoice && rows.length > 0 && invoiceNo.trim() && branchId &&
    (supplierId || invoice.supplierName) && rows.every((r) => rowMissing(r).length === 0) &&
    (!duplicate || force);

  function confirm() {
    if (!invoice) return;
    start(async () => {
      const result = await confirmScannedPurchaseAction({
        supplierId: supplierId || null,
        newSupplier: supplierId ? null : { name: invoice.supplierName ?? "", phone: invoice.supplierPhone },
        branchId, invoiceNo, invoiceTotal: invoiceTotal === "" ? null : Number(invoiceTotal),
        forceDuplicate: force,
        items: rows.map((r) => ({
          medicineId: r.medicineId || null,
          newMedicine: r.medicineId ? null : {
            brand: r.item.brand ?? "", strength: r.item.strength, generic: r.item.generic,
            company: r.item.company, form: r.item.form, packSize: r.item.packSize ? Math.round(r.item.packSize) : null,
          },
          batchNo: r.batchNo, expiryDate: r.expiryDate,
          quantity: Number(r.quantity), purchasePrice: Number(r.purchasePrice),
          sellingPrice: Number(r.sellingPrice),
        })),
      }).catch(() => null);
      if (!result) { setError(p.scanFailed); return; }
      if (!result.ok) { setError(result.error); if (result.purchaseId) router.push(`/purchases/${result.purchaseId}`); return; }
      router.push(result.purchaseId ? `/purchases/${result.purchaseId}` : "/purchases");
    });
  }

  if (!invoice) {
    return (
      <div className="flex flex-col gap-4">
        <p className="text-sm text-muted-foreground">{p.scanInvoiceHint}</p>
        {error ? <div role="alert" className="flex gap-2 rounded-xl border border-destructive/30 bg-destructive/10 p-3 text-sm text-destructive"><CircleAlert className="mt-0.5 size-4 shrink-0" />{error}</div> : null}
        <input ref={fileRef} type="file" accept="image/*" capture="environment" multiple className="hidden"
          onChange={(e) => { const f = [...(e.target.files ?? [])]; if (f.length) { setPages(f); start(() => scan(f)); } }} />
        <Button type="button" className="h-12" disabled={pending} onClick={() => fileRef.current?.click()}>
          {pending ? <Loader2 className="size-4 animate-spin" /> : <Camera className="size-4" />}
          {pending ? p.scanReading : p.scanTakePhoto}
        </Button>
        {pages.length ? <p className="text-xs text-muted-foreground">{p.scanPages.replace("{n}", String(pages.length))}</p> : null}
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      <div>
        <h3 className="text-base font-semibold">{p.scanReview}</h3>
        <p className="text-sm text-muted-foreground">{p.scanReviewHint}</p>
      </div>
      {error ? <div role="alert" className="rounded-xl border border-destructive/30 bg-destructive/10 p-3 text-sm text-destructive">{error}</div> : null}
      {duplicate ? (
        <div role="alert" className="rounded-xl border border-amber-500/40 bg-amber-500/10 p-3 text-sm">
          <p>{p.scanDuplicate}</p>
          <label className="mt-2 flex items-center gap-2"><input type="checkbox" checked={force} onChange={(e) => setForce(e.target.checked)} />{p.scanSaveAnyway}</label>
        </div>
      ) : null}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div className="flex flex-col gap-2 min-w-0">
          <Label>{p.supplier}</Label>
          <PremiumSelect value={supplierId} onChange={(e) => setSupplierId(e.target.value)} className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm">
            <option value="">{invoice.supplierName ? `${invoice.supplierName} — ${p.scanNewSupplier}` : "—"}</option>
            {suppliers.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
          </PremiumSelect>
        </div>
        <div className="flex flex-col gap-2 min-w-0">
          <Label>{t.inventory.branch}</Label>
          <PremiumSelect value={branchId} onChange={(e) => setBranchId(e.target.value)} className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm">
            {branches.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
          </PremiumSelect>
        </div>
        <div className="flex flex-col gap-2 min-w-0"><Label>{p.invoiceNo}</Label>
          <Input value={invoiceNo} onChange={(e) => setInvoiceNo(e.target.value)} /></div>
        <div className="flex flex-col gap-2 min-w-0"><Label>{p.invoiceTotal}</Label>
          <Input type="number" inputMode="decimal" value={invoiceTotal} onChange={(e) => setInvoiceTotal(e.target.value)} /></div>
      </div>

      <div className="flex flex-col gap-3">
        {rows.map((r, i) => {
          const med = medicines.find((m) => m.id === r.medicineId);
          const conv = convertScannedLine(r.item, med?.pack_size);
          const miss = rowMissing(r);
          const set = (patch: Partial<Row>) => setRows(rows.map((x, j) => j === i ? { ...x, ...patch } : x));
          return (
            <div key={i} className={`rounded-xl border p-3.5 shadow-sm ${miss.length ? "border-amber-500/50" : "border-brand-100"}`}>
              <div className="flex min-w-0 items-start justify-between gap-2">
                <p className="min-w-0 text-sm font-semibold">
                  {[r.item.brand, r.item.strength].filter(Boolean).join(" ")}
                  <span className="block text-xs font-normal text-muted-foreground">
                    {[r.item.generic, r.item.company, r.item.form].filter(Boolean).join(" · ")}
                    {conv && r.item.unit !== "pcs" ? ` · ${p.scanConverted.replace("{qty}", String(r.item.qty)).replace("{unit}", r.item.unit).replace("{pieces}", String(conv.pieces))}` : ""}
                  </span>
                </p>
                <Button type="button" variant="ghost" size="sm" className="shrink-0 text-destructive"
                  onClick={() => setRows(rows.filter((_, j) => j !== i))}>
                  <Trash2 className="size-4" />{p.scanRemove}
                </Button>
              </div>
              {miss.length ? <p className="mt-1 text-xs font-medium text-amber-700 dark:text-amber-300">{p.scanMissing.replace("{fields}", miss.join(", "))}</p> : null}
              <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                <div className="flex flex-col gap-2 min-w-0"><Label>{t.inventory.medicine}</Label>
                  <PremiumSelect value={r.medicineId} onChange={(e) => set({ medicineId: e.target.value })} className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm">
                    <option value="">{p.scanNewMedicine}</option>
                    {medicines.map((m) => <option key={m.id} value={m.id}>{medicineDisplayName(m.brand_name, m.strength)}</option>)}
                  </PremiumSelect></div>
                <div className="flex flex-col gap-2 min-w-0"><Label>{t.inventory.batchNo}</Label>
                  <Input value={r.batchNo} onChange={(e) => set({ batchNo: e.target.value })} /></div>
                <div className="flex flex-col gap-2 min-w-0"><Label>{t.inventory.expiryDate}</Label>
                  <ExpiryMonthYearField id={`scan-expiry-${i}`} value={r.expiryDate} onChange={(v) => set({ expiryDate: v })} /></div>
                <div className="flex flex-col gap-2 min-w-0"><Label>{t.inventory.quantity} (pcs)</Label>
                  <Input type="number" inputMode="numeric" value={r.quantity} onChange={(e) => set({ quantity: e.target.value })} /></div>
                <div className="flex flex-col gap-2 min-w-0"><Label>{t.inventory.purchasePrice} · {p.scanPerPiece}</Label>
                  <Input type="number" inputMode="decimal" value={r.purchasePrice} onChange={(e) => set({ purchasePrice: e.target.value })} /></div>
                <div className="flex flex-col gap-2 min-w-0"><Label>{t.inventory.sellingPrice} · {p.scanPerPiece}</Label>
                  <Input type="number" inputMode="decimal" value={r.sellingPrice} onChange={(e) => set({ sellingPrice: e.target.value })} /></div>
              </div>
            </div>
          );
        })}
      </div>

      <div className="rounded-xl border border-brand-100 bg-muted/50 p-3 text-sm">
        {p.itemsTotal}: <strong>{formatBDT(linesTotal, locale)}</strong>
        {invoice.total != null ? <> · {p.invoiceTotal}: <strong>{formatBDT(invoice.total, locale)}</strong>
          {Math.abs(linesTotal - invoice.total) > 1 ? <span className="text-amber-700 dark:text-amber-300"> · {p.invoiceDiffers}</span> : null}</> : null}
        {invoice.due != null ? <> · {p.due}: {formatBDT(invoice.due, locale)}</> : null}
      </div>
      <div className="flex flex-wrap gap-2">
        <Button type="button" className="h-11" disabled={!canConfirm || pending} onClick={confirm}>
          {pending ? <Loader2 className="size-4 animate-spin" /> : <Plus className="size-4" />}{p.scanConfirm}
        </Button>
        <Button type="button" variant="secondary" className="h-11" onClick={() => { setInvoice(null); setRows([]); setPages([]); }}>{p.scanCancel}</Button>
      </div>
    </div>
  );
}
