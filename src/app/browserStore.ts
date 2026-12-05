import { mergeRows, type LiveRow } from "@/app/liveList"
import { http, type SyncResult } from "@/lib/http"

// Master data saved in the browser (IndexedDB), so a later sign-in loads only what changed instead of every row.
//   - Correct before fast: a saved list is never used as it is. It's always brought up to date with the server first
//     (GET /<list>/sync?since=…, the rows changed since it was saved, deleted ones included), and only then shown.
//   - Owned by one user: wiped on sign-out, and on sign-in by anyone else (claimSavedData).
//   - Expires: after 7 days, or when the row's fields or FORMAT change in a new release, the whole list loads again.
//   - Holds only list rows (no cost or other sensitive fields; the server never sends them in a row).
// If the browser can't store (private mode, blocked site data), lists simply load from the server every time.

const DB_NAME = "gp-erp"
const STORE = "saved"
const OWNER_KEY = "owner"
const MAX_AGE_MS = 7 * 24 * 60 * 60_000
// The saved rows' format. A change of a row's field names is seen by itself; raise this when a field's inner shape
// changes, which the names don't show (2: each product's stockOnHand gained `reserved`, stock transfers).
const FORMAT = 2

interface SavedList<T> {
  // The row's fields when saved; a release that changes them makes the saved rows unusable.
  fields: string
  // When the whole list was last downloaded (this device's clock: only for the 7 days).
  fullAt: number
  // The server's time of the last sync: the next sync asks for changes since then.
  syncedAt: string
  rows: T[]
}

// The database, opened once. Rejects if the browser can't store.
let opening: Promise<IDBDatabase> | undefined
function openStore(): Promise<IDBDatabase> {
  opening ??= new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, 1)
    request.onupgradeneeded = () => request.result.createObjectStore(STORE)
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error ?? new Error("IndexedDB unavailable"))
  })
  return opening
}

// One request on the store, as a promise.
async function run<T>(mode: IDBTransactionMode, use: (store: IDBObjectStore) => IDBRequest): Promise<T> {
  const store = (await openStore()).transaction(STORE, mode).objectStore(STORE)
  return new Promise((resolve, reject) => {
    const request = use(store)
    request.onsuccess = () => resolve(request.result as T)
    request.onerror = () => reject(request.error ?? new Error("IndexedDB request failed"))
  })
}

// Saving is a help, never a requirement: a failure just means the next sign-in downloads everything.
const read = <T>(key: string) => run<T | undefined>("readonly", (store) => store.get(key)).catch(() => undefined)
const write = (key: string, value: unknown) => run("readwrite", (store) => store.put(value, key)).catch(() => undefined)

/** Wipes everything saved. On sign-out. */
export async function clearSavedData() {
  await run("readwrite", (store) => store.clear()).catch(() => undefined)
}

/** On sign-in: keeps what's saved only if this user saved it. */
export async function claimSavedData(userId: string) {
  if ((await read<string>(OWNER_KEY)) === userId) return
  await clearSavedData()
  await write(OWNER_KEY, userId)
}

/**
 * A master-data list, up to date with the server: the saved copy plus the rows changed since it was saved, or every row
 * when there's no usable copy. Saves the result for next time.
 */
export async function loadSavedList<T extends LiveRow>(name: string, path: string, rowFields: readonly string[]): Promise<T[]> {
  const key = `list:${name}`
  const fields = `${FORMAT}:${rowFields.join(",")}`
  const saved = await read<SavedList<T>>(key)
  const copy = saved?.fields === fields && Date.now() - saved.fullAt < MAX_AGE_MS ? saved : undefined

  const { data } = await http.get<SyncResult<T>>(path, { params: copy ? { since: copy.syncedAt } : {} })
  const rows = copy ? mergeRows(copy.rows, data.rows) : data.rows
  void write(key, { fields, fullAt: copy?.fullAt ?? Date.now(), syncedAt: data.syncedAt, rows } satisfies SavedList<T>)
  return rows
}
