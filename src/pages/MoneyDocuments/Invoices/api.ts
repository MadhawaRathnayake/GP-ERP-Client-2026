import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { toast } from "sonner"
import { mergeRows } from "@/app/liveList"
import { fetchAll, http } from "@/lib/http"
import { listSince, madeSinceWindow } from "@/lib/listParams"
import { serverFiguresOf } from "@/pages/MoneyDocuments/totalsCheck"
import type { SalesManager } from "@/pages/MoneyDocuments/Quotations/types"
import {
  invoiceNumberOf,
  type FoundInvoices,
  type Invoice,
  type InvoiceFinderParams,
  type InvoiceScanRequest,
  type InvoiceScanResult,
  type InvoiceStatus,
  type InvoiceSummary,
  type InvoiceUpdate,
  hasCancelRequest,
  type NewDirectInvoice,
  type NewInvoice,
} from "./types"

type CancelDecision = "approve" | "reject" | "withdraw"

// The list's window, without lines: the invoices made in the last 3 months and every older draft, so the grid can
// search, sort and page them in the browser. Older ones are found with searchInvoices.
export function fetchInvoices(): Promise<InvoiceSummary[]> {
  return fetchAll<InvoiceSummary>("/invoices", { since: listSince })
}

export async function fetchInvoice(id: string): Promise<Invoice> {
  const { data } = await http.get<Invoice>(`/invoices/${id}`)
  return data
}

export async function createInvoice(newInvoice: NewInvoice, requestKey: string): Promise<Invoice> {
  const { data } = await http.post<Invoice>("/invoices", newInvoice, { headers: { "Idempotency-Key": requestKey } })
  return data
}

export async function createDirectInvoice(newInvoice: NewDirectInvoice, requestKey: string): Promise<Invoice> {
  const { data } = await http.post<Invoice>("/invoices/direct", newInvoice, { headers: { "Idempotency-Key": requestKey } })
  return data
}

export async function updateInvoice({ id, ...changes }: InvoiceUpdate): Promise<Invoice> {
  const { data } = await http.patch<Invoice>(`/invoices/${id}`, changes)
  return data
}

export async function finalizeInvoice(id: number): Promise<Invoice> {
  const { data } = await http.post<Invoice>(`/invoices/${id}/finalize`)
  return data
}

// Cancels it, or only asks to when invoice cancellations need approval (Admin → Approvals).
export async function cancelInvoice({ id, reason }: { id: number; reason: string }): Promise<Invoice> {
  const { data } = await http.post<Invoice>(`/invoices/${id}/cancel`, { reason })
  return data
}

// A decision on a waiting request to cancel: approve (cancels it), reject (with a reason) or withdraw (who asked).
export async function decideCancel({ id, decision, reason }: { id: number; decision: CancelDecision; reason?: string }): Promise<Invoice> {
  const { data } = await http.post<Invoice>(`/invoices/${id}/cancel/${decision}`, reason === undefined ? undefined : { reason })
  return data
}

// A new draft delivery note for a finalized invoice whose note was cancelled.
export async function createNewDeliveryNote(id: number): Promise<Invoice> {
  const { data } = await http.post<Invoice>(`/invoices/${id}/delivery-note`)
  return data
}

export async function setItemPreparer({ id, userId }: { id: number; userId: string }): Promise<Invoice> {
  const { data } = await http.post<Invoice>(`/invoices/${id}/item-preparer`, { userId })
  return data
}

export async function fetchItemPreparers(): Promise<SalesManager[]> {
  const { data } = await http.get<SalesManager[]>("/invoices/item-preparers")
  return data
}

// One scan on a draft, in the warehouse the phone is in: a unit's serial, an accessory serial or a pallet number, or a
// new serial with newSerialProductId.
export async function scanInvoiceSerial({ id, ...body }: InvoiceScanRequest): Promise<InvoiceScanResult> {
  const { data } = await http.post<InvoiceScanResult>(`/invoices/${id}/serials/scan`, body)
  return data
}

