import { describe, expect, it } from "vitest";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import {
  accountProfileSchema,
  pharmacyProfileSchema,
} from "@/lib/validation/settings";

/**
 * Static guard for the Settings page: the profile/account validation
 * must enforce the Bangladesh phone rule and the name lengths, and
 * the actions must gate on the Owner-only permission and use the RLS
 * policies that already exist (migration 0001) — the new
 * date_of_birth / gender columns (migration 0032) need no new RLS,
 * the row-level policies already cover them. This does NOT prove
 * anything against a live database — that needs the live
 * click-through.
 */
const settingsActions = readFileSync(
  path.resolve(__dirname, "../../src/lib/server/settings-actions.ts"),
  "utf8",
);
// Hub presentation lives in SettingsHub (owner, 2026-12-19); the
// page supplies real plan/language values and the sign-out action.
const settingsPage =
  readFileSync(
    path.resolve(__dirname, "../../src/app/(dashboard)/settings/page.tsx"),
    "utf8",
  ) +
  readFileSync(
    path.resolve(__dirname, "../../src/components/settings/settings-hub.tsx"),
    "utf8",
  );
const migration0001 = readFileSync(
  path.resolve(
    __dirname,
    "../../supabase/migrations/0001_phase2_tenancy.sql",
  ),
  "utf8",
);

describe("Settings — validation", () => {
  it("accepts a valid pharmacy profile", () => {
    expect(
      pharmacyProfileSchema.safeParse({
        pharmacyName: "Faiyans pharmacy",
        phone: "01833444710",
        address: "Titas, Cumilla",
      }).success,
    ).toBe(true);
  });

  it("refuses a bad phone number and a short name or address", () => {
    expect(
      pharmacyProfileSchema.safeParse({
        pharmacyName: "F",
        phone: "01833444710",
        address: "Titas, Cumilla",
      }).success,
    ).toBe(false);
    expect(
      pharmacyProfileSchema.safeParse({
        pharmacyName: "Faiyans pharmacy",
        phone: "12345",
        address: "Titas, Cumilla",
      }).success,
    ).toBe(false);
    expect(
      pharmacyProfileSchema.safeParse({
        pharmacyName: "Faiyans pharmacy",
        phone: "01833444710",
        address: "Cum",
      }).success,
    ).toBe(false);
  });

  it("accepts a pharmacy profile with drug license, proprietor, email and opening hours", () => {
    expect(
      pharmacyProfileSchema.safeParse({
        pharmacyName: "Flexpharma Medicine",
        phone: "01862685903",
        address: "Nandirchar",
        drugLicense: "DL-12345",
        proprietor: "Fahad Bin Aman",
        email: "flexpharmabd@gmail.com",
        openingHours: "9:00 AM - 10:00 PM",
      }).success,
    ).toBe(true);
    // All four new fields are optional — blank is fine.
    expect(
      pharmacyProfileSchema.safeParse({
        pharmacyName: "Flexpharma Medicine",
        phone: "01862685903",
        address: "Nandirchar",
        drugLicense: "",
        proprietor: "",
        email: "",
        openingHours: "",
      }).success,
    ).toBe(true);
  });

  it("refuses a bad pharmacy email and a too-long drug license", () => {
    expect(
      pharmacyProfileSchema.safeParse({
        pharmacyName: "Flexpharma Medicine",
        phone: "01862685903",
        address: "Nandirchar",
        email: "not-an-email",
      }).success,
    ).toBe(false);
    expect(
      pharmacyProfileSchema.safeParse({
        pharmacyName: "Flexpharma Medicine",
        phone: "01862685903",
        address: "Nandirchar",
        drugLicense: "x".repeat(51),
      }).success,
    ).toBe(false);
  });

  it("accepts a +880 phone and a valid display name", () => {
    expect(
      pharmacyProfileSchema.safeParse({
        pharmacyName: "Faiyans pharmacy",
        phone: "+8801833444710",
        address: "Titas, Cumilla",
      }).success,
    ).toBe(true);
    expect(accountProfileSchema.safeParse({ fullName: "Fahad" }).success).toBe(
      true,
    );
    expect(accountProfileSchema.safeParse({ fullName: "F" }).success).toBe(false);
  });

  it("accepts a full personal profile, and blank optionals", () => {
    const full = {
      fullName: "Fahad Bin Aman",
      phone: "01833444710",
      dateOfBirth: "2000-01-15",
      gender: "male",
      address: "Nandirchar, Dhaka",
    };
    expect(accountProfileSchema.safeParse(full).success).toBe(true);
    expect(
      accountProfileSchema.safeParse({
        fullName: "Fahad Bin Aman",
        phone: "",
        dateOfBirth: "",
        gender: "",
        address: "",
      }).success,
    ).toBe(true);
    expect(
      accountProfileSchema.safeParse({ fullName: "Fahad Bin Aman" }).success,
    ).toBe(true);
    // Blank optionals come through as null for the database.
    expect(
      accountProfileSchema.safeParse({ fullName: "Fahad Bin Aman" }).data,
    ).toMatchObject({ phone: null, dateOfBirth: null, gender: null, address: null });
  });

  it("refuses a bad phone, a future or malformed birth date, a bad gender and a too-long address", () => {
    const base = {
      fullName: "Fahad Bin Aman",
      phone: "",
      dateOfBirth: "",
      gender: "",
    };
    expect(
      accountProfileSchema.safeParse({ ...base, phone: "12345" }).success,
    ).toBe(false);
    expect(
      accountProfileSchema.safeParse({ ...base, dateOfBirth: "2999-01-01" })
        .success,
    ).toBe(false);
    expect(
      accountProfileSchema.safeParse({ ...base, dateOfBirth: "15-01-2000" })
        .success,
    ).toBe(false);
    expect(
      accountProfileSchema.safeParse({ ...base, gender: "other" }).success,
    ).toBe(false);
    expect(
      accountProfileSchema.safeParse({ ...base, gender: "female" }).success,
    ).toBe(true);
    expect(
      accountProfileSchema.safeParse({ ...base, address: "x".repeat(501) })
        .success,
    ).toBe(false);
  });
});

