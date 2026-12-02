import { createClient } from "@/lib/supabase/server";
import {
  requireMembership,
  requirePermission,
} from "@/lib/server/membership";

/**
 * Phase 6 report fetchers (server only). Every RPC call is scoped to
 * the user's own organization, resolved from their authenticated
 * membership — the browser never supplies an organization_id. The
 * RPCs re-check the caller's role in the database (owner/manager for
 * reports, owner-only for profit), so a direct call with another
 * pharmacy's id is refused there too.
 *
 * A failed RPC returns the zero/empty shape instead of throwing, so a
 * report page degrades to "no data" rather than a 500.
 */

export type SalesSummary = {
  gross_sales: number;
  discounts: number;
  returns: number;
  net_sales: number;
  sale_count: number;
  cogs: number;
  gross_profit: number;
};

export type SalesDayRow = {
  day: string;
  gross_sales: number;
  discounts: number;
  returns: number;
  net_sales: number;
  sale_count: number;
};

export type ProfitRow = SalesSummary & {
  expenses: number;
  net_profit: number;
};

export type PurchasesSummary = {
  total: number;
  paid: number;
  outstanding: number;
  purchase_count: number;
};

export type ExpensesSummary = { total: number; expense_count: number };

export type ExpensesByCategoryRow = {
  category: string;
  total: number;
  expense_count: number;
};

export type StockValue = {
  batch_count: number;
  total_units: number;
  stock_value_purchase: number;
  stock_value_selling: number;
};

export type LowStockRow = {
  medicine_id: string;
  brand_name: string;
  strength: string | null;
  batch_no: string;
  expiry_date: string;
  quantity_on_hand: number;
  selling_price: number;
};

export type ExpiryRow = {
  batch_id: string;
  medicine_id: string;
  brand_name: string;
  generic_name: string | null;
  strength: string | null;
  batch_no: string;
  expiry_date: string;
  quantity_on_hand: number;
  purchase_price: number;
  selling_price: number;
  bucket: string;
};

export type TopSellingRow = {
  medicine_id: string;
  brand_name: string;
  strength: string | null;
  units_sold: number;
  revenue: number;
};

export type StockSummary = {
  total_batches: number;
  total_units: number;
  in_stock: number;
  low_stock: number;
  out_of_stock: number;
  expired: number;
};

export type PaymentSummary = {
  received: number;
  paid_out: number;
  outstanding: number;
};

const ZERO_SALES: SalesSummary = {
  gross_sales: 0,
  discounts: 0,
  returns: 0,
  net_sales: 0,
  sale_count: 0,
  cogs: 0,
  gross_profit: 0,
};

const ZERO_PROFIT: ProfitRow = { ...ZERO_SALES, expenses: 0, net_profit: 0 };

const ZERO_PURCHASES: PurchasesSummary = {
  total: 0,
  paid: 0,
  outstanding: 0,
  purchase_count: 0,
};

const ZERO_EXPENSES: ExpensesSummary = { total: 0, expense_count: 0 };

const ZERO_STOCK: StockValue = {
  batch_count: 0,
  total_units: 0,
  stock_value_purchase: 0,
  stock_value_selling: 0,
};

async function orgAndClient() {
  const { organization } = await requireMembership();
  const supabase = await createClient();
  return { organization, supabase };
}

export async function getSalesSummary(
  branchId: string | null,
  from: string,
  to: string,
): Promise<SalesSummary> {
  await requirePermission("reports.view");
  const { organization, supabase } = await orgAndClient();
  const { data, error } = await supabase.rpc("report_sales_summary", {
    p_organization_id: organization.id,
    p_branch_id: branchId,
    p_from: from,
    p_to: to,
  });
  if (error || !data || data.length === 0) return ZERO_SALES;
  return data[0] as SalesSummary;
}

export async function getSalesByDay(
  branchId: string | null,
  from: string,
  to: string,
): Promise<SalesDayRow[]> {
  await requirePermission("reports.view");
  const { organization, supabase } = await orgAndClient();
  const { data, error } = await supabase.rpc("report_sales_by_day", {
    p_organization_id: organization.id,
    p_branch_id: branchId,
    p_from: from,
    p_to: to,
  });
  if (error || !data) return [];
  return data as SalesDayRow[];
}

export async function getProfit(
  branchId: string | null,
  from: string,
  to: string,
): Promise<ProfitRow> {
  await requirePermission("reports.viewAll");
  const { organization, supabase } = await orgAndClient();
  const { data, error } = await supabase.rpc("report_profit", {
    p_organization_id: organization.id,
    p_branch_id: branchId,
    p_from: from,
    p_to: to,
  });
  if (error || !data || data.length === 0) return ZERO_PROFIT;
  return data[0] as ProfitRow;
}

