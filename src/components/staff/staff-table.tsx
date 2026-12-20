import { Crown, Mail, ShieldCheck, UserRound } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { StaffResetPasswordForm } from "@/components/staff/staff-reset-password-form";
import type { StaffMember } from "@/lib/server/staff";
import { setStaffStatusFormAction } from "@/lib/server/staff-actions";
import { getServerDictionary } from "@/lib/i18n/server";

/**
 * Staff member cards (Phase 11, professional pass 2026-12-20) —
 * server-rendered, Owner only. Avatar initial, role chip with its
 * own colour, status dot chip that never squeezes off-screen.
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

  const statusLabel = (status: StaffMember["status"]) =>
    status === "active"
      ? t.staff.statuses.active
      : status === "invited"
        ? t.staff.statuses.invited
        : t.staff.statuses.disabled;

  const statusDot = (status: StaffMember["status"]) =>
    status === "active"
      ? "bg-emerald-500"
      : status === "invited"
        ? "bg-amber-500"
        : "bg-zinc-400";

  const roleLabel = (role: StaffMember["role"]) =>
    role === "owner"
      ? t.staff.owner
      : role === "manager"
        ? t.staff.roles.manager
        : t.staff.roles.staff;

  const roleChip = (role: StaffMember["role"]) =>
    role === "owner"
      ? "bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300"
      : role === "manager"
        ? "bg-brand-100 text-brand-800 dark:bg-brand-950/60 dark:text-brand-300"
        : "bg-muted text-muted-foreground";

  const RoleIcon = (role: StaffMember["role"]) =>
    role === "owner" ? Crown : role === "manager" ? ShieldCheck : UserRound;

  const initial = (member: StaffMember) =>
    (member.fullName?.trim() || member.email).charAt(0).toUpperCase();

  return (
    <section aria-label={t.staff.membersTitle} className="flex flex-col gap-3">
      <h2 className="flex items-center gap-2 text-[15px] font-semibold">
        {t.staff.membersTitle}
        <span className="rounded-full bg-muted px-2 py-0.5 text-xs font-medium text-muted-foreground">
          {members.length}
        </span>
      </h2>
      <div className="grid gap-3 sm:grid-cols-2">
        {members.map((member) => {
          const Icon = RoleIcon(member.role);
          const isYou = member.userId === currentUserId;
          return (
            <Card
              key={member.membershipId}
              className={`min-w-0 ${member.status === "disabled" ? "opacity-70" : ""}`}
            >
              <CardContent className="flex h-full flex-col gap-3 p-4">
                <div className="flex min-w-0 items-center gap-3">
                  <span
                    aria-hidden="true"
                    className="flex size-11 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-brand-500 to-brand-700 text-base font-bold text-white"
                  >
                    {initial(member)}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[15px] font-semibold">
                      {member.fullName ?? "—"}
                      {isYou ? (
                        <span className="ml-1.5 text-xs font-medium text-muted-foreground">
                          ({t.staff.you})
                        </span>
                      ) : null}
                    </span>
                    <span className="flex min-w-0 items-center gap-1 text-[13px] text-muted-foreground">
                      <Mail className="size-3.5 shrink-0" aria-hidden="true" />
                      <span className="truncate">{member.email}</span>
                    </span>
                  </span>
                  <span className="flex shrink-0 items-center gap-1.5 rounded-full bg-muted px-2 py-1 text-[11px] font-medium">
                    <span
                      aria-hidden="true"
                      className={`size-1.5 rounded-full ${statusDot(member.status)}`}
                    />
                    {statusLabel(member.status)}
                  </span>
                </div>
                <span
                  className={`flex items-center gap-1 self-start rounded-full px-2.5 py-1 text-xs font-semibold ${roleChip(member.role)}`}
                >
                  <Icon className="size-3.5" aria-hidden="true" />
                  {roleLabel(member.role)}
                </span>
                {isYou ? null : (
                  <span className="mt-auto flex flex-wrap items-start gap-2 border-t pt-3">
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
          );
        })}
      </div>
    </section>
  );
}
