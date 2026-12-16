// The test roles and users of docs/use-cases.md (sections 2 to 14), made by e2e/accounts.setup.ts as the Super Admin.
// Named like the company's own staff and job titles, so the data left after a run reads as real. Change a role's
// permissions here and in the doc together.

export type AccountKey =
  | "admin"
  | "salesAdmin"
  | "procurementAdmin"
  | "financeAdmin"
  | "technicalAdmin"
  | "warehouseAdmin"
  | "branchManager"
  | "management"
  | "salesMember"
  | "procurementMember"
  | "financeMember"
  | "warehouseMember"
  | "technicalMember"

const users = ["USERS.VIEW", "USERS.CREATE", "USERS.EDIT"]

const salesMember = [
  "DASHBOARD.VIEW",
  "CUSTOMERS.VIEW",
  "CUSTOMERS.CREATE",
  "CUSTOMERS.EDIT",
  "PRODUCTS.VIEW",
  "CATEGORY.VIEW",
  "QUOTATIONS.VIEW",
  "QUOTATIONS.CREATE",
  "QUOTATIONS.EDIT",
  "INVOICES.VIEW",
  "INVOICES.CREATE",
  "INVOICES.EDIT",
  "SALES_OVERVIEW.VIEW",
  "DELIVERY_NOTES.VIEW",
  "SERIAL_ITEMS.VIEW",
]

const procurementMember = [
  "DASHBOARD.VIEW",
  "SUPPLIERS.VIEW",
  "SUPPLIERS.CREATE",
  "SUPPLIERS.EDIT",
  "PRODUCTS.VIEW",
  "CATEGORY.VIEW",
  "INTERNAL_REQUISITIONS.VIEW",
  "INTERNAL_REQUISITIONS.CREATE",
  "INTERNAL_REQUISITIONS.EDIT",
  "PURCHASE_ORDERS.VIEW",
  "PURCHASE_ORDERS.CREATE",
  "PURCHASE_ORDERS.EDIT",
  "GOODS_RECEIVED_NOTES.VIEW",
  "PURCHASE_OVERVIEW.VIEW",
]

const financeMember = [
  "DASHBOARD.VIEW",
  "REPORTS.VIEW",
  "CUSTOMERS.VIEW",
  "SUPPLIERS.VIEW",
  "PRODUCTS.VIEW",
  "CATEGORY.VIEW",
  "SERIAL_ITEMS.VIEW",
  "QUOTATIONS.VIEW",
  "QUOTATIONS.CONFIRM_PAYMENT",
  "INVOICES.VIEW",
  "DELIVERY_NOTES.VIEW",
  "SALES_OVERVIEW.VIEW",
  "PURCHASE_OVERVIEW.VIEW",
  "INTERNAL_REQUISITIONS.VIEW",
  "PURCHASE_ORDERS.VIEW",
  "GOODS_RECEIVED_NOTES.VIEW",
  "STOCK_TRANSFERS.VIEW",
  "REPAIR_RECEIVED_NOTES.VIEW",
  "REPAIRS.VIEW",
  "REPAIR_INVOICES.VIEW",
  "REPAIR_INVOICES.CONFIRM_PAYMENT",
  "TROUBLESHOOTS.VIEW",
  "WARRANTY_INVOICES.VIEW",
  "WARRANTY_INVOICES.CONFIRM_PAYMENT",
]

const warehouseMember = [
  "DASHBOARD.VIEW",
  "PRODUCTS.VIEW",
  "CATEGORY.VIEW",
  "SERIAL_ITEMS.VIEW",
  "INTERNAL_REQUISITIONS.VIEW",
  "PURCHASE_ORDERS.VIEW",
  "GOODS_RECEIVED_NOTES.VIEW",
  "GOODS_RECEIVED_NOTES.CREATE",
  "GOODS_RECEIVED_NOTES.ADD_SERIALS",
  "INVOICES.VIEW",
  "INVOICES.ADD_SERIALS",
  "WARRANTY_INVOICES.VIEW",
  "WARRANTY_INVOICES.ADD_SERIALS",
  "DELIVERY_NOTES.VIEW",
  "DELIVERY_NOTES.SET_VERIFIER",
  "DELIVERY_NOTES.SET_ISSUER",
  "STOCK_TRANSFERS.VIEW",
  "STOCK_TRANSFERS.CREATE",
  "STOCK_TRANSFERS.EDIT",
  "STOCK_TRANSFERS.SEND",
  "STOCK_TRANSFERS.RECEIVE",
]

