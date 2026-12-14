---
name: add-feature-data
description: Use when a GP ERP page or report needs to load or save data (new entity, API endpoint, list, create form). Covers type, API call, TanStack Query hooks.
---

# Load and save data

Follow the existing Products/Admin pattern exactly. Two files in the feature folder, then use the hooks in the page.

## 1. Type — `src/pages/<Feature>/types.ts`

```ts
export interface Invoice {
  id: string
  number: string
  total: number
  createdAt: string
}

export type NewInvoice = Omit<Invoice, "id" | "createdAt">
```

## 2. API calls and hooks — `src/pages/<Feature>/api.ts`

Use the shared `http` axios instance (base URL, session cookie). Failed requests reject with `ApiError`, so `error.message` is the server's message and is safe to show. Lists return the **whole** list: `DataGrid` searches, sorts and pages in the browser. For a paginated endpoint (`{ data, total }`), `fetchAll` reads every page.

```ts
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { toast } from "sonner"

import { fetchAll, http } from "@/lib/http"

import type { Invoice, NewInvoice } from "./types"

export function fetchInvoices(): Promise<Invoice[]> {
  return fetchAll<Invoice>("/invoices")
}

export async function createInvoice(newInvoice: NewInvoice): Promise<Invoice> {
  const { data } = await http.post<Invoice>("/invoices", newInvoice)
  return data
}

export function useInvoices() {
  return useQuery({ queryKey: ["invoices"], queryFn: fetchInvoices })
}

export function useCreateInvoice() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: createInvoice,
    onSuccess: (invoice) => {
      void queryClient.invalidateQueries({ queryKey: ["invoices"] })
      toast.success(`Created ${invoice.number}`)
    },
    onError: (error) => {
      toast.error(`Could not create invoice: ${error.message}`)
    },
  })
}
```

## 3. Use in the page

```tsx
import { useCreateInvoice, useInvoices } from "./api"

const invoices = useInvoices()          // pass to <DataGrid query={invoices} … />
const createInvoice = useCreateInvoice()
createInvoice.mutate(values, { onSuccess: () => navigate("/invoices") })
```

Rules: pages never import `http` or axios — only the hooks from `./api`. Query keys start with the feature name (`["invoices", ...]`) so one `invalidateQueries` refreshes everything for that feature.

## Structure and style (same in every `api.ts`; reference: `pages/MoneyDocuments/Quotations/api.ts`)

- **Order:** plain API calls first, then hooks, each in this order: fetch (list, then one record) → create → update → delete → other actions (approve, reject, cancel, finalize, …) → helpers (dropdown lists, lookups, uploads). Several sections in one file (Admin): this order within each section.
- **Every mutation hook is written out in full**, like `useCreateInvoice` above: its own `useMutation` with `mutationFn`, `onSuccess` (invalidate every affected feature, `toast.success`) and `onError` (`toast.error`). Even when hooks look alike, don't share a factory (`useXMutation(fn, "Saved", "save")`): each hook reads and debugs on its own.
- **Caching:** small lists other pages pick from (dropdowns, categories) set both `staleTime` and `gcTime` (about twice it), e.g. `useQuery({ queryKey: ["categories"], queryFn: fetchCategories, staleTime: 15 * 60_000, gcTime: 30 * 60_000 })`. `staleTime` alone isn't enough: the default `gcTime` deletes the cache 5 minutes after the last page using it closes.
- **Big lists** (documents and master data, thousands of rows; how each kind loads: `AGENTS.md` → "Big lists are live") load once per session (`staleTime` and `gcTime: Infinity`) and stay current through the live stream: add a `live.ts` like `pages/MoneyDocuments/Invoices/live.ts` (`liveList` from `app/liveList.ts`: key, event, `fetchByIds`, and `fetchRecent` only for a list ordered newest first; without it a reconnect reloads the list) and add it in `useLiveEvents` (`app/liveEvents.ts`); mutations merge with `mergeRows`. A document that can be deleted returns deleted rows from its `/by-ids` (like quotations), and `mergeRows` takes them out. The server needs a change trigger, an event on `GET /events` and a `/by-ids` route. Mutations patch the list with `setQueryData` + merge and never invalidate it (that downloads every row again).
- Depart from this only when it would cost performance or have another bad effect; then say why in a comment.

## Permissions

Hide buttons the user cannot use with `useCan()` from `@/app/auth` (the server enforces the same rules):

```tsx
const can = useCan()
{can("INVOICES.CREATE") && <Button>New invoice</Button>}
```

Each feature uses its own keys (`INVOICES.*`), never another feature's. They're defined in the backend (`GP-ERP-Server/src/platform/security/permissions.ts`); if they're missing, stop and tell the user. Then add them to `PermissionKey` in `src/app/auth.ts`.
