import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { toast } from "sonner"
import { mergeRows } from "@/app/liveList"
import { fetchAll, http } from "@/lib/http"
import { listSince, madeSinceWindow } from "@/lib/listParams"
import { invoiceNumberOf, type InvoiceScanRequest, type InvoiceScanResult } from "@/pages/MoneyDocuments/Invoices/types"
import type { NewWarrantyInvoice, WarrantyInvoice, WarrantyInvoiceSummary, WarrantyInvoiceUpdate } from "./types"

// The list's window: the warranty invoices made in the last 3 months and every older one not finalized, so the grid can
// search, sort and page them in the browser. Older ones are found with searchWarrantyInvoices.
export function fetchWarrantyInvoices(): Promise<WarrantyInvoiceSummary[]> {
  return fetchAll<WarrantyInvoiceSummary>("/warranty-invoices", { since: listSince })
}

export async function fetchWarrantyInvoice(id: string): Promise<WarrantyInvoice> {
  const { data } = await http.get<WarrantyInvoice>(`/warranty-invoices/${id}`)
  return data
}

// A draft for a claim confirmed for replacement (emailed or not): the replacement lines at 0.00 with their warranty, and the claim's fee unless sent.
export async function createWarrantyInvoice(body: NewWarrantyInvoice, requestKey: string): Promise<WarrantyInvoice> {
  const { data } = await http.post<WarrantyInvoice>("/warranty-invoices", body, { headers: { "Idempotency-Key": requestKey } })
  return data
}

// Drafts only.
export async function updateWarrantyInvoice({ id, ...changes }: WarrantyInvoiceUpdate): Promise<WarrantyInvoice> {
  const { data } = await http.patch<WarrantyInvoice>(`/warranty-invoices/${id}`, changes)
  return data
}

// A draft with a fee, paid with a method other than Credit.
export async function confirmWarrantyInvoicePayment(id: number): Promise<WarrantyInvoice> {
  const { data } = await http.post<WarrantyInvoice>(`/warranty-invoices/${id}/confirm-payment`)
  return data
}

// A draft with a fee whose payment method is Credit.
export async function confirmWarrantyInvoiceCredit(id: number): Promise<WarrantyInvoice> {
  const { data } = await http.post<WarrantyInvoice>(`/warranty-invoices/${id}/confirm-credit`)
  return data
}

// Back to draft, so it can be edited.
export async function undoWarrantyInvoiceConfirmation(id: number): Promise<WarrantyInvoice> {
  const { data } = await http.post<WarrantyInvoice>(`/warranty-invoices/${id}/undo-confirmation`)
  return data
}

// A 0.00 draft, or one with a fee once confirmed, with every replacement unit scanned. Sells the units, starts their
// warranty and makes the delivery note; the claim becomes invoiced.
export async function finalizeWarrantyInvoice(id: number): Promise<WarrantyInvoice> {
  const { data } = await http.post<WarrantyInvoice>(`/warranty-invoices/${id}/finalize`)
  return data
}

// Any that isn't cancelled. A finalized one is the Reverse issue: the units come back into stock and the claim goes back
// to waiting for its invoice. It also needs WARRANTY_INVOICES.REVERSE_ISSUE.
export async function cancelWarrantyInvoice({ id, reason }: { id: number; reason: string }): Promise<WarrantyInvoice> {
  const { data } = await http.post<WarrantyInvoice>(`/warranty-invoices/${id}/cancel`, { reason })
  return data
}

// The newest 100, to catch up on changes the live stream may have missed (./live.ts).
export async function fetchRecentWarrantyInvoices(): Promise<WarrantyInvoiceSummary[]> {
  const { data } = await http.get<{ data: WarrantyInvoiceSummary[] }>("/warranty-invoices", { params: { page: 1, limit: 100 } })
  return data.data
}

// The server's search over every warranty invoice, of any age (Advanced search): the newest `limit` matches (at most
// 1,000) and how many there are. Every word of 3+ characters in `q` must match part of the invoice or draft number, the
// troubleshoot number, the faulty unit's serial, or the customer's code or name.
export async function searchWarrantyInvoices(params: { q: string; limit?: number }) {
  const { data } = await http.get<{ data: WarrantyInvoiceSummary[]; total: number }>("/warranty-invoices", { params: { limit: 250, ...params } })
  return data
}

