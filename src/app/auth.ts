import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { useNavigate } from "react-router-dom"

import { claimSavedData, clearSavedData } from "@/app/browserStore"
import { http } from "@/lib/http"

// Mirrors PERMISSIONS in GP-ERP-Server/src/platform/security/permissions.ts. A screen shows when the user has <SCREEN>.VIEW.
export type PermissionKey =
  | "USERS.VIEW"
  | "USERS.CREATE"
  | "USERS.EDIT"
  | "ROLES.VIEW"
  | "ROLES.CREATE"
  | "ROLES.EDIT"
  | "SETTINGS.VIEW"
  | "SETTINGS.EDIT"
  | "DROPDOWNS.VIEW"
  | "DROPDOWNS.EDIT"
  | "APPROVALS.VIEW"
  | "APPROVALS.EDIT"
  | "BRANCHES.VIEW"
  | "BRANCHES.CREATE"
  | "BRANCHES.EDIT"
  | "BRANCHES.DELETE"
  | "WAREHOUSES.VIEW"
  | "WAREHOUSES.CREATE"
  | "WAREHOUSES.EDIT"
  | "WAREHOUSES.DELETE"
  | "DASHBOARD.VIEW"
  | "PRODUCTS.VIEW"
  | "PRODUCTS.CREATE"
  | "PRODUCTS.EDIT"
  | "PRODUCTS.DELETE"
  | "PRODUCTS.ADJUST_STOCK"
  | "PRODUCT_SYNC.VIEW"
  | "PRODUCT_SYNC.CHECK"
  | "PRODUCT_SYNC.SYNC"
  | "SERIAL_ITEMS.VIEW"
  | "SERIAL_ITEMS.EDIT"
  | "ACCESSORIES.VIEW"
  | "ACCESSORIES.CREATE"
  | "ACCESSORIES.EDIT"
  | "ACCESSORIES.DELETE"
  | "CATEGORY.VIEW"
  | "CATEGORY.CREATE"
  | "CATEGORY.EDIT"
  | "CATEGORY.DELETE"
  | "CUSTOMERS.VIEW"
  | "CUSTOMERS.CREATE"
  | "CUSTOMERS.EDIT"
  | "CUSTOMERS.DELETE"
  | "SUPPLIERS.VIEW"
  | "SUPPLIERS.CREATE"
  | "SUPPLIERS.EDIT"
  | "SUPPLIERS.DELETE"
  | "QUOTATIONS.VIEW"
  | "QUOTATIONS.CREATE"
  | "QUOTATIONS.EDIT"
  | "QUOTATIONS.DELETE"
  | "QUOTATIONS.RESTORE"
  | "QUOTATIONS.CONFIRM_PAYMENT"
  | "QUOTATIONS.CONFIRM_CREDIT"
  | "QUOTATIONS.UNDO_CONFIRMATION"
  | "QUOTATIONS.CANCEL"
  | "QUOTATIONS.REOPEN"
  | "INVOICES.VIEW"
  | "INVOICES.CREATE"
  | "INVOICES.CREATE_DIRECT"
  | "INVOICES.EDIT"
  | "INVOICES.ADD_SERIALS"
  | "INVOICES.FINALIZE"
  | "INVOICES.SET_PREPARER"
  | "INVOICES.CANCEL"
  | "INVOICES.CANCEL_FINALIZED"
  | "INVOICES.CREATE_DELIVERY_NOTE"
  | "INVOICES.APPROVE_CANCEL"
  | "INVOICES.REJECT_CANCEL"
  | "DELIVERY_NOTES.VIEW"
  | "DELIVERY_NOTES.SET_VERIFIER"
  | "DELIVERY_NOTES.SET_ISSUER"
  | "DELIVERY_NOTES.SET_DISPATCH"
  | "DELIVERY_NOTES.CONFIRM_DELIVERED"
  | "DELIVERY_NOTES.CANCEL"
  | "SALES_OVERVIEW.VIEW"
  | "INTERNAL_REQUISITIONS.VIEW"
  | "INTERNAL_REQUISITIONS.CREATE"
  | "INTERNAL_REQUISITIONS.EDIT"
  | "INTERNAL_REQUISITIONS.APPROVE"
  | "INTERNAL_REQUISITIONS.REJECT"
  | "INTERNAL_REQUISITIONS.CANCEL"
  | "PURCHASE_ORDERS.VIEW"
  | "PURCHASE_ORDERS.CREATE"
  | "PURCHASE_ORDERS.EDIT"
  | "PURCHASE_ORDERS.APPROVE"
  | "PURCHASE_ORDERS.REJECT"
  | "PURCHASE_ORDERS.CANCEL"
  | "GOODS_RECEIVED_NOTES.VIEW"
  | "GOODS_RECEIVED_NOTES.CREATE"
  | "GOODS_RECEIVED_NOTES.EDIT"
  | "GOODS_RECEIVED_NOTES.COMPLETE"
  | "GOODS_RECEIVED_NOTES.CANCEL"
  | "GOODS_RECEIVED_NOTES.ADD_SERIALS"
  | "STOCK_TRANSFERS.VIEW"
  | "STOCK_TRANSFERS.CREATE"
  | "STOCK_TRANSFERS.EDIT"
  | "STOCK_TRANSFERS.DELETE"
  | "STOCK_TRANSFERS.APPROVE"
  | "STOCK_TRANSFERS.REJECT"
  | "STOCK_TRANSFERS.SEND"
  | "STOCK_TRANSFERS.RECEIVE"
  | "STOCK_ADJUSTMENTS.VIEW"
  | "STOCK_ADJUSTMENTS.APPROVE"
  | "STOCK_ADJUSTMENTS.REJECT"
  | "REPAIR_RECEIVED_NOTES.VIEW"
  | "REPAIR_RECEIVED_NOTES.CREATE"
  | "REPAIR_RECEIVED_NOTES.EDIT"
  | "REPAIR_RECEIVED_NOTES.CONFIRM"
  | "REPAIR_RECEIVED_NOTES.CANCEL"
  | "REPAIR_RECEIVED_NOTES.CANCEL_COMPLETED"
  | "REPAIR_RECEIVED_NOTES.REOPEN"
  | "REPAIRS.VIEW"
  | "REPAIRS.CREATE"
  | "REPAIRS.EDIT"
  | "REPAIRS.NO_CHARGE"
  | "REPAIRS.COMPLETE"
  | "REPAIRS.REOPEN"
  | "REPAIR_INVOICES.VIEW"
  | "REPAIR_INVOICES.CREATE"
  | "REPAIR_INVOICES.EDIT"
  | "REPAIR_INVOICES.CHANGE_PRICES"
  | "REPAIR_INVOICES.CONFIRM_PAYMENT"
  | "REPAIR_INVOICES.CONFIRM_CREDIT"
  | "REPAIR_INVOICES.UNDO_CONFIRMATION"
  | "REPAIR_INVOICES.FINALIZE"
  | "REPAIR_INVOICES.CANCEL"
  | "TROUBLESHOOTS.VIEW"
  | "TROUBLESHOOTS.CREATE"
  | "TROUBLESHOOTS.EDIT"
  | "TROUBLESHOOTS.CONFIRM_REPLACEMENT"
  | "TROUBLESHOOTS.SEND_EMAIL"
  | "TROUBLESHOOTS.RESEND_EMAIL"
  | "TROUBLESHOOTS.SET_FEE"
  | "TROUBLESHOOTS.CANCEL"
  | "TROUBLESHOOTS.DELETE"
  | "WARRANTY_INVOICES.VIEW"
  | "WARRANTY_INVOICES.CREATE"
  | "WARRANTY_INVOICES.EDIT"
  | "WARRANTY_INVOICES.CHANGE_FEE"
  | "WARRANTY_INVOICES.ADD_SERIALS"
  | "WARRANTY_INVOICES.CONFIRM_PAYMENT"
  | "WARRANTY_INVOICES.CONFIRM_CREDIT"
  | "WARRANTY_INVOICES.UNDO_CONFIRMATION"
  | "WARRANTY_INVOICES.FINALIZE"
  | "WARRANTY_INVOICES.CANCEL"
  | "WARRANTY_INVOICES.REVERSE_ISSUE"
  | "PURCHASE_OVERVIEW.VIEW"
  | "REPORTS.VIEW"
  | "INVOICE_REPORT.VIEW"
  | "QUOTATION_REPORT.VIEW"
  | "ITEM_REPORT.VIEW"
  | "SALES_SUMMARY.VIEW"

