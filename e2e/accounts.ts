// The company's roles and people (docs/use-cases.md, "The users"), made by e2e/accounts.setup.ts as the Super Admin.
// Change a role's permissions here and in the doc together. Emails end in .test, so no mail can reach anyone.

export type AccountKey =
  | "systemAdmin"
  | "director"
  | "salesManager"
  | "salesMember"
  | "warehouseManager"
  | "warehouseMember"
  | "procurementManager"
  | "procurementMember"
  | "technicalManager"
  | "technicalMember"
  | "financeManager"
  | "financeMember"

// A lead manages the users of their team's role; ROLES.VIEW lets the user form list the roles.
const users = ["USERS.VIEW", "USERS.CREATE", "USERS.EDIT", "ROLES.VIEW"]

const salesMember = [
  "DASHBOARD.VIEW",
  "REPORTS.VIEW",
  "CUSTOMERS.VIEW",
  "CUSTOMERS.CREATE",
  "CUSTOMERS.EDIT",
  "PRODUCTS.VIEW",
  "CATEGORY.VIEW",
  "QUOTATIONS.VIEW",
  "QUOTATIONS.CREATE",
  "QUOTATIONS.EDIT",
  "QUOTATIONS.DELETE",
  "QUOTATIONS.RESTORE",
  "QUOTATIONS.CANCEL",
  "QUOTATIONS.REOPEN",
  "QUOTATIONS.CONFIRM_CREDIT",
  "QUOTATIONS.UNDO_CONFIRMATION",
  "INVOICES.VIEW",
  "INVOICES.CREATE",
  "INVOICES.EDIT",
  "INVOICES.CANCEL",
  "SALES_OVERVIEW.VIEW",
  "DELIVERY_NOTES.VIEW",
  "SERIAL_ITEMS.VIEW",
]

const warehouseMember = [
  "DASHBOARD.VIEW",
  "PRODUCTS.VIEW",
  "PRODUCTS.ADJUST_STOCK",
  "CATEGORY.VIEW",
  "SERIAL_ITEMS.VIEW",
  "INTERNAL_REQUISITIONS.VIEW",
  "PURCHASE_ORDERS.VIEW",
  "GOODS_RECEIVED_NOTES.VIEW",
  "GOODS_RECEIVED_NOTES.CREATE",
  "GOODS_RECEIVED_NOTES.ADD_SERIALS",
  "INVOICES.VIEW",
  "INVOICES.ADD_SERIALS",
  "INVOICES.FINALIZE",
  "INVOICES.SET_PREPARER",
  "WARRANTY_INVOICES.VIEW",
  "WARRANTY_INVOICES.ADD_SERIALS",
  "DELIVERY_NOTES.VIEW",
  "DELIVERY_NOTES.SET_VERIFIER",
  "DELIVERY_NOTES.SET_ISSUER",
  "DELIVERY_NOTES.SET_DISPATCH",
  "DELIVERY_NOTES.CONFIRM_DELIVERED",
  "STOCK_TRANSFERS.VIEW",
  "STOCK_TRANSFERS.CREATE",
  "STOCK_TRANSFERS.EDIT",
  "STOCK_TRANSFERS.SEND",
  "STOCK_TRANSFERS.RECEIVE",
]

const procurementMember = [
  "DASHBOARD.VIEW",
  "REPORTS.VIEW",
  "SUPPLIERS.VIEW",
  "SUPPLIERS.CREATE",
  "SUPPLIERS.EDIT",
  "PRODUCTS.VIEW",
  "PRODUCTS.ADJUST_STOCK",
  "CATEGORY.VIEW",
  "INTERNAL_REQUISITIONS.VIEW",
  "INTERNAL_REQUISITIONS.CREATE",
  "INTERNAL_REQUISITIONS.EDIT",
  "INTERNAL_REQUISITIONS.CANCEL",
  "PURCHASE_ORDERS.VIEW",
  "PURCHASE_ORDERS.CREATE",
  "PURCHASE_ORDERS.EDIT",
  "PURCHASE_ORDERS.CANCEL",
  "GOODS_RECEIVED_NOTES.VIEW",
  "PURCHASE_OVERVIEW.VIEW",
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
  "QUOTATIONS.UNDO_CONFIRMATION",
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
  "REPAIR_INVOICES.UNDO_CONFIRMATION",
  "TROUBLESHOOTS.VIEW",
  "WARRANTY_INVOICES.VIEW",
  "WARRANTY_INVOICES.CONFIRM_PAYMENT",
  "WARRANTY_INVOICES.UNDO_CONFIRMATION",
]

