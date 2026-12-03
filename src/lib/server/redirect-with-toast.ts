import { redirect } from "next/navigation";

/**
 * Toast keys a redirect can carry. The app's toast listener (mounted
 * in the root layout) shows the matching popup once on the landing
 * page, then strips the parameter — so a save that ends in a
 * redirect still gets its "Saved" / "Order completed" popup instead
 * of a silent page change.
 */
export type ToastKey = "saved" | "order-completed";

/** Redirect after a completed save, carrying a toast to show once. */
export function redirectWithToast(
  url: string,
  toast: ToastKey = "saved",
): never {
  const separator = url.includes("?") ? "&" : "?";
  redirect(`${url}${separator}toast=${toast}`);
}
