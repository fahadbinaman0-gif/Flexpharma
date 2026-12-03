import { redirect } from "next/navigation";
import type { ReactNode } from "react";
import { AuthError, requirePermission } from "@/lib/server/membership";

/**
 * Settings layout — Owner only (Phase 0 permission matrix). The role
 * is checked on the SERVER from the user's membership before anything
 * under /settings renders, hub or sub-page. Staff and Managers are
 * sent back to the dashboard; hiding the sidebar link alone would
 * never be enough.
 */
export default async function SettingsLayout({
  children,
}: {
  children: ReactNode;
}) {
  try {
    await requirePermission("settings.manage");
  } catch (error) {
    if (error instanceof AuthError) {
      if (error.code === "unauthenticated") redirect("/login");
      if (error.code === "no-membership") redirect("/create-pharmacy");
      redirect("/dashboard"); // forbidden
    }
    throw error;
  }
  return <>{children}</>;
}
