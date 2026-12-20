import { zodResolver } from "@hookform/resolvers/zod"
import { CheckIcon } from "lucide-react"
import { useState } from "react"
import { useForm, useWatch } from "react-hook-form"
import { z } from "zod"
import { useCan } from "@/app/auth"
import { Button } from "@/components/ui/button"
import { Form } from "@/components/ui/form"
import { Input } from "@/components/ui/input"
import { cn } from "@/lib/utils"
import { useRoles, useUpdateUserDropdown, useUserDropdowns, useUsers } from "./api"
import type { Role, User, UserDropdown } from "./types"

const schema = z.object({
  source: z.enum(["users", "roles"]),
  userIds: z.array(z.string()),
  roleIds: z.array(z.string()),
})

const sources = [
  { value: "users", label: "Pick people" },
  { value: "roles", label: "Pick roles" },
] as const

type DropdownValues = z.infer<typeof schema>

// Shown on the admin screen with DROPDOWNS.VIEW; saving needs DROPDOWNS.EDIT.
export function DropdownsCard() {
  const dropdowns = useUserDropdowns()
  const users = useUsers()
  const roles = useRoles()

  if (dropdowns.isError || users.isError || roles.isError) {
    return (
      <p className="text-sm text-destructive">
        Could not load dropdowns: {(dropdowns.error ?? users.error ?? roles.error)?.message}
      </p>
    )
  }

  if (dropdowns.isPending || users.isPending || roles.isPending) {
    return <p className="text-sm text-muted-foreground">Loading dropdowns…</p>
  }

  return (
    <div className="space-y-4">
      <p className="text-sm text-muted-foreground">
        Choose who appears in each list people pick from. Deactivated users never appear.
      </p>
      {dropdowns.data.map((dropdown) => (
        <DropdownForm key={dropdown.code} dropdown={dropdown} users={users.data} roles={roles.data} />
      ))}
    </div>
  )
}

// Mounts once everything has loaded, so the form starts with the saved values.
function DropdownForm({ dropdown, users, roles }: { dropdown: UserDropdown; users: User[]; roles: Role[] }) {
  const can = useCan()
  const canEdit = can("DROPDOWNS.EDIT")
  const updateDropdown = useUpdateUserDropdown()
  const [filter, setFilter] = useState("")
  const form = useForm<DropdownValues>({
    resolver: zodResolver(schema),
    defaultValues: { source: dropdown.source, userIds: dropdown.userIds, roleIds: dropdown.roleIds },
  })
  const [source, userIds, roleIds] = useWatch({ control: form.control, name: ["source", "userIds", "roleIds"] })

  const activeUsers = users.filter((user) => !user.isDeleted)

  const offered =
    source === "users"
      ? activeUsers.filter((user) => userIds.includes(user.id))
      : activeUsers.filter((user) => roleIds.includes(user.roleId))

  const search = filter.trim().toLowerCase()

  const options =
    source === "users"
      ? activeUsers
          .filter((user) => !search || `${user.name} ${user.roleName}`.toLowerCase().includes(search))
          .map((user) => ({ id: user.id, label: user.name, note: user.roleName }))
      : roles.map((role) => ({ id: role.id, label: role.name, note: undefined }))

  const picked = source === "users" ? userIds : roleIds

  const field = source === "users" ? "userIds" : "roleIds"

  const toggle = (id: string) =>
    form.setValue(field, picked.includes(id) ? picked.filter((one) => one !== id) : [...picked, id], {
      shouldDirty: true,
    })

  // A picked user who has since been deactivated is dropped: the server only accepts active users.
  const onSubmit = (values: DropdownValues) => {
    const changes = { ...values, userIds: values.userIds.filter((id) => activeUsers.some((user) => user.id === id)) }
    updateDropdown.mutate({ code: dropdown.code, ...changes }, { onSuccess: () => form.reset(changes) })
  }

  return (
    <Form {...form}>
      <form onSubmit={form.handleSubmit(onSubmit)} className="rounded-xl border bg-card">
        <fieldset disabled={!canEdit}>
          <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-4">
            <div className="min-w-0">
              <h3 className="font-medium">{dropdown.label}</h3>
              <p className="text-sm text-muted-foreground">
                {offered.length === 0
                  ? "Shows no one yet, so nobody can be picked."
                  : `Shows ${offered.length === 1 ? "1 person" : `${offered.length} people`}: ${offered
                      .slice(0, 4)
                      .map((user) => user.name)
                      .join(", ")}${offered.length > 4 ? ` and ${offered.length - 4} more` : ""}`}
              </p>
            </div>
            <div role="radiogroup" aria-label="Who to show" className="inline-flex rounded-lg border bg-muted/60 p-0.5">
              {sources.map((option) => (
                <button
                  key={option.value}
                  type="button"
                  role="radio"
                  aria-checked={source === option.value}
                  onClick={() => form.setValue("source", option.value, { shouldDirty: true })}
                  className={cn(
                    "h-7 rounded-md px-3 text-sm transition-colors",
                    source === option.value
                      ? "bg-card font-medium text-foreground shadow-sm"
                      : "text-muted-foreground hover:text-foreground",
                  )}
                >
                  {option.label}
                </button>
              ))}
            </div>
          </div>
          <div className="space-y-3 border-t px-5 py-4">
            {source === "users" && (
              <Input
                type="search"
                aria-label="Find a person"
                placeholder="Find a person"
                className="max-w-64"
                value={filter}
                onChange={(event) => setFilter(event.target.value)}
              />
            )}
            <div className="flex max-h-52 flex-wrap gap-2 overflow-y-auto">
              {options.map((option) => {
                const on = picked.includes(option.id)
                return (
                  <button
                    key={option.id}
                    type="button"
                    aria-pressed={on}
                    onClick={() => toggle(option.id)}
                    className={cn(
                      "flex items-center gap-1.5 rounded-full border px-3 py-1 text-sm transition-colors disabled:opacity-60",
                      on ? "border-foreground bg-foreground text-background" : "hover:bg-muted",
                    )}
                  >
                    {on && <CheckIcon className="size-3.5" />}
                    {option.label}
                    {option.note && <span className={on ? "opacity-70" : "text-muted-foreground"}>· {option.note}</span>}
                  </button>
                )
              })}
              {options.length === 0 && <p className="text-sm text-muted-foreground">No one matches "{filter}".</p>}
            </div>
          </div>
        </fieldset>
        {canEdit && form.formState.isDirty && (
          <div className="flex items-center justify-end gap-2 border-t px-5 py-3">
            <Button type="button" variant="ghost" onClick={() => form.reset()} disabled={updateDropdown.isPending}>
              Discard
            </Button>
            <Button
              type="submit"
              variant="strong"
              disabled={updateDropdown.isPending}
            >
              {updateDropdown.isPending ? "Saving…" : "Save"}
            </Button>
          </div>
        )}
      </form>
    </Form>
  )
}