// How many there are in all (not deleted), for "120 of 1,318 …".
export async function fetchWarrantyInvoiceCount(): Promise<number> {
  const { data } = await http.get<{ total: number }>("/warranty-invoices", { params: { limit: 1 } })
  return data.total
}

// The rows of the warranty invoices a live event named (at most 100). Not cached by the server, so never older than the
// event.
export async function fetchWarrantyInvoicesByIds(ids: number[]): Promise<WarrantyInvoiceSummary[]> {
  const { data } = await http.get<WarrantyInvoiceSummary[]>("/warranty-invoices/by-ids", { params: { ids: ids.join(",") } })
  return data
}

// One scan on a draft, as on a sales invoice (scanInvoiceSerial).
export async function scanWarrantyInvoiceSerial({ id, ...body }: InvoiceScanRequest): Promise<InvoiceScanResult> {
  const { data } = await http.post<InvoiceScanResult>(`/warranty-invoices/${id}/serials/scan`, body)
  return data
}

// A wrong scan taken off a draft.
export async function releaseWarrantyInvoiceSerial({ id, serialItemId }: { id: number; serialItemId: number }) {
  await http.delete(`/warranty-invoices/${id}/serials/${serialItemId}`)
}

// The list's window (see fetchWarrantyInvoices), loaded once per session and then kept up to date by the live stream
// (./live.ts). The newest are read again at the end, so a change made while the pages loaded isn't lost.
export function useWarrantyInvoices() {
  return useQuery({
    queryKey: ["warranty-invoices", "list"],
    queryFn: async () => mergeRows(await fetchWarrantyInvoices(), await fetchRecentWarrantyInvoices(), madeSinceWindow),
    staleTime: Infinity,
    gcTime: Infinity,
  })
}

// Advanced search. Kept fresh by the live stream (./live.ts); "" doesn't search.
export function useWarrantyInvoiceSearch(q: string, filters: { limit?: number } = {}) {
  return useQuery({
    queryKey: ["warranty-invoices", "search", q, filters],
    queryFn: () => searchWarrantyInvoices({ q, ...filters }),
    enabled: q.length > 0,
  })
}

// Kept fresh by the live stream (./live.ts).
export function useWarrantyInvoiceCount() {
  return useQuery({ queryKey: ["warranty-invoices", "count"], queryFn: fetchWarrantyInvoiceCount })
}

export function useWarrantyInvoice(id: string) {
  return useQuery({ queryKey: ["warranty-invoices", "detail", id], queryFn: () => fetchWarrantyInvoice(id) })
}

// requestKey: one per open create form, so a second press returns the document the first made.
export function useCreateWarrantyInvoice(requestKey: string) {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: (body: NewWarrantyInvoice) => createWarrantyInvoice(body, requestKey),
    onSuccess: (invoice) => {
      queryClient.setQueryData<WarrantyInvoiceSummary[]>(["warranty-invoices", "list"], (list) => list && mergeRows(list, [invoice], madeSinceWindow))
      // The claim now shows the invoice and its two ticks.
      void queryClient.invalidateQueries({ queryKey: ["troubleshoots", "detail"] })
      toast.success(`Created warranty invoice ${invoiceNumberOf(invoice)}`)
    },
    onError: (error) => {
      toast.error(`Could not create the warranty invoice: ${error.message}`)
    },
  })
}

export function useUpdateWarrantyInvoice() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: updateWarrantyInvoice,
    onSuccess: (invoice) => {
      queryClient.setQueryData<WarrantyInvoiceSummary[]>(["warranty-invoices", "list"], (list) => list && mergeRows(list, [invoice], madeSinceWindow))
      void queryClient.invalidateQueries({ queryKey: ["warranty-invoices", "detail"] })
      void queryClient.invalidateQueries({ queryKey: ["troubleshoots", "detail"] })
      toast.success(`Saved warranty invoice ${invoiceNumberOf(invoice)}`)
    },
    onError: (error) => {
      toast.error(`Could not save the warranty invoice: ${error.message}`)
    },
  })
}

