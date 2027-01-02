/**
 * Minimal typed shape of the Phase 2 Supabase database.
 * Kept in step with supabase/migrations/0001_phase2_tenancy.sql.
 * Later phases extend this type as new tables land.
 *
 * NOTE: these are `type` aliases, not `interface`s, on purpose.
 * supabase-js checks the Database type against its GenericSchema
 * (Row must extend Record<string, unknown>), and interfaces do NOT
 * get an implicit index signature — with interfaces the check fails
 * and every typed query/rpc collapses to `never`.
 */

export type AppRole = "owner" | "manager" | "staff";

export type MembershipStatus = "active" | "invited" | "disabled";

export type OrganizationStatus = "active" | "suspended" | "closed";

export type ProfileRow = {
  id: string;
  full_name: string;
  phone: string | null;
  /** Optional personal details, editable in Settings → My account (migration 0032). */
  date_of_birth: string | null;
  gender: string | null;
  /** Optional personal details, editable in Settings → My account (migration 0033). */
  address: string | null;
  avatar_url: string | null;
  created_at: string;
  updated_at: string;
};

export type OrganizationRow = {
  id: string;
  name: string;
  phone: string;
  address: string;
  drug_license_no: string | null;
  proprietor_name: string | null;
  email: string | null;
  opening_hours: string | null;
  /** Invoice settings (Settings → Invoice, migration 0040). */
  invoice_settings: Record<string, unknown> | null;
  /** Welcome setup dismissal (migration 0047); null = never dismissed.
   * Read with a separate query so the app works before 0047 is applied. */
  welcome_setup_dismissed_at: string | null;
  status: OrganizationStatus;
  created_at: string;
  updated_at: string;
};

export type BranchRow = {
  id: string;
  organization_id: string;
  name: string;
  address: string | null;
  phone: string | null;
  is_default: boolean;
  created_at: string;
  updated_at: string;
};

export type MembershipRow = {
  id: string;
  organization_id: string;
  user_id: string;
  role: AppRole;
  status: MembershipStatus;
  created_at: string;
  updated_at: string;
};

/** Staff invite (migration 0054). Token stored hashed, service-role only. */
export type StaffInviteRow = {
  id: string;
  organization_id: string;
  email: string;
  role: "manager" | "staff";
  token_hash: string;
  invited_by: string | null;
  expires_at: string;
  accepted_at: string | null;
  revoked_at: string | null;
  last_sent_at: string | null;
  created_at: string;
};

/** Bring-again list item (migration 0056). medicine_id null = typed name. */
export type BringAgainItemRow = {
  id: string;
  organization_id: string;
  medicine_id: string | null;
  medicine_name: string;
  note: string | null;
  qty_note: number | null;
  status: "pending" | "brought";
  created_by: string | null;
  created_at: string;
  brought_at: string | null;
};

/** A membership joined with its organization (what server code works with). */
export type MembershipWithOrganization = MembershipRow & {
  organizations: Pick<
    OrganizationRow,
    | "id"
    | "name"
    | "phone"
    | "address"
    | "drug_license_no"
    | "proprietor_name"
    | "email"
    | "opening_hours"
    | "invoice_settings"
    | "status"
  >;
};

export type PlatformAdminRow = {
  id: string;
  user_id: string;
  granted_by: string | null;
  created_at: string;
};

export type StockMovementType =
  | "PURCHASE"
  | "SALE"
  | "SALE_RETURN"
  | "PURCHASE_RETURN"
  | "ADJUSTMENT_IN"
  | "ADJUSTMENT_OUT"
  | "DAMAGE"
  | "EXPIRED"
  | "BRANCH_TRANSFER";

export type MedicineRow = {
  id: string;
  organization_id: string;
  brand_name: string;
  generic_name: string | null;
  strength: string | null;
  dosage_form: string | null;
  manufacturer: string | null;
  barcode: string | null;
  pack_size: string | null;
  unit: string | null;
  min_stock: number;
  data_source: string;
  last_verified_at: string | null;
  is_active: boolean;
  created_at: string;
  updated_at: string;
};

export type MedicineCatalogRow = {
  id: string;
  system:
    | "allopathic"
    | "ayurvedic"
    | "herbal"
    | "homeopathic_biochemic"
    | "unani";
  brand_name: string;
  generic_name: string | null;
  strength: string | null;
  dosage_form: string | null;
  manufacturer: string | null;
  retail_price: number | null;
  use_for: "Human" | "Animal" | null;
  source_ref: string | null;
  created_at: string;
};

export type InventoryBatchRow = {
  id: string;
  organization_id: string;
  branch_id: string;
  medicine_id: string;
  batch_no: string;
  expiry_date: string;
  purchase_price: number;
  selling_price: number;
  quantity_on_hand: number;
  /** Set when the batch is removed (migration 0053); absent before it. */
  removed_at?: string | null;
  created_at: string;
  updated_at: string;
};

export type StockMovementRow = {
  id: string;
  organization_id: string;
  branch_id: string;
  batch_id: string;
  medicine_id: string;
  type: StockMovementType;
  qty_change: number;
  allow_negative: boolean;
  adjustment_reason: string | null;
  reference_type: string | null;
  reference_id: string | null;
  note: string | null;
  created_by: string | null;
  created_at: string;
};

export type PurchaseStatus = "draft" | "confirmed" | "reversed";

export type PaymentMethod = "cash" | "bkash" | "nagad" | "card" | "other";

export type SupplierRow = {
  id: string;
  organization_id: string;
  name: string;
  phone: string | null;
  contact_person: string | null;
  address: string | null;
  is_active: boolean;
  created_at: string;
  updated_at: string;
};

