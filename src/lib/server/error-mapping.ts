import {
  getDictionary,
  type Dictionary,
  type Locale,
} from "@/lib/i18n/dictionary";

/**
 * Error codes for every user-facing failure (Area C5).
 *
 * Server actions return `{ ok: false, error, errorCode }` where
 * `error` is the message already localized to the caller's picked
 * language (the locale cookie — see lib/i18n/server) and
 * `errorCode` is the stable code below. Clients keep rendering
 * `result.error` exactly as before (backward compatible); new code
 * may branch on `errorCode` or re-localize from `t.errors[errorCode]`.
 *
 * Raw database / RPC / Auth text NEVER reaches the user: known
 * messages map to a code, everything else falls back to the
 * caller's operation code (or `generic`). The original error is
 * not logged here — actions that need diagnostics log it themselves
 * before mapping.
 */

export type ErrorCode = keyof Dictionary["errors"];

export type ActionError = {
  ok: false;
  error: string;
  errorCode: ErrorCode;
  upgradeLink?: boolean;
};

export type DbErrorLike =
  | string
  | { message?: string | null; code?: string | null }
  | null
  | undefined;

/** Fill `{name}` placeholders in a dictionary template. */
export function fillTemplate(
  template: string,
  params?: Record<string, string | number>,
): string {
  if (!params) return template;
  return template.replace(/\{(\w+)\}/g, (whole, key: string) =>
    key in params ? String(params[key]) : whole,
  );
}

/** The localized message for a code, in an explicit locale. */
export function localizedError(
  code: ErrorCode,
  locale: Locale,
  params?: Record<string, string | number>,
): string {
  return fillTemplate(getDictionary(locale).errors[code], params);
}

/**
 * Build the failure result for an action, localized from the
 * caller's locale cookie. Server-only (reads cookies through
 * lib/i18n/server, imported lazily so this module's pure mapping
 * helpers stay importable from unit tests).
 */
export async function fail(
  code: ErrorCode,
  options?: {
    params?: Record<string, string | number>;
    upgradeLink?: boolean;
  },
): Promise<ActionError> {
  const { getServerLocale } = await import("@/lib/i18n/server");
  const locale = await getServerLocale();
  return {
    ok: false,
    error: localizedError(code, locale, options?.params),
    errorCode: code,
    ...(options?.upgradeLink ? { upgradeLink: true } : {}),
  };
}

/** Synchronous variant when the locale is already known. */
export function failWithLocale(
  code: ErrorCode,
  locale: Locale,
  options?: {
    params?: Record<string, string | number>;
    upgradeLink?: boolean;
  },
): ActionError {
  return {
    ok: false,
    error: localizedError(code, locale, options?.params),
    errorCode: code,
    ...(options?.upgradeLink ? { upgradeLink: true } : {}),
  };
}

/**
 * Known RPC / trigger messages (migrations 0001–0055) → codes.
 * Matched case-insensitively as substrings, most specific first.
 * Migration 0055 raises the stable codes `module_disabled` and
 * `subscription_locked` directly.
 */
