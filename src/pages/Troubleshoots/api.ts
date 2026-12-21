import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { toast } from "sonner"
import { mergeRows } from "@/app/liveList"
import { fetchAll, http } from "@/lib/http"
import { listSince, madeSinceWindow } from "@/lib/listParams"
import type { EmailDraft, NewTroubleshoot, SendEmail, Troubleshoot, TroubleshootSummary, TroubleshootUpdate } from "./types"

// The list's window: the troubleshoots made in the last 3 months and every older one still open (in progress,
// confirmed or emailed), so the grid can search, sort and page them in the browser. Older ones are found with
// searchTroubleshoots.
export function fetchTroubleshoots(): Promise<TroubleshootSummary[]> {
  return fetchAll<TroubleshootSummary>("/troubleshoots", { since: listSince })
}

export async function fetchTroubleshoot(id: string): Promise<Troubleshoot> {
  const { data } = await http.get<Troubleshoot>(`/troubleshoots/${id}`)
  return data
}

export async function createTroubleshoot(body: NewTroubleshoot, requestKey: string): Promise<Troubleshoot> {
  const { data } = await http.post<Troubleshoot>("/troubleshoots", body, { headers: { "Idempotency-Key": requestKey } })
  return data
}

export async function updateTroubleshoot({ id, ...changes }: TroubleshootUpdate): Promise<Troubleshoot> {
  const { data } = await http.patch<Troubleshoot>(`/troubleshoots/${id}`, changes)
  return data
}

// Soft delete, in progress only; later it is cancelled instead, so its history stays.
export async function deleteTroubleshoot(id: number): Promise<void> {
  await http.delete(`/troubleshoots/${id}`)
}

// The manufacturer approved the replacement; its claim or RMA number when it gave one.
export async function confirmReplacement({ id, manufacturerReference }: { id: number; manufacturerReference: string | null }): Promise<Troubleshoot> {
  const { data } = await http.post<Troubleshoot>(`/troubleshoots/${id}/confirm-replacement`, { manufacturerReference })
  return data
}

// The fee the customer pays for the claim, without VAT, or null to remove it.
export async function setFee({ id, fee }: { id: number; fee: number | null }): Promise<Troubleshoot> {
  const { data } = await http.put<Troubleshoot>(`/troubleshoots/${id}/fee`, { fee })
  return data
}

export async function cancelTroubleshoot({ id, reason }: { id: number; reason: string }): Promise<Troubleshoot> {
  const { data } = await http.post<Troubleshoot>(`/troubleshoots/${id}/cancel`, { reason })
  return data
}

// The replacement email as it would be sent now (confirmed or emailed troubleshoots only).
export async function fetchEmailDraft(id: string): Promise<EmailDraft> {
  const { data } = await http.get<EmailDraft>(`/troubleshoots/${id}/email`)
  return data
}

// Sends it with the acceptance letter; nothing changes when the mail server refuses it.
export async function sendEmail({ id, ...email }: SendEmail & { id: number }): Promise<Troubleshoot> {
  const { data } = await http.post<Troubleshoot>(`/troubleshoots/${id}/send-email`, email)
  return data
}

// The newest 100, to catch up on changes the live stream may have missed (./live.ts).
export async function fetchRecentTroubleshoots(): Promise<TroubleshootSummary[]> {
  const { data } = await http.get<{ data: TroubleshootSummary[] }>("/troubleshoots", { params: { page: 1, limit: 100 } })
  return data.data
}

// The server's search over every troubleshoot, of any age (Advanced search): the newest `limit` matches (at most 1,000)
// and how many there are. Every word of 3+ characters in `q` must match part of the number, the customer, the
// installer, the serial, the model or the manufacturer's reference.
export async function searchTroubleshoots(params: { q: string; limit?: number }) {
  const { data } = await http.get<{ data: TroubleshootSummary[]; total: number }>("/troubleshoots", {
    params: { limit: 250, ...params },
  })
  return data
}

// How many there are in all (not deleted), for "120 of 1,318 …".
export async function fetchTroubleshootCount(): Promise<number> {
  const { data } = await http.get<{ total: number }>("/troubleshoots", { params: { limit: 1 } })
  return data.total
}

// The rows of the troubleshoots a live event named (at most 100). Not cached by the server, so never older than the event.
export async function fetchTroubleshootsByIds(ids: number[]): Promise<TroubleshootSummary[]> {
  const { data } = await http.get<TroubleshootSummary[]>("/troubleshoots/by-ids", { params: { ids: ids.join(",") } })
  return data
}

// The list's window (see fetchTroubleshoots), loaded once per session and then kept up to date by the live stream
// (./live.ts), so it never goes stale. The newest are read again at the end, so a change made while the pages loaded
// isn't lost.
export function useTroubleshoots() {
  return useQuery({
    queryKey: ["troubleshoots", "list"],
    queryFn: async () => mergeRows(await fetchTroubleshoots(), await fetchRecentTroubleshoots(), madeSinceWindow),
    staleTime: Infinity,
    gcTime: Infinity,
  })
}