export type CustomerRow = {
  id: string;
  organization_id: string;
  name: string;
  phone: string | null;
  address: string | null;
  notes: string | null;
  /** 'regular' | 'credit' (migration 0048); absent before it applies. */
  customer_type?: string;
  is_active: boolean;
  created_at: string;
  updated_at: string;
};

export type PrescriptionRow = {
  id: string;
  organization_id: string;
  branch_id: string | null;
  patient_name: string;
  patient_phone: string | null;
  doctor_name: string | null;
  note: string | null;
  photo_path: string | null;
  prescription_date: string;
  refill_days: number | null;
  /** Generated in the DB: prescription_date + refill_days. */
  refill_due_date: string | null;
  created_by: string | null;
  created_at: string;
  updated_at: string;
};

export type AppointmentRow = {
  id: string;
  organization_id: string;
  branch_id: string | null;
  patient_name: string;
  patient_phone: string | null;
  doctor_name: string | null;
  note: string | null;
  /** Stored instant (timestamptz); entered/shown in Asia/Dhaka. */
  appointment_at: string;
  status: "scheduled" | "done" | "cancelled" | "no_show";
  created_by: string | null;
  created_at: string;
  updated_at: string;
};

export type StockTakeRow = {
  id: string;
  organization_id: string;
  branch_id: string | null;
  name: string | null;
  note: string | null;
  status: "draft" | "completed";
  apply_note: string | null;
  created_by: string | null;
  completed_by: string | null;
  completed_at: string | null;
  created_at: string;
  updated_at: string;
};

export type StockTakeItemRow = {
  id: string;
  stock_take_id: string;
  organization_id: string;
  medicine_id: string | null;
  batch_id: string | null;
  medicine_label: string;
  batch_no: string;
  expiry_date: string | null;
  /** quantity_on_hand snapshot when the batch joined the count. */
  system_qty: number;
  counted_qty: number | null;
  applied_delta: number | null;
  created_at: string;
  updated_at: string;
};

export type OrganizationModuleAccessRow = {
  id: string;
  organization_id: string;
  role: string;
  module: string;
  enabled: boolean;
  created_at: string;
  updated_at: string;
};

export type PurchaseRow = {
  id: string;
  organization_id: string;
  branch_id: string;
  supplier_id: string;
  invoice_no: string;
  invoice_total: number | null;
  status: PurchaseStatus;
  subtotal: number;
  total: number;
  paid_amount: number;
  idempotency_key: string;
  created_by: string | null;
  created_at: string;
  updated_at: string;
};

export type PurchaseItemRow = {
  id: string;
  purchase_id: string;
  organization_id: string;
  branch_id: string;
  medicine_id: string;
  batch_no: string;
  expiry_date: string;
  quantity: number;
  quantity_returned: number;
  purchase_price: number;
  selling_price: number;
  line_total: number;
  created_at: string;
};

export type SaleReturnRow = {
  id: string;
  organization_id: string;
  branch_id: string;
  sale_id: string;
  condition: "good" | "damaged";
  refund_amount: number;
  /** Cash actually handed back (migration 0055); old rows backfilled = refund_amount. */
  cash_refund_amount: number;
  /** Part of the refund that offset the sale's due instead of cash (0055). */
  due_offset_amount: number;
  refund_method: string;
  note: string | null;
  idempotency_key: string;
  created_by: string | null;
  created_at: string;
};

export type SaleReturnItemRow = {
  id: string;
  sale_return_id: string;
  sale_item_id: string;
  medicine_id: string;
  batch_id: string;
  quantity: number;
  unit_price: number;
  purchase_price: number;
  line_total: number;
  created_at: string;
};

export type PurchaseReturnRow = {
  id: string;
  organization_id: string;
  branch_id: string;
  purchase_id: string;
  refund_amount: number;
  note: string | null;
  idempotency_key: string;
  created_by: string | null;
  created_at: string;
};

export type PurchaseReturnItemRow = {
  id: string;
  purchase_return_id: string;
  purchase_item_id: string;
  medicine_id: string;
  batch_id: string;
  batch_no: string;
  quantity: number;
  purchase_price: number;
  line_total: number;
  created_at: string;
};

export type PaymentRow = {
  id: string;
  organization_id: string;
  branch_id: string;
  type: "sale" | "purchase";
  reference_type: string;
  reference_id: string;
  direction: "in" | "out";
  method: PaymentMethod;
  amount: number;
  note: string | null;
  idempotency_key: string;
  created_by: string | null;
  created_at: string;
};

export type SaleStatus = "completed" | "returned";

/** Expense categories (Phase 6) — fixed list, shown in the form. */
export type ExpenseCategory =
  | "rent"
  | "utilities"
  | "salaries"
  | "transport"
  | "maintenance"
  | "marketing"
  | "other";

export type ExpenseRow = {
  id: string;
  organization_id: string;
  branch_id: string;
  category: ExpenseCategory;
  amount: number;
  /** How it was paid (migration 0055); cash expenses leave the shift drawer. */
  payment_method: PaymentMethod;
  expense_date: string;
  note: string | null;
  created_by: string | null;
  created_at: string;
};

export type ShiftRow = {
  id: string;
  organization_id: string;
  branch_id: string;
  opened_by: string | null;
  opened_by_name: string | null;
  status: "open" | "closed";
  opened_at: string;
  closed_at: string | null;
  opening_float: number;
  cash_sales_total: number | null;
  cash_sales_count: number | null;
  /** Ledger snapshot at close (migration 0055): cash payments in/out
   * by the opener in the shift window, and their cash expenses. */
  cash_in_total: number | null;
  cash_out_total: number | null;
  cash_expenses_total: number | null;
  cash_in_count: number | null;
  cash_out_count: number | null;
  cash_expenses_count: number | null;
  counted_cash: number | null;
  expected_cash: number | null;
  variance: number | null;
  created_at: string;
};