export function useConfirmWarrantyInvoicePayment() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: confirmWarrantyInvoicePayment,
    onSuccess: (invoice) => {
      queryClient.setQueryData<WarrantyInvoiceSummary[]>(["warranty-invoices", "list"], (list) => list && mergeRows(list, [invoice], madeSinceWindow))
      void queryClient.invalidateQueries({ queryKey: ["warranty-invoices", "detail"] })
      void queryClient.invalidateQueries({ queryKey: ["troubleshoots", "detail"] })
      toast.success(`Confirmed payment for ${invoiceNumberOf(invoice)}`)
    },
    onError: (error) => {
      toast.error(`Could not confirm the payment: ${error.message}`)
    },
  })
}

export function useConfirmWarrantyInvoiceCredit() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: confirmWarrantyInvoiceCredit,
    onSuccess: (invoice) => {
      queryClient.setQueryData<WarrantyInvoiceSummary[]>(["warranty-invoices", "list"], (list) => list && mergeRows(list, [invoice], madeSinceWindow))
      void queryClient.invalidateQueries({ queryKey: ["warranty-invoices", "detail"] })
      void queryClient.invalidateQueries({ queryKey: ["troubleshoots", "detail"] })
      toast.success(`Confirmed credit for ${invoiceNumberOf(invoice)}`)
    },
    onError: (error) => {
      toast.error(`Could not confirm the credit: ${error.message}`)
    },
  })
}

export function useUndoWarrantyInvoiceConfirmation() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: undoWarrantyInvoiceConfirmation,
    onSuccess: (invoice) => {
      queryClient.setQueryData<WarrantyInvoiceSummary[]>(["warranty-invoices", "list"], (list) => list && mergeRows(list, [invoice], madeSinceWindow))
      void queryClient.invalidateQueries({ queryKey: ["warranty-invoices", "detail"] })
      void queryClient.invalidateQueries({ queryKey: ["troubleshoots", "detail"] })
      toast.success(`${invoiceNumberOf(invoice)} is a draft again`)
    },
    onError: (error) => {
      toast.error(`Could not undo the confirmation: ${error.message}`)
    },
  })
}

export function useFinalizeWarrantyInvoice() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: finalizeWarrantyInvoice,
    onSuccess: (invoice) => {
      queryClient.setQueryData<WarrantyInvoiceSummary[]>(["warranty-invoices", "list"], (list) => list && mergeRows(list, [invoice], madeSinceWindow))
      void queryClient.invalidateQueries({ queryKey: ["warranty-invoices", "detail"] })
      // The claim is invoiced and has a delivery note.
      void queryClient.invalidateQueries({ queryKey: ["troubleshoots", "detail"] })
      void queryClient.invalidateQueries({ queryKey: ["delivery-notes", "detail"] })
      toast.success(`Finalized warranty invoice ${invoiceNumberOf(invoice)}`)
    },
    onError: (error) => {
      toast.error(`Could not finalize the warranty invoice: ${error.message}`)
    },
  })
}

export function useCancelWarrantyInvoice() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: cancelWarrantyInvoice,
    onSuccess: (invoice) => {
      queryClient.setQueryData<WarrantyInvoiceSummary[]>(["warranty-invoices", "list"], (list) => list && mergeRows(list, [invoice], madeSinceWindow))
      void queryClient.invalidateQueries({ queryKey: ["warranty-invoices", "detail"] })
      void queryClient.invalidateQueries({ queryKey: ["troubleshoots", "detail"] })
      void queryClient.invalidateQueries({ queryKey: ["delivery-notes", "detail"] })
      void queryClient.invalidateQueries({ queryKey: ["serial-items"] })
      toast.success(`Cancelled warranty invoice ${invoiceNumberOf(invoice)}`)
    },
    onError: (error) => {
      toast.error(`Could not cancel the warranty invoice: ${error.message}`)
    },
  })
}

// No toasts: the scan page shows each result on the phone itself.
export function useScanWarrantyInvoiceSerial() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: scanWarrantyInvoiceSerial,
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: ["warranty-invoices", "detail"] }),
  })
}

export function useReleaseWarrantyInvoiceSerial() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: releaseWarrantyInvoiceSerial,
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: ["warranty-invoices", "detail"] }),
    onError: (error) => {
      toast.error(`Could not take the unit off: ${error.message}`)
    },
  })
}
