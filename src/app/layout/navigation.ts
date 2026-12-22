import { ArrowLeftRightIcon, ArrowUpDownIcon, BarChart3Icon, BoxesIcon, HammerIcon, ShieldAlertIcon, ReceiptIcon, WrenchIcon, ChartGanttIcon, ClipboardListIcon, FileTextIcon, LayoutDashboardIcon, PackageCheckIcon, PackageIcon, PackageOpenIcon, ReceiptTextIcon, ScanBarcodeIcon, ShieldCheckIcon, ShieldIcon, ShoppingCartIcon, SigmaIcon, TruckIcon, UsersIcon, type LucideIcon } from "lucide-react"

import type { PermissionKey } from "@/app/auth"

export interface AppPage {
  label: string
  to: string
  icon: LucideIcon
  end: boolean
  // Shown when the user has this permission, or any one of these.
  permission: PermissionKey | readonly PermissionKey[]
  // Sidebar heading this link sits under. Keep links of one section next to each other.
  section?: string
  // Links folded under this one in the sidebar; it opens and closes them instead of opening a page. It shows with its
  // own `permission`, even when the user may open none of them.
  children?: AppPage[]
}

// The admin screen shows a card for each of these the user has, so its link needs any one of them.
export const adminPermissions = ["USERS.VIEW", "ROLES.VIEW", "SETTINGS.VIEW", "DROPDOWNS.VIEW", "APPROVALS.VIEW", "BRANCHES.VIEW", "WAREHOUSES.VIEW", "PRODUCT_SYNC.VIEW"] as const

// Whether `can` allows a page's permission (one key, or any one of several).
export function canOpen(can: (permission: PermissionKey) => boolean, permission: PermissionKey | readonly PermissionKey[]) {
  return typeof permission === "string" ? can(permission) : permission.some(can)
}

// Sidebar links. Each shows only when the signed-in user has its `permission`.
export const appPages: AppPage[] = [
  { label: "Dashboard", to: "/", icon: LayoutDashboardIcon, end: true, permission: "DASHBOARD.VIEW" },
  { label: "Admin", to: "/admin", icon: ShieldIcon, end: false, permission: adminPermissions, section: "System" },
  { label: "Customers", to: "/customers", icon: UsersIcon, end: false, permission: "CUSTOMERS.VIEW", section: "Master data" },
  { label: "Suppliers", to: "/suppliers", icon: TruckIcon, end: false, permission: "SUPPLIERS.VIEW", section: "Master data" },
  { label: "Products", to: "/products", icon: PackageIcon, end: false, permission: "PRODUCTS.VIEW", section: "Master data" },
  { label: "Sales overview", to: "/sales-overview", icon: ChartGanttIcon, end: false, permission: "SALES_OVERVIEW.VIEW", section: "Sales" },
  { label: "Quotations", to: "/quotations", icon: ReceiptTextIcon, end: false, permission: "QUOTATIONS.VIEW", section: "Sales" },
  { label: "Invoices", to: "/invoices", icon: FileTextIcon, end: false, permission: "INVOICES.VIEW", section: "Sales" },
  { label: "Purchase overview", to: "/purchase-overview", icon: ChartGanttIcon, end: false, permission: "PURCHASE_OVERVIEW.VIEW", section: "Procurement" },
  { label: "Internal requisitions", to: "/internal-requisitions", icon: ClipboardListIcon, end: false, permission: "INTERNAL_REQUISITIONS.VIEW", section: "Procurement" },
  { label: "Purchase orders", to: "/purchase-orders", icon: ShoppingCartIcon, end: false, permission: "PURCHASE_ORDERS.VIEW", section: "Procurement" },
  { label: "Delivery notes", to: "/delivery-notes", icon: PackageCheckIcon, end: false, permission: "DELIVERY_NOTES.VIEW", section: "Warehouse" },
  { label: "Goods received notes", to: "/goods-received-notes", icon: PackageOpenIcon, end: false, permission: "GOODS_RECEIVED_NOTES.VIEW", section: "Warehouse" },
  { label: "Serial numbers", to: "/serial-items", icon: ScanBarcodeIcon, end: false, permission: "SERIAL_ITEMS.VIEW", section: "Warehouse" },
  { label: "Stock transfers", to: "/stock-transfers", icon: ArrowLeftRightIcon, end: false, permission: "STOCK_TRANSFERS.VIEW", section: "Warehouse" },
  { label: "Stock adjustments", to: "/stock-adjustments", icon: ArrowUpDownIcon, end: false, permission: ["STOCK_ADJUSTMENTS.VIEW", "PRODUCTS.ADJUST_STOCK"], section: "Warehouse" },
  { label: "Repair received notes", to: "/repair-received-notes", icon: WrenchIcon, end: false, permission: "REPAIR_RECEIVED_NOTES.VIEW", section: "After sales" },
  { label: "Repairs", to: "/repairs", icon: HammerIcon, end: false, permission: "REPAIRS.VIEW", section: "After sales" },
  { label: "Repair invoices", to: "/repair-invoices", icon: ReceiptIcon, end: false, permission: "REPAIR_INVOICES.VIEW", section: "After sales" },
  { label: "Troubleshoots", to: "/troubleshoots", icon: ShieldAlertIcon, end: false, permission: "TROUBLESHOOTS.VIEW", section: "After sales" },
  { label: "Warranty invoices", to: "/warranty-invoices", icon: ShieldCheckIcon, end: false, permission: "WARRANTY_INVOICES.VIEW", section: "After sales" },
  {
    label: "Reports",
    to: "/reports",
    icon: BarChart3Icon,
    end: false,
    permission: "REPORTS.VIEW",
    section: "Analytics",
    children: [
      { label: "Invoice report", to: "/reports/invoices", icon: FileTextIcon, end: true, permission: "INVOICE_REPORT.VIEW" },
      { label: "Quotation report", to: "/reports/quotations", icon: ReceiptTextIcon, end: true, permission: "QUOTATION_REPORT.VIEW" },
      { label: "Item report", to: "/reports/items", icon: BoxesIcon, end: true, permission: "ITEM_REPORT.VIEW" },
    ],
  },
  {
    label: "Summaries",
    to: "/summaries",
    icon: SigmaIcon,
    end: false,
    permission: "REPORTS.VIEW",
    section: "Analytics",
    children: [
      { label: "Sales summary", to: "/summaries/sales", icon: ChartGanttIcon, end: true, permission: "SALES_SUMMARY.VIEW" },
    ],
  },
]

// Where to send a user who lands somewhere they cannot go: their first sidebar screen (none if their role has no screens).
export function homePage(can: (permission: PermissionKey) => boolean) {
  return appPages.find((page) => canOpen(can, page.permission))
}