const technicalMember = [
  "DASHBOARD.VIEW",
  "CUSTOMERS.VIEW",
  "CUSTOMERS.CREATE",
  "PRODUCTS.VIEW",
  "CATEGORY.VIEW",
  "SERIAL_ITEMS.VIEW",
  "INVOICES.VIEW",
  "REPAIR_RECEIVED_NOTES.VIEW",
  "REPAIR_RECEIVED_NOTES.CREATE",
  "REPAIR_RECEIVED_NOTES.EDIT",
  "REPAIRS.VIEW",
  "REPAIRS.CREATE",
  "REPAIRS.EDIT",
  "REPAIRS.COMPLETE",
  "REPAIR_INVOICES.VIEW",
  "REPAIR_INVOICES.CREATE",
  "REPAIR_INVOICES.EDIT",
  "TROUBLESHOOTS.VIEW",
  "TROUBLESHOOTS.CREATE",
  "TROUBLESHOOTS.EDIT",
  "TROUBLESHOOTS.SEND_EMAIL",
  "WARRANTY_INVOICES.VIEW",
  "WARRANTY_INVOICES.CREATE",
  "WARRANTY_INVOICES.EDIT",
]

const salesAdmin = [
  ...salesMember,
  "CUSTOMERS.DELETE",
  "QUOTATIONS.DELETE",
  "QUOTATIONS.RESTORE",
  "QUOTATIONS.CONFIRM_PAYMENT",
  "QUOTATIONS.CONFIRM_CREDIT",
  "QUOTATIONS.UNDO_CONFIRMATION",
  "QUOTATIONS.CANCEL",
  "QUOTATIONS.REOPEN",
  "INVOICES.CREATE_DIRECT",
  "INVOICES.FINALIZE",
  "INVOICES.CANCEL",
  ...users,
]

const procurementAdmin = [
  ...procurementMember,
  "SUPPLIERS.DELETE",
  "INTERNAL_REQUISITIONS.APPROVE",
  "INTERNAL_REQUISITIONS.REJECT",
  "INTERNAL_REQUISITIONS.CANCEL",
  "PURCHASE_ORDERS.APPROVE",
  "PURCHASE_ORDERS.REJECT",
  "PURCHASE_ORDERS.CANCEL",
  "PRODUCTS.CREATE",
  "PRODUCTS.EDIT",
  "PRODUCTS.DELETE",
  "CATEGORY.CREATE",
  "CATEGORY.EDIT",
  "CATEGORY.DELETE",
  "ACCESSORIES.VIEW",
  "ACCESSORIES.CREATE",
  "ACCESSORIES.EDIT",
  "ACCESSORIES.DELETE",
  ...users,
]

const financeAdmin = [
  ...financeMember,
  "QUOTATIONS.CONFIRM_CREDIT",
  "QUOTATIONS.UNDO_CONFIRMATION",
  "INVOICES.FINALIZE",
  "INVOICES.CANCEL",
  "REPAIR_INVOICES.CONFIRM_CREDIT",
  "REPAIR_INVOICES.UNDO_CONFIRMATION",
  "REPAIR_INVOICES.FINALIZE",
  "REPAIR_INVOICES.CANCEL",
  "WARRANTY_INVOICES.CONFIRM_CREDIT",
  "WARRANTY_INVOICES.UNDO_CONFIRMATION",
  "WARRANTY_INVOICES.FINALIZE",
  "WARRANTY_INVOICES.CANCEL",
  "WARRANTY_INVOICES.REVERSE_ISSUE",
  "PURCHASE_ORDERS.APPROVE",
  ...users,
]

