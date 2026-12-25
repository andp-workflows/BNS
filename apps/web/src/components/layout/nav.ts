import {
  ArrowLeftRight,
  Boxes,
  ChartColumn,
  ClipboardList,
  Droplets,
  FileSpreadsheet,
  FileText,
  HandCoins,
  History,
  House,
  Layers,
  LayoutDashboard,
  Package,
  PackageCheck,
  Settings,
  ShieldCheck,
  Store,
  Truck,
  UsersRound,
  Wallet,
  type LucideIcon,
} from "lucide-react";

export interface NavItem {
  label: string;
  /** Short label for the tablet rail. */
  short: string;
  href: string;
  icon: LucideIcon;
}

export interface NavGroup {
  label: string;
  items: NavItem[];
  /** Owner (ADMIN) only. TASK-11 D2 / BRD 10.13: Reports, Users & Roles, Activity, Settings. */
  ownerOnly?: boolean;
}

/** Same routes and the same Owner-only set as the old Sidebar/Header, grouped Sell / Make / Ship / Owner. */
export const NAV_GROUPS: NavGroup[] = [
  {
    label: "Sell",
    items: [
      { label: "Dashboard", short: "Home", href: "/", icon: LayoutDashboard },
      { label: "Orders", short: "Orders", href: "/orders", icon: ClipboardList },
      { label: "Customers", short: "Customers", href: "/customers", icon: UsersRound },
      { label: "Farmers Market", short: "Market", href: "/market-events", icon: Store },
      { label: "Payments", short: "Payments", href: "/payments", icon: Wallet },
    ],
  },
  {
    label: "Make",
    items: [
      { label: "Products", short: "Products", href: "/products", icon: Package },
      { label: "Batches", short: "Batches", href: "/batches", icon: Layers },
      { label: "Raw Materials", short: "Raw", href: "/raw-materials", icon: Droplets },
      { label: "Stock", short: "Stock", href: "/stock", icon: Boxes },
      { label: "Stock Movements", short: "Moves", href: "/stock-movements", icon: ArrowLeftRight },
      { label: "Excel imports", short: "Imports", href: "/imports", icon: FileSpreadsheet },
    ],
  },
  {
    label: "Ship",
    items: [
      { label: "Packaging", short: "Packing", href: "/packaging", icon: PackageCheck },
      { label: "Dispatch", short: "Dispatch", href: "/dispatch", icon: Truck },
      { label: "Invoices", short: "Invoices", href: "/invoices", icon: FileText },
    ],
  },
  {
    label: "Owner",
    ownerOnly: true,
    items: [
      { label: "Reports", short: "Reports", href: "/reports", icon: ChartColumn },
      { label: "Activity", short: "Activity", href: "/activity", icon: History },
      { label: "Users & Roles", short: "Users", href: "/users", icon: ShieldCheck },
      { label: "Settings", short: "Settings", href: "/settings", icon: Settings },
    ],
  },
];

export interface PhoneTab {
  label: string;
  href: string;
  icon: LucideIcon;
}

/** Phone bottom tabs by role (TASK-15 WP-15B); "More" is added by the shell. */
export const PHONE_TABS: Record<"owner" | "staff", PhoneTab[]> = {
  staff: [
    { label: "Home", href: "/", icon: House },
    { label: "Market", href: "/market-events", icon: Store },
    { label: "Packing", href: "/packaging", icon: PackageCheck },
    { label: "Stock", href: "/stock", icon: Boxes },
  ],
  owner: [
    { label: "Dashboard", href: "/", icon: LayoutDashboard },
    { label: "Orders", href: "/orders", icon: ClipboardList },
    { label: "Market", href: "/market-events", icon: Store },
    { label: "Dues", href: "/payments", icon: HandCoins },
  ],
};

/** Groups the signed-in user may see. Until /users/me answers, treat the user as Staff (as before). */
export function visibleGroups(isOwner: boolean): NavGroup[] {
  return NAV_GROUPS.filter((g) => !g.ownerOnly || isOwner);
}

export function isActive(pathname: string, href: string): boolean {
  // Exact or a sub-path, so /stock-movements no longer also lights up Stock (old startsWith did).
  return href === "/" ? pathname === "/" : pathname === href || pathname.startsWith(`${href}/`);
}

/** Title for the phone top bar: the nav item that owns the current path. */
export function titleFor(pathname: string, isOwner: boolean): string {
  const items = visibleGroups(isOwner).flatMap((g) => g.items);
  const hit = items.filter((i) => isActive(pathname, i.href)).sort((a, b) => b.href.length - a.href.length)[0];
  if (hit) return hit.label;
  if (pathname.startsWith("/_ui")) return "UI gallery";
  return "Bhini OPS";
}
