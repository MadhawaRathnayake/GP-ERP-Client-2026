import { zodResolver } from "@hookform/resolvers/zod"
import { createColumnHelper } from "@tanstack/react-table"
import { PencilIcon, PlusIcon, RotateCcwIcon, Trash2Icon } from "lucide-react"
import { useMemo, useState, type ReactNode } from "react"
import { useForm } from "react-hook-form"
import { z } from "zod"

import { useCan } from "@/app/auth"
import { useFormat } from "@/app/settings"
import { DataGrid, type GridFeatures } from "@/components/DataGrid"
import { StatusPill } from "@/components/StatusPill"
import { Button } from "@/components/ui/button"
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Checkbox } from "@/components/ui/checkbox"
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog"
import { Form, FormControl, FormDescription, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form"
import { Input } from "@/components/ui/input"

import { useCreateWarehouse, useDeleteWarehouse, useUpdateWarehouse, useWarehouses } from "./api"
import type { Warehouse } from "./types"

const columnHelper = createColumnHelper<GridFeatures, Warehouse>()

// Shown on the admin screen with WAREHOUSES.VIEW; creating, renaming and deleting need their own permissions.
export function WarehousesCard() {
  const can = useCan()
  const format = useFormat()
  const warehouses = useWarehouses()
  const updateWarehouse = useUpdateWarehouse()

  // Same values as AdminPage's warehouse count, so the tab's count matches the rows the grid shows.
  const columns = useMemo(
    () =>
      columnHelper.columns([
        columnHelper.accessor("name", {
          header: "Name",
          cell: (info) => <span className="font-medium">{info.getValue()}</span>,
        }),
        columnHelper.accessor((warehouse) => (warehouse.separateVerifierAndIssuer ? "Two people" : "One person may do both"), {
          id: "deliveryNotes",
          header: "Delivery note verifier and issuer",
        }),
        columnHelper.accessor((warehouse) => (warehouse.isDeleted ? "Deleted" : "Active"), {
          id: "status",
          header: "Status",
          cell: (info) => (
            <StatusPill tone={info.getValue() === "Active" ? "good" : "neutral"} dot>
              {info.getValue()}
            </StatusPill>
          ),
        }),
        columnHelper.accessor("createdAt", { header: "Created", cell: (info) => format.date(info.getValue()) }),
      ]),
    [format],
  )

  const showActions = can("WAREHOUSES.EDIT") || can("WAREHOUSES.DELETE")

  return (
    <Card>
      <CardHeader>
        <CardTitle>Warehouses</CardTitle>
        <CardDescription>
          Where stock physically is. Any warehouse serves every branch; staff pick one only where goods are handled
          (receiving, scanning serials, issuing a delivery note, adjusting stock).
        </CardDescription>
        {can("WAREHOUSES.CREATE") && (
          <CardAction>
            <WarehouseDialog
              trigger={
                <Button size="sm">
                  <PlusIcon />
                  New warehouse
                </Button>
              }
            />
          </CardAction>
        )}
      </CardHeader>
      <CardContent>
        <DataGrid
          columns={columns}
          query={warehouses}
          label="warehouses"
          urlKey="warehouses"
          getRowId={(warehouse) => String(warehouse.id)}
          rowActions={
            showActions
              ? (warehouse) => (
                  <div className="flex gap-2">
                    {can("WAREHOUSES.EDIT") && (
                      <WarehouseDialog
                        warehouse={warehouse}
                        trigger={
                          <Button variant="outline" size="sm" aria-label={`Edit ${warehouse.name}`}>
                            <PencilIcon />
                            Edit
                          </Button>
                        }
                      />
                    )}
                    {!warehouse.isDeleted
                      ? can("WAREHOUSES.DELETE") && <DeleteWarehouseButton warehouse={warehouse} />
                      : can("WAREHOUSES.EDIT") && (
                          <Button
                            variant="outline"
                            size="sm"
                            disabled={updateWarehouse.isPending}
                            onClick={() => updateWarehouse.mutate({ id: warehouse.id, isDeleted: false })}
                          >
                            <RotateCcwIcon />
                            Restore
                          </Button>
                        )}
                  </div>
                )
              : undefined
          }
        />
      </CardContent>
    </Card>
  )
}

const schema = z.object({
  name: z.string().trim().min(1, "Name is required").max(100, "Use at most 100 characters"),
  separateVerifierAndIssuer: z.boolean(),
})

type WarehouseValues = z.infer<typeof schema>

// Create a warehouse, or rename one and set its rules.
function WarehouseDialog({ warehouse, trigger }: { warehouse?: Warehouse; trigger: ReactNode }) {
  const [open, setOpen] = useState(false)
  const createWarehouse = useCreateWarehouse()
  const updateWarehouse = useUpdateWarehouse()
  const pending = createWarehouse.isPending || updateWarehouse.isPending
  // A new warehouse keeps the stricter rule until an admin turns it off.
  const saved = { name: warehouse?.name ?? "", separateVerifierAndIssuer: warehouse?.separateVerifierAndIssuer ?? true }
  const form = useForm<WarehouseValues>({ resolver: zodResolver(schema), defaultValues: saved })

  // Reset to the latest saved values each time, so a reopened rename dialog shows what was just saved.
  const onOpenChange = (next: boolean) => {
    setOpen(next)
    form.reset(saved)
  }

  const onSubmit = (values: WarehouseValues) => {
    const close = { onSuccess: () => onOpenChange(false) }
    if (warehouse) updateWarehouse.mutate({ id: warehouse.id, ...values }, close)
    else createWarehouse.mutate(values, close)
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogTrigger asChild>{trigger}</DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{warehouse ? `Edit ${warehouse.name}` : "Create warehouse"}</DialogTitle>
          <DialogDescription>
            {warehouse
              ? "Screens and printed documents show a new name. A changed rule applies to delivery notes issued from now on."
              : "A place where stock is kept. Staff can pick it when they receive, issue or move goods."}
          </DialogDescription>
        </DialogHeader>
        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
            <FormField
              control={form.control}
              name="name"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Name</FormLabel>
                  <FormControl>
                    <Input placeholder="Kandy Store" {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="separateVerifierAndIssuer"
              render={({ field }) => (
                <FormItem className="flex items-start gap-3 rounded-lg border p-3">
                  <FormControl>
                    <Checkbox checked={field.value} onCheckedChange={(checked) => field.onChange(checked === true)} />
                  </FormControl>
                  <div className="space-y-1">
                    <FormLabel>Delivery notes need two people</FormLabel>
                    <FormDescription>
                      The person who issues a delivery note from this warehouse can't be the one who verified its items.
                      Untick it for a small warehouse one person runs.
                    </FormDescription>
                  </div>
                </FormItem>
              )}
            />
            <DialogFooter>
              <DialogClose asChild>
                <Button type="button" variant="outline">
                  Cancel
                </Button>
              </DialogClose>
              <Button type="submit" disabled={pending || (warehouse !== undefined && !form.formState.isDirty)}>
                {pending ? "Saving…" : warehouse ? "Save" : "Create warehouse"}
              </Button>
            </DialogFooter>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  )
}

function DeleteWarehouseButton({ warehouse }: { warehouse: Warehouse }) {
  const deleteWarehouse = useDeleteWarehouse()
  return (
    <Dialog>
      <DialogTrigger asChild>
        <Button variant="outline" size="sm" aria-label={`Delete ${warehouse.name}`}>
          <Trash2Icon />
          Delete
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Delete {warehouse.name}?</DialogTitle>
          <DialogDescription>Staff can no longer pick it, and it can be restored later.</DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <DialogClose asChild>
            <Button variant="outline">Cancel</Button>
          </DialogClose>
          <DialogClose asChild>
            <Button
              variant="destructive"
              disabled={deleteWarehouse.isPending}
              onClick={() => deleteWarehouse.mutate(warehouse.id)}
            >
              Delete warehouse
            </Button>
          </DialogClose>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
