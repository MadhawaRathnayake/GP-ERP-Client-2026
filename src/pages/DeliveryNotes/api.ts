import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { toast } from "sonner"
import { mergeRows } from "@/app/liveList"
import { fetchAll, http } from "@/lib/http"
import { listSince, madeSinceWindow } from "@/lib/listParams"
import type { DeliveryNote, DeliveryNoteSummary, DropdownUser } from "./types"

// The list's window, without lines: the delivery notes made in the last 3 months and every older draft, so
// the grid can search, sort and page them in the browser. Older ones are found with searchDeliveryNotes.
export function fetchDeliveryNotes(): Promise<DeliveryNoteSummary[]> {
  return fetchAll<DeliveryNoteSummary>("/delivery-notes", { since: listSince })
}

export async function fetchDeliveryNote(id: string): Promise<DeliveryNote> {
  const { data } = await http.get<DeliveryNote>(`/delivery-notes/${id}`)
  return data
}

// The verifier also picks the warehouse the goods leave from; the server refuses one that doesn't have them in stock.
export async function setItemVerifier({ id, ...body }: { id: number; userId: string; warehouseId: number }): Promise<DeliveryNote> {
  const { data } = await http.post<DeliveryNote>(`/delivery-notes/${id}/verifier`, body)
  return data
}

export async function setItemIssuer({ id, userId }: { id: number; userId: string }): Promise<DeliveryNote> {
  const { data } = await http.post<DeliveryNote>(`/delivery-notes/${id}/issuer`, { userId })
  return data
}

// Both are sent each time; an empty method clears it.
export async function setDispatch({ id, ...body }: { id: number; dispatchDate: string; deliveryMethod: string }): Promise<DeliveryNote> {
  const { data } = await http.post<DeliveryNote>(`/delivery-notes/${id}/dispatch`, body)
  return data
}

export async function confirmDelivered(id: number): Promise<DeliveryNote> {
  const { data } = await http.post<DeliveryNote>(`/delivery-notes/${id}/delivered`)
  return data
}

export async function cancelDeliveryNote({ id, reason }: { id: number; reason: string }): Promise<DeliveryNote> {
  const { data } = await http.post<DeliveryNote>(`/delivery-notes/${id}/cancel`, { reason })
  return data
}

export async function fetchItemVerifiers(): Promise<DropdownUser[]> {
  const { data } = await http.get<DropdownUser[]>("/delivery-notes/item-verifiers")
  return data
}

export async function fetchItemIssuers(): Promise<DropdownUser[]> {
  const { data } = await http.get<DropdownUser[]>("/delivery-notes/item-issuers")
  return data
}

// The newest 100, to catch up on changes the live stream may have missed (./live.ts).
export async function fetchRecentDeliveryNotes(): Promise<DeliveryNoteSummary[]> {
  const { data } = await http.get<{ data: DeliveryNoteSummary[] }>("/delivery-notes", { params: { page: 1, limit: 100 } })
  return data.data
}

// The server's search over every one of the delivery notes, of any age (Advanced search): the newest `limit` matches
// (at most 1,000) and how many there are. Every word of 3+ characters in `q` must match.
export async function searchDeliveryNotes(params: { q: string; limit?: number }) {
  const { data } = await http.get<{ data: DeliveryNoteSummary[]; total: number }>("/delivery-notes", { params: { limit: 250, ...params } })
  return data
}

// How many there are in all (not deleted), for "1,318 of 28,585 …".
export async function fetchDeliveryNoteCount(): Promise<number> {
  const { data } = await http.get<{ total: number }>("/delivery-notes", { params: { limit: 1 } })
  return data.total
}

// The rows of the delivery notes a live event named (at most 100). Not cached by the server, so never older than the event.
export async function fetchDeliveryNotesByIds(ids: number[]): Promise<DeliveryNoteSummary[]> {
  const { data } = await http.get<DeliveryNoteSummary[]>("/delivery-notes/by-ids", { params: { ids: ids.join(",") } })
  return data
}

// The list's window (see fetchDeliveryNotes), loaded once per session and then kept up to date by the live stream
// (./live.ts), so it never goes stale. The newest are read again at the end, so a change made while the pages loaded
// isn't lost.
export function useDeliveryNotes() {
  return useQuery({
    queryKey: ["delivery-notes", "list"],
    queryFn: async () => mergeRows(await fetchDeliveryNotes(), await fetchRecentDeliveryNotes(), madeSinceWindow),
    staleTime: Infinity,
    gcTime: Infinity,
  })
}

