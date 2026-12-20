-- ---------------------------------------------------------------------------
-- 0053 — Remove a batch without deleting history (owner 2026-12-20)
-- ---------------------------------------------------------------------------
-- The POS Edit medicine dialog can now remove a batch. The batch row
-- is never deleted: sale_items and stock_movements point at it, and
-- past invoices must never change. Removing clears the stock through
-- the ledger (adjust_stock ADJUSTMENT_OUT, count_correction) and
-- stamps removed_at; listBatches() filters removed batches out of
-- POS, inventory, the medicine page and the edit dialog.
-- The app tolerates this migration landing after the code: a removed
-- batch's stock is already 0, so it cannot sell either way.
-- ---------------------------------------------------------------------------

alter table public.inventory_batches
  add column if not exists removed_at timestamptz;
