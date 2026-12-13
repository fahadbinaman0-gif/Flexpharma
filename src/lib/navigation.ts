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

export type NavItem = {
  href: string;
  icon: LucideIcon;
  /** Key into dictionary.nav — labels switch with the language toggle. */
  labelKey: keyof Dictionary["nav"];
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
  { href: "/pos", icon: ShoppingCart, labelKey: "pos", phase: 5, permission: "pos.sell" },
  // Shift lives beside POS in the sidebar (owner, 2026-12-12: the
  // big shift card came off the POS page; open/close + history are
  // on /pos/shifts now). Same permission as the counter.
  { href: "/pos/shifts", icon: Clock3, labelKey: "shifts", phase: 19, permission: "pos.sell" },
  { href: "/sales", icon: Receipt, labelKey: "sales", phase: 5, permission: "pos.sell" },
  { href: "/medicines", icon: Pill, labelKey: "medicines", phase: 3, permission: "medicines.manage" },
  { href: "/directory", icon: BookOpen, labelKey: "directory", phase: 17, permission: "medicines.manage" },
  { href: "/inventory", icon: Package, labelKey: "inventory", phase: 3, permission: "inventory.manage" },
  { href: "/stock-takes", icon: ClipboardList, labelKey: "stockTakes", phase: 19, permission: "inventory.manage" },
  { href: "/purchases", icon: ShoppingBag, labelKey: "purchases", phase: 4, permission: "purchases.manage" },
  { href: "/suppliers", icon: Truck, labelKey: "suppliers", phase: 4, permission: "suppliers.manage" },
  { href: "/customers", icon: UserRound, labelKey: "customers", phase: 16, permission: "customers.manage" },
  { href: "/debtors", icon: HandCoins, labelKey: "debtors", phase: 19, permission: "customers.manage" },
  { href: "/prescriptions", icon: ClipboardPlus, labelKey: "prescriptions", phase: 18, permission: "prescriptions.manage" },
  { href: "/appointments", icon: CalendarClock, labelKey: "appointments", phase: 19, permission: "appointments.manage" },
  { href: "/expenses", icon: Wallet, labelKey: "expenses", phase: 6, permission: "expenses.manage" },
  { href: "/reports", icon: BarChart3, labelKey: "reports", phase: 6, permission: "reports.view" },
  { href: "/branches", icon: Building2, labelKey: "branches", phase: 12, permission: "inventory.manage" },
  { href: "/staff", icon: Users, labelKey: "staff", phase: 11, permission: "staff.manage" },
  { href: "/settings", icon: Settings, labelKey: "settings", phase: 2, permission: "settings.manage" },
];
