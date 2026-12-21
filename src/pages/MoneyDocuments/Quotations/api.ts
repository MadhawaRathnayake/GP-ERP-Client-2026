import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { toast } from "sonner"
import { mergeRows } from "@/app/liveList"
import { fetchAll, http } from "@/lib/http"
import { listSince, madeSinceWindow } from "@/lib/listParams"
import { serverFiguresOf } from "@/pages/MoneyDocuments/totalsCheck"
import { type NewQuotation, type Quotation, type QuotationSummary, type QuotationUpdate, type SalesManager } from "./types"

// The list's window, without lines: the quotations made in the last 3 months and every older one still active or confirmed and not yet invoiced, so
// the grid can search, sort and page them in the browser. Older ones are found with searchQuotations.
export function fetchQuotations(): Promise<QuotationSummary[]> {
  return fetchAll<QuotationSummary>("/quotations", { since: listSince })
}

export async function fetchQuotation(id: string): Promise<Quotation> {
  const { data } = await http.get<Quotation>(`/quotations/${id}`)

  return data
}

export async function createQuotation(newQuotation: NewQuotation, requestKey: string): Promise<Quotation> {
  const { data } = await http.post<Quotation>("/quotations", newQuotation, { headers: { "Idempotency-Key": requestKey } })

  return data
}

export async function updateQuotation({ id, ...changes }: QuotationUpdate): Promise<Quotation> {
  const { data } = await http.patch<Quotation>(`/quotations/${id}`, changes)

  return data
}

// Soft delete: the server sets isDeleted = true. `updateQuotation({ id, isDeleted: false })` restores it.
export async function deleteQuotation(id: number): Promise<void> {
  await http.delete(`/quotations/${id}`)
}

export async function fetchSalesManagers(): Promise<SalesManager[]> {
  const { data } = await http.get<SalesManager[]>("/quotations/sales-managers")

  return data
}

// The newest 100, to catch up on changes the live stream may have missed (./live.ts).
export async function fetchRecentQuotations(): Promise<QuotationSummary[]> {
  const { data } = await http.get<{ data: QuotationSummary[] }>("/quotations", { params: { page: 1, limit: 100 } })

  return data.data
}

// The server's search over every one of the quotations, of any age (Advanced search): the newest `limit` matches
// (at most 1,000) and how many there are. Every word of 3+ characters in `q` must match.
export async function searchQuotations(params: { q: string; limit?: number }) {
  const { data } = await http.get<{ data: QuotationSummary[]; total: number }>("/quotations", { params: { limit: 250, ...params } })

  return data
}

// How many there are in all (not deleted), for "1,318 of 28,585 …".
export async function fetchQuotationCount(): Promise<number> {
  const { data } = await http.get<{ total: number }>("/quotations", { params: { limit: 1 } })

  return data.total
}

// The rows of the quotations a live event named (at most 100), deleted ones included. Not cached by the server, so
// never older than the event.
export async function fetchQuotationsByIds(ids: number[]): Promise<QuotationSummary[]> {
  const { data } = await http.get<QuotationSummary[]>("/quotations/by-ids", { params: { ids: ids.join(",") } })

  return data
}

// The list's window (see fetchQuotations), loaded once per session and then kept up to date by the live stream
// (./live.ts), so it never goes stale. The newest are read again at the end, so a change made while the pages loaded
// isn't lost.
export function useQuotations() {
  return useQuery({
    queryKey: ["quotations", "list"],
    queryFn: async () => mergeRows(await fetchQuotations(), await fetchRecentQuotations(), madeSinceWindow),
    staleTime: Infinity,
    gcTime: Infinity,
  })
}

// Advanced search. Kept fresh by the live stream (./live.ts); "" doesn't search.
export function useQuotationSearch(q: string, filters: { limit?: number } = {}) {
  return useQuery({
    queryKey: ["quotations", "search", q, filters],
    queryFn: () => searchQuotations({ q, ...filters }),
    enabled: q.length > 0,
  })
}

// Kept fresh by the live stream (./live.ts).
export function useQuotationCount() {
  return useQuery({ queryKey: ["quotations", "count"], queryFn: fetchQuotationCount })
}

export function useQuotation(id: string) {
  return useQuery({ queryKey: ["quotations", "detail", id], queryFn: () => fetchQuotation(id) })
}

// requestKey: one per open create form, so a second press returns the document the first made.
export function useCreateQuotation(requestKey: string) {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: (newQuotation: NewQuotation) => createQuotation(newQuotation, requestKey),
    onSuccess: (quotation) => {
      queryClient.setQueryData<QuotationSummary[]>(["quotations", "list"], (list) => list && mergeRows(list, [quotation], madeSinceWindow))
      void queryClient.invalidateQueries({ queryKey: ["quotations", "detail"] })
      toast.success(`Created quotation ${quotation.quotationNumber}`)
    },
    onError: (error) => {
      // The form shows the server's figures in a dialog instead.
      if (serverFiguresOf(error)) return
      toast.error(`Could not create quotation: ${error.message}`)
    },
  })
}

// Used for edits, status changes and restoring, so the message is general.
export function useUpdateQuotation() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: updateQuotation,
    onSuccess: (quotation) => {
      queryClient.setQueryData<QuotationSummary[]>(["quotations", "list"], (list) => list && mergeRows(list, [quotation], madeSinceWindow))
      void queryClient.invalidateQueries({ queryKey: ["quotations", "detail"] })
      toast.success(`Saved quotation ${quotation.quotationNumber}`)
    },
    onError: (error) => {
      // The form shows the server's figures in a dialog instead.
      if (serverFiguresOf(error)) return
      toast.error(`Could not save quotation: ${error.message}`)
    },
  })
}

export function useDeleteQuotation() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: deleteQuotation,
    onSuccess: (_, id) => {
      queryClient.setQueryData<QuotationSummary[]>(["quotations", "list"], (list) => list?.filter((quotation) => quotation.id !== id))
      void queryClient.invalidateQueries({ queryKey: ["quotations", "detail"] })
      toast.success("Deleted the quotation")
    },
    onError: (error) => {
      toast.error(`Could not delete quotation: ${error.message}`)
    },
  })
}

export function useSalesManagers() {
  return useQuery({ queryKey: ["quotations", "sales-managers"], queryFn: fetchSalesManagers, staleTime: 30 * 60_000, gcTime: 60 * 60_000 })
}
