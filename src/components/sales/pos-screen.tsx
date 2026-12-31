"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState, useTransition } from "react";
import { useFieldArray, useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Banknote, Check, ChevronDown, ChevronUp, CircleAlert, CreditCard, Minus, PackagePlus, Pencil, Plus, ScanBarcode, Search, ShoppingCart, Smartphone, Trash2, User, Wallet } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { dosageFormIcon } from "@/components/directory/dosage-form-icon";
import { PosMedicineEditDialog } from "@/components/sales/pos-medicine-edit-dialog";
import { QueuedSaleReceipt } from "@/components/sales/queued-sale-receipt";
import { AddStockDialog } from "@/components/medicines/add-stock-button";
import { BarcodeScannerDialog } from "@/components/barcode/barcode-scanner-dialog";
import { BarcodeLinkDialog } from "@/components/barcode/barcode-link-dialog";
import {
  barcodesMatch,
  looksLikeBarcode,
  normalizeBarcode,
} from "@/lib/barcode";
import { formatBDT, formatBDTCompact } from "@/lib/money";
import {
  piecesPerStrip,
  stripBreakdown,
  stripPrice,
  tapAddQuantity,
} from "@/lib/strip-pricing";
import { formatMonthYearBD } from "@/lib/dates";
import {
  belowCostInputForTiers,
  belowCostTotalLoss,
  findBelowCostLines,
  lineTotalForQty,
} from "@/lib/below-cost";
import {
  orderPosDefaultList,
  posListControls,
  POS_PAGE_SIZE,
  POS_RECENT_COUNT,
  POS_SEARCH_COUNT,
} from "@/lib/pos-list";
import {
  catalogRowIsStocked,
  findSameGenericAlternatives,
  medicineDisplayName,
  medicineMatchesQuery,
  medicineSearchRank,
} from "@/lib/search";
import {
  shortBatchNo,
  shortCompanyName,
  shortDosageFormLabel,
  splitMedicineDisplayName,
} from "@/lib/medicine-labels";
import { useLanguage } from "@/lib/i18n/language-context";
import { primaryCoveredByStock } from "@/lib/primary-medicines";
import {
  paymentMethodSchema,
  saleLineTotal,
  saleSchema,
  type SaleFormValues,
} from "@/lib/validation/sales";
import { checkBelowCostAction, createSaleAction } from "@/lib/server/sale-actions";
import { searchCatalogForStockAction } from "@/lib/server/catalog-actions";
import {
  getCachedSearch,
  searchCacheKey,
  setCachedSearch,
} from "@/lib/search-cache";
import { searchCustomersAction } from "@/lib/server/customer-actions";
import {
  dueCustomerDetailsValid,
  type PosCustomerMode,
} from "@/lib/customers";
import {
  clearSyncedSales,
  discardQueuedSale,
  enqueueSale,
  isLegacyQueuedSale,
  listQueuedSales,
  pruneSyncedSales,
  updateQueuedSale,
  type QueuedSale,
} from "@/lib/offline/db";
import {
  refreshCustomersCache,
  searchCustomersOffline,
  syncQueuedSales,
  useOnlineStatus,
} from "@/lib/offline/sync";
import type {
  BranchRow,
  MedicineCatalogRow,
  MedicineRow,
} from "@/lib/supabase/database.types";
import type { SellableMedicine } from "@/lib/server/sales";
import { PremiumSelect } from "@/components/ui/premium-select";

type PickedCustomer = {
  id: string;
  name: string;
  phone: string | null;
  customerType?: "regular" | "credit";
};

const PAYMENT_METHODS = paymentMethodSchema.options;

/**
 * Same-medicine alternatives for one search box: when the typed term
 * has NO direct stocked match, offer the stocked medicines with the
 * generic the term means (napa -> Paracetamol), first 8.
 *
 * The generics come from the catalog rows this search already
 * fetched — the distinct generics of the first 5 rows, at most 3,
 * exactly what the server's findGenericsForTerm did — so there is
 * no second server round trip per keystroke: the alternatives
 * appear as soon as the catalog rows do, instead of after another
 * slow lookup. Visibility is derived at render (term long enough,
 * no direct match) rather than cleared from an effect — setState
 * inside an effect body is a cascading render.
 */
function useSameGenericAlternatives(
  term: string,
  catalogRows: MedicineCatalogRow[],
  sellable: SellableMedicine[],
  directCount: number,
): { alternatives: SellableMedicine[]; generics: string[] } {
  const generics = useMemo(() => {
    if (term.trim().length < 1 || directCount > 0) return [];
    const found: string[] = [];
    for (const row of catalogRows.slice(0, 5)) {
      const generic = (row.generic_name ?? "").trim();
      if (generic !== "" && !found.includes(generic)) found.push(generic);
      if (found.length >= 3) break;
    }
    return found;
  }, [term, catalogRows, directCount]);
  const alternatives = useMemo(
    () => findSameGenericAlternatives(sellable, generics).slice(0, 8),
    [generics, sellable],
  );
  return { alternatives, generics };
}

/**
 * Catalog matches for the same search box, for the one-tap add to
 * stock: POS search shows ALL medicines, stocked or not — the typed
 * term's catalog rows that are NOT sellable yet, each with an Add to
 * stock button, so a stock-out is fixed where it is found instead
 * of in a different screen. The lookup runs on every search (not
 * only when nothing direct matches), debounced; the button itself
 * stays gated by the role's Inventory switch (see the Add stock
 * button in stockSection below) —
 * a role that may not add stock still sees the rows, labelled out
 * of stock.
 *
 * Rows already sellable are filtered out at render, against the
 * current stocked list — NOT in the lookup effect: after a quick-add
 * save the refreshed stocked list arrives at once, and the
 * just-stocked row must leave the out-of-stock section right away.
 * Filtering in the effect would keep the stale rows until the next
 * slow catalog lookup returns, so a saved medicine would still
 * read as out of stock for ~25 seconds.
 */
function useCatalogMatchesForStock(
  term: string,
  sellable: SellableMedicine[],
  online: boolean,
): MedicineCatalogRow[] {
  const [rows, setRows] = useState<MedicineCatalogRow[]>([]);
  const requestId = useRef(0);
  useEffect(() => {
    const trimmed = term.trim();
    // Offline the catalog lookup cannot run: the counter still sees
    // its stocked medicines (in-memory search), just no "not in
    // stock" rows. The caller shows the offline note instead.
    if (trimmed.length < 1 || !online) return;
    // A repeated search answers at once from the client cache —
    // no debounce wait, no server round trip.
    const cacheKey = searchCacheKey("pos-stock", trimmed);
    const cached = getCachedSearch<MedicineCatalogRow[]>(cacheKey);
    if (cached) {
      // requestAnimationFrame: the repo lint forbids setState
      // synchronously inside an effect; one frame is invisible.
      const frame = requestAnimationFrame(() => setRows(cached));
      return () => cancelAnimationFrame(frame);
    }
    const id = ++requestId.current;
    const handle = setTimeout(async () => {
      const found = await searchCatalogForStockAction(trimmed);
      if (requestId.current === id) {
        setCachedSearch(cacheKey, found);
        setRows(found);
      }
    }, 250);
    return () => clearTimeout(handle);
  }, [term, sellable, online]);
  return term.trim().length >= 1
    ? rows.filter((entry) => !catalogRowIsStocked(entry, sellable))
    : [];
}

/**
 * POS screen (Phase 5, redesigned in R2 from the reference POS):
 * search or scan a barcode, see the FEFO batch behind each price,
 * add to the cart, take full payment and complete the sale. The
 * prices shown are the FEFO batch prices for display only — the
 * database RPC re-derives every price and total at the sale, so the
 * browser never decides what is charged.
 *
 * Cash sales ask for the cash received and show the change to give
 * back. Non-cash sales ask for the amount received now. When a
 * customer is picked, the sale may take less than the total — the
 * rest is that customer's due (baki). Walk-in sales still need full
 * payment. The idempotency key is created once per screen mount, so
 * a double-tap on "Complete sale" returns the same sale instead of
 * selling twice.
 *
 * Shortcuts: "/" focuses the search, Ctrl+Enter (or Cmd+Enter)
 * completes the sale. F12 is deliberately NOT used — browsers open
 * their developer tools on F12, so it cannot be a reliable shortcut.
 */
