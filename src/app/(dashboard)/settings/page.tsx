import { redirect } from "next/navigation";
import { AuthError, requirePermission } from "@/lib/server/membership";
import { SubscriptionSection } from "@/components/subscriptions/subscription-section";
import { PageHeader } from "@/components/layout/page-header";

/**
 * Settings — Owner only (Phase 0 permission matrix).
 * The role is checked on the SERVER from the user's membership before
 * anything renders. Staff and Managers are sent back to the dashboard;
 * hiding the sidebar link alone would never be enough.
 *
 * Phase 9: the stale "coming in Phase 2" placeholder block was removed
 * at launch — the subscription section below is the real content.
 * Pharmacy-profile / preferences settings are future work.
 */
export default async function SettingsPage() {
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
  return (
    <div>
      <PageHeader
        title="Settings"
        description="Your pharmacy's settings and subscription."
      />
      <SubscriptionSection />
    </div>
  );
}
