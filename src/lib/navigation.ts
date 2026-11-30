import {
  BarChart3,
  LayoutDashboard,
  Package,
  Pill,
  Receipt,
  Settings,
  ShoppingBag,
  ShoppingCart,
  Truck,
  Wallet,
  type LucideIcon,
} from "lucide-react";
import type { Dictionary } from "@/lib/i18n/dictionary";

export type NavItem = {
  href: string;
  icon: LucideIcon;
  /** Key into dictionary.nav — labels switch with the language toggle. */
  labelKey: keyof Dictionary["nav"];
  /** Phase that delivers the real feature (shown on its placeholder). */
  phase: number;
};

export const NAV_ITEMS: NavItem[] = [
  { href: "/dashboard", icon: LayoutDashboard, labelKey: "dashboard", phase: 2 },
  { href: "/pos", icon: ShoppingCart, labelKey: "pos", phase: 5 },
  { href: "/sales", icon: Receipt, labelKey: "sales", phase: 5 },
  { href: "/medicines", icon: Pill, labelKey: "medicines", phase: 3 },
  { href: "/inventory", icon: Package, labelKey: "inventory", phase: 3 },
  { href: "/purchases", icon: ShoppingBag, labelKey: "purchases", phase: 4 },
  { href: "/suppliers", icon: Truck, labelKey: "suppliers", phase: 4 },
  { href: "/expenses", icon: Wallet, labelKey: "expenses", phase: 6 },
  { href: "/reports", icon: BarChart3, labelKey: "reports", phase: 6 },
  { href: "/settings", icon: Settings, labelKey: "settings", phase: 2 },
];