const technicalAdmin = [
  ...technicalMember,
  "REPAIR_RECEIVED_NOTES.CONFIRM",
  "REPAIR_RECEIVED_NOTES.CANCEL",
  "REPAIR_RECEIVED_NOTES.CANCEL_COMPLETED",
  "REPAIR_RECEIVED_NOTES.REOPEN",
  "REPAIRS.NO_CHARGE",
  "REPAIRS.REOPEN",
  "REPAIR_INVOICES.CHANGE_PRICES",
  "REPAIR_INVOICES.CONFIRM_PAYMENT",
  "REPAIR_INVOICES.CONFIRM_CREDIT",
  "REPAIR_INVOICES.UNDO_CONFIRMATION",
  "REPAIR_INVOICES.FINALIZE",
  "REPAIR_INVOICES.CANCEL",
  "TROUBLESHOOTS.CONFIRM_REPLACEMENT",
  "TROUBLESHOOTS.RESEND_EMAIL",
  "TROUBLESHOOTS.SET_FEE",
  "TROUBLESHOOTS.CANCEL",
  "TROUBLESHOOTS.DELETE",
  "WARRANTY_INVOICES.CHANGE_FEE",
  "WARRANTY_INVOICES.CONFIRM_PAYMENT",
  "WARRANTY_INVOICES.CONFIRM_CREDIT",
  "WARRANTY_INVOICES.UNDO_CONFIRMATION",
  "WARRANTY_INVOICES.FINALIZE",
  "WARRANTY_INVOICES.CANCEL",
  "WARRANTY_INVOICES.REVERSE_ISSUE",
  ...users,
]

const warehouseAdmin = [
  ...warehouseMember,
  "STOCK_TRANSFERS.APPROVE",
  "STOCK_TRANSFERS.REJECT",
  "STOCK_TRANSFERS.DELETE",
  "PRODUCTS.ADJUST_STOCK",
  "SERIAL_ITEMS.EDIT",
  "WAREHOUSES.VIEW",
  ...users,
]

// The Admin's keys come from the server's list (every key but the Super-Admin-only changes), see accounts.setup.ts.
// The Admin card screens that Management doesn't see.
export const adminScreens = ["USERS", "ROLES", "SETTINGS", "DROPDOWNS", "APPROVALS", "BRANCHES", "WAREHOUSES"]

export type Permissions = string[] | "admin" | "management"

export interface Account {
  key: AccountKey
  role: string
  parent: AccountKey | "superAdmin"
  permissions: Permissions
  name: string
  email: string
  // The same role in the Kurunegala branch.
  twin: { name: string; email: string }
  password: string
  // Dropdowns the user (and their twin) is picked in.
  dropdowns?: ("SALES_MANAGER" | "ITEM_VERIFIER" | "ITEM_ISSUER" | "TECHNICIAN")[]
}

