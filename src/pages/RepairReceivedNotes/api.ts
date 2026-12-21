import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { toast } from "sonner"
import { mergeRows } from "@/app/liveList"
import { fetchAll, http } from "@/lib/http"
import { listSince, madeSinceWindow } from "@/lib/listParams"
import type { SalesManager } from "@/pages/MoneyDocuments/Quotations/types"
import type { NewRepairReceivedNote, RepairReceivedNote, RepairReceivedNoteSummary, RepairReceivedNoteUpdate } from "./types"

// The list's window: the notes made in the last 3 months and every older one still open (received or confirmed for
// repair, or being repaired), so the grid can search, sort and page them in the browser. Older ones are found with
// searchRepairReceivedNotes.
export function fetchRepairReceivedNotes(): Promise<RepairReceivedNoteSummary[]> {
  return fetchAll<RepairReceivedNoteSummary>("/repair-received-notes", { since: listSince })
}

export async function fetchRepairReceivedNote(id: string): Promise<RepairReceivedNote> {
  const { data } = await http.get<RepairReceivedNote>(`/repair-received-notes/${id}`)
  return data
}

export async function createRepairReceivedNote(body: NewRepairReceivedNote, requestKey: string): Promise<RepairReceivedNote> {
  const { data } = await http.post<RepairReceivedNote>("/repair-received-notes", body, { headers: { "Idempotency-Key": requestKey } })
  return data
}

export async function updateRepairReceivedNote({ id, ...changes }: RepairReceivedNoteUpdate): Promise<RepairReceivedNote> {
  const { data } = await http.patch<RepairReceivedNote>(`/repair-received-notes/${id}`, changes)
  return data
}

export async function confirmRepair(id: number): Promise<RepairReceivedNote> {
  const { data } = await http.post<RepairReceivedNote>(`/repair-received-notes/${id}/confirm`)
  return data
}

// Cancels the whole job: the note and its repair, whose held parts go back to stock (plan D20).
export async function cancelRepairReceivedNote({ id, reason }: { id: number; reason: string }): Promise<RepairReceivedNote> {
  const { data } = await http.post<RepairReceivedNote>(`/repair-received-notes/${id}/cancel`, { reason })
  return data
}

// Brings a cancelled job back to the step it was cancelled at, its parts held again.
export async function reopenRepairReceivedNote({ id, reason }: { id: number; reason: string }): Promise<RepairReceivedNote> {
  const { data } = await http.post<RepairReceivedNote>(`/repair-received-notes/${id}/reopen`, { reason })
  return data
}

// The newest 100, to catch up on changes the live stream may have missed (./live.ts).
export async function fetchRecentRepairReceivedNotes(): Promise<RepairReceivedNoteSummary[]> {
  const { data } = await http.get<{ data: RepairReceivedNoteSummary[] }>("/repair-received-notes", { params: { page: 1, limit: 100 } })
  return data.data
}

// The server's search over every note, of any age (Advanced search): the newest `limit` matches (at most 1,000) and how
// many there are. Every word of 3+ characters in `q` must match part of the number, the customer, or an item's model or
// serial.
export async function searchRepairReceivedNotes(params: { q: string; limit?: number }) {
  const { data } = await http.get<{ data: RepairReceivedNoteSummary[]; total: number }>("/repair-received-notes", {
    params: { limit: 250, ...params },
  })
  return data
}

// How many there are in all (not deleted), for "120 of 1,318 …".
export async function fetchRepairReceivedNoteCount(): Promise<number> {
  const { data } = await http.get<{ total: number }>("/repair-received-notes", { params: { limit: 1 } })
  return data.total
}

// The rows of the notes a live event named (at most 100). Not cached by the server, so never older than the event.
export async function fetchRepairReceivedNotesByIds(ids: number[]): Promise<RepairReceivedNoteSummary[]> {
  const { data } = await http.get<RepairReceivedNoteSummary[]>("/repair-received-notes/by-ids", { params: { ids: ids.join(",") } })
  return data
}

// The users an item can be received by (Admin → Dropdowns, "Technician on repair received notes").
export async function fetchTechnicians(): Promise<SalesManager[]> {
  const { data } = await http.get<SalesManager[]>("/repair-received-notes/technicians")
  return data
}

