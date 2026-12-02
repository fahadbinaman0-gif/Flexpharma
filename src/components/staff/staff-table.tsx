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
        <CardContent className="pt-6 text-sm leading-relaxed text-muted-foreground">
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

  return (
    <Card>
      <div className="overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead>
            <tr className="border-b text-muted-foreground">
              <th scope="col" className="px-4 py-3 font-medium">
                {t.staff.name}
              </th>
              <th scope="col" className="px-4 py-3 font-medium">
                {t.staff.email}
              </th>
              <th scope="col" className="px-4 py-3 font-medium">
                {t.staff.role}
              </th>
              <th scope="col" className="px-4 py-3 font-medium">
                {t.staff.status}
              </th>
              <th scope="col" className="px-4 py-3 font-medium">
                <span className="sr-only">{t.common.actions}</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {members.map((member) => (
              <tr key={member.membershipId} className="border-b last:border-0">
                <td className="px-4 py-3 font-medium">
                  {member.fullName ?? "—"}
                </td>
                <td className="px-4 py-3">{member.email}</td>
                <td className="px-4 py-3">
                  {member.role === "owner"
                    ? t.staff.owner
                    : member.role === "manager"
                      ? t.staff.roles.manager
                      : t.staff.roles.staff}
                </td>
                <td className="px-4 py-3">
                  <Badge variant={statusVariant(member.status)}>
                    {statusLabel(member.status)}
                  </Badge>
                </td>
                <td className="px-4 py-3">
                  {member.userId === currentUserId ? null : (
                    <span className="flex flex-wrap items-start gap-2">
                      <StaffResetPasswordForm userId={member.userId} />
                      {member.status === "active" ||
                      member.status === "invited" ? (
                        <form
                          action={setStaffStatusFormAction.bind(
                            null,
                            member.userId,
                            "disabled",
                          )}
                        >
                          <Button type="submit" variant="secondary" size="sm">
                            {t.staff.deactivate}
                          </Button>
                        </form>
                      ) : null}
                      {member.status === "disabled" ? (
                        <form
                          action={setStaffStatusFormAction.bind(
                            null,
                            member.userId,
                            "active",
                          )}
                        >
                          <Button type="submit" variant="secondary" size="sm">
                            {t.staff.reactivate}
                          </Button>
                        </form>
                      ) : null}
                    </span>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Card>
  );
}
