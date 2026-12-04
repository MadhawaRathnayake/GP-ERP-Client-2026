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
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form"
import { Input } from "@/components/ui/input"

import { useBranches, useCreateBranch, useDeleteBranch, useUpdateBranch } from "./api"
import type { Branch } from "./types"

const columnHelper = createColumnHelper<GridFeatures, Branch>()

// Shown on the admin screen with BRANCHES.VIEW; creating, renaming and deleting need their own permissions.
export function BranchesCard() {
  const can = useCan()
  const format = useFormat()
  const branches = useBranches()
  const updateBranch = useUpdateBranch()

  // Same values as AdminPage's branch count, so the tab's count matches the rows the grid shows.
  const columns = useMemo(
    () =>
      columnHelper.columns([
        columnHelper.accessor("code", {
          header: "Code",
          cell: (info) => <span className="font-mono font-medium">{info.getValue()}</span>,
        }),
        columnHelper.accessor("name", { header: "Name" }),
        columnHelper.accessor((branch) => (branch.isDeleted ? "Deleted" : "Active"), {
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

  const showActions = can("BRANCHES.EDIT") || can("BRANCHES.DELETE")

  return (
    <Card>
      <CardHeader>
        <CardTitle>Branches</CardTitle>
        <CardDescription>
          Where staff work. Every user belongs to one, and the documents they make get its code in their number, so a
          code never changes. A branch can be deleted only when nobody belongs to it and no document was made there.
        </CardDescription>
        {can("BRANCHES.CREATE") && (
          <CardAction>
            <BranchDialog
              trigger={
                <Button size="sm">
                  <PlusIcon />
                  New branch
                </Button>
              }
            />
          </CardAction>
        )}
      </CardHeader>
      <CardContent>
        <DataGrid
          columns={columns}
          query={branches}
          label="branches"
          urlKey="branches"
          getRowId={(branch) => String(branch.id)}
          rowActions={
            showActions
              ? (branch) => (
                  <div className="flex gap-2">
                    {can("BRANCHES.EDIT") && (
                      <BranchDialog
                        branch={branch}
                        trigger={
                          <Button variant="outline" size="sm" aria-label={`Rename ${branch.name}`}>
                            <PencilIcon />
                            Rename
                          </Button>
                        }
                      />
                    )}
                    {!branch.isDeleted
                      ? can("BRANCHES.DELETE") && <DeleteBranchButton branch={branch} />
                      : can("BRANCHES.EDIT") && (
                          <Button
                            variant="outline"
                            size="sm"
                            disabled={updateBranch.isPending}
                            onClick={() => updateBranch.mutate({ id: branch.id, isDeleted: false })}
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
})

type BranchValues = z.infer<typeof schema>

// Create a branch (the server gives its code) or rename one.
function BranchDialog({ branch, trigger }: { branch?: Branch; trigger: ReactNode }) {
  const [open, setOpen] = useState(false)
  const createBranch = useCreateBranch()
  const updateBranch = useUpdateBranch()
  const pending = createBranch.isPending || updateBranch.isPending
  const saved = { name: branch?.name ?? "" }
  const form = useForm<BranchValues>({ resolver: zodResolver(schema), defaultValues: saved })

  // Reset to the latest saved values each time, so a reopened rename dialog shows what was just saved.
  const onOpenChange = (next: boolean) => {
    setOpen(next)
    form.reset(saved)
  }

  const onSubmit = (values: BranchValues) => {
    const close = { onSuccess: () => onOpenChange(false) }
    if (branch) updateBranch.mutate({ id: branch.id, ...values }, close)
    else createBranch.mutate(values, close)
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogTrigger asChild>{trigger}</DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{branch ? `Rename branch ${branch.code}` : "Create branch"}</DialogTitle>
          <DialogDescription>
            {branch
              ? "Screens and printed documents show the new name. The code stays the same."
              : "It gets the next free code (02, 03, …), which never changes."}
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
                    <Input placeholder="Kandy Branch" {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <DialogFooter>
              <DialogClose asChild>
                <Button type="button" variant="outline">
                  Cancel
                </Button>
              </DialogClose>
              <Button type="submit" disabled={pending || (branch !== undefined && !form.formState.isDirty)}>
                {pending ? "Saving…" : branch ? "Save" : "Create branch"}
              </Button>
            </DialogFooter>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  )
}

function DeleteBranchButton({ branch }: { branch: Branch }) {
  const deleteBranch = useDeleteBranch()
  return (
    <Dialog>
      <DialogTrigger asChild>
        <Button variant="outline" size="sm" aria-label={`Delete ${branch.name}`}>
          <Trash2Icon />
          Delete
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Delete {branch.name}?</DialogTitle>
          <DialogDescription>
            Users can no longer be put in it, and it can be restored later. A branch that users belong to (deactivated
            ones too) can&apos;t be deleted: move them to another branch first.
          </DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <DialogClose asChild>
            <Button variant="outline">Cancel</Button>
          </DialogClose>
          <DialogClose asChild>
            <Button variant="destructive" disabled={deleteBranch.isPending} onClick={() => deleteBranch.mutate(branch.id)}>
              Delete branch
            </Button>
          </DialogClose>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