export function PosScreen({
  organizationId,
  initialBranchId,
  branches,
  sellable,
  recentMedicineIds,
  outOfStock,
  primaryMedicines,
  canAddMedicine,
  canEditMedicine,
  canEditPrices,
  canAddStock,
  canViewCost,
  initialPrimaryOpen = false,
}: {
  /** Owning pharmacy: offline queue/customers are scoped to it. */
  organizationId: string;
  /** Branch the server loaded stock for (?branch= / default). */
  initialBranchId?: string;
  branches: BranchRow[];
  sellable: SellableMedicine[];
  /** Medicines from the most recent completed sales, newest first:
   * the default (no-search) list leads with the 3 most recently
   * sold and hides the rest behind "Show more" (owner,
   * 2026-12-12). Empty when nothing has sold yet — the list then
   * keeps its existing order. */
  recentMedicineIds: string[];
  /** The pharmacy's own medicines with no sellable stock: the POS
   * list shows them under the stocked rows as "0 in stock", so the
   * counter sees what is missing without typing a search. */
  outOfStock: MedicineRow[];
  /** The 40 primary medicines as catalog rows, in list order: the
   * POS shows the ones this pharmacy does not sell yet, each with
   * a one-tap Add to stock, so a new shopkeeper sees the
   * fast-moving essentials in front of them from the start. */
  primaryMedicines: MedicineCatalogRow[];
  /** Open the Primary medicines dialog on arrival — the Medicines
   * page button links here with ?primary=1 since the POS button was
   * removed to keep two buttons (owner, 2026-12-16). */
  initialPrimaryOpen?: boolean;
  /** The Owner's Medicines switch for this role: only then does the
   * Add medicine button show — otherwise the catalog would open with
   * no way to add. */
  canAddMedicine?: boolean;
  /** The Owner's Medicines switch for this role: only then does the
   * pencil button beside a medicine show its details for editing. */
  canEditMedicine?: boolean;
  /** The Owner's Inventory switch for this role: only then does the
   * edit dialog show the batch prices. */
  canEditPrices?: boolean;
  /** The Owner's Inventory switch for this role: only then does the
   * one-tap Add to stock show for a searched medicine that is not
   * in stock. */
  canAddStock?: boolean;
  /** Cost visibility (Feature 8, owner only): only then does the
  screen receive batch purchase prices and compute the below-cost
  warning itself. Everyone else asks the server for a boolean
  before completing the sale — see checkBelowCostAction. */
  canViewCost?: boolean;
}) {
  const { t, locale } = useLanguage();
  // TODO(dictionary): pos.branchSwitch*, pos.queuedDiscard*,
  // pos.queuedClearSynced, pos.queuedLegacy, pos.queuedError.*
  // keys requested from the dictionary owner (Area C); short
  // local labels until they land so Bangla never shows English.
  const cLabels =
    locale === "bn"
      ? {
          branchSwitchTitle: "শাখা বদলাবেন?",
          branchSwitchNote: "কার্ট খালি হয়ে এই শাখার স্টক আসবে।",
          branchSwitchConfirm: "হ্যাঁ, বদলান",
          branchOffline: "শাখা বদলাতে ইন্টারনেট লাগবে।",
          discard: "বাদ দিন",
          discardTitle: "এই বিক্রয় বাদ দেবেন?",
          discardNote: "এটি আর সিঙ্ক হবে না।",
          clearSynced: "সিঙ্ক হওয়া মুছুন",
          legacy: "পুরনো সারির বিক্রয়",
          stuck: "সিঙ্ক হয়নি — দেখুন বা বাদ দিন।",
        }
      : {
          branchSwitchTitle: "Switch branch?",
          branchSwitchNote: "Cart clears; this branch's stock loads.",
          branchSwitchConfirm: "Yes, switch",
          branchOffline: "Connect to switch branch.",
          discard: "Discard",
          discardTitle: "Discard this sale?",
          discardNote: "It will not sync.",
          clearSynced: "Clear synced",
          legacy: "Old queued sale",
          stuck: "Could not sync — check or discard.",
        };
  const router = useRouter();
  // Offline counter (Phases 2–3): the same hook the banner uses, so
  // the screen and the banner never disagree about the connection.
  const online = useOnlineStatus();
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();
  const [idempotencyKey, setIdempotencyKey] = useState(() =>
    crypto.randomUUID(),
  );
  // The queued sale whose offline receipt is open (a sale queued
  // offline has no server invoice yet, so the receipt is what the
  // customer sees — it opens right after queueing, like the online
  // sale opening its invoice).
  const [receiptSale, setReceiptSale] = useState<QueuedSale | null>(null);
  // Sales queued while offline, newest first — loaded from IndexedDB
  // on mount and refreshed after every queue or sync run.
  const [queued, setQueued] = useState<QueuedSale[]>([]);
  // The queued list folds away behind the arrow in its corner
  // (user, 2026-12-06): the counter stays short once the sales
  // have synced. The header with the count always stays visible.
  const [queuedCollapsed, setQueuedCollapsed] = useState(false);
  // Branch switch waiting on cart-clear confirm (Area C1), and
  // queued sale waiting on discard confirm (Area C3).
  const [pendingBranchId, setPendingBranchId] = useState<string | null>(null);
  const [discardKey, setDiscardKey] = useState<string | null>(null);
  // One-line sync status under the counter ("Sale queued…",
  // "Queued sales synced.", or the failure note). Cleared on the
  // next submit.
  const [syncNote, setSyncNote] = useState<string | null>(null);
  const [syncing, setSyncing] = useState(false);
  // Guards the sync run: the online effect fires on mount and on
  // every reconnect, and Retry taps it again — two runs at once
  // would send the same queued sale twice (the RPC's idempotency
  // key would still record it once, but the second run is wasted).
  const syncRunning = useRef(false);
  const [query, setQuery] = useState("");
  const [browseOpen, setBrowseOpen] = useState(false);
  const [scanOpen, setScanOpen] = useState(false);
  // A scanned/typed barcode no stocked medicine carries yet: the
  // link dialog opens with the code so the counter can attach it
  // to the right medicine instead of hitting a dead-end toast
  // (owner's phone test, 2026-12-12).
  const [linkCode, setLinkCode] = useState<string | null>(null);
  const [browseQuery, setBrowseQuery] = useState("");
  // The Primary medicines dialog: the 40 essentials live behind a
  // button, not a long inline list — the user (2026-12-06) asked
  // for it up top, next to Add medicine, so the POS stays short.
  const [primaryOpen, setPrimaryOpen] = useState(initialPrimaryOpen);
  // How many out-of-stock catalog rows each search box shows: 8 at
  // first, +10 per "Show more" tap. Reset in the input's onChange
  // so a new term starts folded again.
  const [quickVisible, setQuickVisible] = useState(8);
  const [browseVisible, setBrowseVisible] = useState(8);
  // How many stocked rows each list shows before its More button:
  // the default (no-search) list shows only the 3 most recently
  // sold (owner, 2026-12-12), a typed search shows 5, and "Show
  // more" reveals 5 more at a time. Once everything is shown,
  // "Show less" folds back to the first page. Reset in the
  // input's onChange so a new term starts folded again (never in
  // an effect). The Browse dialog keeps a 5-row first page.
  const [quickStockVisible, setQuickStockVisible] =
    useState(POS_RECENT_COUNT);
  const [browseStockVisible, setBrowseStockVisible] =
    useState(POS_SEARCH_COUNT);
  // How many primary medicines show before their More button: 8 at
  // first, +10 per tap — the same folding as the other lists, so
  // the section stays short on a phone.
  const [primaryVisible, setPrimaryVisible] = useState(8);
  const [editingMedicine, setEditingMedicine] = useState<SellableMedicine | null>(null);
  // Edits saved from the pencil dialog, applied over the server
  // list so saving closes instantly — no full POS page refetch
  // (router.refresh re-ran every POS query; save felt slow,
  // owner 2026-12-20). Server data wins again on next navigation.
  const [editedSellable, setEditedSellable] = useState<
    Record<string, SellableMedicine>
  >({});
  // The out-of-stock medicine whose add-to-stock card is open
  // (tapped from the POS list's "0 in stock" rows).
  const [stockMedicine, setStockMedicine] = useState<MedicineRow | null>(
    null,
  );
  // Catalogue reference price for the add-stock card when the
  // medicine just came from the catalogue (barcode link dialog);
  // null for the pharmacy's own medicines.
  const [stockRetailPrice, setStockRetailPrice] = useState<number | null>(
    null,
  );
  // The catalog row whose add-to-stock card is open (tapped from a
  // search result, quick or Browse). The card renders BESIDE the
  // sale form below, never inside it: a form cannot live inside
  // another form, and a card nested in the sale form never reaches
  // its own submit — Save reloads the page to /pos?quantity=... and
  // nothing is saved. That was the whole quick-add failure.
  const [stockEntry, setStockEntry] = useState<MedicineCatalogRow | null>(
    null,
  );
  // Amount received now, for every payment method. Empty means 0.
  const [receivedStr, setReceivedStr] = useState("");
  const [customerQuery, setCustomerQuery] = useState("");
  const [customerResults, setCustomerResults] = useState<PickedCustomer[]>([]);
  const [pickedCustomer, setPickedCustomer] = useState<PickedCustomer | null>(null);
  // Customer-type selector (owner, 2026-12-16): Walk-in (default,
  // full payment), Regular (pick an existing customer), Due (pick
  // an existing customer OR type name + phone + address for a new
  // Credit customer, saved when the sale completes).
  const [customerMode, setCustomerMode] = useState<PosCustomerMode>("walkin");
  const [dueName, setDueName] = useState("");
  const [duePhone, setDuePhone] = useState("");
  const [dueAddress, setDueAddress] = useState("");
  const searchRef = useRef<HTMLInputElement>(null);
  const formRef = useRef<HTMLFormElement>(null);

  const effectiveSellable = useMemo(
    () =>
      sellable.map((entry) => editedSellable[entry.medicine.id] ?? entry),
    [sellable, editedSellable],
  );
  const priceByMedicine = useMemo(() => {
    const map = new Map<string, SellableMedicine>();
    for (const entry of effectiveSellable) map.set(entry.medicine.id, entry);
    return map;
  }, [effectiveSellable]);

  const {
    register,
    control,
    handleSubmit,
    setValue,
    reset,
    formState: { errors },
  } = useForm<SaleFormValues>({
    resolver: zodResolver(saleSchema),
    defaultValues: {
      branchId:
        initialBranchId ??
        branches.find((b) => b.is_default)?.id ??
        branches[0]?.id ??
        "",
      items: [],
      discount: 0,
      paymentMethod: "cash",
      paidAmount: 0,
      customerName: "",
      customerPhone: "",
      customerId: "",
    },
  });

  const { fields, append, remove, update } = useFieldArray({
    control,
    name: "items",
  });

  const watchedItems = useWatch({ control, name: "items" });
  // Stable reference: the `?? []` fallback would otherwise give the
  // totals useMemo a new array identity on every render.
  const items = useMemo(() => watchedItems ?? [], [watchedItems]);
  const discountRaw = useWatch({ control, name: "discount" });
  const discount = Number(discountRaw ?? 0);
  const paymentMethod = useWatch({ control, name: "paymentMethod" });

  // One search for the counter, used by the quick results under the
  // box and by the Browse medicine dialog: every word must appear
  // somewhere across brand / generic / strength / dosage /
  // manufacturer / barcode, and the exact brand comes first — so
  // "napa" offers Napa before Anapain, and Enter (which adds
  // matches[0]) adds Napa, not a look-alike. With no term the list
  // is the whole stocked range in brand order.
  function searchSellable(term: string): SellableMedicine[] {
    const trimmed = term.trim();
    const ranked =
      trimmed === ""
        ? [...effectiveSellable].sort((a, b) =>
            a.medicine.brand_name.localeCompare(b.medicine.brand_name),
          )
        : effectiveSellable
            .filter((entry) => {
              const m = entry.medicine;
              return medicineMatchesQuery(
                [
                  m.brand_name,
                  m.generic_name,
                  m.strength,
                  m.dosage_form,
                  m.manufacturer,
                  m.barcode,
                ],
                trimmed,
              );
            })
            .sort((a, b) => {
              const rank =
                medicineSearchRank(
                  a.medicine.brand_name,
                  a.medicine.generic_name,
                  trimmed,
                ) -
                medicineSearchRank(
                  b.medicine.brand_name,
                  b.medicine.generic_name,
                  trimmed,
                );
              return rank !== 0
                ? rank
                : a.medicine.brand_name.localeCompare(b.medicine.brand_name);
            });
    return ranked;
  }

  // Default list order: most recently sold first, then the rest
  // in their existing order (owner, 2026-12-12). Typed search
  // keeps its ranked order below.
  const orderedSellable = useMemo(
    () => orderPosDefaultList(effectiveSellable, recentMedicineIds),
    [effectiveSellable, recentMedicineIds],
  );

  const matches = useMemo(() => {
    // With no query the quick list is the recent-first default
    // order, folded to the 3 most recently sold; with a query it
    // is the ranked search. The render slices by
    // quickStockVisible and reveals more with the More button.
    if (!query.trim()) return orderedSellable;
    return searchSellable(query);
  }, [query, effectiveSellable, orderedSellable]);

  // With no query the list also carries the pharmacy's own medicines
  // that have no sellable stock, so the counter sees what is missing
  // without typing a search.
  const hasOutOfStockRows = query.trim() === "" && outOfStock.length > 0;

  // Total rows in the quick list (stocked + zero-stock when the
  // query is empty) — the More button reveals 5 more at a time,
  // and Show less folds back to the first page (3 on the default
  // list, 5 on a typed search).
  const quickStockTotal =
    matches.length + (query.trim() === "" ? outOfStock.length : 0);
  const quickInitial =
    query.trim() === "" ? POS_RECENT_COUNT : POS_SEARCH_COUNT;
  const quickControls = posListControls(
    quickStockVisible,
    quickStockTotal,
    quickInitial,
  );

  const browseMatches = useMemo(
    () =>
      browseQuery.trim() === ""
        ? orderedSellable
        : searchSellable(browseQuery),
    [browseQuery, sellable, orderedSellable],
  );

  // Total rows in the Browse dialog (stocked + zero-stock when the
  // query is empty) — its More button reveals 5 more at a time.
  const browseStockTotal =
    browseMatches.length +
    (browseQuery.trim() === "" ? outOfStock.length : 0);
  const browseControls = posListControls(
    browseStockVisible,
    browseStockTotal,
    POS_SEARCH_COUNT,
  );

  // Primary medicines this pharmacy does not sell yet, in list
  // order: coverage is by generic + strength + form, so stocking
  // any brand of a need removes its row — and when all 40 are
  // covered the section disappears on its own. Filtered at render
  // against the current stocked list (the same reason as the
  // catalog rows above): after a quick-add save the row must leave
  // at once, not wait for the next lookup.
  const primaryNotStocked = useMemo(
    () =>
      primaryMedicines.filter(
        (entry) => !primaryCoveredByStock(entry, sellable),
      ),
    [primaryMedicines, sellable],
  );

  // Catalog rows for the one-tap add to stock, for both search boxes:
  // every search shows the medicines the counter does not stock.
  const quickStockMatches = useCatalogMatchesForStock(query, sellable, online);
  const browseStockMatches = useCatalogMatchesForStock(
    browseQuery,
    sellable,
    online,
  );

  // Same-medicine alternatives for both search boxes: only when the
  // typed term has no direct stocked match (see the hook). The hook
  // reads the generics off the catalog rows above, so it must sit
  // below them.
  const quickAlternatives = useSameGenericAlternatives(
    query,
    quickStockMatches,
    sellable,
    matches.length,
  );
  const browseAlternatives = useSameGenericAlternatives(
    browseQuery,
    browseStockMatches,
    sellable,
    browseMatches.length,
  );

  // The branch the sale is rung up on is the branch new stock goes
  // to (watched, so switching branches updates the button at once).
  const saleBranchId = useWatch({ control, name: "branchId" });

  const subtotal = useMemo(() => {
    let total = 0;
    for (const item of items) {
      const entry = priceByMedicine.get(item.medicineId);
      if (!entry) continue;
      total +=
        entry.priceTiers.length > 0
          ? lineTotalForQty(entry.priceTiers, Number(item.quantity))
          : saleLineTotal(Number(item.quantity), entry.unitPrice);
    }
    return Math.round(total * 100) / 100;
  }, [items, priceByMedicine]);
  const total = Math.max(0, Math.round((subtotal - discount) * 100) / 100);

  // Below-cost lines: a cart line whose price after the sale
  // discount's share is under the FEFO batch's purchase price — the
  // price this pharmacy paid for the batch. A batch with no purchase
  // price recorded never warns (see src/lib/below-cost.ts). The
  // counter only knows the FEFO batch, so a line that splits across
  // several batches is judged on the FEFO batch's price.
  // Cost visibility (Feature 8): this runs only for the Owner —
  // the payload for other roles has the purchase price stripped,
  // so there is nothing to compare against here. Their warning
  // comes from the server check in onSubmit instead.
  const belowCostLines = useMemo(() => {
    if (!canViewCost) return [];
    const lines = items.flatMap((item) => {
      const entry = priceByMedicine.get(item.medicineId);
      if (!entry || entry.priceTiers.length === 0) return [];
      return [
        belowCostInputForTiers(
          item.medicineId,
          entry.priceTiers,
          Number(item.quantity),
        ),
      ];
    });
    return findBelowCostLines(lines, discount);
  }, [items, priceByMedicine, discount, canViewCost]);
  const belowCostByMedicine = useMemo(() => {
    const map = new Map<string, (typeof belowCostLines)[number]>();
    for (const line of belowCostLines) map.set(line.id, line);
    return map;
  }, [belowCostLines]);
  // What the owner has already confirmed: a signature of the exact
  // below-cost lines, so changing the cart or the discount asks
  // again — a confirmation for one sale never covers another.
  const belowCostSignature = belowCostLines
    .map((line) => `${line.id}:${line.quantity}:${line.effectiveUnitPrice}`)
    .join("|");
  const [belowCostConfirmOpen, setBelowCostConfirmOpen] = useState(false);
  const [belowCostConfirmed, setBelowCostConfirmed] = useState<string | null>(
    null,
  );
  // Server below-cost check (Feature 8, roles without cost.view):
  // the cart signature the server has already cleared, so a
  // changed cart or discount asks again — same rule as the
  // client-side confirmation above, without any amounts.
  const serverCheckSignature = useMemo(
    () =>
      `${items
        .map((item) => `${item.medicineId}:${Number(item.quantity)}`)
        .join("|")}|d:${discount}|b:${saleBranchId}`,
    [items, discount, saleBranchId],
  );
  const [serverBelowCostOpen, setServerBelowCostOpen] = useState(false);
  const [serverBelowCostConfirmed, setServerBelowCostConfirmed] = useState<
    string | null
  >(null);

  // Amount received now is counter guidance plus the sale's paid
  // amount: the sale records min(received, total) as paid. Cash over
  // the total comes back as change. Without a picked customer the
  // received amount must cover the total (walk-in = full payment);
  // with a customer, the rest becomes that customer's due (baki).
  const received = Number(receivedStr) || 0;
  const paid = Math.min(received, total);
  const due = Math.max(0, Math.round((total - paid) * 100) / 100);
  const change = Math.max(0, Math.round((received - total) * 100) / 100);
  // Due mode with typed details instead of a picked customer: the
  // sale may still take less than the total once name + valid
  // phone + address are in — the customer is saved at completion.
  const dueDetails = { name: dueName, phone: duePhone, address: dueAddress };
  const dueNewCustomerReady =
    customerMode === "due" &&
    pickedCustomer === null &&
    dueCustomerDetailsValid(dueDetails);
  const dueCustomerReady = pickedCustomer !== null || dueNewCustomerReady;
  const canComplete =
    fields.length > 0 &&
    total > 0 &&
    (customerMode === "walkin"
      ? received >= total
      : customerMode === "regular"
        ? pickedCustomer !== null
        : dueCustomerReady) &&
    (paymentMethod === "cash" || received <= total);

  // Cart detail (owner 2026-12-20): short batch tail + month-year
  // expiry so the line never wraps mid-number on a phone.
  function batchLine(entry: SellableMedicine): string | null {
    if (!entry.fefoBatch) return null;
    return t.pos.batchLine
      .replace("{batch}", shortBatchNo(entry.fefoBatch.batchNo) ?? "")
      .replace("{date}", formatMonthYearBD(entry.fefoBatch.expiryDate, locale));
  }

  // Compact row expiry: "Exp Aug 2028" — the batch number stays in
  // the cart/edit detail, not the list row (owner 2026-12-19).
  function expLine(entry: SellableMedicine): string | null {
    if (!entry.fefoBatch) return null;
    return t.pos.expLine.replace(
      "{date}",
      formatMonthYearBD(entry.fefoBatch.expiryDate, locale),
    );
  }

  // Tap adds one whole strip when the strip size is known
  // (owner 2026-12-19), else 1 piece; capped at remaining
  // stock. Every add path (row tap, Browse, Enter, barcode
  // scan/link) funnels through here. Cart stepper stays
  // piece-by-piece for loose sales.
  function addToCart(entry: SellableMedicine) {
    // Stale list during a branch-switch refetch: never cart
    // another branch's stock (Area C1).
    if (entry.branchId && entry.branchId !== saleBranchId) return;
    const index = items.findIndex((i) => i.medicineId === entry.medicine.id);
    const current = index >= 0 ? Number(items[index].quantity) : 0;
    const delta = tapAddQuantity(
      entry.medicine.pack_size,
      entry.availableQty,
      current,
    );
    if (delta <= 0) return;
    if (index >= 0) {
      update(index, {
        medicineId: entry.medicine.id,
        quantity: current + delta,
      });
      return;
    }
    append({ medicineId: entry.medicine.id, quantity: delta });
  }

  function addMedicine(entry: SellableMedicine) {
    addToCart(entry);
    setQuery("");
  }

  // Compact dosage-form tile (owner 2026-12-19: rows chikon, sudhu
  // important info): small icon, short form label under it — the
  // full "Paediatric Drops" truncated to "Paedia…" (2026-12-20),
  // so the label is shortened ("Drops") and may wrap two lines.
  function formTile(dosageForm: string | null) {
    const FormIcon = dosageFormIcon(dosageForm);
    const label = shortDosageFormLabel(dosageForm);
    return (
      <span className="flex w-11 shrink-0 flex-col items-center gap-0.5">
        <span className="flex size-7 items-center justify-center rounded-lg bg-brand-50 text-brand-700">
          <FormIcon className="size-4" aria-hidden="true" />
        </span>
        {label ? (
          <span className="line-clamp-2 w-full break-words text-center text-[9px] leading-[1.05] text-muted-foreground">
            {label}
          </span>
        ) : null}
      </span>
    );
  }

  // Row text block (owner reference 2026-12-19, original layout):
  // brand bold + strength smaller beside it, generic below, company
  // below. Brand wraps to two lines instead of truncating to one
  // letter on narrow phones (owner 2026-12-20). The strength is
  // printed only when the brand does not already carry it
  // ("Amotid 500" + "500 mg" showed twice, "mg" wrapping alone —
  // owner screenshot 2026-12-20) and stays in one piece; the
  // company shows its short recognisable name ("Square", not
  // "Square Pharmace…"). Lines only when the data has them.
  function rowText(
    brand: string,
    strength: string | null,
    generic: string | null,
    company: string | null,
  ) {
    const display = splitMedicineDisplayName(brand, strength);
    const shortCompany = shortCompanyName(company);
    return (
      <span className="min-w-0 flex-1">
        <span className="line-clamp-2 break-words leading-tight">
          <span className="text-sm font-semibold">{display.name}</span>
          {display.strength ? (
            <span className="whitespace-nowrap text-xs text-muted-foreground">
              {" "}
              {display.strength}
            </span>
          ) : null}
        </span>
        {generic ? (
          <span className="block truncate text-xs leading-tight text-muted-foreground">
            {generic}
          </span>
        ) : null}
        {shortCompany ? (
          <span className="block truncate text-xs leading-tight text-muted-foreground">
            {shortCompany}
          </span>
        ) : null}
      </span>
    );
  }

  // One stocked-medicine row, shared by quick list, Browse dialog
  // and same-generic alternatives. Compact: icon+form left, text
  // block middle, price/stock/expiry right, small pencil. Batch
  // number stays in cart/edit detail. Tap adds to cart.
  function medicineRow(entry: SellableMedicine, inBrowse: boolean) {
    const inCart = items.find((i) => i.medicineId === entry.medicine.id);
    // Strip (pata) price first when the pack size is known —
    // pharmacists sell by the strip; piece price stays beside
    // the stock count. Stock/money remain in pieces (owner
    // 2026-12-19).
    const pieces = piecesPerStrip(entry.medicine.pack_size);
    return (
      <li key={entry.medicine.id} className="flex items-center gap-0.5">
        <button
          type="button"
          onClick={() => (inBrowse ? addToCart(entry) : addMedicine(entry))}
          className="flex min-h-[64px] min-w-0 flex-1 items-center gap-1 rounded-xl border border-transparent px-1 py-1 text-left transition hover:border-brand-100 hover:bg-brand-50 active:scale-[0.99] active:bg-brand-100 touch-manipulation"
        >
          {formTile(entry.medicine.dosage_form)}
          {rowText(
            entry.medicine.brand_name,
            entry.medicine.strength,
            entry.medicine.generic_name,
            entry.medicine.manufacturer,
          )}
          {/* Fixed narrow price column (owner 2026-12-20): the wide
              "৳650.00 / strip" chip squeezed the name to one letter
              on phones. Compact price, piece/stock/expiry stacked
              small — the name column keeps the remaining width. */}
          <span className="flex w-[88px] shrink-0 flex-col items-end gap-0.5 text-right">
            <span className="flex max-w-full items-center gap-1">
              {inBrowse && inCart ? (
                <Check className="size-4 shrink-0 text-brand-700" aria-hidden="true" />
              ) : null}
              <span className="min-w-0 truncate whitespace-nowrap rounded-full bg-brand-50 px-1 py-0.5 text-[11px] font-bold text-brand-800 ring-1 ring-inset ring-brand-100 dark:bg-brand-950 dark:text-brand-100">
                {pieces
                  ? `${formatBDTCompact(stripPrice(entry.unitPrice, pieces), locale)}/${t.pos.strip}`
                  : formatBDTCompact(entry.unitPrice, locale)}
              </span>
            </span>
            {pieces ? (
              <span className="text-[11px] leading-tight text-muted-foreground">
                {`${formatBDTCompact(entry.unitPrice, locale)}/${t.pos.piece}`}
              </span>
            ) : null}
            <span className="text-[11px] leading-tight text-muted-foreground">
              {t.pos.inStock.replace("{n}", String(entry.availableQty))}
              {inBrowse && inCart
                ? ` · ${t.pos.inCart.replace("{n}", String(inCart.quantity))}`
                : ""}
            </span>
            {expLine(entry) ? (
              <span className="text-[11px] leading-tight text-muted-foreground">
                {expLine(entry)}
              </span>
            ) : null}
          </span>
        </button>
        {canEditMedicine || canEditPrices ? (
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="size-7 shrink-0"
            aria-label={`${t.inventory.editMedicine}: ${entry.medicine.brand_name}`}
            onClick={() => setEditingMedicine(entry)}
          >
            <Pencil className="h-3.5 w-3.5" />
          </Button>
        ) : null}
      </li>
    );
  }

  // Own medicines with no sellable stock, same compact shape.
  // Tap opens add-to-stock; no permission = plain text.
  function outOfStockRow(medicine: MedicineRow) {
    const inner = (
      <>
        {formTile(medicine.dosage_form)}
        {rowText(
          medicine.brand_name,
          medicine.strength,
          medicine.generic_name,
          medicine.manufacturer,
        )}
        <span className="flex w-[84px] shrink-0 flex-col items-end gap-0.5 text-right">
          <span className="flex items-center justify-end gap-1 text-xs font-medium leading-tight text-brand-700">
            <PackagePlus className="size-4 shrink-0" aria-hidden="true" />
            {t.inventory.addStock}
          </span>
          <span className="text-[11px] leading-tight text-muted-foreground">
            {t.pos.inStock.replace("{n}", "0")}
          </span>
        </span>
      </>
    );
    if (!(canAddStock ?? false)) {
      return (
        <li key={medicine.id} className="flex items-center gap-0.5">
          <span className="flex min-h-[64px] min-w-0 flex-1 items-center gap-1.5 rounded-xl px-1 py-1.5">
            {inner}
          </span>
        </li>
      );
    }
    return (
      <li key={medicine.id} className="flex items-center gap-0.5">
        <button
          type="button"
          onClick={() => {
            setStockRetailPrice(null);
            setStockMedicine(medicine);
          }}
          className="flex min-h-[64px] min-w-0 flex-1 items-center gap-1.5 rounded-xl px-1 py-1.5 text-left transition-colors hover:bg-brand-50 active:scale-[0.99] active:bg-brand-100 touch-manipulation"
        >
          {inner}
        </button>
      </li>
    );
  }

  // Catalog rows the counter does not stock, for the one-tap add to
  // stock: each row carries its own Add to stock button, which opens
  // the quick-add dialog and, on save, refreshes the list — the
  // medicine then appears as a direct stocked match. The quick list
  // takes the bordered block; the Browse dialog takes bare <li>s
  // because it already renders inside its own scrolling <ul>.
  // Only `visible` rows show at first (8, the same as the stocked
  // list); "Show more" reveals 10 more at a time, so a generic
  // search shows the best brands first and the rest gradually.
  // `visible` lives in the screen state and resets in the search
  // input's onChange — never in an effect (the lint forbids
  // setState in an effect body). The primary-medicines section
  // reuses this renderer with its own heading and note, so its
  // rows behave exactly like any other out-of-stock row.
  function stockSection(
    rows: MedicineCatalogRow[],
    inBrowse: boolean,
    visible: number,
    onShowMore: () => void,
    onShowLess: () => void,
    // null hides the heading line: the Primary dialog already shows
    // the heading in its own header (user, 2026-12-08), so passing
    // the same text here repeated it inside the body.
    headingText?: string | null,
    noteText?: string,
  ) {
    if (rows.length === 0) return null;
    const heading = (
      <>
        {headingText !== null ? (
          <p className="text-xs font-medium">
            {headingText ?? t.pos.notInStockHeading}
          </p>
        ) : null}
        <p className="text-xs text-muted-foreground">
          {noteText ?? t.pos.notInStockNote}
        </p>
      </>
    );
    const shown = rows.slice(0, visible);
    const controls = posListControls(visible, rows.length, 8, 10);
    const moreButton =
      controls.showMoreCount !== null ? (
        <li className="py-2">
          <Button type="button" variant="secondary" size="sm" onClick={onShowMore}>
            {t.pos.showMore.replace("{n}", String(controls.showMoreCount))}
          </Button>
        </li>
      ) : controls.showLess ? (
        <li className="py-2">
          <Button type="button" variant="secondary" size="sm" onClick={onShowLess}>
            {t.pos.showLess}
          </Button>
        </li>
      ) : null;
    const stockRows = shown.map((entry) => (
      <li
        key={entry.id}
        className="flex min-h-[64px] items-center gap-1.5 px-1 py-1.5"
      >
        {formTile(entry.dosage_form)}
        {rowText(
          entry.brand_name,
          entry.strength,
          entry.generic_name,
          entry.manufacturer,
        )}
        <span className="flex w-[88px] shrink-0 flex-col items-end gap-0.5 text-right">
          {entry.retail_price !== null ? (
            <span className="max-w-full truncate whitespace-nowrap rounded-full bg-brand-50 px-1 py-0.5 text-[11px] font-bold text-brand-800 ring-1 ring-inset ring-brand-100 dark:bg-brand-950 dark:text-brand-100">
              {formatBDTCompact(entry.retail_price, locale)}
            </span>
          ) : null}
          <span className="text-[11px] font-medium leading-tight text-amber-600 dark:text-amber-400">
            {t.pos.outOfStock}
          </span>
          {canAddStock ? (
            <Button
              type="button"
              variant="secondary"
              size="sm"
              className="ml-auto h-8 shrink-0 px-2 text-xs"
              onClick={() => setStockEntry(entry)}
            >
              <PackagePlus className="size-3.5" aria-hidden="true" />{" "}
              {t.inventory.addStock}
            </Button>
          ) : null}
        </span>
      </li>
    ));
    return inBrowse ? (
      <>
        <li className="py-3">{heading}</li>
        {stockRows}
        {moreButton}
      </>
    ) : (
      <div className="mt-3 border-t px-2 pt-3">
        {heading}
        <ul className="divide-y">
          {stockRows}
          {moreButton}
        </ul>
      </div>
    );
  }

  function changeQty(index: number, delta: number) {
    const item = items[index];
    const entry = priceByMedicine.get(item.medicineId);
    if (!entry) return;
    const next = Number(item.quantity) + delta;
    if (next <= 0) {
      remove(index);
      return;
    }
    if (next > entry.availableQty) return;
    update(index, { medicineId: item.medicineId, quantity: next });
  }

  function pickMethod(method: (typeof PAYMENT_METHODS)[number]) {
    setValue("paymentMethod", method);
    // Non-cash defaults to the full amount; cash starts empty so the
    // cashier types what the customer hands over.
    setReceivedStr(method === "cash" ? "" : String(total));
  }

  // Customer search for the picker: type a name or phone, pick a
  // row. The picked customer's name/phone fill the card and the sale
  // is linked to them — partial payment then becomes their due.
  // Short queries clear the list from the input handler, not here:
  // setState inside an effect body is a cascading render.
  useEffect(() => {
    const term = customerQuery.trim();
    if (term.length < 2) return;
    const handle = setTimeout(async () => {
      // Offline the picker reads the customer snapshot cached while
      // online; manual name/phone entry always works too.
      setCustomerResults(
        online
          ? await searchCustomersAction(term)
          : await searchCustomersOffline(term, organizationId),
      );
    }, 300);
    return () => clearTimeout(handle);
  }, [customerQuery, online, organizationId]);

  // One sync run: send every pending/failed queued sale, oldest
  // first, then refresh the list and the counter's server data.
  const runSync = useCallback(async () => {
    if (!navigator.onLine || syncRunning.current) return;
    syncRunning.current = true;
    setSyncing(true);
    try {
      const summary = await syncQueuedSales(organizationId);
      setQueued(await listQueuedSales(organizationId));
      if (summary.attempted === 0) return;
      if (summary.failed > 0) {
        setSyncNote(t.pos.syncFailed);
        toast.error(t.pos.syncFailed);
      } else if (summary.synced > 0) {
        setSyncNote(t.pos.syncDone);
        toast.success(t.pos.syncDone);
        router.refresh();
      }
    } finally {
      syncRunning.current = false;
      setSyncing(false);
    }
  }, [router, t, organizationId]);

  // Load the queue on mount; while online, refresh the customer
  // snapshot and sync anything the counter queued offline. Runs
  // again on every reconnect (the `online` flip).
  useEffect(() => {
    let cancelled = false;
    async function load() {
      await pruneSyncedSales().catch(() => 0);
      setQueued(await listQueuedSales(organizationId));
      if (cancelled || !navigator.onLine) return;
      await refreshCustomersCache(organizationId);
      if (!cancelled) await runSync();
    }
    load();
    return () => {
      cancelled = true;
    };
  }, [online, runSync, organizationId]);

  // The 'online' event sometimes never fires for an installed PWA
  // that was opened offline, so a queued sale can sit "Waiting to
  // sync" forever even with the network back (seen live 2026-12-06:
  // two sales queued at 11:11, still waiting at 11:12 with signal
  // showing). While anything is pending or failed, re-check every
  // 20 seconds — the sync itself is idempotent, so a re-check costs
  // nothing when there is nothing to send.
  useEffect(() => {
    const hasPending = queued.some(
      (row) =>
        row.organizationId === organizationId &&
        (row.status === "pending" || row.status === "failed"),
    );
    if (!hasPending) return;
    const handle = setInterval(() => {
      if (navigator.onLine) void runSync();
    }, 20000);
    return () => clearInterval(handle);
  }, [queued, runSync, organizationId]);

  function pickCustomer(customer: PickedCustomer) {
    setPickedCustomer(customer);
    setValue("customerId", customer.id);
    setValue("customerName", customer.name);
    setValue("customerPhone", customer.phone ?? "");
    setCustomerQuery("");
    setCustomerResults([]);
  }

  // Retry one failed queued sale: back to pending, then run the
  // sync at once (the effect only fires on reconnect).
  const retryQueuedSale = useCallback(
    async (key: string) => {
      await updateQueuedSale(key, {
        status: "pending",
        error: null,
        errorCode: null,
        attempts: 0,
      });
      setQueued(await listQueuedSales(organizationId));
      await runSync();
    },
    [runSync, organizationId],
  );

  // Discard a stuck/legacy queued sale (confirm panel first).
  async function discardQueued(key: string) {
    await discardQueuedSale(key);
    setDiscardKey(null);
    setQueued(await listQueuedSales(organizationId));
  }

  async function clearSynced() {
    await clearSyncedSales(organizationId);
    setQueued(await listQueuedSales(organizationId));
  }

  // Branch switch (Area C1): stock is branch-scoped, so switching
  // refetches the POS for that branch. A non-empty cart confirms
  // first (prices/stock differ per branch); offline cannot
  // refetch, so the branch stays put instead of lying.
  function switchBranch(nextBranchId: string) {
    setPendingBranchId(null);
    setEditedSellable({});
    setValue("items", []);
    setValue("branchId", nextBranchId);
    router.replace(`/pos?branch=${nextBranchId}`, { scroll: false });
  }
  function onBranchChange(nextBranchId: string) {
    if (nextBranchId === saleBranchId) return;
    if (!online) {
      toast.error(cLabels.branchOffline);
      return;
    }
    if (fields.length > 0) {
      setPendingBranchId(nextBranchId);
      return;
    }
    switchBranch(nextBranchId);
  }

  function clearCustomer() {
    setPickedCustomer(null);
    setValue("customerId", "");
    setValue("customerName", "");
    setValue("customerPhone", "");
  }

  // Switching the customer type: Walk-in drops any picked customer
  // (full payment, nobody to owe); Regular/Due keep a picked
  // customer so the counter can change their mind without
  // searching again.
  function switchCustomerMode(mode: PosCustomerMode) {
    setCustomerMode(mode);
    if (mode === "walkin") {
      clearCustomer();
      setCustomerQuery("");
      setCustomerResults([]);
    }
  }

  // A barcode (scanned or typed + Enter) that no stocked medicine
  // carries. If a zero-stock medicine already has it saved, say
  // so and open Add stock for it; otherwise open the link dialog
  // so the barcode can be attached to the right medicine — the
  // old error toast left scanning useless until every barcode was
  // saved through Add stock first.
  function handleUnmatchedBarcode(code: string) {
    const zeroStock = outOfStock.find((medicine) =>
      barcodesMatch(medicine.barcode, code),
    );
    if (zeroStock) {
      toast.error(
        t.barcode.linkedAlreadyNoStock.replace(
          "{name}",
          medicineDisplayName(zeroStock.brand_name, zeroStock.strength),
        ),
      );
      if (canAddStock) {
        setStockRetailPrice(null);
        setStockMedicine(zeroStock);
      }
      return;
    }
    setLinkCode(code);
  }

  // Enter in the search box adds a medicine: an exact barcode match
  // wins (that is what a barcode scanner sends), otherwise the first
  // match. Typing a barcode and pressing Enter is the scanner flow.
  function onSearchKeyDown(event: React.KeyboardEvent<HTMLInputElement>) {
    if (event.key !== "Enter") return;
    event.preventDefault();
    const term = query.trim().toLowerCase();
    if (!term) return;
    const exact = sellable.find((entry) =>
      barcodesMatch(entry.medicine.barcode, term),
    );
    if (exact) {
      addMedicine(exact);
      return;
    }
    if (matches.length > 0) addMedicine(matches[0]);
    // No direct match: Enter adds the first same-generic alternative
    // (the searched brand is not in stock, the alternative is).
    else if (quickAlternatives.alternatives.length > 0)
      addMedicine(quickAlternatives.alternatives[0]);
    // Nothing matched and the term is really a barcode: offer to
    // link it, the same as a camera scan that finds no medicine.
    else if (looksLikeBarcode(term))
      handleUnmatchedBarcode(normalizeBarcode(term));
  }

  // Camera scan (2026-12-12): the same exact-barcode lookup the
  // Enter key runs — a matched medicine goes straight into the
  // cart. No match opens the link dialog with the scanned code.
  function onBarcodeScanned(code: string) {
    setScanOpen(false);
    const exact = sellable.find((entry) =>
      barcodesMatch(entry.medicine.barcode, code),
    );
    if (exact) {
      addMedicine(exact);
      toast.success(
        t.barcode.addedToCart.replace(
          "{name}",
          medicineDisplayName(
            exact.medicine.brand_name,
            exact.medicine.strength,
          ),
        ),
      );
      return;
    }
    handleUnmatchedBarcode(code);
  }

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      const target = event.target as HTMLElement | null;
      const typing =
        !!target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.tagName === "SELECT");
      if (event.key === "/" && !typing) {
        event.preventDefault();
        searchRef.current?.focus();
        return;
      }
      if ((event.ctrlKey || event.metaKey) && event.key === "Enter") {
        event.preventDefault();
        formRef.current?.requestSubmit();
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  // Below-cost confirm: the first submit with an unconfirmed
  // below-cost line stops at the warning panel instead of selling —
  // the owner may still sell below cost deliberately (clearance),
  // but only by tapping "Sell below cost anyway" with the loss in
  // front of them. The confirmation covers only the exact lines
  // shown; any cart or discount change asks again.
  function confirmBelowCostSale() {
    setBelowCostConfirmed(belowCostSignature);
    setBelowCostConfirmOpen(false);
    formRef.current?.requestSubmit();
  }

  // "Sell anyway" for the server-checked warning (Feature 8): the
  // panel shows no amounts, so the confirmation covers only this
  // exact cart — any change asks the server again.
  function confirmServerBelowCostSale() {
    setServerBelowCostConfirmed(serverCheckSignature);
    setServerBelowCostOpen(false);
    formRef.current?.requestSubmit();
  }

  const onSubmit = (values: SaleFormValues) => {
    if (
      belowCostLines.length > 0 &&
      belowCostConfirmed !== belowCostSignature
    ) {
      setBelowCostConfirmOpen(true);
      return;
    }
    // Roles without cost.view cannot judge the cart themselves —
    // ask the server (a boolean, no amounts) before selling.
    // Offline there is no server to ask, so the sale queues
    // unchecked like every other offline sale; the owner still
    // sees the below-cost flag on the sale afterwards. A failed
    // check never blocks the sale: the warning is advisory.
    if (
      online &&
      !canViewCost &&
      serverBelowCostConfirmed !== serverCheckSignature
    ) {
      startTransition(async () => {
        const formData = new FormData();
        formData.set(
          "items",
          JSON.stringify(
            values.items.map((item) => ({
              medicineId: item.medicineId,
              quantity: Number(item.quantity),
            })),
          ),
        );
        formData.set("discount", String(values.discount));
        formData.set("branchId", values.branchId);
        formData.set("expectedOrganizationId", organizationId);
        const result = await checkBelowCostAction(formData);
        if (result.ok && result.belowCost) {
          setServerBelowCostOpen(true);
          return;
        }
        setServerBelowCostConfirmed(serverCheckSignature);
        submitSale(values);
      });
      return;
    }
    submitSale(values);
  };

  const submitSale = (values: SaleFormValues) => {
    setError(null);
    setSyncNote(null);
    // Offline the sale cannot reach the server, so it queues in
    // IndexedDB instead of failing: the counter keeps selling, the
    // cart clears for the next customer, and the sync run sends it
    // when the network is back. The idempotency key is the queue
    // key, so the sale is recorded exactly once however often the
    // sync retries. The cart totals here are display only — the
    // server recomputes every price and total at the sync.
    if (!online) {
      startTransition(async () => {
        const queuedSale = await enqueueSale({
          idempotencyKey,
          organizationId,
          branchId: values.branchId,
          items: values.items.map((item) => {
            const entry = priceByMedicine.get(item.medicineId);
            return {
              medicineId: item.medicineId,
              quantity: Number(item.quantity),
              brandName: entry
                ? medicineDisplayName(
                    entry.medicine.brand_name,
                    entry.medicine.strength,
                  )
                : "",
              unitPrice: entry
                ? entry.priceTiers.length > 0 &&
                  Number(item.quantity) > 0
                  ? Math.round(
                      (lineTotalForQty(
                        entry.priceTiers,
                        Number(item.quantity),
                      ) /
                        Number(item.quantity)) *
                        100,
                    ) / 100
                  : entry.unitPrice
                : 0,
            };
          }),
          discount: Number(values.discount),
          paymentMethod: values.paymentMethod,
          paidAmount: paid,
          customerName: dueNewCustomerReady
            ? dueName.trim()
            : (values.customerName ?? ""),
          customerPhone: dueNewCustomerReady
            ? duePhone.trim()
            : (values.customerPhone ?? ""),
          customerId: values.customerId ?? null,
          // New due customer typed at the counter: details ride
          // with the queued sale; sync creates/reuses the Credit
          // customer and links the sale before sending it.
          newDueCustomer: dueNewCustomerReady
            ? {
                name: dueName.trim(),
                phone: duePhone.trim(),
                address: dueAddress.trim(),
              }
            : null,
          total,
          queuedAt: Date.now(),
        });
        setQueued((prev) => [queuedSale, ...prev]);
        setSyncNote(t.pos.saleQueued);
        // Loud confirmation: the note under the form is easy to
        // miss at the counter — the sale must read as done.
        toast.success(t.pos.saleQueued);
        // Open the offline receipt at once, like the online sale
        // opens its invoice — the customer gets their bill now,
        // not after the sync.
        setReceiptSale(queuedSale);
        // Fresh key and an empty cart for the next customer.
        setIdempotencyKey(crypto.randomUUID());
        // Keep the current branch: reset() alone would revert to
        // the mount-time branch while stock shown is this one's.
        reset({
          branchId: values.branchId,
          items: [],
          discount: 0,
          paymentMethod: "cash",
          paidAmount: 0,
          customerName: "",
          customerPhone: "",
          customerId: "",
        });
        setPickedCustomer(null);
        setCustomerMode("walkin");
        setDueName("");
        setDuePhone("");
        setDueAddress("");
        setCustomerQuery("");
        setCustomerResults([]);
        setReceivedStr("");
      });
      return;
    }
    startTransition(async () => {
      // Due sale to a new customer (one-step, 2026-12-19): the
      // customer details ride with the sale — the server saves
      // (or reuses by phone) the Credit customer and rings the
      // sale in the same request, so the counter waits once, not
      // twice. If saving fails the sale does not go through —
      // medicine must not leave on due with nobody owing it. A
      // retry after a failed sale reuses the same customer by
      // phone.
      const formData = new FormData();
      formData.set("branchId", values.branchId);
      formData.set("items", JSON.stringify(values.items));
      formData.set("discount", String(values.discount));
      formData.set("paymentMethod", values.paymentMethod);
      formData.set("paidAmount", String(paid));
      formData.set(
        "customerName",
        dueNewCustomerReady ? dueName.trim() : (values.customerName ?? ""),
      );
      formData.set(
        "customerPhone",
        dueNewCustomerReady ? duePhone.trim() : (values.customerPhone ?? ""),
      );
      formData.set("customerId", dueNewCustomerReady ? "" : (values.customerId ?? ""));
      if (dueNewCustomerReady) {
        formData.set("dueCustomerName", dueName.trim());
        formData.set("dueCustomerPhone", duePhone.trim());
        formData.set("dueCustomerAddress", dueAddress.trim());
      }
      formData.set("idempotencyKey", idempotencyKey);
      formData.set("expectedOrganizationId", organizationId);
      try {
        const result = await createSaleAction(formData);
        if (!result.ok) setError(result.error);
      } catch {
        // Network/server failure: keep the cart, show a clear error
        // instead of crashing (audit 2026-12-21).
        setError(
          "Sale could not be completed. Check your connection and try again — your cart is unchanged.",
        );
      }
    });
  };

  // The edit dialog and the add-to-stock cards render beside the
  // sale form, not inside it: a form cannot live inside another
  // form, and a nested card's Save submits the sale form instead
  // (the page reloads to /pos?quantity=... and nothing is saved).
  // The shift card used to sit above this form; the owner moved it
  // off POS on 2026-12-12 — shift open/close + history live on
  // /pos/shifts (sidebar "Shift"), so search is first here.
  return (
    <>
      <form
        ref={formRef}
        onSubmit={handleSubmit(onSubmit)}
        className="grid gap-4 lg:grid-cols-5"
      >
      <input type="hidden" {...register("customerId")} />
      <div className="min-w-0 space-y-4 lg:col-span-3">
        <Card>
          <CardContent className="space-y-3 pt-6">
            {/*
              flex-wrap (user, 2026-12-04): on a phone the label plus
              the two nowrap buttons are wider than the card (~370px
              min vs ~280px inside) — without wrapping the row forces
              the whole page wider than the viewport, and the browser
              scales everything down, so the screen looks small.
              Wrapping lets the buttons drop below the label instead.
            */}
            <div className="flex flex-wrap items-center justify-end gap-2">
              {/* Label kept for screen readers only — the placeholder
                  already says it on screen (owner cleanup 2026-12-12). */}
              <Label htmlFor="pos-search" className="sr-only">
                {t.pos.searchLabel}
              </Label>
              <span className="flex flex-wrap gap-2">
                <Button
                  type="button"
                  variant="default"
                  size="sm"
                  onClick={() => setBrowseOpen(true)}
                >
                  <Search aria-hidden="true" />
                  {t.pos.browseMedicine}
                </Button>
                {canAddMedicine ? (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="border-brand-300 text-brand-700 hover:bg-brand-50 hover:text-brand-800"
                    asChild
                  >
                    <Link href="/medicines/catalog">
                      <Plus aria-hidden="true" />
                      {t.inventory.addMedicine}
                    </Link>
                  </Button>
                ) : null}
              </span>
            </div>
            <div className="flex gap-2">
              <div className="relative min-w-0 flex-1">
                <Search className="absolute left-3.5 top-1/2 h-5 w-5 -translate-y-1/2 text-brand-700" />
                <Input
                  ref={searchRef}
                  id="pos-search"
                  value={query}
                  onChange={(e) => {
                    setQuery(e.target.value);
                    setQuickVisible(8);
                    // Folded again for the new term: 3 on the
                    // default list, 5 on a typed search.
                    setQuickStockVisible(
                      e.target.value.trim() === ""
                        ? POS_RECENT_COUNT
                        : POS_SEARCH_COUNT,
                    );
                  }}
                  onKeyDown={onSearchKeyDown}
                  placeholder="Paracetamol, Amoxicillin, barcode…"
                  className="h-12 rounded-2xl pl-10 text-base shadow-sm"
                  autoComplete="off"
                />
              </div>
              <Button
                type="button"
                variant="outline"
                className="h-12 shrink-0 rounded-2xl border-brand-300 px-4 text-brand-700 shadow-sm hover:bg-brand-50 hover:text-brand-800"
                onClick={() => setScanOpen(true)}
                aria-label={t.barcode.scan}
              >
                <ScanBarcode aria-hidden="true" />
                <span className="hidden sm:inline">{t.barcode.scan}</span>
              </Button>
            </div>
            {matches.length === 0 &&
            quickAlternatives.alternatives.length === 0 &&
            quickStockMatches.length === 0 &&
            !hasOutOfStockRows ? (
              <p className="text-sm text-muted-foreground">{t.pos.noMatch}</p>
            ) : (
              <>
                {matches.length > 0 || hasOutOfStockRows ? (
                  <>
                    <ul className="divide-y">
                      {matches
                        .slice(0, quickStockVisible)
                        .map((entry) => medicineRow(entry, false))}
                      {hasOutOfStockRows
                        ? outOfStock
                            .slice(
                              0,
                              Math.max(
                                0,
                                quickStockVisible - matches.length,
                              ),
                            )
                            .map((medicine) => outOfStockRow(medicine))
                        : null}
                    </ul>
                    {quickControls.showMoreCount !== null ? (
                      <div className="py-2">
                        <Button
                          type="button"
                          variant="secondary"
                          size="sm"
                          onClick={() =>
                            setQuickStockVisible((v) => v + POS_PAGE_SIZE)
                          }
                        >
                          {t.pos.showMore.replace(
                            "{n}",
                            String(quickControls.showMoreCount),
                          )}
                        </Button>
                      </div>
                    ) : quickControls.showLess ? (
                      <div className="py-2">
                        <Button
                          type="button"
                          variant="secondary"
                          size="sm"
                          onClick={() =>
                            setQuickStockVisible(quickInitial)
                          }
                        >
                          {t.pos.showLess}
                        </Button>
                      </div>
                    ) : null}
                  </>
                ) : null}
                {quickAlternatives.alternatives.length > 0 ? (
                  <div className="mt-3 border-t pt-3">
                    <p className="px-2 text-xs font-medium">
                      {t.pos.sameGenericHeading}
                    </p>
                    <p className="px-2 text-xs text-muted-foreground">
                      {t.pos.sameGenericNote.replace(
                        "{generic}",
                        quickAlternatives.generics.join(", "),
                      )}
                    </p>
                    <ul className="divide-y">
                      {quickAlternatives.alternatives.map((entry) =>
                        medicineRow(entry, false),
                      )}
                    </ul>
                  </div>
                ) : null}
                {stockSection(
                  quickStockMatches,
                  false,
                  quickVisible,
                  () => setQuickVisible((v) => v + 10),
                  () => setQuickVisible(8),
                )}
                {!online && query.trim().length >= 1 ? (
                  <p className="px-2 pt-2 text-xs text-muted-foreground">
                    {t.pos.offlineCatalogNote}
                  </p>
                ) : null}
              </>
            )}
            {browseOpen ? (
              <div
                className="fixed inset-0 z-50"
                role="dialog"
                aria-modal="true"
                aria-label={t.pos.browseMedicine}
              >
                <button
                  type="button"
                  aria-label="Close"
                  onClick={() => setBrowseOpen(false)}
                  className="absolute inset-0 cursor-default bg-black/40"
                />
                <div className="absolute inset-x-4 top-[8vh] mx-auto flex max-h-[80vh] max-w-2xl flex-col overflow-hidden rounded-2xl bg-background shadow-[0_8px_30px_-12px_rgb(10_43_67/0.25)]">
                  <div className="flex items-center justify-between gap-2 border-b px-4 py-3">
                    <h2 className="text-base font-semibold">
                      {t.pos.browseMedicine}
                    </h2>
                    <Button
                      type="button"
                      variant="secondary"
                      size="sm"
                      onClick={() => setBrowseOpen(false)}
                    >
                      {t.pos.browseMedicineDone}
                    </Button>
                  </div>
                  <div className="border-b px-4 py-3">
                    <div className="relative">
                      <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                      <Input
                        value={browseQuery}
                        onChange={(e) => {
                          setBrowseQuery(e.target.value);
                          setBrowseVisible(8);
                          setBrowseStockVisible(POS_SEARCH_COUNT);
                        }}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") e.preventDefault();
                        }}
                        placeholder={t.pos.browseMedicinePlaceholder}
                        className="pl-9"
                        autoComplete="off"
                        autoFocus
                      />
                    </div>
                  </div>
                  <ul className="flex-1 divide-y overflow-y-auto px-4">
                    {browseMatches.length === 0 &&
                    browseAlternatives.alternatives.length === 0 &&
                    browseStockMatches.length === 0 &&
                    !(browseQuery.trim() === "" && outOfStock.length > 0) ? (
                      <li className="py-4 text-sm text-muted-foreground">
                        {t.pos.browseMedicineEmpty}
                      </li>
                    ) : (
                      <>
                        {browseMatches
                          .slice(0, browseStockVisible)
                          .map((entry) => medicineRow(entry, true))}
                        {browseQuery.trim() === ""
                          ? outOfStock
                              .slice(
                                0,
                                Math.max(
                                  0,
                                  browseStockVisible - browseMatches.length,
                                ),
                              )
                              .map((medicine) => outOfStockRow(medicine))
                          : null}
                        {browseControls.showMoreCount !== null ? (
                          <li className="py-2">
                            <Button
                              type="button"
                              variant="secondary"
                              size="sm"
                              onClick={() =>
                                setBrowseStockVisible(
                                  (v) => v + POS_PAGE_SIZE,
                                )
                              }
                            >
                              {t.pos.showMore.replace(
                                "{n}",
                                String(browseControls.showMoreCount),
                              )}
                            </Button>
                          </li>
                        ) : browseControls.showLess ? (
                          <li className="py-2">
                            <Button
                              type="button"
                              variant="secondary"
                              size="sm"
                              onClick={() =>
                                setBrowseStockVisible(POS_SEARCH_COUNT)
                              }
                            >
                              {t.pos.showLess}
                            </Button>
                          </li>
                        ) : null}
                        {browseAlternatives.alternatives.length > 0 ? (
                          <>
                            <li className="py-3">
                              <p className="text-xs font-medium">
                                {t.pos.sameGenericHeading}
                              </p>
                              <p className="text-xs text-muted-foreground">
                                {t.pos.sameGenericNote.replace(
                                  "{generic}",
                                  browseAlternatives.generics.join(", "),
                                )}
                              </p>
                            </li>
                            {browseAlternatives.alternatives.map((entry) =>
                              medicineRow(entry, true),
                            )}
                          </>
                        ) : null}
                        {stockSection(
                          browseStockMatches,
                          true,
                          browseVisible,
                          () => setBrowseVisible((v) => v + 10),
                          () => setBrowseVisible(8),
                        )}
                        {!online && browseQuery.trim().length >= 1 ? (
                          <p className="px-2 pt-2 text-xs text-muted-foreground">
                            {t.pos.offlineCatalogNote}
                          </p>
                        ) : null}
                      </>
                    )}
                  </ul>
                </div>
              </div>
            ) : null}
            {primaryOpen ? (
              <div
                className="fixed inset-0 z-50"
                role="dialog"
                aria-modal="true"
                aria-label={t.pos.primaryMedicinesHeading}
              >
                <button
                  type="button"
                  aria-label="Close"
                  onClick={() => setPrimaryOpen(false)}
                  className="absolute inset-0 cursor-default bg-black/40"
                />
                <div className="absolute inset-x-4 top-[8vh] mx-auto flex max-h-[80vh] max-w-2xl flex-col overflow-hidden rounded-2xl bg-background shadow-[0_8px_30px_-12px_rgb(10_43_67/0.25)]">
                  <div className="flex items-center justify-between gap-2 border-b px-4 py-3">
                    <h2 className="text-base font-semibold">
                      {t.pos.primaryMedicinesHeading}
                    </h2>
                    <Button
                      type="button"
                      variant="secondary"
                      size="sm"
                      onClick={() => setPrimaryOpen(false)}
                    >
                      {t.pos.browseMedicineDone}
                    </Button>
                  </div>
                  <ul className="flex-1 divide-y overflow-y-auto px-4">
                    {primaryNotStocked.length === 0 ? (
                      <li className="py-4 text-sm text-muted-foreground">
                        {t.pos.primaryMedicinesAllStocked}
                      </li>
                    ) : (
                      stockSection(
                        primaryNotStocked,
                        true,
                        primaryVisible,
                        () => setPrimaryVisible((v) => v + 10),
                        () => setPrimaryVisible(8),
                        null, // no heading line — the dialog header already says it
                        t.pos.primaryMedicinesNote,
                      )
                    )}
                  </ul>
                </div>
              </div>
            ) : null}
          </CardContent>
        </Card>

        <Card>
          <CardContent className="pt-6">
            <div className="mb-3 flex items-center gap-2.5">
              <span className="flex size-9 items-center justify-center rounded-xl bg-brand-50 text-brand-700 ring-1 ring-inset ring-brand-100 dark:bg-brand-950">
                <ShoppingCart className="size-5" aria-hidden="true" />
              </span>
              <h2 className="text-base font-semibold">{t.pos.cart}</h2>
              {fields.length > 0 ? (
                <span className="ml-auto rounded-full bg-brand-50 px-2.5 py-1 text-xs font-semibold text-brand-800 ring-1 ring-inset ring-brand-100 dark:bg-brand-950 dark:text-brand-100">
                  {t.pos.cartCount.replace("{n}", String(fields.length))} · {formatBDT(subtotal)}
                </span>
              ) : null}
            </div>
            {fields.length === 0 ? (
              <div className="flex flex-col items-center gap-1.5 rounded-2xl border border-dashed border-brand-200 bg-brand-50/40 px-4 py-8 text-center dark:bg-brand-950/30">
                <ShoppingCart className="size-8 text-brand-300" aria-hidden="true" />
                <p className="text-sm font-medium">{t.pos.cartEmpty}</p>
                <p className="text-xs text-muted-foreground">{t.pos.cartEmptyHint}</p>
              </div>
            ) : (
              <ul className="space-y-2">
                {fields.map((field, index) => {
                  const entry = priceByMedicine.get(field.medicineId);
                  if (!entry) return null;
                  const item = items[index];
                  const belowCost = belowCostByMedicine.get(field.medicineId);
                  const pieces = piecesPerStrip(entry.medicine.pack_size);
                  const qty = Number(item?.quantity ?? 1);
                  const breakdown = pieces
                    ? stripBreakdown(qty, pieces)
                    : null;
                  return (
                    <li
                      key={field.id}
                      className={
                        belowCost
                          ? "flex flex-col gap-2 rounded-2xl border border-red-200 bg-red-50 px-3 py-2.5 dark:border-red-900 dark:bg-red-950/40"
                          : "flex flex-col gap-2 rounded-2xl border border-brand-100 bg-background px-3 py-2.5 shadow-sm"
                      }
                    >
                      {/* Tidy cart card (owner 2026-12-20): name +
                          total + trash on top line, price and
                          stock/batch/expiry in two short lines,
                          controls in one row — card stays compact. */}
                      <span className="flex min-w-0 items-start justify-between gap-2">
                        <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-semibold">
                          {(() => {
                            const display = splitMedicineDisplayName(
                              entry.medicine.brand_name,
                              entry.medicine.strength,
                            );
                            return (
                              <>
                                {display.name}
                                {display.strength ? (
                                  <span className="whitespace-nowrap text-xs font-normal text-muted-foreground">
                                    {" "}
                                    {display.strength}
                                  </span>
                                ) : null}
                              </>
                            );
                          })()}
                        </span>
                        </span>
                        <span className="flex shrink-0 items-center gap-1">
                          <span className="text-sm font-bold tabular-nums">
                            {formatBDT(
                              entry.priceTiers.length > 0
                                ? lineTotalForQty(
                                    entry.priceTiers,
                                    Number(item?.quantity ?? 1),
                                  )
                                : saleLineTotal(
                                    Number(item?.quantity ?? 1),
                                    entry.unitPrice,
                                  ),
                            )}
                          </span>
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            className="-mr-1 size-8 rounded-full text-muted-foreground hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-950/40"
                            aria-label={t.pos.removeFromCart}
                            onClick={() => remove(index)}
                          >
                            <Trash2 className="h-4 w-4" />
                          </Button>
                        </span>
                      </span>
                      <span className="-mt-1 block truncate text-xs text-muted-foreground">
                          {pieces
                            ? `${formatBDTCompact(stripPrice(entry.unitPrice, pieces), locale)}/${t.pos.strip} · ${formatBDTCompact(entry.unitPrice, locale)}/${t.pos.piece}`
                            : `${formatBDTCompact(entry.unitPrice, locale)} ${t.pos.each}`}
                        </span>
                        <span className="block truncate text-xs text-muted-foreground">
                          {t.pos.inStock.replace(
                            "{n}",
                            String(entry.availableQty),
                          )}
                          {batchLine(entry) ? ` · ${batchLine(entry)}` : ""}
                        </span>
                        {belowCost ? (
                          <span className="mt-0.5 flex items-start gap-1 text-xs font-medium text-red-700 dark:text-red-400">
                            <CircleAlert
                              className="mt-px size-3.5 shrink-0"
                              aria-hidden="true"
                            />
                            {t.pos.belowCostLine.replace(
                              "{cost}",
                              formatBDT(belowCost.purchasePrice ?? 0),
                            )}
                          </span>
                        ) : null}
                      <span className="flex flex-nowrap items-center gap-1.5">
                      <span className="flex items-center gap-0.5 rounded-full border border-brand-100 bg-brand-50/60 p-0.5 dark:bg-brand-950/40">
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          className="size-8 rounded-full"
                          aria-label={t.pos.decreaseQty}
                          onClick={() => changeQty(index, -1)}
                        >
                          <Minus className="h-4 w-4" />
                        </Button>
                        <span className="w-8 text-center text-sm font-bold tabular-nums">
                          {item?.quantity ?? 1}
                        </span>
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          className="size-8 rounded-full"
                          aria-label={t.pos.increaseQty}
                          onClick={() => changeQty(index, 1)}
                        >
                          <Plus className="h-4 w-4" />
                        </Button>
                      </span>
                      {pieces && breakdown ? (
                        <>
                          <Button
                            type="button"
                            variant="secondary"
                            size="sm"
                            className="h-8 shrink-0 rounded-full px-2.5 text-xs font-semibold"
                            disabled={qty >= entry.availableQty}
                            onClick={() =>
                              changeQty(
                                index,
                                Math.min(pieces, entry.availableQty - qty),
                              )
                            }
                          >
                            {t.pos.addStrip}
                          </Button>
                          <span className="shrink-0 rounded-full bg-brand-50 px-2 py-1 text-xs font-semibold text-brand-800 ring-1 ring-inset ring-brand-100 dark:bg-brand-950 dark:text-brand-100">
                            {breakdown.strips > 0
                              ? `= ${breakdown.strips} ${t.pos.strip}${breakdown.rest > 0 ? ` + ${breakdown.rest} ${t.pos.piece}` : ""}`
                              : `= ${qty} ${t.pos.piece}`}
                          </span>
                        </>
                      ) : null}
                      </span>
                    </li>
                  );
                })}
              </ul>
            )}
            {errors.items ? (
              <p className="mt-2 text-sm text-destructive">{errors.items.message}</p>
            ) : null}
          </CardContent>
        </Card>
      </div>

      <div className="min-w-0 space-y-4 lg:col-span-2">
        <Card>
          <CardContent className="space-y-4 pt-6">
            <div className="flex items-center gap-2.5">
              <span className="flex size-9 items-center justify-center rounded-xl bg-brand-50 text-brand-700 ring-1 ring-inset ring-brand-100 dark:bg-brand-950">
                <User className="size-5" aria-hidden="true" />
              </span>
              <h2 className="text-base font-semibold">{t.pos.customer}</h2>
            </div>
            {/* Customer-type selector (owner, 2026-12-16): Walk-in
                pays in full; Regular picks an existing customer;
                Due picks one or takes name + phone + address for a
                new Credit customer below. */}
            <div className="grid grid-cols-3 gap-2" role="group" aria-label={t.customers.customerType}>
              {(
                [
                  ["walkin", t.pos.customerTypeWalkIn],
                  ["regular", t.customers.typeRegular],
                  ["due", t.pos.customerTypeDue],
                ] as [PosCustomerMode, string][]
              ).map(([mode, label]) => (
                <button
                  key={mode}
                  type="button"
                  aria-pressed={customerMode === mode}
                  onClick={() => switchCustomerMode(mode)}
                  className={
                    customerMode === mode
                      ? "rounded-xl border border-brand-800 bg-gradient-to-b from-brand-500 via-brand-600 to-brand-800 px-2 py-2 text-sm font-medium text-white shadow-md shadow-brand-900/25 ring-1 ring-inset ring-white/25"
                      : "rounded-xl border border-brand-200 bg-white px-2 py-2 text-sm text-brand-800 shadow-sm hover:bg-brand-50 hover:shadow dark:bg-brand-950"
                  }
                >
                  {label}
                </button>
              ))}
            </div>
            {customerMode === "walkin" ? (
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <Label htmlFor="pos-customer-name">{t.pos.customerName}</Label>
                  <Input
                    id="pos-customer-name"
                    {...register("customerName")}
                    autoComplete="off"
                  />
                </div>
                <div>
                  <Label htmlFor="pos-customer-phone">{t.pos.customerPhone}</Label>
                  <Input
                    id="pos-customer-phone"
                    {...register("customerPhone")}
                    autoComplete="off"
                  />
                </div>
              </div>
            ) : pickedCustomer ? (
              <div className="flex items-center justify-between gap-2 rounded-xl border border-brand-200 bg-brand-50 px-3 py-2 text-sm shadow-sm">
                <span className="min-w-0">
                  <span className="flex flex-wrap items-center gap-1.5">
                    <span className="font-medium">{pickedCustomer.name}</span>
                    <Badge
                      variant={
                        pickedCustomer.customerType === "credit"
                          ? "default"
                          : "muted"
                      }
                    >
                      {pickedCustomer.customerType === "credit"
                        ? t.customers.typeCredit
                        : t.customers.typeRegular}
                    </Badge>
                  </span>
                  <span className="block text-xs text-muted-foreground">
                    {pickedCustomer.phone ?? t.pos.walkIn}
                  </span>
                </span>
                <Button type="button" variant="secondary" size="sm" onClick={clearCustomer}>
                  {t.pos.clearCustomer}
                </Button>
              </div>
            ) : (
              <>
                <div className="relative">
                  <Label htmlFor="pos-customer-search">
                    {customerMode === "due"
                      ? t.pos.pickCustomer
                      : t.pos.regularPickHint}
                  </Label>
                  <Input
                    id="pos-customer-search"
                    value={customerQuery}
                    onChange={(e) => {
                      setCustomerQuery(e.target.value);
                      if (e.target.value.trim().length < 2) setCustomerResults([]);
                    }}
                    placeholder={t.pos.customerSearchPlaceholder}
                    className="mt-1"
                    autoComplete="off"
                  />
                  {customerResults.length > 0 ? (
                    <ul className="absolute z-10 mt-1 w-full divide-y rounded-xl border border-brand-100 bg-background shadow-[0_8px_30px_-12px_rgb(10_43_67/0.25)]">
                      {customerResults.map((customer) => (
                        <li key={customer.id}>
                          <button
                            type="button"
                            onClick={() => pickCustomer(customer)}
                            className="block w-full px-3 py-2 text-left text-sm hover:bg-brand-50"
                          >
                            <span className="flex flex-wrap items-center gap-1.5">
                              <span className="font-medium">{customer.name}</span>
                              <Badge
                                variant={
                                  customer.customerType === "credit"
                                    ? "default"
                                    : "muted"
                                }
                              >
                                {customer.customerType === "credit"
                                  ? t.customers.typeCredit
                                  : t.customers.typeRegular}
                              </Badge>
                            </span>
                            {customer.phone ? (
                              <span className="block text-xs text-muted-foreground">
                                {customer.phone}
                              </span>
                            ) : null}
                          </button>
                        </li>
                      ))}
                    </ul>
                  ) : null}
                </div>
                {customerMode === "due" ? (
                  <div className="space-y-2">
                    <p className="text-sm text-muted-foreground">
                      {t.pos.dueNewCustomerHint}
                    </p>
                    <div>
                      <Label htmlFor="pos-due-name">{t.pos.dueCustomerName}</Label>
                      <Input
                        id="pos-due-name"
                        value={dueName}
                        onChange={(e) => setDueName(e.target.value)}
                        autoComplete="off"
                        className="mt-1"
                      />
                    </div>
                    <div>
                      <Label htmlFor="pos-due-phone">{t.pos.dueCustomerPhone}</Label>
                      <Input
                        id="pos-due-phone"
                        value={duePhone}
                        onChange={(e) => setDuePhone(e.target.value)}
                        autoComplete="off"
                        inputMode="tel"
                        className="mt-1"
                      />
                    </div>
                    <div>
                      <Label htmlFor="pos-due-address">{t.pos.dueCustomerAddress}</Label>
                      <Input
                        id="pos-due-address"
                        value={dueAddress}
                        onChange={(e) => setDueAddress(e.target.value)}
                        autoComplete="off"
                        className="mt-1"
                      />
                    </div>
                    {(dueName.trim() !== "" ||
                      duePhone.trim() !== "" ||
                      dueAddress.trim() !== "") &&
                    !dueCustomerDetailsValid(dueDetails) ? (
                      <p className="text-sm text-destructive">
                        {t.pos.dueFieldsRequired}
                      </p>
                    ) : null}
                  </div>
                ) : null}
              </>
            )}
            <div>
              <Label htmlFor="pos-branch">{t.inventory.branch}</Label>
              <PremiumSelect
                id="pos-branch"
                value={saleBranchId}
                onChange={(e) => onBranchChange(e.target.value)}
                className="mt-1 w-full rounded-xl border bg-background px-3 py-2 text-sm"
              >
                {branches.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name}
                  </option>
                ))}
              </PremiumSelect>
              {pendingBranchId ? (
                <div
                  role="alert"
                  className="mt-2 space-y-2 rounded-xl border-2 border-amber-300 bg-amber-50 p-3 text-sm dark:border-amber-800 dark:bg-amber-950/40"
                >
                  <p className="font-semibold">{cLabels.branchSwitchTitle}</p>
                  <p>{cLabels.branchSwitchNote}</p>
                  <div className="flex flex-wrap gap-2">
                    <Button
                      type="button"
                      size="sm"
                      onClick={() => switchBranch(pendingBranchId)}
                    >
                      {cLabels.branchSwitchConfirm}
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="secondary"
                      onClick={() => setPendingBranchId(null)}
                    >
                      {t.common.cancel}
                    </Button>
                  </div>
                </div>
              ) : null}
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="space-y-4 pt-6">
            <div className="flex items-center gap-2.5">
              <span className="flex size-9 items-center justify-center rounded-xl bg-brand-50 text-brand-700 ring-1 ring-inset ring-brand-100 dark:bg-brand-950">
                <Wallet className="size-5" aria-hidden="true" />
              </span>
              <h2 className="text-base font-semibold">{t.pos.paymentTitle}</h2>
            </div>
            <div>
              <Label>{t.pos.paymentMethod}</Label>
              <div className="mt-1 grid grid-cols-3 gap-2 sm:grid-cols-5 lg:grid-cols-3">
                {PAYMENT_METHODS.map((method) => (
                  <button
                    key={method}
                    type="button"
                    onClick={() => pickMethod(method)}
                    className={
                      paymentMethod === method
                        ? "rounded-xl border border-brand-800 bg-gradient-to-b from-brand-500 via-brand-600 to-brand-800 px-2 py-2 text-sm font-medium text-white shadow-md shadow-brand-900/25 ring-1 ring-inset ring-white/25"
                        : "rounded-xl border border-brand-200 bg-white px-2 py-2 text-sm text-brand-800 shadow-sm hover:bg-brand-50 hover:shadow dark:bg-brand-950"
                    }
                  >
                    <span className="flex items-center justify-center gap-1.5">
                      {method === "cash" ? (
                        <Banknote className="size-4" aria-hidden="true" />
                      ) : method === "card" ? (
                        <CreditCard className="size-4" aria-hidden="true" />
                      ) : (
                        <Smartphone className="size-4" aria-hidden="true" />
                      )}
                      {t.purchases[method]}
                    </span>
                  </button>
                ))}
              </div>
            </div>

            <div>
              <Label htmlFor="pos-discount">{t.pos.discount}</Label>
              <Input
                id="pos-discount"
                type="number"
                min="0"
                step="0.01"
                {...register("discount")}
              />
              {errors.discount ? (
                <p className="mt-1 text-sm text-destructive">{errors.discount.message}</p>
              ) : null}
            </div>

            <div>
              <Label htmlFor="pos-received">
                {paymentMethod === "cash" ? t.pos.cashReceived : t.pos.amountReceived}
              </Label>
              <Input
                id="pos-received"
                type="number"
                min="0"
                step="0.01"
                inputMode="decimal"
                value={receivedStr}
                onChange={(e) => setReceivedStr(e.target.value)}
                autoComplete="off"
              />
              {customerMode === "walkin" &&
              receivedStr !== "" &&
              received < total ? (
                <p className="mt-1 text-sm text-destructive">{t.pos.receivedShort}</p>
              ) : paymentMethod !== "cash" && received > total ? (
                <p className="mt-1 text-sm text-destructive">{t.pos.receivedOver}</p>
              ) : null}
              {customerMode === "walkin" ? (
                <p className="mt-1 text-sm text-muted-foreground">
                  {t.pos.dueSaleHint}
                </p>
              ) : null}
            </div>

            <dl className="space-y-1.5 rounded-2xl border border-brand-100 bg-brand-50/50 p-3.5 text-sm dark:bg-brand-950/30">
              <div className="flex justify-between">
                <dt className="text-muted-foreground">{t.pos.subtotal}</dt>
                <dd className="font-medium">{formatBDT(subtotal)}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-muted-foreground">{t.pos.discountLine}</dt>
                <dd className="font-medium">− {formatBDT(discount)}</dd>
              </div>
              <div className="flex justify-between border-t border-brand-100 pt-2 text-lg font-extrabold">
                <dt>{t.pos.totalToPay}</dt>
                <dd>{formatBDT(total)}</dd>
              </div>
              {pickedCustomer !== null || dueNewCustomerReady ? (
                <>
                  <div className="flex justify-between">
                    <dt className="text-muted-foreground">{t.pos.paidNow}</dt>
                    <dd className="font-medium">{formatBDT(paid)}</dd>
                  </div>
                  <div className="flex justify-between">
                    <dt className="text-muted-foreground">
                      {t.customers.due} ·{" "}
                      {pickedCustomer?.name ?? dueName.trim()}
                    </dt>
                    <dd className="font-medium">{formatBDT(due)}</dd>
                  </div>
                </>
              ) : null}
              {paymentMethod === "cash" && received > total ? (
                <div className="flex justify-between">
                  <dt className="text-muted-foreground">{t.pos.change}</dt>
                  <dd className="font-medium">{formatBDT(change)}</dd>
                </div>
              ) : null}
            </dl>

            {error ? (
              <p className="flex items-start gap-2 text-sm text-destructive">
                <CircleAlert className="mt-0.5 h-4 w-4 shrink-0" />
                {error}
              </p>
            ) : null}

            {belowCostConfirmOpen &&
            belowCostLines.length > 0 &&
            belowCostConfirmed !== belowCostSignature ? (
              <div
                role="alert"
                className="space-y-2 rounded-xl border-2 border-red-400 bg-red-50 p-3 text-sm dark:border-red-800 dark:bg-red-950/50"
              >
                <p className="flex items-start gap-2 font-semibold text-red-800 dark:text-red-300">
                  <CircleAlert
                    className="mt-0.5 size-4 shrink-0"
                    aria-hidden="true"
                  />
                  {t.pos.belowCostConfirmTitle}
                </p>
                <p className="leading-relaxed text-red-800 dark:text-red-200">
                  {t.pos.belowCostConfirmNote}
                </p>
                <ul className="list-inside list-disc space-y-0.5 text-red-800 dark:text-red-200">
                  {belowCostLines.map((line) => {
                    const lineEntry = priceByMedicine.get(line.id);
                    return (
                      <li key={line.id}>
                        {t.pos.belowCostLineDetail
                          .replace(
                            "{name}",
                            lineEntry
                              ? medicineDisplayName(
                                  lineEntry.medicine.brand_name,
                                  lineEntry.medicine.strength,
                                )
                              : line.id,
                          )
                          .replace(
                            "{price}",
                            formatBDT(line.effectiveUnitPrice),
                          )
                          .replace(
                            "{cost}",
                            formatBDT(line.purchasePrice ?? 0),
                          )
                          .replace("{loss}", formatBDT(line.loss))}
                      </li>
                    );
                  })}
                </ul>
                <p className="font-semibold text-red-800 dark:text-red-300">
                  {t.pos.belowCostTotalLoss.replace(
                    "{amount}",
                    formatBDT(belowCostTotalLoss(belowCostLines)),
                  )}
                </p>
                <div className="flex flex-wrap gap-2 pt-1">
                  <Button
                    type="button"
                    variant="destructive"
                    onClick={confirmBelowCostSale}
                  >
                    {t.pos.belowCostSellAnyway}
                  </Button>
                  <Button
                    type="button"
                    variant="secondary"
                    onClick={() => setBelowCostConfirmOpen(false)}
                  >
                    {t.pos.belowCostReview}
                  </Button>
                </div>
              </div>
            ) : null}

            {serverBelowCostOpen &&
            !canViewCost &&
            serverBelowCostConfirmed !== serverCheckSignature ? (
              <div
                role="alert"
                className="space-y-2 rounded-xl border-2 border-red-400 bg-red-50 p-3 text-sm dark:border-red-800 dark:bg-red-950/50"
              >
                <p className="flex items-start gap-2 font-semibold text-red-800 dark:text-red-300">
                  <CircleAlert
                    className="mt-0.5 size-4 shrink-0"
                    aria-hidden="true"
                  />
                  {t.pos.belowCostConfirmTitle}
                </p>
                <p className="leading-relaxed text-red-800 dark:text-red-200">
                  {t.pos.belowCostConfirmNote}
                </p>
                <div className="flex flex-wrap gap-2 pt-1">
                  <Button
                    type="button"
                    variant="destructive"
                    onClick={confirmServerBelowCostSale}
                  >
                    {t.pos.belowCostSellAnyway}
                  </Button>
                  <Button
                    type="button"
                    variant="secondary"
                    onClick={() => setServerBelowCostOpen(false)}
                  >
                    {t.pos.belowCostReview}
                  </Button>
                </div>
              </div>
            ) : null}

            <div className={fields.length > 0 ? "sticky bottom-[max(0.75rem,env(safe-area-inset-bottom))] z-20 -mx-1 rounded-2xl border bg-card/95 p-2 shadow-lg backdrop-blur" : "-mx-1 rounded-2xl border bg-card/95 p-2 shadow-sm"}>
            <Button
              type="submit"
              className="h-12 w-full rounded-xl text-base font-semibold"
              disabled={isPending || !canComplete}
            >
              {isPending
                ? t.pos.completingSale
                : `${online ? t.pos.completeSale : t.pos.queueSale} · ${formatBDT(total)}`}
            </Button>
            </div>
          </CardContent>
        </Card>
      </div>
      </form>
      {receiptSale ? (
        <QueuedSaleReceipt
          sale={receiptSale}
          branchName={
            branches.find((b) => b.id === receiptSale.branchId)?.name ?? ""
          }
          onClose={() => setReceiptSale(null)}
        />
      ) : null}
      {!online ? (
        <p className="mt-4 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-sm leading-relaxed text-amber-900">
          {t.pos.offlineSaleNote}
        </p>
      ) : null}
      {syncing ? (
        <p className="mt-4 text-sm text-muted-foreground">
          {t.pos.syncingSales}
        </p>
      ) : syncNote ? (
        <p className="mt-4 text-sm text-muted-foreground">{syncNote}</p>
      ) : null}
      {queued.length > 0 ? (
        <Card className="mt-4">
          <CardContent className="space-y-3 pt-6">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-sm font-semibold">
                {t.pos.queuedSales}
                {queued.filter(
                  (row) =>
                    row.organizationId === organizationId &&
                    (row.status === "pending" || row.status === "failed"),
                ).length > 0
                  ? ` · ${queued.filter((row) => row.organizationId === organizationId && (row.status === "pending" || row.status === "failed")).length}`
                  : ""}
              </p>
              {queued.some((row) => row.status === "synced") ? (
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={() => void clearSynced()}
                >
                  {cLabels.clearSynced}
                </Button>
              ) : null}
              {queued.some(
                (row) =>
                  row.organizationId === organizationId &&
                  (row.status === "pending" || row.status === "failed"),
              ) ? (
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  disabled={syncing}
                  onClick={() => void runSync()}
                >
                  {syncing ? t.pos.syncingSales : t.pos.syncNow}
                </Button>
              ) : null}
              <Button
                type="button"
                variant="secondary"
                size="sm"
                aria-label={
                  queuedCollapsed ? t.pos.queuedShow : t.pos.queuedHide
                }
                onClick={() => setQueuedCollapsed((v) => !v)}
              >
                {queuedCollapsed ? (
                  <ChevronDown aria-hidden="true" />
                ) : (
                  <ChevronUp aria-hidden="true" />
                )}
              </Button>
            </div>
            {queuedCollapsed ? null : (
            <ul className="divide-y">
              {queued.map((row) => (
                <li key={row.idempotencyKey} className="space-y-1 py-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-sm font-medium">
                      {isLegacyQueuedSale(row)
                        ? cLabels.legacy
                        : row.items
                            .slice(0, 2)
                            .map((item) => item.brandName)
                            .join(", ")}
                      {!isLegacyQueuedSale(row) && row.items.length > 2
                        ? ` +${row.items.length - 2}`
                        : ""}
                    </span>
                    <span className="text-sm font-semibold">
                      {formatBDT(row.total)}
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs text-muted-foreground">
                      {new Date(row.queuedAt).toLocaleString("en-GB", {
                        day: "numeric",
                        month: "short",
                        hour: "2-digit",
                        minute: "2-digit",
                      })}
                    </span>
                    <Badge
                      variant={
                        row.status === "failed"
                          ? "destructive"
                          : row.status === "synced"
                            ? "default"
                            : "secondary"
                      }
                    >
                      {row.status === "pending"
                        ? t.pos.queuedPending
                        : row.status === "syncing"
                          ? t.pos.queuedSyncing
                          : row.status === "failed"
                            ? t.pos.queuedFailed
                            : t.pos.queuedSynced}
                    </Badge>
                  </div>
                  {row.status === "failed" && !isLegacyQueuedSale(row) ? (
                    <p className="text-xs leading-relaxed text-destructive">
                      {row.errorCode ? cLabels.stuck : row.error}
                    </p>
                  ) : null}
                  <div className="flex flex-wrap gap-2">
                    {!isLegacyQueuedSale(row) &&
                    (row.status === "failed" || row.status === "syncing") ? (
                      <Button
                        type="button"
                        variant="secondary"
                        size="sm"
                        onClick={() => void retryQueuedSale(row.idempotencyKey)}
                      >
                        {t.pos.queuedRetry}
                      </Button>
                    ) : null}
                    {!isLegacyQueuedSale(row) &&
                    (row.status === "pending" || row.status === "failed") ? (
                      <Button
                        type="button"
                        variant="secondary"
                        size="sm"
                        onClick={() => setReceiptSale(row)}
                      >
                        {t.pos.queuedReceipt}
                      </Button>
                    ) : null}
                    {row.status === "pending" || row.status === "failed" ? (
                      <Button
                        type="button"
                        variant="secondary"
                        size="sm"
                        onClick={() => setDiscardKey(row.idempotencyKey)}
                      >
                        {cLabels.discard}
                      </Button>
                    ) : null}
                    {row.status === "synced" && row.syncedSaleId ? (
                      <Button type="button" variant="secondary" size="sm" asChild>
                        <Link href={`/sales/${row.syncedSaleId}/invoice`}>
                          {t.pos.queuedViewInvoice}
                        </Link>
                      </Button>
                    ) : null}
                  </div>
                  {discardKey === row.idempotencyKey ? (
                    <div
                      role="alert"
                      className="space-y-2 rounded-xl border-2 border-red-300 bg-red-50 p-3 text-sm dark:border-red-800 dark:bg-red-950/40"
                    >
                      <p className="font-semibold">{cLabels.discardTitle}</p>
                      <p>{cLabels.discardNote}</p>
                      <div className="flex flex-wrap gap-2">
                        <Button
                          type="button"
                          size="sm"
                          variant="destructive"
                          onClick={() => void discardQueued(row.idempotencyKey)}
                        >
                          {cLabels.discard}
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          variant="secondary"
                          onClick={() => setDiscardKey(null)}
                        >
                          {t.common.cancel}
                        </Button>
                      </div>
                    </div>
                  ) : null}
                </li>
              ))}
            </ul>
            )}
          </CardContent>
        </Card>
      ) : null}
      {editingMedicine ? (
        <PosMedicineEditDialog
          key={editingMedicine.medicine.id}
          medicine={editingMedicine.medicine}
          canEditMedicine={canEditMedicine}
          canEditPrices={canEditPrices}
          canViewCost={canViewCost}
          onClose={() => setEditingMedicine(null)}
          onSaved={(medicine, batches) => {
            setEditingMedicine(null);
            // Recompute the row from the returned batches (FEFO:
            // earliest expiry with stock sets price/qty) — the
            // list updates in place, no page refetch.
            const today = new Date().toISOString().slice(0, 10);
            const live = batches
              .filter((b) => b.quantityOnHand > 0 && b.expiryDate >= today)
              .sort((a, b) => a.expiryDate.localeCompare(b.expiryDate));
            setEditedSellable((prev) => ({
              ...prev,
              [medicine.id]: {
                medicine,
                branchId: saleBranchId,
                availableQty: live.reduce((sum, b) => sum + b.quantityOnHand, 0),
                unitPrice: live[0]?.sellingPrice ?? 0,
                priceTiers: live.map((b) => ({
                  batchNo: b.batchNo,
                  expiryDate: b.expiryDate,
                  qty: b.quantityOnHand,
                  unitPrice: b.sellingPrice,
                  purchasePrice: b.purchasePrice,
                })),
                fefoBatch: live[0]
                  ? {
                      batchNo: live[0].batchNo,
                      expiryDate: live[0].expiryDate,
                      qty: live[0].quantityOnHand,
                      purchasePrice: live[0].purchasePrice,
                    }
                  : null,
              },
            }));
          }}
          onChanged={() => router.refresh()}
        />
      ) : null}
      {stockEntry ? (
        <AddStockDialog
          key={stockEntry.id}
          entry={stockEntry}
          branchId={saleBranchId}
          canAddStock={canAddStock ?? false}
          open
          onClose={() => setStockEntry(null)}
        />
      ) : null}
      {stockMedicine ? (
        <AddStockDialog
          key={stockMedicine.id}
          entry={{
            id: stockMedicine.id,
            brand_name: stockMedicine.brand_name,
            generic_name: stockMedicine.generic_name,
            strength: stockMedicine.strength,
            dosage_form: stockMedicine.dosage_form,
            manufacturer: stockMedicine.manufacturer,
            retail_price: stockRetailPrice,
            pack_size: stockMedicine.pack_size,
          }}
          branchId={saleBranchId}
          medicineId={stockMedicine.id}
          medicineBarcode={stockMedicine.barcode}
          canAddStock={canAddStock ?? false}
          open
          onClose={() => {
            setStockMedicine(null);
            setStockRetailPrice(null);
          }}
        />
      ) : null}
      {scanOpen ? (
        <BarcodeScannerDialog
          open
          onClose={() => setScanOpen(false)}
          onDetected={onBarcodeScanned}
        />
      ) : null}
      {linkCode ? (
        <BarcodeLinkDialog
          key={linkCode}
          code={linkCode}
          sellable={sellable}
          outOfStock={outOfStock}
          canManageMedicines={canEditMedicine ?? false}
          onClose={() => setLinkCode(null)}
          onLinked={(entry) => {
            setLinkCode(null);
            addMedicine(entry);
            toast.success(
              t.barcode.addedToCart.replace(
                "{name}",
                medicineDisplayName(
                  entry.medicine.brand_name,
                  entry.medicine.strength,
                ),
              ),
            );
            router.refresh();
          }}
          onLinkedNoStock={(medicine, retailPrice) => {
            setLinkCode(null);
            toast.success(
              t.barcode.linkedNoStock.replace(
                "{name}",
                medicineDisplayName(medicine.brand_name, medicine.strength),
              ),
            );
            if (canAddStock) {
              setStockRetailPrice(retailPrice ?? null);
              setStockMedicine(medicine);
            }
            router.refresh();
          }}
        />
      ) : null}
    </>
  );
}