const salesManager = [...salesMember, "CUSTOMERS.DELETE", "INVOICES.CREATE_DIRECT", ...users]
const warehouseManager = [...warehouseMember, "SERIAL_ITEMS.EDIT", "WAREHOUSES.VIEW", "STOCK_TRANSFERS.DELETE", ...users]
const procurementManager = [...procurementMember, "SUPPLIERS.DELETE", ...users]
const technicalManager = [
  ...technicalMember,
  "REPAIR_RECEIVED_NOTES.CONFIRM",
  "REPAIR_RECEIVED_NOTES.CANCEL",
  "REPAIR_RECEIVED_NOTES.CANCEL_COMPLETED",
  "REPAIR_RECEIVED_NOTES.REOPEN",
  "REPAIRS.NO_CHARGE",
  "REPAIRS.REOPEN",
  "REPAIR_INVOICES.CHANGE_PRICES",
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
  "WARRANTY_INVOICES.CONFIRM_CREDIT",
  "WARRANTY_INVOICES.UNDO_CONFIRMATION",
  "WARRANTY_INVOICES.FINALIZE",
  "WARRANTY_INVOICES.CANCEL",
  ...users,
]
const financeManager = [...financeMember, ...users]

// The Director sees every screen (VIEW keys) and approves; see accounts.setup.ts.
export const directorApprovals = [
  "INTERNAL_REQUISITIONS.APPROVE",
  "INTERNAL_REQUISITIONS.REJECT",
  "PURCHASE_ORDERS.APPROVE",
  "PURCHASE_ORDERS.REJECT",
  "STOCK_TRANSFERS.APPROVE",
  "STOCK_TRANSFERS.REJECT",
  "INVOICES.APPROVE_CANCEL",
  "INVOICES.REJECT_CANCEL",
]

// "all": every key, the Super-Admin-only ones included. "director": every VIEW key plus directorApprovals.
export type Permissions = string[] | "all" | "director"

export interface Person {
  name: string
  email: string
}

type Dropdown = "SALES_MANAGER" | "ITEM_VERIFIER" | "ITEM_ISSUER" | "ITEM_PREPARER" | "TECHNICIAN"

export interface Account {
  key: AccountKey
  role: string
  // The role's earlier name: the setup renames it, keeping its people.
  formerly?: string
  parent: AccountKey | "superAdmin"
  permissions: Permissions
  // Everyone with the role, at Main Branch. The tests sign in as the first.
  people: Person[]
  // A made-up second person with the same role at Polonnaruwa Branch, for the branch cases (and the second person a
  // two-person delivery note needs).
  twin: Person
  password: string
  // Dropdowns everyone with the role (twin included) is picked in.
  dropdowns?: Dropdown[]
}

const person = (name: string): Person => ({ name, email: `${name.toLowerCase().replace(/ /g, ".")}@gunda-power.test` })
const people = (...names: string[]) => names.map(person)