export type SaleRow = {
  id: string;
  organization_id: string;
  branch_id: string;
  invoice_no: string;
  status: SaleStatus;
  subtotal: number;
  discount: number;
  total: number;
  paid_amount: number;
  payment_method: PaymentMethod;
  customer_name: string | null;
  customer_phone: string | null;
  customer_id: string | null;
  sold_by: string | null;
  idempotency_key: string;
  created_at: string;
};

export type SaleItemRow = {
  id: string;
  sale_id: string;
  medicine_id: string;
  batch_id: string;
  batch_no: string;
  quantity: number;
  quantity_returned: number;
  unit_price: number;
  /** Batch purchase price snapshot at sale time (migration 0055);
   * backfilled and NOT NULL with default 0. */
  unit_cost: number;
  line_total: number;
  created_at: string;
};

export type PlatformAuditLogRow = {
  id: string;
  actor_email: string | null;
  action: string;
  target_type: string | null;
  target_id: string | null;
  details: Record<string, unknown> | null;
  created_at: string;
};

export type PlatformSettingRow = {
  key: string;
  value: number;
  updated_at: string;
};

export type SubscriptionPlan = "starter" | "standard" | "professional" | "business";

export type SubscriptionStatus = "trial" | "active" | "expired" | "cancelled";

export type SubscriptionRow = {
  id: string;
  organization_id: string;
  plan: SubscriptionPlan;
  status: SubscriptionStatus;
  trial_ends_at: string;
  current_period_start: string | null;
  current_period_end: string | null;
  created_at: string;
  updated_at: string;
};

export type SubscriptionPaymentStatus = "pending" | "verified" | "rejected";

export type SubscriptionPaymentRow = {
  id: string;
  organization_id: string;
  plan: SubscriptionPlan;
  amount: number;
  method: "bkash" | "nagad" | "bank" | "other";
  trx_id: string;
  status: SubscriptionPaymentStatus;
  note: string | null;
  submitted_by: string | null;
  verified_by: string | null;
  verified_at: string | null;
  created_at: string;
};

/**
 * Masked views (migration 0055): same columns as the base tables,
 * but cost columns are null unless the caller is the Owner. App
 * reads that need cost go through these views — the base tables'
 * cost columns are revoked for authenticated/anon.
 */
export type InventoryBatchMaskedRow = Omit<
  InventoryBatchRow,
  "purchase_price"
> & { purchase_price: number | null };

export type PurchaseItemMaskedRow = Omit<
  PurchaseItemRow,
  "purchase_price" | "line_total"
> & {
  purchase_price: number | null;
  line_total: number | null;
};

export type SaleReturnItemMaskedRow = Omit<
  SaleReturnItemRow,
  "purchase_price"
> & {
  purchase_price: number | null;
  organization_id: string;
};

export type PurchaseReturnItemMaskedRow = Omit<
  PurchaseReturnItemRow,
  "purchase_price" | "line_total"
> & {
  purchase_price: number | null;
  line_total: number | null;
  organization_id: string;
};

