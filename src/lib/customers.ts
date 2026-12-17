/**
 * Customer type (2026-12-16): a saved customer is Regular (pays in
 * full) or Credit (due/baki customer). Walk-in is not a type — it
 * means no customer was picked in POS. The type is a label for the
 * counter; it never changes the payment rules.
 */

export type CustomerType = "regular" | "credit";

export const CUSTOMER_TYPES: CustomerType[] = ["regular", "credit"];

/**
 * Read a row's type defensively: before migration 0048 is applied
 * the column is absent, and everyone counts as Regular.
 */
export function customerTypeOf(row: {
  customer_type?: string | null;
}): CustomerType {
  return row.customer_type === "credit" ? "credit" : "regular";
}

/**
 * POS customer-type selector (owner, 2026-12-16): at sale time the
 * counter picks Walk-in, Regular or Due. Due with a new customer
 * needs name + phone + address below the selector; the customer is
 * saved as Credit when the sale completes.
 */
export type PosCustomerMode = "walkin" | "regular" | "due";

export type DueCustomerDetails = {
  name: string;
  phone: string;
  address: string;
};

/** Loose BD mobile check for the due form (01…, +8801…, spaces ok). */
export function isValidBdMobile(phone: string): boolean {
  const digits = phone.replace(/\D/g, "");
  const local = digits.startsWith("880")
    ? `0${digits.slice(3)}`
    : digits.startsWith("1")
      ? `0${digits}`
      : digits;
  return /^01[3-9]\d{8}$/.test(local);
}

/** Same BD mobile in any written form (01… vs +8801…). */
export function sameBdPhone(
  a: string | null | undefined,
  b: string | null | undefined,
): boolean {
  if (!a || !b) return false;
  const norm = (value: string) => {
    const digits = value.replace(/\D/g, "");
    if (digits.length === 13 && digits.startsWith("880")) return digits;
    if (digits.length === 11 && digits.startsWith("01"))
      return `880${digits.slice(1)}`;
    if (digits.length === 10 && digits.startsWith("1")) return `880${digits}`;
    return digits;
  };
  const na = norm(a);
  return na.length >= 10 && na === norm(b);
}

export function dueCustomerDetailsValid(
  details: DueCustomerDetails,
): boolean {
  return (
    details.name.trim().length > 0 &&
    details.address.trim().length > 0 &&
    isValidBdMobile(details.phone)
  );
}