// Parents before children: the setup makes them in this order.
export const accounts: Account[] = [
  {
    key: "systemAdmin",
    role: "System Administrator",
    parent: "superAdmin",
    permissions: "all",
    people: people("Madhawa Rathnayake", "Methindu Gunda"),
    twin: person("Pasindu Rajapakse"),
    password: "SystemAdmin@2026",
  },
  {
    key: "director",
    role: "Director",
    parent: "systemAdmin",
    permissions: "director",
    people: people("Nirash Gunda", "Nuwan Gunda", "Tracy Gunda"),
    twin: person("Anoma Weerakoon"),
    password: "Director@2026",
  },
  {
    key: "salesManager",
    role: "Sales Manager",
    formerly: "Sales Lead",
    parent: "systemAdmin",
    permissions: salesManager,
    people: people("Sumith Gunda"),
    twin: person("Charith Siriwardena"),
    password: "SalesLead@2026",
    dropdowns: ["SALES_MANAGER"],
  },
  {
    key: "salesMember",
    role: "Sales Team",
    parent: "salesManager",
    permissions: salesMember,
    people: people("Raj Gunda", "Rashmi Gunda", "Chiran Gunda", "Dhanahjana Gunda"),
    twin: person("Nadeeka Kumari"),
    password: "SalesTeam@2026",
    dropdowns: ["SALES_MANAGER"],
  },
  {
    key: "warehouseManager",
    role: "Warehouse Manager",
    formerly: "Warehouse Lead",
    parent: "systemAdmin",
    permissions: warehouseManager,
    people: people("John Gunda"),
    twin: person("Ruwan Samaraweera"),
    password: "WarehouseLead@2026",
    dropdowns: ["ITEM_VERIFIER", "ITEM_ISSUER", "ITEM_PREPARER"],
  },
  {
    key: "warehouseMember",
    role: "Warehouse Team",
    parent: "warehouseManager",
    permissions: warehouseMember,
    people: people("Dinusha Gunda", "Lakshitha Gunda", "Vidushana Gunda", "Kavindu Gunda"),
    twin: person("Ajith Pushpakumara"),
    password: "WarehouseTeam@2026",
    dropdowns: ["ITEM_VERIFIER", "ITEM_ISSUER", "ITEM_PREPARER"],
  },
  {
    key: "procurementManager",
    role: "Procurement Manager",
    formerly: "Procurement Lead",
    parent: "systemAdmin",
    permissions: procurementManager,
    people: people("Dilhani"),
    twin: person("Shanika Fonseka"),
    password: "ProcurementLead@2026",
  },
  {
    key: "procurementMember",
    role: "Procurement Team",
    parent: "procurementManager",
    permissions: procurementMember,
    people: people("Chamali"),
    twin: person("Lasantha Wijesekara"),
    password: "ProcurementTeam@2026",
  },
  {
    key: "technicalManager",
    role: "Technical Manager",
    formerly: "Technical Lead",
    parent: "systemAdmin",
    permissions: technicalManager,
    people: people("Thilina Gunda"),
    twin: person("Damith Kularatne"),
    password: "TechnicalLead@2026",
    dropdowns: ["TECHNICIAN"],
  },
  {
    key: "technicalMember",
    role: "Technical Team",
    parent: "technicalManager",
    permissions: technicalMember,
    people: people("Chandana", "Yohan"),
    twin: person("Sampath Udugama"),
    password: "TechnicalTeam@2026",
    dropdowns: ["TECHNICIAN"],
  },
  {
    key: "financeManager",
    role: "Finance Manager",
    formerly: "Finance Lead",
    parent: "systemAdmin",
    permissions: financeManager,
    people: people("Tyronne"),
    twin: person("Iresha Rodrigo"),
    password: "FinanceLead@2026",
  },
  {
    key: "financeMember",
    role: "Finance Team",
    parent: "financeManager",
    permissions: financeMember,
    people: people("Sandun Gunda", "Harsha Gunda", "Maneesha Gunda", "Nayani Gunda"),
    twin: person("Wasana Edirisinghe"),
    password: "FinanceTeam@2026",
  },
]

export const accountOf = (key: AccountKey) => accounts.find((account) => account.key === key)!

// Where each account's signed-in session is saved (the role's first person, or its twin for "B"); a spec signs in as
// one with test.use({ storageState: stateOf("…") }).
export const stateOf = (key: AccountKey | "superAdmin", branch: "A" | "B" = "A") =>
  `e2e/.auth/${key}${branch === "B" ? ".b" : ""}.json`