// Takes a scanned unit off a draft (a wrong scan).
export async function releaseInvoiceSerial({ id, serialItemId }: { id: number; serialItemId: number }) {
  await http.delete(`/invoices/${id}/serials/${serialItemId}`)
}

// A quotation has at most one invoice that isn't cancelled, plus any cancelled ones.
export async function fetchQuotationInvoices(quotationId: number): Promise<InvoiceSummary[]> {
  const { data } = await http.get<{ data: InvoiceSummary[] }>("/invoices", { params: { quotationId, limit: 100 } })
  return data.data
}

export async function fetchInvoiceSalesManagers(): Promise<SalesManager[]> {
  const { data } = await http.get<SalesManager[]>("/invoices/sales-managers")
  return data
}

// The newest 100, to catch up on changes the live stream may have missed (./live.ts).
export async function fetchRecentInvoices(): Promise<InvoiceSummary[]> {
  const { data } = await http.get<{ data: InvoiceSummary[] }>("/invoices", { params: { page: 1, limit: 100 } })
  return data.data
}

// The server's search over every invoice, of any age (Advanced search, the old-invoice picker): the newest `limit`
// matches (at most 1,000) and how many there are. Every word of 3+ characters in `q` must match.
export async function searchInvoices(params: { q: string; status?: InvoiceStatus; limit?: number }) {
  const { data } = await http.get<{ data: InvoiceSummary[]; total: number }>("/invoices", { params: { limit: 250, ...params } })
  return data
}

// Finalized invoices matching every detail given, newest first: the invoice an item was sold on (InvoiceFinder.tsx).
export async function findInvoices(params: InvoiceFinderParams): Promise<FoundInvoices> {
  const { data } = await http.get<FoundInvoices>("/invoices/find", { params })
  return data
}

// How many invoices there are in all (not deleted), for "1,318 of 28,585 invoices".
export async function fetchInvoiceCount(): Promise<number> {
  const { data } = await http.get<{ total: number }>("/invoices", { params: { limit: 1 } })
  return data.total
}

// The rows of the invoices a live event named (at most 100). Not cached by the server, so never older than the event.
export async function fetchInvoicesByIds(ids: number[]): Promise<InvoiceSummary[]> {
  const { data } = await http.get<InvoiceSummary[]>("/invoices/by-ids", { params: { ids: ids.join(",") } })
  return data
}

// The list's window (the last 3 months and every older draft), loaded once per session and then kept up to date by the
// live stream (./live.ts), so it never goes stale. The newest are read again at the end, so a change made while the
// pages loaded isn't lost.
export function useInvoices() {
  return useQuery({
    queryKey: ["invoices", "list"],
    queryFn: async () => mergeRows(await fetchInvoices(), await fetchRecentInvoices(), madeSinceWindow),
    staleTime: Infinity,
    gcTime: Infinity,
  })
}

// Advanced search and the old-invoice picker. Kept fresh by the live stream (./live.ts); "" doesn't search.
export function useInvoiceSearch(q: string, filters: { status?: InvoiceStatus; limit?: number } = {}) {
  return useQuery({
    queryKey: ["invoices", "search", q, filters],
    queryFn: () => searchInvoices({ q, ...filters }),
    enabled: q.length > 0,
  })
}

// Kept fresh by the live stream (./live.ts).
export function useInvoiceCount() {
  return useQuery({ queryKey: ["invoices", "count"], queryFn: fetchInvoiceCount })
}

export function useInvoice(id: string) {
  return useQuery({ queryKey: ["invoices", "detail", id], queryFn: () => fetchInvoice(id) })
}

