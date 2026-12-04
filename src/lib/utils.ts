export { cn } from "cn"

// The object with only these fields, e.g. a full record cut down to a list row.
export function pick<T extends object, K extends keyof T>(object: T, keys: readonly K[]): Pick<T, K> {
  return Object.fromEntries(keys.map((key) => [key, object[key]])) as Pick<T, K>
}