export type Database = {
  public: {
    Tables: {
      profiles: {
        Row: ProfileRow;
        Insert: Pick<ProfileRow, "id" | "full_name"> & Partial<Pick<ProfileRow, "phone">>;
        Update: Partial<
          Pick<
            ProfileRow,
            | "full_name"
            | "phone"
            | "date_of_birth"
            | "gender"
            | "address"
            | "avatar_url"
          >
        >;
        Relationships: [];
      };
      organizations: {
        Row: OrganizationRow;
        Insert: Pick<OrganizationRow, "name" | "phone" | "address"> &
          Partial<Pick<OrganizationRow, "status">>;
        Update: Partial<
          Pick<
            OrganizationRow,
            | "name"
            | "phone"
            | "address"
            | "drug_license_no"
            | "proprietor_name"
            | "email"
            | "opening_hours"
            | "invoice_settings"
            | "status"
          >
        >;
        Relationships: [];
      };
      branches: {
        Row: BranchRow;
        Insert: Pick<BranchRow, "organization_id" | "name"> &
          Partial<Pick<BranchRow, "address" | "phone" | "is_default">>;
        Update: Partial<Pick<BranchRow, "name" | "address" | "phone" | "is_default">>;
        Relationships: [
          {
            foreignKeyName: "branches_organization_id_fkey";
            columns: ["organization_id"];
            isOneToOne: false;
            referencedRelation: "organizations";
            referencedColumns: ["id"];
          },
        ];
      };
      memberships: {
        Row: MembershipRow;
        Insert: Pick<MembershipRow, "organization_id" | "user_id" | "role"> &
          Partial<Pick<MembershipRow, "status">>;
        Update: Partial<Pick<MembershipRow, "role" | "status">>;
        Relationships: [
          {
            foreignKeyName: "memberships_organization_id_fkey";
            columns: ["organization_id"];
            isOneToOne: false;
            referencedRelation: "organizations";
            referencedColumns: ["id"];
          },
        ];
      };
      staff_invites: {
        Row: StaffInviteRow;
        Insert: Pick<
          StaffInviteRow,
          "organization_id" | "email" | "role" | "token_hash" | "expires_at"
        > &
          Partial<
            Pick<
              StaffInviteRow,
              "invited_by" | "accepted_at" | "revoked_at" | "last_sent_at"
            >
          >;
        Update: Partial<
          Pick<
            StaffInviteRow,
            "token_hash" | "expires_at" | "accepted_at" | "revoked_at" | "last_sent_at"
          >
        >;
        Relationships: [];
      };
      bring_again_items: {
        Row: BringAgainItemRow;
        Insert: Pick<
          BringAgainItemRow,
          "organization_id" | "medicine_name"
        > &
          Partial<
            Pick<
              BringAgainItemRow,
              "medicine_id" | "note" | "qty_note" | "status" | "created_by" | "brought_at"
            >
          >;
        Update: Partial<
          Pick<
            BringAgainItemRow,
            "medicine_id" | "medicine_name" | "note" | "qty_note" | "status" | "brought_at"
          >
        >;
        Relationships: [
          {
            foreignKeyName: "bring_again_items_organization_id_fkey";
            columns: ["organization_id"];
            isOneToOne: false;
            referencedRelation: "organizations";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "bring_again_items_medicine_id_fkey";
            columns: ["medicine_id"];
            isOneToOne: false;
            referencedRelation: "medicines";
            referencedColumns: ["id"];
          },
        ];
      };
      platform_admins: {
        Row: PlatformAdminRow;
        Insert: Pick<PlatformAdminRow, "user_id"> &
          Partial<Pick<PlatformAdminRow, "granted_by">>;
        Update: never;
        Relationships: [];
      };
      medicines: {
        Row: MedicineRow;
        Insert: Pick<MedicineRow, "organization_id" | "brand_name"> &
          Partial<
            Pick<
              MedicineRow,
              | "generic_name"
              | "strength"
              | "dosage_form"
              | "manufacturer"
              | "barcode"
              | "pack_size"
              | "unit"
              | "min_stock"
              | "data_source"
              | "last_verified_at"
              | "is_active"
            >
          >;
        Update: Partial<
          Pick<
            MedicineRow,
            | "brand_name"
            | "generic_name"
            | "strength"
            | "dosage_form"
            | "manufacturer"
            | "barcode"
            | "pack_size"
            | "unit"
            | "min_stock"
            | "data_source"
            | "last_verified_at"
            | "is_active"
          >
        >;
        Relationships: [
          {
            foreignKeyName: "medicines_organization_id_fkey";
            columns: ["organization_id"];
            isOneToOne: false;
            referencedRelation: "organizations";
            referencedColumns: ["id"];
          },
        ];
      };
      medicine_catalog: {
        Row: MedicineCatalogRow;
        Insert: Pick<
          MedicineCatalogRow,
          "system" | "brand_name"
        > &
          Partial<
            Pick<
              MedicineCatalogRow,
              | "generic_name"
              | "strength"
              | "dosage_form"
              | "manufacturer"
              | "retail_price"
              | "use_for"
              | "source_ref"
            >
          >;
        Update: never;
        Relationships: [];
      };
      inventory_batches: {
        Row: InventoryBatchRow;
        Insert: Pick<
          InventoryBatchRow,
          | "organization_id"
          | "branch_id"
          | "medicine_id"
          | "batch_no"
          | "expiry_date"
          | "purchase_price"
          | "selling_price"
        > &
          Partial<Pick<InventoryBatchRow, "quantity_on_hand">>;
        Update: Partial<
          Pick<
            InventoryBatchRow,
            | "batch_no"
            | "expiry_date"
            | "purchase_price"
            | "selling_price"
            | "removed_at"
          >
        >;
        Relationships: [
          {
            foreignKeyName: "inventory_batches_organization_id_fkey";
            columns: ["organization_id"];
            isOneToOne: false;
            referencedRelation: "organizations";
            referencedColumns: ["id"];
          },
        ];
      };
      stock_movements: {
        Row: StockMovementRow;
        Insert: Pick<
          StockMovementRow,
          | "organization_id"
          | "branch_id"
          | "batch_id"
          | "medicine_id"
          | "type"
          | "qty_change"
        > &
          Partial<
            Pick<
              StockMovementRow,
              | "reference_type"
              | "reference_id"
              | "note"
              | "created_by"
              | "allow_negative"
              | "adjustment_reason"
            >
          >;
        Update: never;
        Relationships: [
          {
            foreignKeyName: "stock_movements_batch_id_fkey";
            columns: ["batch_id"];
            isOneToOne: false;
            referencedRelation: "inventory_batches";
            referencedColumns: ["id"];
          },
        ];
      };
      suppliers: {
        Row: SupplierRow;
        Insert: Pick<SupplierRow, "organization_id" | "name"> &
          Partial<
            Pick<SupplierRow, "phone" | "contact_person" | "address" | "is_active">
          >;
        Update: Partial<
          Pick<SupplierRow, "name" | "phone" | "contact_person" | "address" | "is_active">
        >;
        Relationships: [
          {
            foreignKeyName: "suppliers_organization_id_fkey";
            columns: ["organization_id"];
            isOneToOne: false;
            referencedRelation: "organizations";
            referencedColumns: ["id"];
          },
        ];
      };
      customers: {
        Row: CustomerRow;
        Insert: Pick<CustomerRow, "organization_id" | "name"> &
          Partial<
            Pick<
              CustomerRow,
              "phone" | "address" | "notes" | "is_active" | "customer_type"
            >
          >;
        Update: Partial<
          Pick<
            CustomerRow,
            "name" | "phone" | "address" | "notes" | "is_active" | "customer_type"
          >
        >;
        Relationships: [
          {
            foreignKeyName: "customers_organization_id_fkey";
            columns: ["organization_id"];
            isOneToOne: false;
            referencedRelation: "organizations";
            referencedColumns: ["id"];
          },
        ];
      };
      prescriptions: {
        Row: PrescriptionRow;
        Insert: Pick<PrescriptionRow, "organization_id" | "patient_name"> &
          Partial<
            Pick<
              PrescriptionRow,
              | "id"
              | "branch_id"
              | "patient_phone"
              | "doctor_name"
              | "note"
              | "photo_path"
              | "prescription_date"
              | "refill_days"
              | "created_by"
            >
          >;
        Update: Partial<
          Pick<
            PrescriptionRow,
            | "patient_name"
            | "patient_phone"
            | "doctor_name"
            | "note"
            | "photo_path"
            | "refill_days"
          >
        >;
        Relationships: [
          {
            foreignKeyName: "prescriptions_organization_id_fkey";
            columns: ["organization_id"];
            isOneToOne: false;
            referencedRelation: "organizations";
            referencedColumns: ["id"];
          },
        ];
      };
      appointments: {
        Row: AppointmentRow;
        Insert: Pick<
          AppointmentRow,
          "organization_id" | "patient_name" | "appointment_at"
        > &
          Partial<
            Pick<
              AppointmentRow,
              | "id"
              | "branch_id"
              | "patient_phone"
              | "doctor_name"
              | "note"
              | "status"
              | "created_by"
            >
          >;
        Update: Partial<
          Pick<
            AppointmentRow,
            | "patient_name"
            | "patient_phone"
            | "doctor_name"
            | "note"
            | "appointment_at"
            | "status"
          >
        >;
        Relationships: [
          {
            foreignKeyName: "appointments_organization_id_fkey";
            columns: ["organization_id"];
            isOneToOne: false;
            referencedRelation: "organizations";
            referencedColumns: ["id"];
          },
        ];
      };
      stock_takes: {
        Row: StockTakeRow;
        Insert: Pick<StockTakeRow, "organization_id"> &
          Partial<
            Pick<
              StockTakeRow,
              "id" | "branch_id" | "name" | "note" | "created_by"
            >
          >;
        Update: Partial<
          Pick<
            StockTakeRow,
            | "name"
            | "note"
            | "status"
            | "apply_note"
            | "completed_by"
            | "completed_at"
          >
        >;
        Relationships: [
          {
            foreignKeyName: "stock_takes_organization_id_fkey";
            columns: ["organization_id"];
            isOneToOne: false;
            referencedRelation: "organizations";
            referencedColumns: ["id"];
          },
        ];
      };
      stock_take_items: {
        Row: StockTakeItemRow;
        Insert: Pick<
          StockTakeItemRow,
          | "stock_take_id"
          | "organization_id"
          | "medicine_label"
          | "system_qty"
        > &
          Partial<
            Pick<
              StockTakeItemRow,
              | "id"
              | "medicine_id"
              | "batch_id"
              | "batch_no"
              | "expiry_date"
              | "counted_qty"
            >
          >;
        Update: Partial<
          Pick<StockTakeItemRow, "counted_qty" | "applied_delta">
        >;
        Relationships: [
          {
            foreignKeyName: "stock_take_items_stock_take_id_fkey";
            columns: ["stock_take_id"];
            isOneToOne: false;
            referencedRelation: "stock_takes";
            referencedColumns: ["id"];
          },
        ];
      };
      organization_module_access: {
        Row: OrganizationModuleAccessRow;
        Insert: Pick<
          OrganizationModuleAccessRow,
          "organization_id" | "role" | "module"
        > &
          Partial<Pick<OrganizationModuleAccessRow, "enabled">>;
        Update: Partial<Pick<OrganizationModuleAccessRow, "enabled">>;
        Relationships: [
          {
            foreignKeyName: "organization_module_access_organization_id_fkey";
            columns: ["organization_id"];
            isOneToOne: false;
            referencedRelation: "organizations";
            referencedColumns: ["id"];
          },
        ];
      };
      purchases: {
        Row: PurchaseRow;
        Insert: Pick<
          PurchaseRow,
          "organization_id" | "branch_id" | "supplier_id" | "invoice_no"
        > &
          Partial<
            Pick<
              PurchaseRow,
              | "status"
              | "subtotal"
              | "total"
              | "paid_amount"
              | "idempotency_key"
              | "created_by"
              | "invoice_total"
            >
          >;
        Update: Partial<Pick<PurchaseRow, "status" | "paid_amount">>;
        Relationships: [
          {
            foreignKeyName: "purchases_supplier_id_fkey";
            columns: ["supplier_id"];
            isOneToOne: false;
            referencedRelation: "suppliers";
            referencedColumns: ["id"];
          },
        ];
      };
      purchase_items: {
        Row: PurchaseItemRow;
        Insert: Pick<
          PurchaseItemRow,
          | "purchase_id"
          | "organization_id"
          | "branch_id"
          | "medicine_id"
          | "batch_no"
          | "expiry_date"
          | "quantity"
          | "purchase_price"
          | "selling_price"
          | "line_total"
        >;
        Update: never;
        Relationships: [
          {
            foreignKeyName: "purchase_items_purchase_id_fkey";
            columns: ["purchase_id"];
            isOneToOne: false;
            referencedRelation: "purchases";
            referencedColumns: ["id"];
          },
        ];
      };
      payments: {
        Row: PaymentRow;
        Insert: Pick<
          PaymentRow,
          | "organization_id"
          | "branch_id"
          | "type"
          | "reference_type"
          | "reference_id"
          | "direction"
          | "method"
          | "amount"
        > &
          Partial<Pick<PaymentRow, "note" | "idempotency_key" | "created_by">>;
        Update: never;
        Relationships: [];
      };
      shifts: {
        Row: ShiftRow;
        Insert: never;
        Update: never;
        Relationships: [];
      };
      sales: {
        Row: SaleRow;
        Insert: never;
        Update: never;
        Relationships: [];
      };
      sale_items: {
        Row: SaleItemRow;
        Insert: never;
        Update: never;
        Relationships: [
          {
            foreignKeyName: "sale_items_sale_id_fkey";
            columns: ["sale_id"];
            isOneToOne: false;
            referencedRelation: "sales";
            referencedColumns: ["id"];
          },
        ];
      };
      sale_returns: {
        Row: SaleReturnRow;
        Insert: never;
        Update: never;
        Relationships: [];
      };
      sale_return_items: {
        Row: SaleReturnItemRow;
        Insert: never;
        Update: never;
        Relationships: [];
      };
      purchase_returns: {
        Row: PurchaseReturnRow;
        Insert: never;
        Update: never;
        Relationships: [];
      };
      purchase_return_items: {
        Row: PurchaseReturnItemRow;
        Insert: never;
        Update: never;
        Relationships: [];
      };
      expenses: {
        Row: ExpenseRow;
        Insert: Pick<
          ExpenseRow,
          "organization_id" | "branch_id" | "category" | "amount"
        > &
          Partial<
            Pick<ExpenseRow, "expense_date" | "note" | "created_by" | "payment_method">
          >;
        Update: never;
        Relationships: [];
      };
      subscriptions: {
        Row: SubscriptionRow;
        Insert: never;
        Update: never;
        Relationships: [
          {
            foreignKeyName: "subscriptions_organization_id_fkey";
            columns: ["organization_id"];
            isOneToOne: true;
            referencedRelation: "organizations";
            referencedColumns: ["id"];
          },
        ];
      };
      subscription_payments: {
        Row: SubscriptionPaymentRow;
        Insert: Pick<
          SubscriptionPaymentRow,
          "organization_id" | "plan" | "amount" | "method" | "trx_id"
        > &
          Partial<Pick<SubscriptionPaymentRow, "note" | "submitted_by">>;
        Update: never;
        Relationships: [];
      };
    };
    Views: {
      inventory_batches_masked: {
        Row: InventoryBatchMaskedRow;
        Insert: never;
        Update: never;
        Relationships: [];
      };
      purchase_items_masked: {
        Row: PurchaseItemMaskedRow;
        Insert: never;
        Update: never;
        Relationships: [];
      };
      sale_return_items_masked: {
        Row: SaleReturnItemMaskedRow;
        Insert: never;
        Update: never;
        Relationships: [];
      };
      purchase_return_items_masked: {
        Row: PurchaseReturnItemMaskedRow;
        Insert: never;
        Update: never;
        Relationships: [];
      };
    };
    Functions: {
      create_pharmacy: {
        Args: {
          p_name: string;
          p_phone: string;
          p_address: string;
          p_branch_name: string;
          p_branch_address?: string | null;
        };
        Returns: string;
      };
      is_organization_member: {
        Args: { p_organization_id: string };
        Returns: boolean;
      };
      organization_role: {
        Args: { p_organization_id: string };
        Returns: string | null;
      };
      invite_member: {
        Args: {
          p_organization_id: string;
          p_user_id: string;
          p_role: string;
        };
        Returns: undefined;
      };
      add_staff_member: {
        Args: {
          p_organization_id: string;
          p_user_id: string;
          p_role: string;
        };
        Returns: undefined;
      };
      activate_invited_membership: {
        Args: Record<string, never>;
        Returns: undefined;
      };
      list_org_members: {
        Args: { p_organization_id: string };
        Returns: {
          membership_id: string;
          user_id: string;
          email: string;
          full_name: string | null;
          role: string;
          status: string;
          created_at: string;
        }[];
      };
      set_default_branch: {
        Args: { p_branch_id: string };
        Returns: undefined;
      };
      is_platform_admin: {
        Args: Record<string, never>;
        Returns: boolean;
      };
      platform_overview: {
        Args: Record<string, never>;
        Returns: {
          total_pharmacies: number;
          total_branches: number;
          total_users: number;
          total_memberships: number;
        }[];
      };
      list_pharmacies: {
        Args: Record<string, never>;
        Returns: {
          organization_id: string;
          pharmacy_name: string;
          phone: string;
          address: string | null;
          created_at: string;
          owner_name: string | null;
          owner_email: string | null;
          branch_count: number;
          member_count: number;
        }[];
      };
      add_batch: {
        Args: {
          p_organization_id: string;
          p_branch_id: string;
          p_medicine_id: string;
          p_batch_no: string;
          p_expiry_date: string;
          p_purchase_price: number;
          p_selling_price: number;
          p_quantity: number;
        };
        Returns: string;
      };
      adjust_stock: {
        Args: {
          p_batch_id: string;
          p_type: string;
          p_quantity: number;
          p_note?: string | null;
          p_reason?: string | null;
        };
        Returns: string;
      };
      record_stock_take_applied: {
        Args: {
          p_item_id: string;
          p_delta: number;
        };
        Returns: undefined;
      };
      dismiss_welcome_setup: {
        Args: { p_organization_id: string };
        Returns: undefined;
      };
      fefo_batches: {
        Args: {
          p_organization_id: string;
          p_branch_id: string;
          p_medicine_id: string;
        };
        Returns: {
          batch_id: string;
          batch_no: string;
          expiry_date: string;
          quantity_on_hand: number;
          selling_price: number;
        }[];
      };
      remove_demo_data: {
        Args: { p_organization_id: string };
        Returns: number;
      };
      create_purchase_draft: {
        Args: {
          p_organization_id: string;
          p_branch_id: string;
          p_supplier_id: string;
          p_invoice_no: string;
          p_items: unknown;
          p_idempotency_key: string;
          p_invoice_total?: number | null;
        };
        Returns: string;
      };
      confirm_purchase: {
        Args: { p_purchase_id: string };
        Returns: string;
      };
      record_purchase_payment: {
        Args: {
          p_purchase_id: string;
          p_method: string;
          p_amount: number;
          p_note?: string | null;
          p_idempotency_key?: string | null;
        };
        Returns: string;
      };
      reverse_purchase: {
        Args: { p_purchase_id: string };
        Returns: string;
      };
      create_sale: {
        Args: {
          p_organization_id: string;
          p_branch_id: string;
          p_items: unknown;
          p_discount?: number | null;
          p_payment_method?: string | null;
          p_paid_amount?: number | null;
          p_customer_name?: string | null;
          p_customer_phone?: string | null;
          p_idempotency_key?: string | null;
          p_customer_id?: string | null;
          p_allow_negative?: boolean;
        };
        Returns: string;
      };
      reverse_sale: {
        Args: { p_sale_id: string };
        Returns: string;
      };
      create_sale_with_due_customer: {
        Args: {
          p_organization_id: string;
          p_branch_id: string;
          p_items: unknown;
          p_discount?: number | null;
          p_payment_method?: string | null;
          p_paid_amount?: number | null;
          p_idempotency_key?: string | null;
          p_allow_negative?: boolean;
          p_customer_name?: string | null;
          p_customer_phone?: string | null;
          p_customer_address?: string | null;
        };
        Returns: unknown;
      };
      open_shift: {
        Args: { p_branch_id: string; p_opening_float?: number | null };
        Returns: string;
      };
      close_shift: {
        Args: { p_shift_id: string; p_counted_cash: number };
        Returns: unknown;
      };
      create_sale_return: {
        Args: {
          p_sale_id: string;
          p_items: unknown;
          p_condition?: string | null;
          p_idempotency_key?: string | null;
        };
        Returns: string;
      };
      create_purchase_return: {
        Args: {
          p_purchase_id: string;
          p_items: unknown;
          p_idempotency_key?: string | null;
        };
        Returns: string;
      };
      supplier_balances: {
        Args: { p_organization_id: string };
        Returns: {
          supplier_id: string;
          outstanding: number;
        }[];
      };
      customer_balances: {
        Args: { p_organization_id: string };
        Returns: {
          customer_id: string;
          outstanding: number;
        }[];
      };
      catalog_stats: {
        Args: Record<string, never>;
        Returns: {
          system: string;
          medicine_count: number;
        }[];
      };
      public_catalog_count: {
        Args: Record<string, never>;
        Returns: number;
      };
      search_catalog_smart: {
        Args: {
          p_term: string;
          p_system: string | null;
          p_limit: number;
        };
        Returns: MedicineCatalogRow[];
      };
      directory_counts: {
        Args: Record<string, never>;
        Returns: {
          brands: number;
          generics: number;
          manufacturers: number;
          forms: number;
        }[];
      };
      directory_brands: {
        Args: {
          p_letter: string | null;
          p_q: string | null;
          p_system: string | null;
          p_manufacturer: string | null;
          p_form: string | null;
          p_limit: number;
          p_offset: number;
        };
        Returns: {
          brand_name: string;
          generic_name: string | null;
          system: string;
          variants: number;
          total_count: number;
        }[];
      };
      directory_generics: {
        Args: {
          p_letter: string | null;
          p_q: string | null;
          p_limit: number;
          p_offset: number;
        };
        Returns: {
          generic_name: string;
          brands: number;
          total_count: number;
        }[];
      };
      directory_companies: {
        Args: {
          p_letter: string | null;
          p_q: string | null;
          p_limit: number;
          p_offset: number;
        };
        Returns: {
          manufacturer: string;
          brands: number;
          generics: number;
          total_count: number;
        }[];
      };
      directory_forms: {
        Args: Record<string, never>;
        Returns: {
          dosage_form: string;
          medicines: number;
        }[];
      };
      directory_company_stats: {
        Args: { p_manufacturer: string };
        Returns: {
          brands: number;
          generics: number;
          medicines: number;
        }[];
      };
      directory_generic_brands: {
        Args: {
          p_generic: string;
          p_company: string | null;
          p_strength: string | null;
          p_sort: string;
          p_limit: number;
          p_offset: number;
        };
        Returns: (MedicineCatalogRow & { total_count: number })[];
      };
      directory_generic_filters: {
        Args: { p_generic: string };
        Returns: {
          manufacturers: string[] | null;
          strengths: string[] | null;
        }[];
      };
      directory_brand_variants: {
        Args: { p_brand: string };
        Returns: MedicineCatalogRow[];
      };
      sale_due: {
        Args: { p_sale_id: string };
        Returns: number;
      };
      record_due_payment: {
        Args: {
          p_sale_id: string;
          p_method: string;
          p_amount: number;
          p_note?: string | null;
          p_idempotency_key?: string | null;
        };
        Returns: string;
      };
      submit_subscription_payment: {
        Args: {
          p_organization_id: string;
          p_plan: string;
          p_amount: number;
          p_method: string;
          p_trx_id: string;
          p_note?: string | null;
        };
        Returns: string;
      };
      list_subscriptions: {
        Args: Record<string, never>;
        Returns: {
          organization_id: string;
          pharmacy_name: string;
          owner_email: string | null;
          plan: string | null;
          status: string | null;
          trial_ends_at: string | null;
          current_period_end: string | null;
        }[];
      };
      list_subscription_payments: {
        Args: { p_status?: string | null };
        Returns: {
          payment_id: string;
          organization_id: string;
          pharmacy_name: string;
          plan: string;
          amount: number;
          method: string;
          trx_id: string;
          status: string;
          submitted_email: string | null;
          created_at: string;
        }[];
      };
      verify_subscription_payment: {
        Args: { p_payment_id: string; p_approve: boolean };
        Returns: string;
      };
      set_subscription_end: {
        Args: { p_organization_id: string; p_new_end_date: string };
        Returns: string;
      };
      list_platform_audit_log: {
        Args: { p_limit?: number | null };
        Returns: {
          id: string;
          actor_email: string | null;
          action: string;
          target_type: string | null;
          target_id: string | null;
          details: unknown;
          created_at: string;
        }[];
      };
      list_platform_settings: {
        Args: Record<string, never>;
        Returns: {
          key: string;
          value: unknown;
          updated_at: string;
        }[];
      };
      get_developer_login: {
        Args: Record<string, never>;
        Returns: unknown;
      };
      set_developer_login: {
        Args: { p_value: unknown };
        Returns: string;
      };
      log_developer_login_event: {
        Args: { p_action: string; p_username: string };
        Returns: string;
      };
      get_plan_prices: {
        Args: Record<string, never>;
        Returns: {
          key: string;
          value: unknown;
        }[];
      };
      update_platform_setting: {
        Args: { p_key: string; p_value: unknown };
        Returns: string;
      };
      check_below_cost: {
        Args: {
          p_organization_id: string;
          p_branch_id: string;
          p_medicine_id: string;
          p_unit_price: number;
        };
        Returns: boolean;
      };
      preview_purchase_refund: {
        Args: { p_purchase_id: string; p_items: unknown };
        Returns: number;
      };
      update_batch_cost: {
        Args: { p_batch_id: string; p_purchase_price: number };
        Returns: undefined;
      };
      report_sales_summary: {
        Args: {
          p_organization_id: string;
          p_branch_id?: string | null;
          p_from: string;
          p_to: string;
        };
        Returns: {
          gross_sales: number;
          discounts: number;
          returns: number;
          net_sales: number;
          sale_count: number;
          /** Null for non-owner callers (migration 0055). */
          cogs: number | null;
          gross_profit: number | null;
        }[];
      };
      report_sales_by_day: {
        Args: {
          p_organization_id: string;
          p_branch_id?: string | null;
          p_from: string;
          p_to: string;
        };
        Returns: {
          day: string;
          gross_sales: number;
          discounts: number;
          returns: number;
          net_sales: number;
          sale_count: number;
        }[];
      };
      report_profit: {
        Args: {
          p_organization_id: string;
          p_branch_id?: string | null;
          p_from: string;
          p_to: string;
        };
        Returns: {
          gross_sales: number;
          discounts: number;
          returns: number;
          net_sales: number;
          /** Null for non-owner callers (migration 0055). */
          cogs: number | null;
          gross_profit: number | null;
          expenses: number;
          net_profit: number | null;
        }[];
      };
      report_top_selling: {
        Args: {
          p_organization_id: string;
          p_branch_id?: string | null;
          p_from: string;
          p_to: string;
          p_limit?: number;
        };
        Returns: {
          medicine_id: string;
          brand_name: string;
          strength: string | null;
          units_sold: number;
          revenue: number;
        }[];
      };
      report_stock_summary: {
        Args: {
          p_organization_id: string;
          p_branch_id?: string | null;
        };
        Returns: {
          total_batches: number;
          total_units: number;
          in_stock: number;
          low_stock: number;
          out_of_stock: number;
          expired: number;
        }[];
      };
      report_payment_summary: {
        Args: {
          p_organization_id: string;
          p_branch_id?: string | null;
          p_from: string;
          p_to: string;
        };
        Returns: {
          received: number;
          paid_out: number;
          outstanding: number;
        }[];
      };
      report_purchases_summary: {
        Args: {
          p_organization_id: string;
          p_branch_id?: string | null;
          p_from: string;
          p_to: string;
        };
        Returns: {
          total: number;
          paid: number;
          outstanding: number;
          purchase_count: number;
        }[];
      };
      report_expenses_summary: {
        Args: {
          p_organization_id: string;
          p_branch_id?: string | null;
          p_from: string;
          p_to: string;
        };
        Returns: { total: number; expense_count: number }[];
      };
      report_expenses_by_category: {
        Args: {
          p_organization_id: string;
          p_branch_id?: string | null;
          p_from: string;
          p_to: string;
        };
        Returns: {
          category: string;
          total: number;
          expense_count: number;
        }[];
      };
      report_stock_value: {
        Args: { p_organization_id: string; p_branch_id?: string | null };
        Returns: {
          batch_count: number;
          total_units: number;
          /** Null for non-owner callers (migration 0055). */
          stock_value_purchase: number | null;
          stock_value_selling: number;
        }[];
      };
      report_low_stock: {
        Args: {
          p_organization_id: string;
          p_branch_id?: string | null;
          p_limit?: number | null;
        };
        Returns: {
          medicine_id: string;
          brand_name: string;
          strength: string | null;
          batch_no: string;
          expiry_date: string;
          quantity_on_hand: number;
          selling_price: number;
        }[];
      };
      report_expiry: {
        Args: {
          p_organization_id: string;
          p_branch_id?: string | null;
          p_bucket: string;
        };
        Returns: {
          batch_id: string;
          medicine_id: string;
          brand_name: string;
          generic_name: string | null;
          strength: string | null;
          batch_no: string;
          expiry_date: string;
          quantity_on_hand: number;
          /** Null for non-owner callers (migration 0055). */
          purchase_price: number | null;
          selling_price: number;
          bucket: string;
        }[];
      };
    };
    Enums: {
      [_ in never]: never;
    };
    CompositeTypes: {
      [_ in never]: never;
    };
  };
}