// Creating and cancelling also change the quotation's status, and finalizing and cancelling the delivery note. Stock
// needs nothing here: live stock updates it.
// requestKey: one per open create form, so a second press returns the document the first made.
export function useCreateInvoice(requestKey: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (newInvoice: NewInvoice) => createInvoice(newInvoice, requestKey),
    onSuccess: (invoice) => {
      queryClient.setQueryData<InvoiceSummary[]>(["invoices", "list"], (list) => list && mergeRows(list, [invoice], madeSinceWindow))
      void queryClient.invalidateQueries({ queryKey: ["invoices", "detail"] })
      void queryClient.invalidateQueries({ queryKey: ["invoices", "quotation"] })
      void queryClient.invalidateQueries({ queryKey: ["quotations", "detail"] })
      void queryClient.invalidateQueries({ queryKey: ["delivery-notes", "detail"] })
      toast.success(`Created draft invoice ${invoiceNumberOf(invoice)}`)
    },
    onError: (error) => {
      // The form shows the server's figures in a dialog instead.
      if (serverFiguresOf(error)) return
      toast.error(`Could not create invoice: ${error.message}`)
    },
  })
}

// requestKey: one per open create form, so a second press returns the document the first made.
export function useCreateDirectInvoice(requestKey: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (newInvoice: NewDirectInvoice) => createDirectInvoice(newInvoice, requestKey),
    onSuccess: (invoice) => {
      queryClient.setQueryData<InvoiceSummary[]>(["invoices", "list"], (list) => list && mergeRows(list, [invoice], madeSinceWindow))
      void queryClient.invalidateQueries({ queryKey: ["invoices", "detail"] })
      void queryClient.invalidateQueries({ queryKey: ["invoices", "quotation"] })
      void queryClient.invalidateQueries({ queryKey: ["quotations", "detail"] })
      void queryClient.invalidateQueries({ queryKey: ["delivery-notes", "detail"] })
      toast.success(`Created draft invoice ${invoiceNumberOf(invoice)}`)
    },
    onError: (error) => {
      // The form shows the server's figures in a dialog instead.
      if (serverFiguresOf(error)) return
      toast.error(`Could not create invoice: ${error.message}`)
    },
  })
}

export function useUpdateInvoice() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: updateInvoice,
    onSuccess: (invoice) => {
      queryClient.setQueryData<InvoiceSummary[]>(["invoices", "list"], (list) => list && mergeRows(list, [invoice], madeSinceWindow))
      void queryClient.invalidateQueries({ queryKey: ["invoices", "detail"] })
      void queryClient.invalidateQueries({ queryKey: ["invoices", "quotation"] })
      void queryClient.invalidateQueries({ queryKey: ["quotations", "detail"] })
      void queryClient.invalidateQueries({ queryKey: ["delivery-notes", "detail"] })
      toast.success(`Saved invoice ${invoiceNumberOf(invoice)}`)
    },
    onError: (error) => {
      // The form shows the server's figures in a dialog instead.
      if (serverFiguresOf(error)) return
      toast.error(`Could not save invoice: ${error.message}`)
    },
  })
}

export function useFinalizeInvoice() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: finalizeInvoice,
    onSuccess: (invoice) => {
      queryClient.setQueryData<InvoiceSummary[]>(["invoices", "list"], (list) => list && mergeRows(list, [invoice], madeSinceWindow))
      void queryClient.invalidateQueries({ queryKey: ["invoices", "detail"] })
      void queryClient.invalidateQueries({ queryKey: ["invoices", "quotation"] })
      void queryClient.invalidateQueries({ queryKey: ["quotations", "detail"] })
      void queryClient.invalidateQueries({ queryKey: ["delivery-notes", "detail"] })
      toast.success(`Finalized invoice ${invoiceNumberOf(invoice)}`)
    },
    onError: (error) => {
      toast.error(`Could not finalize invoice: ${error.message}`)
    },
  })
}

export function useCancelInvoice() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: cancelInvoice,
    onSuccess: (invoice) => {
      queryClient.setQueryData<InvoiceSummary[]>(["invoices", "list"], (list) => list && mergeRows(list, [invoice], madeSinceWindow))
      void queryClient.invalidateQueries({ queryKey: ["invoices", "detail"] })
      void queryClient.invalidateQueries({ queryKey: ["invoices", "quotation"] })
      void queryClient.invalidateQueries({ queryKey: ["quotations", "detail"] })
      void queryClient.invalidateQueries({ queryKey: ["delivery-notes", "detail"] })
      toast.success(
        hasCancelRequest(invoice)
          ? `Asked to cancel invoice ${invoiceNumberOf(invoice)}: it waits for approval`
          : `Cancelled invoice ${invoiceNumberOf(invoice)}`,
      )
    },
    onError: (error) => {
      toast.error(`Could not cancel invoice: ${error.message}`)
    },
  })
}