// The list's window (see fetchRepairReceivedNotes), loaded once per session and then kept up to date by the live stream
// (./live.ts), so it never goes stale. The newest are read again at the end, so a change made while the pages loaded
// isn't lost.
export function useRepairReceivedNotes() {
  return useQuery({
    queryKey: ["repair-received-notes", "list"],
    queryFn: async () => mergeRows(await fetchRepairReceivedNotes(), await fetchRecentRepairReceivedNotes(), madeSinceWindow),
    staleTime: Infinity,
    gcTime: Infinity,
  })
}

// Advanced search. Kept fresh by the live stream (./live.ts); "" doesn't search.
export function useRepairReceivedNoteSearch(q: string, filters: { limit?: number } = {}) {
  return useQuery({
    queryKey: ["repair-received-notes", "search", q, filters],
    queryFn: () => searchRepairReceivedNotes({ q, ...filters }),
    enabled: q.length > 0,
  })
}

// Kept fresh by the live stream (./live.ts).
export function useRepairReceivedNoteCount() {
  return useQuery({ queryKey: ["repair-received-notes", "count"], queryFn: fetchRepairReceivedNoteCount })
}

export function useRepairReceivedNote(id: string) {
  return useQuery({ queryKey: ["repair-received-notes", "detail", id], queryFn: () => fetchRepairReceivedNote(id) })
}

// requestKey: one per open create form, so a second press returns the document the first made.
export function useCreateRepairReceivedNote(requestKey: string) {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: (body: NewRepairReceivedNote) => createRepairReceivedNote(body, requestKey),
    onSuccess: (note) => {
      queryClient.setQueryData<RepairReceivedNoteSummary[]>(["repair-received-notes", "list"], (list) => list && mergeRows(list, [note], madeSinceWindow))
      toast.success(`Created repair received note ${note.repairReceivedNoteNumber}`)
    },
    onError: (error) => {
      toast.error(`Could not create the repair received note: ${error.message}`)
    },
  })
}

export function useUpdateRepairReceivedNote() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: updateRepairReceivedNote,
    onSuccess: (note) => {
      queryClient.setQueryData<RepairReceivedNoteSummary[]>(["repair-received-notes", "list"], (list) => list && mergeRows(list, [note], madeSinceWindow))
      void queryClient.invalidateQueries({ queryKey: ["repair-received-notes", "detail"] })
      toast.success(`Saved repair received note ${note.repairReceivedNoteNumber}`)
    },
    onError: (error) => {
      toast.error(`Could not save the repair received note: ${error.message}`)
    },
  })
}

export function useConfirmRepair() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: confirmRepair,
    onSuccess: (note) => {
      queryClient.setQueryData<RepairReceivedNoteSummary[]>(["repair-received-notes", "list"], (list) => list && mergeRows(list, [note], madeSinceWindow))
      void queryClient.invalidateQueries({ queryKey: ["repair-received-notes", "detail"] })
      toast.success(`Repair confirmed on ${note.repairReceivedNoteNumber}`)
    },
    onError: (error) => {
      toast.error(`Could not confirm the repair: ${error.message}`)
    },
  })
}

export function useCancelRepairReceivedNote() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: cancelRepairReceivedNote,
    onSuccess: (note) => {
      queryClient.setQueryData<RepairReceivedNoteSummary[]>(["repair-received-notes", "list"], (list) => list && mergeRows(list, [note], madeSinceWindow))
      void queryClient.invalidateQueries({ queryKey: ["repair-received-notes", "detail"] })
      // Its repair is cancelled with it.
      void queryClient.invalidateQueries({ queryKey: ["repairs", "detail"] })
      toast.success(`Cancelled the repair job of ${note.repairReceivedNoteNumber}`)
    },
    onError: (error) => {
      toast.error(`Could not cancel the repair job: ${error.message}`)
    },
  })
}

export function useReopenRepairReceivedNote() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: reopenRepairReceivedNote,
    onSuccess: (note) => {
      queryClient.setQueryData<RepairReceivedNoteSummary[]>(["repair-received-notes", "list"], (list) => list && mergeRows(list, [note], madeSinceWindow))
      void queryClient.invalidateQueries({ queryKey: ["repair-received-notes", "detail"] })
      void queryClient.invalidateQueries({ queryKey: ["repairs", "detail"] })
      toast.success(`Reopened the repair job of ${note.repairReceivedNoteNumber}`)
    },
    onError: (error) => {
      toast.error(`Could not reopen the repair job: ${error.message}`)
    },
  })
}

export function useTechnicians() {
  return useQuery({ queryKey: ["repair-received-notes", "technicians"], queryFn: fetchTechnicians, staleTime: 30 * 60_000, gcTime: 60 * 60_000 })
}
