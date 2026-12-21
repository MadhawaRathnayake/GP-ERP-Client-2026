import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { toast } from "sonner"
import { mergeRows } from "@/app/liveList"
import { fetchAll, http } from "@/lib/http"
import { listSince, madeSinceWindow } from "@/lib/listParams"
import { invoiceNumberOf } from "@/pages/MoneyDocuments/Invoices/types"
import type { NewRepairInvoice, RepairInvoice, RepairInvoiceSummary, RepairInvoiceUpdate } from "./types"

// The list's window: the repair invoices made in the last 3 months and every older draft, so the grid can search, sort
// and page them in the browser. Older ones are found with searchRepairInvoices.
export function fetchRepairInvoices(): Promise<RepairInvoiceSummary[]> {
  return fetchAll<RepairInvoiceSummary>("/repair-invoices", { since: listSince })
}

export async function fetchRepairInvoice(id: string): Promise<RepairInvoice> {
  const { data } = await http.get<RepairInvoice>(`/repair-invoices/${id}`)

  return data
}

// A draft for a completed repair: one line per spare part and the service charge (both default to the repair's).
export async function createRepairInvoice(body: NewRepairInvoice, requestKey: string): Promise<RepairInvoice> {
  const { data } = await http.post<RepairInvoice>("/repair-invoices", body, { headers: { "Idempotency-Key": requestKey } })

  return data
}

// Drafts only.
export async function updateRepairInvoice({ id, ...changes }: RepairInvoiceUpdate): Promise<RepairInvoice> {
  const { data } = await http.patch<RepairInvoice>(`/repair-invoices/${id}`, changes)

  return data
}

// A draft paid with a method other than Credit.
export async function confirmRepairInvoicePayment(id: number): Promise<RepairInvoice> {
  const { data } = await http.post<RepairInvoice>(`/repair-invoices/${id}/confirm-payment`)

  return data
}

// A draft whose payment method is Credit.
export async function confirmRepairInvoiceCredit(id: number): Promise<RepairInvoice> {
  const { data } = await http.post<RepairInvoice>(`/repair-invoices/${id}/confirm-credit`)

  return data
}

// Back to draft, so it can be edited.
export async function undoRepairInvoiceConfirmation(id: number): Promise<RepairInvoice> {
  const { data } = await http.post<RepairInvoice>(`/repair-invoices/${id}/undo-confirmation`)

  return data
}

// Payment or credit confirmed only. Gives it its invoice number and the parts' warranty; the repair and its note become
// issued.
export async function finalizeRepairInvoice(id: number): Promise<RepairInvoice> {
  const { data } = await http.post<RepairInvoice>(`/repair-invoices/${id}/finalize`)

  return data
}

// A draft or a finalized one; a finalized one's repair goes back to completed, to be invoiced again.
export async function cancelRepairInvoice({ id, reason }: { id: number; reason: string }): Promise<RepairInvoice> {
  const { data } = await http.post<RepairInvoice>(`/repair-invoices/${id}/cancel`, { reason })

  return data
}

// The newest 100, to catch up on changes the live stream may have missed (./live.ts).
export async function fetchRecentRepairInvoices(): Promise<RepairInvoiceSummary[]> {
  const { data } = await http.get<{ data: RepairInvoiceSummary[] }>("/repair-invoices", { params: { page: 1, limit: 100 } })

  return data.data
}

// The server's search over every repair invoice, of any age (Advanced search): the newest `limit` matches (at most
// 1,000) and how many there are. Every word of 3+ characters in `q` must match part of the invoice or draft number, the
// repair or note number, or the customer's code or name.
export async function searchRepairInvoices(params: { q: string; limit?: number }) {
  const { data } = await http.get<{ data: RepairInvoiceSummary[]; total: number }>("/repair-invoices", { params: { limit: 250, ...params } })

  return data
}

// How many there are in all (not deleted), for "120 of 1,318 …".
export async function fetchRepairInvoiceCount(): Promise<number> {
  const { data } = await http.get<{ total: number }>("/repair-invoices", { params: { limit: 1 } })

  return data.total
}

// The rows of the repair invoices a live event named (at most 100). Not cached by the server, so never older than the
// event.
export async function fetchRepairInvoicesByIds(ids: number[]): Promise<RepairInvoiceSummary[]> {
  const { data } = await http.get<RepairInvoiceSummary[]>("/repair-invoices/by-ids", { params: { ids: ids.join(",") } })

  return data
}

// The list's window (see fetchRepairInvoices), loaded once per session and then kept up to date by the live stream
// (./live.ts). The newest are read again at the end, so a change made while the pages loaded isn't lost.
export function useRepairInvoices() {
  return useQuery({
    queryKey: ["repair-invoices", "list"],
    queryFn: async () => mergeRows(await fetchRepairInvoices(), await fetchRecentRepairInvoices(), madeSinceWindow),
    staleTime: Infinity,
    gcTime: Infinity,
  })
}

// Advanced search. Kept fresh by the live stream (./live.ts); "" doesn't search.
export function useRepairInvoiceSearch(q: string, filters: { limit?: number } = {}) {
  return useQuery({
    queryKey: ["repair-invoices", "search", q, filters],
    queryFn: () => searchRepairInvoices({ q, ...filters }),
    enabled: q.length > 0,
  })
}