export interface CurrentUser {
  id: string
  name: string
  email: string
  roleId: string
  roleName: string
  branch: { id: number; code: string; name: string }
  isSuperAdmin: boolean
  permissions: PermissionKey[]
}

export interface LoginBody {
  email: string
  password: string
}

async function fetchMe(): Promise<CurrentUser> {
  const { data } = await http.get<CurrentUser>("/auth/me")
  return data
}

export function useMe() {
  return useQuery({ queryKey: ["me"], queryFn: fetchMe, retry: false })
}

// `can("PRODUCTS.DELETE")` → whether to show that screen or button. The server enforces the same rules.
export function useCan() {
  const { data } = useMe()
  return (permission: PermissionKey) => data?.permissions.includes(permission) ?? false
}

// The login URL that comes back to `returnTo` (path + search) after signing in.
export function loginPath(returnTo: string) {
  return returnTo === "/" ? "/login" : `/login?redirect=${encodeURIComponent(returnTo)}`
}

export function useLogin() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (body: LoginBody) => (await http.post<CurrentUser>("/auth/login", body)).data,
    // Master data saved in the browser stays only if this user saved it (app/browserStore.ts). Awaited, so the app
    // doesn't start loading lists before that's settled.
    onSuccess: async (user) => {
      await claimSavedData(user.id)
      queryClient.setQueryData(["me"], user)
    },
  })
}

export function useLogout() {
  const queryClient = useQueryClient()
  const navigate = useNavigate()
  return useMutation({
    mutationFn: () => http.post("/auth/logout"),
    onSettled: () => {
      navigate("/login", { replace: true })
      queryClient.clear()
      void clearSavedData()
    },
  })
}