const decidedLabels: Record<CancelDecision, string> = {
  approve: "Cancelled invoice",
  reject: "Rejected the request to cancel invoice",
  withdraw: "Withdrew the request to cancel invoice",
}

export function useDecideCancel() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: decideCancel,
    onSuccess: (invoice, { decision }) => {
      queryClient.setQueryData<InvoiceSummary[]>(["invoices", "list"], (list) => list && mergeRows(list, [invoice], madeSinceWindow))
      void queryClient.invalidateQueries({ queryKey: ["invoices", "detail"] })
      void queryClient.invalidateQueries({ queryKey: ["invoices", "quotation"] })
      void queryClient.invalidateQueries({ queryKey: ["quotations", "detail"] })
      void queryClient.invalidateQueries({ queryKey: ["delivery-notes", "detail"] })
      toast.success(`${decidedLabels[decision]} ${invoiceNumberOf(invoice)}`)
    },
    onError: (error) => {
      toast.error(`Could not save the decision: ${error.message}`)
    },
  })
}

export function useCreateNewDeliveryNote() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: createNewDeliveryNote,
    onSuccess: (invoice) => {
      queryClient.setQueryData<InvoiceSummary[]>(["invoices", "list"], (list) => list && mergeRows(list, [invoice], madeSinceWindow))
      void queryClient.invalidateQueries({ queryKey: ["delivery-notes", "list"] })
      void queryClient.invalidateQueries({ queryKey: ["invoices", "detail"] })
      void queryClient.invalidateQueries({ queryKey: ["delivery-notes", "detail"] })
      toast.success(`Made a new delivery note for invoice ${invoiceNumberOf(invoice)}`)
    },
    onError: (error) => {
      toast.error(`Could not make a new delivery note: ${error.message}`)
    },
  })
}

export function useSetItemPreparer() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: setItemPreparer,
    onSuccess: (invoice) => {
      queryClient.setQueryData<InvoiceSummary[]>(["invoices", "list"], (list) => list && mergeRows(list, [invoice], madeSinceWindow))
      void queryClient.invalidateQueries({ queryKey: ["invoices", "detail"] })
      toast.success(`Saved the item preparer of ${invoiceNumberOf(invoice)}`)
    },
    onError: (error) => {
      toast.error(`Could not save the item preparer: ${error.message}`)
    },
  })
}

// No toasts: the scan page shows each result on the phone itself.
export function useScanInvoiceSerial() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: scanInvoiceSerial,
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: ["invoices", "detail"] }),
  })
}

export function useReleaseInvoiceSerial() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: releaseInvoiceSerial,
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: ["invoices", "detail"] }),
    onError: (error) => {
      toast.error(`Could not take the unit off: ${error.message}`)
    },
  })
}

// Searches only when asked (`params` not null). The results are a moment's answer, not kept live.
export function useInvoiceFinder(params: InvoiceFinderParams | null) {
  return useQuery({
    queryKey: ["invoices", "find", params],
    queryFn: () => findInvoices(params!),
    enabled: params !== null,
  })
}

export function useQuotationInvoices(quotationId: number, enabled: boolean) {
  return useQuery({
    queryKey: ["invoices", "quotation", quotationId],
    queryFn: () => fetchQuotationInvoices(quotationId),
    enabled,
  })
}

export function useItemPreparers(enabled: boolean) {
  return useQuery({ queryKey: ["invoices", "item-preparers"], queryFn: fetchItemPreparers, enabled, staleTime: 30 * 60_000, gcTime: 60 * 60_000 })
}

export function useInvoiceSalesManagers(enabled: boolean) {
  return useQuery({ queryKey: ["invoices", "sales-managers"], queryFn: fetchInvoiceSalesManagers, enabled, staleTime: 30 * 60_000, gcTime: 60 * 60_000 })
}