// Kept fresh by the live stream (./live.ts).
export function useRepairInvoiceCount() {
  return useQuery({ queryKey: ["repair-invoices", "count"], queryFn: fetchRepairInvoiceCount })
}

export function useRepairInvoice(id: string) {
  return useQuery({ queryKey: ["repair-invoices", "detail", id], queryFn: () => fetchRepairInvoice(id) })
}

// requestKey: one per open create form, so a second press returns the document the first made.
export function useCreateRepairInvoice(requestKey: string) {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: (body: NewRepairInvoice) => createRepairInvoice(body, requestKey),
    onSuccess: (invoice) => {
      queryClient.setQueryData<RepairInvoiceSummary[]>(["repair-invoices", "list"], (list) => list && mergeRows(list, [invoice], madeSinceWindow))
      // The repair and its note now show the invoice.
      void queryClient.invalidateQueries({ queryKey: ["repairs", "detail"] })
      void queryClient.invalidateQueries({ queryKey: ["repair-received-notes", "detail"] })
      toast.success(`Created invoice ${invoiceNumberOf(invoice)}`)
    },
    onError: (error) => {
      toast.error(`Could not create the invoice: ${error.message}`)
    },
  })
}

export function useUpdateRepairInvoice() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: updateRepairInvoice,
    onSuccess: (invoice) => {
      queryClient.setQueryData<RepairInvoiceSummary[]>(["repair-invoices", "list"], (list) => list && mergeRows(list, [invoice], madeSinceWindow))
      void queryClient.invalidateQueries({ queryKey: ["repair-invoices", "detail"] })
      void queryClient.invalidateQueries({ queryKey: ["repairs", "detail"] })
      toast.success(`Saved invoice ${invoiceNumberOf(invoice)}`)
    },
    onError: (error) => {
      toast.error(`Could not save the invoice: ${error.message}`)
    },
  })
}

export function useConfirmRepairInvoicePayment() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: confirmRepairInvoicePayment,
    onSuccess: (invoice) => {
      queryClient.setQueryData<RepairInvoiceSummary[]>(["repair-invoices", "list"], (list) => list && mergeRows(list, [invoice], madeSinceWindow))
      void queryClient.invalidateQueries({ queryKey: ["repair-invoices", "detail"] })
      void queryClient.invalidateQueries({ queryKey: ["repairs", "detail"] })
      toast.success(`Confirmed payment for ${invoiceNumberOf(invoice)}`)
    },
    onError: (error) => {
      toast.error(`Could not confirm the payment: ${error.message}`)
    },
  })
}

export function useConfirmRepairInvoiceCredit() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: confirmRepairInvoiceCredit,
    onSuccess: (invoice) => {
      queryClient.setQueryData<RepairInvoiceSummary[]>(["repair-invoices", "list"], (list) => list && mergeRows(list, [invoice], madeSinceWindow))
      void queryClient.invalidateQueries({ queryKey: ["repair-invoices", "detail"] })
      void queryClient.invalidateQueries({ queryKey: ["repairs", "detail"] })
      toast.success(`Confirmed credit for ${invoiceNumberOf(invoice)}`)
    },
    onError: (error) => {
      toast.error(`Could not confirm the credit: ${error.message}`)
    },
  })
}

export function useUndoRepairInvoiceConfirmation() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: undoRepairInvoiceConfirmation,
    onSuccess: (invoice) => {
      queryClient.setQueryData<RepairInvoiceSummary[]>(["repair-invoices", "list"], (list) => list && mergeRows(list, [invoice], madeSinceWindow))
      void queryClient.invalidateQueries({ queryKey: ["repair-invoices", "detail"] })
      void queryClient.invalidateQueries({ queryKey: ["repairs", "detail"] })
      toast.success(`${invoiceNumberOf(invoice)} is a draft again`)
    },
    onError: (error) => {
      toast.error(`Could not undo the confirmation: ${error.message}`)
    },
  })
}

export function useFinalizeRepairInvoice() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: finalizeRepairInvoice,
    onSuccess: (invoice) => {
      queryClient.setQueryData<RepairInvoiceSummary[]>(["repair-invoices", "list"], (list) => list && mergeRows(list, [invoice], madeSinceWindow))
      void queryClient.invalidateQueries({ queryKey: ["repair-invoices", "detail"] })
      // The repair and its note are issued.
      void queryClient.invalidateQueries({ queryKey: ["repairs", "detail"] })
      void queryClient.invalidateQueries({ queryKey: ["repair-received-notes", "detail"] })
      toast.success(`Finalized invoice ${invoiceNumberOf(invoice)}`)
    },
    onError: (error) => {
      toast.error(`Could not finalize the invoice: ${error.message}`)
    },
  })
}

export function useCancelRepairInvoice() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: cancelRepairInvoice,
    onSuccess: (invoice) => {
      queryClient.setQueryData<RepairInvoiceSummary[]>(["repair-invoices", "list"], (list) => list && mergeRows(list, [invoice], madeSinceWindow))
      void queryClient.invalidateQueries({ queryKey: ["repair-invoices", "detail"] })
      void queryClient.invalidateQueries({ queryKey: ["repairs", "detail"] })
      void queryClient.invalidateQueries({ queryKey: ["repair-received-notes", "detail"] })
      toast.success(`Cancelled invoice ${invoiceNumberOf(invoice)}`)
    },
    onError: (error) => {
      toast.error(`Could not cancel the invoice: ${error.message}`)
    },
  })
}