export async function getPurchasesSummary(
  branchId: string | null,
  from: string,
  to: string,
): Promise<PurchasesSummary> {
  await requirePermission("reports.view");
  const { organization, supabase } = await orgAndClient();
  const { data, error } = await supabase.rpc("report_purchases_summary", {
    p_organization_id: organization.id,
    p_branch_id: branchId,
    p_from: from,
    p_to: to,
  });
  if (error || !data || data.length === 0) return ZERO_PURCHASES;
  return data[0] as PurchasesSummary;
}

export async function getExpensesSummary(
  branchId: string | null,
  from: string,
  to: string,
): Promise<ExpensesSummary> {
  await requirePermission("reports.view");
  const { organization, supabase } = await orgAndClient();
  const { data, error } = await supabase.rpc("report_expenses_summary", {
    p_organization_id: organization.id,
    p_branch_id: branchId,
    p_from: from,
    p_to: to,
  });
  if (error || !data || data.length === 0) return ZERO_EXPENSES;
  return data[0] as ExpensesSummary;
}

export async function getExpensesByCategory(
  branchId: string | null,
  from: string,
  to: string,
): Promise<ExpensesByCategoryRow[]> {
  await requirePermission("reports.view");
  const { organization, supabase } = await orgAndClient();
  const { data, error } = await supabase.rpc("report_expenses_by_category", {
    p_organization_id: organization.id,
    p_branch_id: branchId,
    p_from: from,
    p_to: to,
  });
  if (error || !data) return [];
  return data as ExpensesByCategoryRow[];
}

export async function getStockValue(
  branchId: string | null,
): Promise<StockValue> {
  await requirePermission("reports.view");
  const { organization, supabase } = await orgAndClient();
  const { data, error } = await supabase.rpc("report_stock_value", {
    p_organization_id: organization.id,
    p_branch_id: branchId,
  });
  if (error || !data || data.length === 0) return ZERO_STOCK;
  return data[0] as StockValue;
}

export async function getLowStock(
  branchId: string | null,
  limit = 20,
): Promise<LowStockRow[]> {
  await requirePermission("reports.view");
  const { organization, supabase } = await orgAndClient();
  const { data, error } = await supabase.rpc("report_low_stock", {
    p_organization_id: organization.id,
    p_branch_id: branchId,
    p_limit: limit,
  });
  if (error || !data) return [];
  return data as LowStockRow[];
}

export async function getExpiry(
  branchId: string | null,
  bucket: string,
): Promise<ExpiryRow[]> {
  await requirePermission("reports.view");
  const { organization, supabase } = await orgAndClient();
  const { data, error } = await supabase.rpc("report_expiry", {
    p_organization_id: organization.id,
    p_branch_id: branchId,
    p_bucket: bucket,
  });
  if (error || !data) return [];
  return data as ExpiryRow[];
}

const ZERO_STOCK_SUMMARY: StockSummary = {
  total_batches: 0,
  total_units: 0,
  in_stock: 0,
  low_stock: 0,
  out_of_stock: 0,
  expired: 0,
};

const ZERO_PAYMENT: PaymentSummary = {
  received: 0,
  paid_out: 0,
  outstanding: 0,
};

/** Best-selling medicines in the range, net of returns (dashboard). */
export async function getTopSelling(
  branchId: string | null,
  from: string,
  to: string,
  limit = 5,
): Promise<TopSellingRow[]> {
  await requirePermission("reports.view");
  const { organization, supabase } = await orgAndClient();
  const { data, error } = await supabase.rpc("report_top_selling", {
    p_organization_id: organization.id,
    p_branch_id: branchId,
    p_from: from,
    p_to: to,
    p_limit: limit,
  });
  if (error || !data) return [];
  return data as TopSellingRow[];
}

/** Batch counts by stock bucket for the dashboard donut. */
export async function getStockSummary(
  branchId: string | null,
): Promise<StockSummary> {
  await requirePermission("reports.view");
  const { organization, supabase } = await orgAndClient();
  const { data, error } = await supabase.rpc("report_stock_summary", {
    p_organization_id: organization.id,
    p_branch_id: branchId,
  });
  if (error || !data || data.length === 0) return ZERO_STOCK_SUMMARY;
  return data[0] as StockSummary;
}

/** Cash received / paid out in the range, plus what is still owed. */
export async function getPaymentSummary(
  branchId: string | null,
  from: string,
  to: string,
): Promise<PaymentSummary> {
  await requirePermission("reports.view");
  const { organization, supabase } = await orgAndClient();
  const { data, error } = await supabase.rpc("report_payment_summary", {
    p_organization_id: organization.id,
    p_branch_id: branchId,
    p_from: from,
    p_to: to,
  });
  if (error || !data || data.length === 0) return ZERO_PAYMENT;
  return data[0] as PaymentSummary;
}