// Advanced search. Kept fresh by the live stream (./live.ts); "" doesn't search.
export function useDeliveryNoteSearch(q: string, filters: { limit?: number } = {}) {
  return useQuery({
    queryKey: ["delivery-notes", "search", q, filters],
    queryFn: () => searchDeliveryNotes({ q, ...filters }),
    enabled: q.length > 0,
  })
}

// Kept fresh by the live stream (./live.ts).
export function useDeliveryNoteCount() {
  return useQuery({ queryKey: ["delivery-notes", "count"], queryFn: fetchDeliveryNoteCount })
}

export function useDeliveryNote(id: string) {
  return useQuery({ queryKey: ["delivery-notes", "detail", id], queryFn: () => fetchDeliveryNote(id) })
}

// The invoice page shows its note's status, so it's refreshed too.
export function useSetItemVerifier() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: setItemVerifier,
    onSuccess: (note) => {
      queryClient.setQueryData<DeliveryNoteSummary[]>(["delivery-notes", "list"], (list) => list && mergeRows(list, [note], madeSinceWindow))
      void queryClient.invalidateQueries({ queryKey: ["delivery-notes", "detail"] })
      void queryClient.invalidateQueries({ queryKey: ["invoices", "detail"] })
      toast.success(`Saved the item verifier on delivery note ${note.deliveryNoteNumber}`)
    },
    onError: (error) => {
      toast.error(`Could not save the item verifier: ${error.message}`)
    },
  })
}

export function useSetItemIssuer() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: setItemIssuer,
    onSuccess: (note) => {
      queryClient.setQueryData<DeliveryNoteSummary[]>(["delivery-notes", "list"], (list) => list && mergeRows(list, [note], madeSinceWindow))
      void queryClient.invalidateQueries({ queryKey: ["delivery-notes", "detail"] })
      void queryClient.invalidateQueries({ queryKey: ["invoices", "detail"] })
      toast.success(`Saved the item issuer on delivery note ${note.deliveryNoteNumber}`)
    },
    onError: (error) => {
      toast.error(`Could not save the item issuer: ${error.message}`)
    },
  })
}

export function useSetDispatch() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: setDispatch,
    onSuccess: (note) => {
      queryClient.setQueryData<DeliveryNoteSummary[]>(["delivery-notes", "list"], (list) => list && mergeRows(list, [note], madeSinceWindow))
      void queryClient.invalidateQueries({ queryKey: ["delivery-notes", "detail"] })
      toast.success(`Saved the dispatch details on delivery note ${note.deliveryNoteNumber}`)
    },
    onError: (error) => {
      toast.error(`Could not save the dispatch details: ${error.message}`)
    },
  })
}

export function useConfirmDelivered() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: confirmDelivered,
    onSuccess: (note) => {
      queryClient.setQueryData<DeliveryNoteSummary[]>(["delivery-notes", "list"], (list) => list && mergeRows(list, [note], madeSinceWindow))
      void queryClient.invalidateQueries({ queryKey: ["delivery-notes", "detail"] })
      void queryClient.invalidateQueries({ queryKey: ["invoices", "detail"] })
      toast.success(`Delivery note ${note.deliveryNoteNumber} is delivered`)
    },
    onError: (error) => {
      toast.error(`Could not confirm the delivery: ${error.message}`)
    },
  })
}

export function useCancelDeliveryNote() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: cancelDeliveryNote,
    onSuccess: (note) => {
      queryClient.setQueryData<DeliveryNoteSummary[]>(["delivery-notes", "list"], (list) => list && mergeRows(list, [note], madeSinceWindow))
      void queryClient.invalidateQueries({ queryKey: ["delivery-notes", "detail"] })
      void queryClient.invalidateQueries({ queryKey: ["invoices", "detail"] })
      void queryClient.invalidateQueries({ queryKey: ["invoices", "list"] })
      toast.success(`Cancelled delivery note ${note.deliveryNoteNumber}`)
    },
    onError: (error) => {
      toast.error(`Could not cancel the delivery note: ${error.message}`)
    },
  })
}

// Only loaded when the dialog that needs them opens.
export function useItemVerifiers(enabled: boolean) {
  return useQuery({ queryKey: ["delivery-notes", "item-verifiers"], queryFn: fetchItemVerifiers, enabled, staleTime: 30 * 60_000, gcTime: 60 * 60_000 })
}

export function useItemIssuers(enabled: boolean) {
  return useQuery({ queryKey: ["delivery-notes", "item-issuers"], queryFn: fetchItemIssuers, enabled, staleTime: 30 * 60_000, gcTime: 60 * 60_000 })
}