describe("Settings — actions and page", () => {
  it("both actions gate on the Owner-only settings permission", () => {
    expect(settingsActions).toContain(
      'requirePermission("settings.manage")',
    );
    expect(settingsActions).toContain("updatePharmacyProfileAction");
    expect(settingsActions).toContain("updateMyAccountAction");
    // The stored source of truth is the profiles row; the auth display
    // name is synced in the same call, or a saved name never shows up.
    expect(settingsActions).toContain('.from("profiles")');
    expect(settingsActions).toContain("updateUser");
    expect(settingsActions).toContain("full_name: parsed.data.fullName");
  });

  it("the profile update writes only the caller's own organization", () => {
    expect(settingsActions).toContain('.from("organizations")');
    expect(settingsActions).toContain('.eq("id", organization.id)');
    expect(settingsActions).not.toContain("organization_id");
  });

  it("no new RLS: the RLS update policies already exist in 0001", () => {
    expect(migration0001).toContain('"organizations_update_owner"');
    expect(migration0001).toContain('"profiles_update_own"');
  });

  it("migration 0032 adds the personal profile columns", () => {
    const migration0032 = readFileSync(
      path.resolve(
        __dirname,
        "../../supabase/migrations/0032_my_profile_fields.sql",
      ),
      "utf8",
    );
    expect(migration0032).toContain("date_of_birth date");
    expect(migration0032).toContain("gender in ('male', 'female')");
  });

  it("migration 0033 adds address, photo URL and the avatars bucket", () => {
    const migration0033 = readFileSync(
      path.resolve(
        __dirname,
        "../../supabase/migrations/0033_profile_address_photo.sql",
      ),
      "utf8",
    );
    expect(migration0033).toContain("address text");
    expect(migration0033).toContain("avatar_url text");
    expect(migration0033).toContain("storage.buckets");
    expect(migration0033).toContain("'avatars'");
    expect(migration0033).toContain("avatars_upload_own");
    expect(migration0033).toContain("auth.uid()");
  });

  it("migration 0034 adds drug license, proprietor, email and opening hours to organizations", () => {
    const migration0034 = readFileSync(
      path.resolve(
        __dirname,
        "../../supabase/migrations/0034_pharmacy_profile_fields.sql",
      ),
      "utf8",
    );
    expect(migration0034).toContain("drug_license_no text");
    expect(migration0034).toContain("proprietor_name text");
    expect(migration0034).toContain("email text");
    expect(migration0034).toContain("opening_hours text");
    expect(migration0034).toContain("public.organizations");
  });

  it("the profile action writes the new columns, blank as null", () => {
    expect(settingsActions).toContain("drug_license_no");
    expect(settingsActions).toContain("proprietor_name");
    expect(settingsActions).toContain("opening_hours");
    expect(settingsActions).toContain("parsed.data.drugLicense || null");
    expect(settingsActions).toContain("parsed.data.email || null");
  });

  it("the pharmacy form shows the four new fields", () => {
    const form = readFileSync(
      path.resolve(
        __dirname,
        "../../src/components/settings/pharmacy-profile-form.tsx",
      ),
      "utf8",
    );
    for (const id of ["drugLicense", "proprietor", "email", "openingHours"]) {
      expect(form).toContain(`"${id}"`);
    }
    expect(form).toContain("settings.drugLicense");
    expect(form).toContain("settings.openingHours");
  });

  it("opening hours is picked from time dropdowns, not typed free text", () => {
    const form = readFileSync(
      path.resolve(
        __dirname,
        "../../src/components/settings/pharmacy-profile-form.tsx",
      ),
      "utf8",
    );
    expect(form).toContain("OpeningHoursField");
    expect(form).toContain("Controller");
    expect(form).not.toContain('register("openingHours")');
    const field = readFileSync(
      path.resolve(
        __dirname,
        "../../src/components/settings/opening-hours-field.tsx",
      ),
      "utf8",
    );
    expect(field).toContain("parseOpeningHours");
    expect(field).toContain("openingHoursPick");
    expect(field).toContain("settings.opens");
    expect(field).toContain("settings.closes");
  });

  it("the pharmacy profile action validates and uploads the logo before saving", () => {
    // JPG/PNG/WebP only, max 2 MB, one file per user at
    // <user-id>/avatar.<ext> in the avatars bucket; a failed upload
    // saves nothing. The logo upload moved here from My account
    // (user, 2026-12-09).
    expect(settingsActions).toContain('from("avatars")');
    expect(settingsActions).toContain('"image/jpeg"');
    expect(settingsActions).toContain('"image/png"');
    expect(settingsActions).toContain('"image/webp"');
    expect(settingsActions).toContain("2 * 1024 * 1024");
    expect(settingsActions).toContain("avatar_url: avatarUrl");
  });

  it("the pharmacy profile form has the pharmacy logo upload, not My account", () => {
    const profileForm = readFileSync(
      path.resolve(
        __dirname,
        "../../src/components/settings/pharmacy-profile-form.tsx",
      ),
      "utf8",
    );
    expect(profileForm).toContain('type="file"');
    expect(profileForm).toContain('id="avatar"');
    expect(profileForm).not.toContain("settings.pharmacyLogo");
    expect(profileForm).not.toContain("settings.logoHint");
    expect(profileForm).toContain('accept="image/jpeg,image/png,image/webp"');
    const accountForm = readFileSync(
      path.resolve(
        __dirname,
        "../../src/components/settings/account-form.tsx",
      ),
      "utf8",
    );
    expect(accountForm).not.toContain('type="file"');
    expect(accountForm).not.toContain("avatar");
  });

  it("the account form picks birth dates day/month/year and has address", () => {
    const form = readFileSync(
      path.resolve(
        __dirname,
        "../../src/components/settings/account-form.tsx",
      ),
      "utf8",
    );
    expect(form).toContain("DateOfBirthField");
    expect(form).toContain('register("address")');
    // No native date input anywhere on the form: the US mm/dd/yyyy
    // order is exactly what the user asked to be rid of.
    expect(form).not.toContain('type="date"');
    // Owner bug 2026-12-28: after selecting a new date the box
    // still showed the old one. Picking a day must update the
    // shown value and the form value immediately.
    const dob = readFileSync(
      path.resolve(
        __dirname,
        "../../src/components/settings/date-of-birth-field.tsx",
      ),
      "utf8",
    );
    expect(dob).toContain("setShown(iso)");
    expect(dob).toContain("onChange(iso)");
    expect(dob).toContain("formatShort(shown)");
  });

  it("the top bar shows the profile photo when one is set", () => {
    const accountMenu = readFileSync(
      path.resolve(
        __dirname,
        "../../src/components/layout/account-menu.tsx",
      ),
      "utf8",
    );
    expect(accountMenu).toContain("avatarUrl");
    expect(accountMenu).toContain('from "next/image"');
    expect(accountMenu).toContain("rounded-full object-cover");
    const settingsServer = readFileSync(
      path.resolve(__dirname, "../../src/lib/server/settings.ts"),
      "utf8",
    );
    expect(settingsServer).toContain("address, avatar_url");
  });

  it("the top-bar profile circle opens a Profile / Settings / Sign out menu (user, 2026-12-12)", () => {
    const accountMenu = readFileSync(
      path.resolve(
        __dirname,
        "../../src/components/layout/account-menu.tsx",
      ),
      "utf8",
    );
    // The circle is a menu button now, not a direct profile link:
    // Profile and Settings items render only when the caller passes
    // an href (Settings is Owner-only), Sign out is always there
    // and uses the existing server action.
    expect(accountMenu).toContain('aria-haspopup="menu"');
    expect(accountMenu).toContain("profileHref");
    expect(accountMenu).toContain("settingsHref");
    expect(accountMenu).toContain("href={profileHref}");
    expect(accountMenu).toContain("href={settingsHref}");
    expect(accountMenu).toContain("signOutAction");
    // Badge left the header entirely (owner, 2026-12-16): the
    // profile circle is the far-right end, and the online/offline
    // pill sits top-left of the page content in the app shell.
    expect(accountMenu).not.toContain("ConnectionBadge");
    const appShell = readFileSync(
      path.resolve(
        __dirname,
        "../../src/components/layout/app-shell.tsx",
      ),
      "utf8",
    );
    expect(appShell).toContain("<ConnectionBadge />");
    // The top bar only passes the hrefs to roles that may open
    // Settings — Managers and Staff get Sign out only, no dead link.
    const topBar = readFileSync(
      path.resolve(__dirname, "../../src/components/layout/topbar.tsx"),
      "utf8",
    );
    expect(topBar).not.toContain("ConnectionBadge");
    expect(topBar).toContain('allowedPermissions?.includes("settings.manage")');
    expect(topBar).toContain('"/settings/profile"');
    expect(topBar).toContain('"/settings"');
    // The profile is just a circle like the sample (user,
    // 2026-12-09): the photo in a round button when one is set,
    // otherwise a dark circle with a user icon — no name.
    expect(accountMenu).toContain(
      'className="flex size-9 shrink-0 items-center justify-center rounded-full"',
    );
    expect(accountMenu).toContain("bg-foreground text-background");
    expect(accountMenu).not.toContain("displayName");
    expect(accountMenu).not.toContain("truncate md:inline");
  });

  it("log out lives in Settings, the sidebar and the Developer Panel header", () => {
    // One shared button: the sidebar (Manager and Staff) and the
    // Developer Panel header use it; the Settings hub signs out
    // through a form with the same server action.
    expect(
      existsSync(
        path.resolve(
          __dirname,
          "../../src/components/layout/logout-button.tsx",
        ),
      ),
    ).toBe(true);
    const logoutButton = readFileSync(
      path.resolve(
        __dirname,
        "../../src/components/layout/logout-button.tsx",
      ),
      "utf8",
    );
    expect(logoutButton).toContain("signOutAction");
    const sidebar = readFileSync(
      path.resolve(__dirname, "../../src/components/layout/sidebar.tsx"),
      "utf8",
    );
    expect(sidebar).toContain("LogoutButton");
    // Owners never see it in the sidebar — their sign-out is in
    // Settings; everyone else does.
    expect(sidebar).toContain(
      '!allowedPermissions?.includes("settings.manage")',
    );
    expect(settingsPage).toContain("signOutAction");
    // Confirm dialog first (owner, 2026-12-19): the hub row opens
    // it instead of submitting a form straight to sign-out.
    expect(settingsPage).toContain("SettingsLogoutRow");
    expect(settingsPage).not.toContain("<form action={signOutAction}");
    // Compact professional rows (owner 2026-12-17): no description
    // lines on the Settings hub — icon + title + chevron only.
    expect(settingsPage).not.toContain("logoutDescription");
    expect(settingsPage).not.toContain("item.description");
    const adminLayout = readFileSync(
      path.resolve(__dirname, "../../src/app/(admin)/layout.tsx"),
      "utf8",
    );
    // The Developer Panel header signs out through the profile
    // menu now (2026-12-12) — no separate logout button beside it.
    expect(adminLayout).toContain("AccountMenu");
    expect(adminLayout).not.toContain("LogoutButton");
  });

  it("the online/offline badge is a soft-tinted pill above the page title (owner, 2026-12-16)", () => {
    const badge = readFileSync(
      path.resolve(
        __dirname,
        "../../src/components/layout/connection-badge.tsx",
      ),
      "utf8",
    );
    // The same online store as the offline banner and the POS sync.
    expect(badge).toContain("useOnlineStatus");
    expect(badge).toContain("t.common.online");
    expect(badge).toContain("t.common.offline");
    expect(badge).toContain('role="status"');
    // Soft tints with a border, not the old solid pill / phone dot:
    // green tint + pulsing dot online, red tint offline, word always
    // visible on phone and desktop alike (no tooltip needed).
    expect(badge).toContain("bg-green-500/10");
    expect(badge).toContain("bg-red-500/15");
    expect(badge).toContain("animate-ping");
    expect(badge).toContain("rounded-full border");
    expect(badge).not.toContain('role="tooltip"');
    expect(badge).not.toContain("md:hidden");
    // It lives top-left of the page content in the app shell, above
    // the page title — not in the header any more.
    const appShell = readFileSync(
      path.resolve(__dirname, "../../src/components/layout/app-shell.tsx"),
      "utf8",
    );
    expect(appShell).toContain("<ConnectionBadge />");
    const topBar = readFileSync(
      path.resolve(__dirname, "../../src/components/layout/topbar.tsx"),
      "utf8",
    );
    expect(topBar).not.toContain("ConnectionBadge");
  });

  it("the language mark is E over B, in the old icon's style", () => {
    const mark = readFileSync(
      path.resolve(
        __dirname,
        "../../src/components/layout/language-mark.tsx",
      ),
      "utf8",
    );
    // E for English, B for Bangla, stacked like the old lucide icon
    // (user correction, 2026-12-08) — not A/অ, and the lucide
    // icon's 文 (Chinese/Hindi-looking) is gone.
    expect(mark).toContain("<svg");
    expect(mark).toContain(">E<");
    expect(mark).toContain(">B<");
    expect(mark).not.toContain("অ");
    expect(mark).not.toContain("lucide-react");
    // The Settings hub's Preferences card still uses it…
    expect(settingsPage).toContain("LanguageMark");
    expect(settingsPage).not.toContain("Languages");
  });

  it("the language toggle is a segmented pill like the sample (user, 2026-12-09)", () => {
    const toggle = readFileSync(
      path.resolve(
        __dirname,
        "../../src/components/layout/language-toggle.tsx",
      ),
      "utf8",
    );
    // A rounded pill with both languages always visible — EN and
    // BN only, smaller (owner, 2026-12-17) — the active one a dark
    // filled pill. The E-over-B mark left this toggle (it stays in
    // the Settings hub card).
    expect(toggle).toContain("rounded-full bg-muted p-0.5");
    expect(toggle).toContain("rounded-full px-1.5 py-0.5");
    expect(toggle).toContain('"bg-foreground text-background"');
    expect(toggle).toContain("aria-pressed");
    expect(toggle).not.toContain("LanguageMark");
    expect(toggle).not.toContain("Languages");
    // No one-button-on-phones rule any more: both buttons show on
    // every width, so there is no hidden active button.
    expect(toggle).not.toContain("sm:block");
    expect(toggle).not.toContain("bg-primary");
  });

  it("the settings hub links to a sub-page per section", () => {
    expect(settingsPage).toContain('href: "/settings/profile"');
    expect(settingsPage).toContain('href: "/settings/account"');
    expect(settingsPage).toContain('href: "/settings/password"');
    expect(settingsPage).toContain('href: "/settings/preferences"');
    expect(settingsPage).toContain('href="/settings/subscription"');
    expect(settingsPage).toContain('href: "/settings/manage"');
  });

  it("each sub-page renders its own section, and the layout gates them", () => {
    const layout = readFileSync(
      path.resolve(__dirname, "../../src/app/(dashboard)/settings/layout.tsx"),
      "utf8",
    );
    expect(layout).toContain('requirePermission("settings.manage")');
    const subPage = (name: string) =>
      readFileSync(
        path.resolve(
          __dirname,
          `../../src/app/(dashboard)/settings/${name}/page.tsx`,
        ),
        "utf8",
      );
    expect(subPage("profile")).toContain("PharmacyProfileForm");
    expect(subPage("account")).toContain("AccountForm");
    expect(subPage("password")).toContain("ChangePasswordForm");
    expect(subPage("preferences")).toContain("PreferencesOptions");
    expect(subPage("subscription")).toContain("SubscriptionSection");
    expect(subPage("manage")).toContain('href: "/branches"');
    expect(subPage("manage")).toContain('href: "/staff"');
    expect(subPage("manage")).not.toContain('href: "/medicines"');
    for (const name of ["profile", "account", "password", "preferences", "subscription", "manage"]) {
      expect(subPage(name)).toContain("BackToSettingsLink");
    }
  });
});
