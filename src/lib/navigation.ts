import {
  BarChart3,
  BookOpen,
  Building2,
  CalendarClock,
  ClipboardList,
  ClipboardPlus,
  Clock3,
  HandCoins,
  LayoutDashboard,
  Package,
  Pill,
  Receipt,
  Settings,
  ShoppingBag,
  ShoppingCart,
  Truck,
  UserRound,
  Users,
  Wallet,
  type LucideIcon,
} from "lucide-react";
import type { Dictionary } from "@/lib/i18n/dictionary";
import type { Permission } from "@/lib/server/permissions";

/**
 * Sidebar sections (owner, 2026-12-16: separate the sidebar like
 * Sell / Stock / Patients / Manage). The Dashboard sits above the
 * sections with no heading. A heading renders only when at least
 * one of its items is visible to the member's role.
 */
export type NavGroup = keyof Dictionary["navGroups"];

export const NAV_GROUPS: NavGroup[] = ["sell", "stock", "patients", "manage"];

export type NavItem = {
  href: string;
  icon: LucideIcon;
  /** Key into dictionary.nav — labels switch with the language toggle. */
  labelKey: keyof Dictionary["nav"];
  /** Sidebar section; undefined = above the sections (Dashboard). */
  group?: NavGroup;
  /** Phase that delivers the real feature (shown on its placeholder). */
  phase: number;
  /**
   * Permission that unlocks this page. Undefined = every member
   * (the Dashboard). The Owner's module control (migration 0027)
   * hides items the role may not use, and the dashboard layout
   * refuses direct visits to them too.
   */
  permission?: Permission;
};

export const NAV_ITEMS: NavItem[] = [
  { href: "/dashboard", icon: LayoutDashboard, labelKey: "dashboard", phase: 2 },
  // Sell
  { href: "/pos", icon: ShoppingCart, labelKey: "pos", group: "sell", phase: 5, permission: "pos.sell" },
  // Shift lives beside POS in the sidebar (owner, 2026-12-12: the
  // big shift card came off the POS page; open/close + history are
  // on /pos/shifts now). Same permission as the counter.
  { href: "/pos/shifts", icon: Clock3, labelKey: "shifts", group: "sell", phase: 19, permission: "pos.sell" },
  { href: "/sales", icon: Receipt, labelKey: "sales", group: "sell", phase: 5, permission: "pos.sell" },
  // Dues sits with Sell (money still owed from sales); the page
  // itself stays under the customers module permission.
  { href: "/debtors", icon: HandCoins, labelKey: "debtors", group: "sell", phase: 19, permission: "customers.manage" },
  // Stock
  { href: "/medicines", icon: Pill, labelKey: "medicines", group: "stock", phase: 3, permission: "medicines.manage" },
  { href: "/directory", icon: BookOpen, labelKey: "directory", group: "stock", phase: 17, permission: "medicines.manage" },
  { href: "/inventory", icon: Package, labelKey: "inventory", group: "stock", phase: 3, permission: "inventory.manage" },
  { href: "/stock-takes", icon: ClipboardList, labelKey: "stockTakes", group: "stock", phase: 19, permission: "inventory.manage" },
  { href: "/purchases", icon: ShoppingBag, labelKey: "purchases", group: "stock", phase: 4, permission: "purchases.manage" },
  { href: "/suppliers", icon: Truck, labelKey: "suppliers", group: "stock", phase: 4, permission: "suppliers.manage" },
  // Patients
  { href: "/customers", icon: UserRound, labelKey: "customers", group: "patients", phase: 16, permission: "customers.manage" },
  { href: "/prescriptions", icon: ClipboardPlus, labelKey: "prescriptions", group: "patients", phase: 18, permission: "prescriptions.manage" },
  { href: "/appointments", icon: CalendarClock, labelKey: "appointments", group: "patients", phase: 19, permission: "appointments.manage" },
  // Manage
  { href: "/expenses", icon: Wallet, labelKey: "expenses", group: "manage", phase: 6, permission: "expenses.manage" },
  { href: "/reports", icon: BarChart3, labelKey: "reports", group: "manage", phase: 6, permission: "reports.view" },
  { href: "/branches", icon: Building2, labelKey: "branches", group: "manage", phase: 12, permission: "inventory.manage" },
  { href: "/staff", icon: Users, labelKey: "staff", group: "manage", phase: 11, permission: "staff.manage" },
  { href: "/settings", icon: Settings, labelKey: "settings", group: "manage", phase: 2, permission: "settings.manage" },
];
