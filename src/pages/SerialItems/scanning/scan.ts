// Text extraction can bring line breaks and repeated spaces; anything after ";" is a scanner suffix.
export const cleanScan = (text: string) => text.split(";")[0]!.replace(/\s+/g, " ").trim()

// Short vibration on the phone: one buzz for a good scan, a long one for a refused scan.
export function scanFeedback(ok: boolean) {
  navigator.vibrate?.(ok ? 40 : [150, 80, 150])
}

// The warehouse a phone scans in, remembered on the device (a TC21 stays in one warehouse), so the scan pages open with
// it picked. Storage can be unavailable (private mode, blocked site data); the worker then picks it each time.
const SCAN_WAREHOUSE_KEY = "gp-erp.scan-warehouse"

export function readScanWarehouse(): number | null {
  try {
    const id = Number(localStorage.getItem(SCAN_WAREHOUSE_KEY))
    return Number.isInteger(id) && id > 0 ? id : null
  } catch {
    return null
  }
}

export function saveScanWarehouse(id: number) {
  try {
    localStorage.setItem(SCAN_WAREHOUSE_KEY, String(id))
  } catch {
    // Not remembered; nothing else to do.
  }
}