const MESSAGE_RULES: [RegExp, ErrorCode][] = [
  [/module_disabled/, "moduleDisabled"],
  [/subscription_locked/, "subscriptionLocked"],
  [/switched off this module/, "moduleDisabled"],
  [/subscription has expired|grace period has passed/, "subscriptionLocked"],
  [/not authenticated|please log in|jwt expired|invalid jwt/, "unauthenticated"],
  [/plan allows up to \d+ users|user limit/, "planLimitUsers"],
  [/plan allows up to \d+ medicines/, "planLimitMedicines"],
  [/plan allows up to \d+ branch/, "planLimitBranches"],
  [/upgrade your plan/, "planLimit"],
  [/not enough stock/, "notEnoughStock"],
  [/stock cannot go below zero|below zero/, "stockBelowZero"],
  [/batch (was |is )?removed|removed batch/, "batchRemoved"],
  [/payment is more than|more than the (amount )?due|more than the sale total/, "paymentTooMuch"],
  [/invalid payment method/, "invalidPaymentMethod"],
  [/payment amount must be more than zero|payment cannot be negative|enter an amount more than zero|refund amount (must be more than zero|cannot be negative)/, "amountMustBePositive"],
  [/quantity must be more than zero|every item quantity|return quantity must be more than zero|initial quantity must be more than zero/, "quantityMustBePositive"],
  [/add at least one item|choose at least one item/, "addAtLeastOneItem"],
  [/discount cannot/, "discountInvalid"],
  [/full payment is required/, "fullPaymentRequired"],
  [/cannot return more than/, "returnTooMuch"],
  [/return condition/, "returnInvalid"],
  [/already has returned items/, "alreadyReturned"],
  [/no due left/, "noDueLeft"],
  [/no customer, so it has no due/, "noDueLeft"],
  [/sale total must be more than zero/, "saleTotalInvalid"],
  [/invoice number is required/, "invoiceNumberRequired"],
  [/every item needs a batch number|every item needs an expiry|batch number is required|expiry date is required/, "batchDetailsRequired"],
  [/opening float cannot be negative/, "openingFloatInvalid"],
  [/counted cash cannot be negative/, "countedCashInvalid"],
  [/prices cannot be negative|price cannot be negative|invoice total cannot be negative/, "priceInvalid"],
  [/reason is required for a stock adjustment|invalid adjustment type/, "invalidInput"],
  [/applied delta already recorded|this batch already exists/, "alreadyExists"],
  [/valid bangladesh mobile/, "phoneInvalid"],
  [/due sale needs the customer/, "dueCustomerDetailsRequired"],
  [/cannot add a new due customer/, "dueCustomerNotAllowed"],
  [/already have an open shift/, "shiftAlreadyOpen"],
  [/shift is already closed/, "shiftAlreadyClosed"],
  [/shift not found/, "shiftNotFound"],
  [/only the shift owner|only pharmacy members can (open|close) a shift/, "forbidden"],
  [/branch not found/, "branchNotFound"],
  [/does not belong to your pharmacy/, "branchNotYours"],
  [/medicine not found/, "medicineNotFound"],
  [/customer not found/, "customerNotFound"],
  [/supplier not found/, "supplierNotFound"],
  [/purchase item not found|purchase not found/, "purchaseNotFound"],
  [/sale not found|sale item not found/, "saleNotFound"],
  [/batch not found/, "batchNotFound"],
  [/payment not found/, "paymentNotFound"],
  [/subscription not found/, "subscriptionNotFound"],
  [/stock take item not found/, "stockTakeNotFound"],
  [/stock take is not completed/, "invalidInput"],
  [/only a pending payment can be verified/, "paymentAlreadyVerified"],
  [/only a trial or active subscription/, "subscriptionStateInvalid"],
  [/enter the transaction id/, "transactionIdRequired"],
  [/invalid plan/, "planInvalid"],
  [/enter a new end date/, "validEndDate"],
  [/only a (draft|confirmed) purchase|payments can only be recorded for a confirmed purchase|cannot reverse a purchase with recorded payments/, "purchaseStateInvalid"],
  [/only a completed sale/, "saleStateInvalid"],
  [/already a member of this pharmacy/, "alreadyMember"],
  [/stock_takes.*(does not exist|not exist)|relation "stock_takes" does not exist/, "stockTakeNotSetup"],
  [/forbidden|only pharmacy members|owner or manager only|owner only|platform admin only|does not allow this/, "forbidden"],
];

/** Postgres SQLSTATE → code, when the message itself is unknown. */
const PG_CODE_RULES: Record<string, ErrorCode> = {
  "23505": "alreadyExists", // unique_violation
  "23503": "notFound", // foreign_key_violation
  "23514": "invalidInput", // check_violation
  "23502": "invalidInput", // not_null_violation
  "22P02": "invalidInput", // invalid_text_representation
  "22003": "invalidInput", // numeric_value_out_of_range
  "42501": "forbidden", // insufficient_privilege (RLS)
  "42P01": "generic", // undefined_table — setup incomplete
  PGRST116: "notFound", // no rows for .single()
};

/**
 * Map a database/RPC error to a stable code. `fallback` is the
 * operation's own code ("Could not save the medicine") used when
 * the message is not one we recognize — the raw text is dropped.
 */
export function mapDbError(
  error: DbErrorLike,
  fallback: ErrorCode = "generic",
): ErrorCode {
  if (!error) return fallback;
  const message = (
    typeof error === "string" ? error : (error.message ?? "")
  ).toLowerCase();
  for (const [pattern, code] of MESSAGE_RULES) {
    if (pattern.test(message)) return code;
  }
  const pgCode = typeof error === "string" ? undefined : error.code;
  if (pgCode && PG_CODE_RULES[pgCode]) {
    // A missing table is only "stock takes not set up" in that
    // module; elsewhere the operation fallback reads better.
    if (pgCode === "42P01") return fallback;
    return PG_CODE_RULES[pgCode];
  }
  return fallback;
}

/** Supabase Auth messages → codes; unknown stays the fallback. */
export function mapAuthError(
  error: DbErrorLike,
  fallback: ErrorCode = "generic",
): ErrorCode {
  if (!error) return fallback;
  const message = (
    typeof error === "string" ? error : (error.message ?? "")
  ).toLowerCase();
  if (/invalid login credentials|invalid email or password/.test(message)) {
    return "loginFailed";
  }
  if (/email not confirmed/.test(message)) return "loginFailed";
  if (/user already registered|already been registered/.test(message)) {
    return "emailAlreadyHasAccount";
  }
  if (/password should be at least|password is too short/.test(message)) {
    return "passwordTooShort";
  }
  if (/unable to validate email|invalid email/.test(message)) {
    return "validEmail";
  }
  if (/rate limit|too many requests/.test(message)) return "generic";
  return mapDbError(error, fallback);
}

/**
 * Extract the numeric limit from a plan-limit helper message
 * ("Your Starter plan allows up to 100 medicines…") so the
 * localized template can carry the same number. Returns undefined
 * when no number is present — the template then keeps `{max}`,
 * so callers should fall back to the plain `planLimit` code.
 */
export function planLimitMax(message: string | null | undefined): number | undefined {
  const match = /up to (\d+)/.exec(message ?? "");
  return match ? Number(match[1]) : undefined;
}
