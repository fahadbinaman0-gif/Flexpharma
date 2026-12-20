import { z } from "zod";

/**
 * Staff creation validation (Phase 11, redesigned 2026-12-01).
 * Client-side form validation only — the server action and the
 * add_staff_member RPC re-check every rule. Browser validation is never
 * trusted as security.
 *
 * The Owner creates the staff account and sets the password themself —
 * no invite email is sent. Only Manager and Staff can be created.
 * There is exactly one Owner: the person who created the pharmacy.
 * Nobody can create an Owner.
 *
 * Password rule matches the app's own signup rule: at least 8
 * characters, with letters and numbers.
 */
export const staffRoleSchema = z.enum(["manager", "staff"]);

const staffPasswordSchema = z
  .string()
  .min(8, "Password must be at least 8 characters")
  .max(128)
  .refine((value) => /[A-Za-z]/.test(value) && /[0-9]/.test(value), {
    message: "Password must contain both letters and numbers",
  });

export { staffPasswordSchema };

export const createStaffSchema = z.object({
  name: z.string().trim().min(1, "Enter the staff member's name").max(100),
  email: z
    .string()
    .trim()
    .toLowerCase()
    .email("Enter a valid email address")
    .max(255),
  role: staffRoleSchema,
  password: staffPasswordSchema,
});

export type CreateStaffFormValues = z.input<typeof createStaffSchema>;

/**
 * Owner resetting a staff member's password from the Staff page.
 * The password rule is the same as creation (see above). The userId
 * must be a uuid — the server action re-checks that the person is
 * actually on this pharmacy's staff list and is not the Owner.
 */
export const resetStaffPasswordSchema = z.object({
  userId: z.string().uuid("Invalid staff member"),
  password: staffPasswordSchema,
});

export type ResetStaffPasswordFormValues = z.input<
  typeof resetStaffPasswordSchema
>;

/** Status changes the Owner can make from the Staff page. */
export const staffStatusSchema = z.enum(["active", "disabled"]);

/** Staff invite by email (owner 2026-12-20). */
export const inviteStaffSchema = z.object({
  email: z
    .string()
    .trim()
    .toLowerCase()
    .email("Enter a valid email address")
    .max(255),
  role: staffRoleSchema,
});

export type InviteStaffFormValues = z.input<typeof inviteStaffSchema>;

/** Invitee sets own name + password on the join page. */
export const joinStaffSchema = z.object({
  name: z.string().trim().min(1, "Enter your name").max(100),
  password: staffPasswordSchema,
});
