import type { ComponentProps } from "react"

import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { cn } from "@/lib/utils"
import { useWarehouses } from "@/pages/Admin/api"

interface WarehouseSelectProps extends Omit<ComponentProps<typeof SelectTrigger>, "value" | "onChange"> {
  value: number | null
  onChange: (warehouseId: number) => void
}

// The warehouse a worker picks where goods are handled (GRN deliveries and serials, invoice scans, delivery notes,
// stock adjustments); docs/plans/warehouses.md decision 7. Offers the warehouses that aren't deleted. The other props
// go to the trigger, so it works inside a form's FormControl.
export function WarehouseSelect({ value, onChange, className, ...trigger }: WarehouseSelectProps) {
  const { data: warehouses } = useWarehouses()
  const active = warehouses?.filter((warehouse) => !warehouse.isDeleted) ?? []

  return (
    <Select value={value === null ? "" : String(value)} onValueChange={(id) => onChange(Number(id))}>
      <SelectTrigger className={cn("w-56", className)} {...trigger}>
        <SelectValue placeholder={warehouses ? "Choose the warehouse" : "Loading…"} />
      </SelectTrigger>
      <SelectContent>
        {active.map((warehouse) => (
          <SelectItem key={warehouse.id} value={String(warehouse.id)}>
            {warehouse.name}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  )
}