// Advanced search. Kept fresh by the live stream (./live.ts); "" doesn't search.
export function useTroubleshootSearch(q: string, filters: { limit?: number } = {}) {
  return useQuery({
    queryKey: ["troubleshoots", "search", q, filters],
    queryFn: () => searchTroubleshoots({ q, ...filters }),
    enabled: q.length > 0,
  })
}

// Kept fresh by the live stream (./live.ts).
export function useTroubleshootCount() {
  return useQuery({ queryKey: ["troubleshoots", "count"], queryFn: fetchTroubleshootCount })
}

export function useTroubleshoot(id: string) {
  return useQuery({ queryKey: ["troubleshoots", "detail", id], queryFn: () => fetchTroubleshoot(id) })
}

// requestKey: one per open create form, so a second press returns the document the first made.
export function useCreateTroubleshoot(requestKey: string) {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: (body: NewTroubleshoot) => createTroubleshoot(body, requestKey),
    onSuccess: (troubleshoot) => {
      queryClient.setQueryData<TroubleshootSummary[]>(["troubleshoots", "list"], (list) => list && mergeRows(list, [troubleshoot], madeSinceWindow))
      toast.success(`Created troubleshoot ${troubleshoot.troubleshootNumber}`)
    },
    onError: (error) => {
      toast.error(`Could not create the troubleshoot: ${error.message}`)
    },
  })
}

export function useUpdateTroubleshoot() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: updateTroubleshoot,
    onSuccess: (troubleshoot) => {
      queryClient.setQueryData<TroubleshootSummary[]>(["troubleshoots", "list"], (list) => list && mergeRows(list, [troubleshoot], madeSinceWindow))
      void queryClient.invalidateQueries({ queryKey: ["troubleshoots", "detail"] })
      toast.success(`Saved troubleshoot ${troubleshoot.troubleshootNumber}`)
    },
    onError: (error) => {
      toast.error(`Could not save the troubleshoot: ${error.message}`)
    },
  })
}

export function useDeleteTroubleshoot() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: deleteTroubleshoot,
    onSuccess: (_, id) => {
      queryClient.setQueryData<TroubleshootSummary[]>(["troubleshoots", "list"], (list) => list?.filter((troubleshoot) => troubleshoot.id !== id))
      void queryClient.invalidateQueries({ queryKey: ["troubleshoots", "count"] })
      toast.success("Deleted the troubleshoot")
    },
    onError: (error) => {
      toast.error(`Could not delete the troubleshoot: ${error.message}`)
    },
  })
}

export function useConfirmReplacement() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: confirmReplacement,
    onSuccess: (troubleshoot) => {
      queryClient.setQueryData<TroubleshootSummary[]>(["troubleshoots", "list"], (list) => list && mergeRows(list, [troubleshoot], madeSinceWindow))
      void queryClient.invalidateQueries({ queryKey: ["troubleshoots", "detail"] })
      toast.success(`Replacement confirmed on ${troubleshoot.troubleshootNumber}`)
    },
    onError: (error) => {
      toast.error(`Could not confirm the replacement: ${error.message}`)
    },
  })
}

export function useSetFee() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: setFee,
    onSuccess: (troubleshoot) => {
      queryClient.setQueryData<TroubleshootSummary[]>(["troubleshoots", "list"], (list) => list && mergeRows(list, [troubleshoot], madeSinceWindow))
      void queryClient.invalidateQueries({ queryKey: ["troubleshoots", "detail"] })
      toast.success(troubleshoot.fee === null ? `Removed the fee on ${troubleshoot.troubleshootNumber}` : `Saved the fee on ${troubleshoot.troubleshootNumber}`)
    },
    onError: (error) => {
      toast.error(`Could not save the fee: ${error.message}`)
    },
  })
}

export function useCancelTroubleshoot() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: cancelTroubleshoot,
    onSuccess: (troubleshoot) => {
      queryClient.setQueryData<TroubleshootSummary[]>(["troubleshoots", "list"], (list) => list && mergeRows(list, [troubleshoot], madeSinceWindow))
      void queryClient.invalidateQueries({ queryKey: ["troubleshoots", "detail"] })
      toast.success(`Cancelled troubleshoot ${troubleshoot.troubleshootNumber}`)
    },
    onError: (error) => {
      toast.error(`Could not cancel the troubleshoot: ${error.message}`)
    },
  })
}

// Not cached between visits: the draft follows the settings' CC list and the last email sent. `enabled`: the server
// gives the draft only while the email can be sent.
export function useEmailDraft(id: string, enabled: boolean) {
  return useQuery({ queryKey: ["troubleshoots", "email", id], queryFn: () => fetchEmailDraft(id), enabled, gcTime: 0 })
}

export function useSendEmail() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: sendEmail,
    onSuccess: (troubleshoot) => {
      queryClient.setQueryData<TroubleshootSummary[]>(["troubleshoots", "list"], (list) => list && mergeRows(list, [troubleshoot], madeSinceWindow))
      void queryClient.invalidateQueries({ queryKey: ["troubleshoots", "detail"] })
      toast.success(`Sent the replacement email to ${troubleshoot.emailTo}`)
    },
    onError: (error) => {
      toast.error(`Could not send the email: ${error.message}`)
    },
  })
}
