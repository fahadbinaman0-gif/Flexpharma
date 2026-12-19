import { Mail, UserRound } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { StaffResetPasswordForm } from "@/components/staff/staff-reset-password-form";
import type { StaffMember } from "@/lib/server/staff";
import { setStaffStatusFormAction } from "@/lib/server/staff-actions";
import { getServerDictionary } from "@/lib/i18n/server";

/**
 * Staff table (Phase 11) — server-rendered, Owner only.
 *
 * Row actions are direct Server Action references (.bind), never inline
 * wrappers (see the form-action rule in staff-actions.ts).
 *
 * The Owner's own row has no actions: you cannot change your own
 * status, and the Owner can never be deactivated.
 */
export async function StaffTable({
  members,
  currentUserId,
}: {
  members: StaffMember[];
  currentUserId: string;
}) {
  const t = await getServerDictionary();
  if (members.length === 0) {
    return (
      <Card>
        <CardContent className="p-5 text-sm text-muted-foreground">
          {t.staff.noStaff}
        </CardContent>
      </Card>
    );
  }

  const statusVariant = (status: StaffMember["status"]) =>
    status === "active"
      ? ("default" as const)
      : status === "invited"
        ? ("secondary" as const)
        : ("muted" as const);

  const statusLabel = (status: StaffMember["status"]) =>
    status === "active"
      ? t.staff.statuses.active
      : status === "invited"
        ? t.staff.statuses.invited
        : t.staff.statuses.disabled;

  const roleLabel = (role: StaffMember["role"]) =>
    role === "owner"
      ? t.staff.owner
      : role === "manager"
        ? t.staff.roles.manager
        : t.staff.roles.staff;

  return (
    <div className="grid gap-3 sm:grid-cols-2">
      {members.map((member) => (
        <Card key={member.membershipId}>
          <CardContent className="flex h-full flex-col gap-3 p-4">
            <div className="flex items-center gap-3">
              <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-brand-50 text-brand-700 dark:bg-brand-950/60 dark:text-brand-300">
                <UserRound className="size-5" aria-hidden="true" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[15px] font-semibold">
                  {member.fullName ?? "—"}
                </span>
                <span className="flex min-w-0 items-center gap-1 text-sm text-muted-foreground">
                  <Mail className="size-3.5 shrink-0" aria-hidden="true" />
                  <span className="truncate">{member.email}</span>
                </span>
              </span>
              <Badge variant={statusVariant(member.status)}>
                {statusLabel(member.status)}
              </Badge>
            </div>
            <span className="self-start rounded-full bg-muted px-2.5 py-0.5 text-xs font-medium">
              {roleLabel(member.role)}
            </span>
            {member.userId === currentUserId ? null : (
              <span className="mt-auto flex flex-wrap items-start gap-2">
                <StaffResetPasswordForm userId={member.userId} />
                {member.status === "active" || member.status === "invited" ? (
                  <form action={setStaffStatusFormAction.bind(null, member.userId, "disabled")}>
                    <Button type="submit" variant="secondary" size="sm">
                      {t.staff.deactivate}
                    </Button>
                  </form>
                ) : null}
                {member.status === "disabled" ? (
                  <form action={setStaffStatusFormAction.bind(null, member.userId, "active")}>
                    <Button type="submit" variant="secondary" size="sm">
                      {t.staff.reactivate}
                    </Button>
                  </form>
                ) : null}
              </span>
            )}
          </CardContent>
        </Card>
      ))}
    </div>
  );
}