// Parents before children: the setup makes them in this order. Each account has a twin, a second person with the
// same role in the Kurunegala branch, for the branch cases; the warehouse member's twin is also the second person a
// two-person delivery note needs.
export const accounts: Account[] = [
  { key: "admin", role: "System Administrator", parent: "superAdmin", permissions: "admin", name: "Dilshan Wickramasinghe", email: "dilshan.wickramasinghe@gunda-power.test", twin: { name: "Ruwan Bandara", email: "ruwan.bandara@gunda-power.test" }, password: "Admin@2026" },
  { key: "salesAdmin", role: "Head of Sales", parent: "admin", permissions: salesAdmin, name: "Chathurika Perera", email: "chathurika.perera@gunda-power.test", twin: { name: "Ishara Dissanayake", email: "ishara.dissanayake@gunda-power.test" }, password: "SalesAdmin@2026", dropdowns: ["SALES_MANAGER"] },
  { key: "procurementAdmin", role: "Procurement Manager", parent: "admin", permissions: procurementAdmin, name: "Kasun Rajapaksha", email: "kasun.rajapaksha@gunda-power.test", twin: { name: "Nadeesha Gunawardena", email: "nadeesha.gunawardena@gunda-power.test" }, password: "ProcureAdmin@2026" },
  { key: "financeAdmin", role: "Finance Manager", parent: "admin", permissions: financeAdmin, name: "Anusha Senanayake", email: "anusha.senanayake@gunda-power.test", twin: { name: "Pradeep Karunaratne", email: "pradeep.karunaratne@gunda-power.test" }, password: "FinanceAdmin@2026" },
  { key: "technicalAdmin", role: "Technical Manager", parent: "admin", permissions: technicalAdmin, name: "Tharindu Fernando", email: "tharindu.fernando@gunda-power.test", twin: { name: "Lahiru Abeysekara", email: "lahiru.abeysekara@gunda-power.test" }, password: "TechAdmin@2026", dropdowns: ["TECHNICIAN"] },
  { key: "warehouseAdmin", role: "Warehouse Manager", parent: "admin", permissions: warehouseAdmin, name: "Saman Kumara", email: "saman.kumara@gunda-power.test", twin: { name: "Nimal Weerasinghe", email: "nimal.weerasinghe@gunda-power.test" }, password: "WarehouseAdmin@2026", dropdowns: ["ITEM_VERIFIER", "ITEM_ISSUER"] },
  { key: "branchManager", role: "Branch Manager", parent: "admin", permissions: [...new Set([...salesAdmin, ...procurementAdmin, ...warehouseAdmin])], name: "Asanka Jayawardena", email: "asanka.jayawardena@gunda-power.test", twin: { name: "Roshan Ekanayake", email: "roshan.ekanayake@gunda-power.test" }, password: "BranchManager@2026" },
  { key: "management", role: "Management", parent: "admin", permissions: "management", name: "Priyantha Gunasekara", email: "priyantha.gunasekara@gunda-power.test", twin: { name: "Shirani Wijesinghe", email: "shirani.wijesinghe@gunda-power.test" }, password: "Management@2026" },
  { key: "salesMember", role: "Sales Executive", parent: "salesAdmin", permissions: salesMember, name: "Hasini Madushani", email: "hasini.madushani@gunda-power.test", twin: { name: "Sachini Liyanage", email: "sachini.liyanage@gunda-power.test" }, password: "SalesMember@2026" },
  { key: "procurementMember", role: "Procurement Officer", parent: "procurementAdmin", permissions: procurementMember, name: "Dinesh Samarasinghe", email: "dinesh.samarasinghe@gunda-power.test", twin: { name: "Malith Hettiarachchi", email: "malith.hettiarachchi@gunda-power.test" }, password: "ProcureMember@2026" },
  { key: "financeMember", role: "Accounts Officer", parent: "financeAdmin", permissions: financeMember, name: "Gayani Silva", email: "gayani.silva@gunda-power.test", twin: { name: "Thilini Amarasinghe", email: "thilini.amarasinghe@gunda-power.test" }, password: "FinanceMember@2026" },
  { key: "warehouseMember", role: "Storekeeper", parent: "warehouseAdmin", permissions: warehouseMember, name: "Chaminda Pathirana", email: "chaminda.pathirana@gunda-power.test", twin: { name: "Sunil Jayalath", email: "sunil.jayalath@gunda-power.test" }, password: "WarehouseMember@2026", dropdowns: ["ITEM_VERIFIER", "ITEM_ISSUER"] },
  { key: "technicalMember", role: "Service Technician", parent: "technicalAdmin", permissions: technicalMember, name: "Janaka Mendis", email: "janaka.mendis@gunda-power.test", twin: { name: "Buddhika Kulathunga", email: "buddhika.kulathunga@gunda-power.test" }, password: "TechMember@2026", dropdowns: ["TECHNICIAN"] },
]

// Where each account's signed-in session is saved; a spec signs in as one with test.use({ storageState: stateOf("…") }).
export const stateOf = (key: AccountKey | "superAdmin", branch: "A" | "B" = "A") =>
  `e2e/.auth/${key}${branch === "B" ? ".b" : ""}.json`
