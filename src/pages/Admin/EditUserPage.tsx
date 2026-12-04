import { zodResolver } from "@hookform/resolvers/zod"
import { useForm } from "react-hook-form"
import { useParams } from "react-router-dom"
import { z } from "zod"

import { useMe } from "@/app/auth"
import { useFormat } from "@/app/settings"
import { PageLoader } from "@/components/PageLoader"
import { QueryError } from "@/components/StatusView"
import { TopBarActions } from "@/components/TopBarActions"
import { BackButton } from "@/components/TopBarButton"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card"
import { Form, FormControl, FormDescription, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form"
import { Input } from "@/components/ui/input"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"

import { useBranches, useRoles, useUpdateUser, useUser } from "./api"
import type { Branch, Role, User } from "./types"

// Shown as a status; saved as `isDeleted`.
const statuses = ["active", "inactive"] as const

const profileSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, "Name is required")
    .max(100, "Use at most 100 characters")
    .regex(/^[\p{L} ]+$/u, "Name can only contain letters"),
  email: z.email("Enter a valid email address"),
  // Blank keeps the current password.
  password: z.union([
    z.literal(""),
    z.string().min(8, "Password must be at least 8 characters").max(200, "Use at most 200 characters"),
  ]),
  roleId: z.string().min(1, "Select a role"),
  // A select's value is text; sent as a number.
  branchId: z.string().min(1, "Select a branch"),
  status: z.enum(statuses),
})

type ProfileValues = z.infer<typeof profileSchema>

const toUsername = (name: string) => name.toLowerCase().replace(/\s+/g, "")

export function EditUserPage() {
  const { id = "" } = useParams()
  const user = useUser(id)
  const roles = useRoles()
  const branches = useBranches()

  return (
    <div className="space-y-4">
      <TopBarActions>
        <BackButton to="/admin" label="Admin" />
      </TopBarActions>
      {user.isPending || roles.isPending || branches.isPending ? (
        <PageLoader />
      ) : user.isError ? (
        <QueryError error={user.error} />
      ) : roles.isError ? (
        <p className="text-sm text-destructive">Could not load roles: {roles.error.message}</p>
      ) : branches.isError ? (
        <p className="text-sm text-destructive">Could not load branches: {branches.error.message}</p>
      ) : (
        <ProfileForm user={user.data} roles={roles.data} branches={branches.data} />
      )}
    </div>
  )
}

// Mounts only once the user has loaded, so the form starts with their saved values. Users in the signed-in user's
// branch can be fully edited; the signed-in user can change only their own name, email and password; anyone else is
// read-only (the server enforces the same).
function ProfileForm({ user, roles, branches }: { user: User; roles: Role[]; branches: Branch[] }) {
  const { data: me } = useMe()
  const updateUser = useUpdateUser()
  const format = useFormat()
  const isSelf = me?.id === user.id
  const editable = user.canManage || isSelf
  // Only roles in the signed-in user's branch can be given; the current one stays listed so it shows.
  const roleOptions = roles.filter((role) => role.canManage || role.id === user.roleId)
  // Deleted branches can't be given; the current one stays listed so it shows.
  const branchOptions = branches.filter((branch) => !branch.isDeleted || branch.id === user.branchId)
  const form = useForm<ProfileValues>({
    resolver: zodResolver(profileSchema),
    defaultValues: {
      name: user.name,
      email: user.email,
      password: "",
      roleId: user.roleId,
      branchId: String(user.branchId),
      status: user.isDeleted ? "inactive" : "active",
    },
  })

  const onSubmit = ({ password, status, roleId, branchId, ...values }: ProfileValues) => {
    const access = isSelf ? {} : { roleId, branchId: Number(branchId), isDeleted: status !== "active" }
    updateUser.mutate(
      { id: user.id, ...values, ...access, password: password || undefined },
      { onSuccess: () => form.reset({ ...values, roleId, branchId, status, password: "" }) },
    )
  }

  return (
    <Form {...form}>
      <form onSubmit={form.handleSubmit(onSubmit)}>
        <Card className="max-w-xl">
          <CardHeader>
            <CardTitle>Edit profile</CardTitle>
            <CardDescription>
              {user.id} · created {format.date(user.createdAt)} by {user.createdBy}
              {user.modifiedAt && ` · last changed ${format.dateTime(user.modifiedAt)} by ${user.modifiedBy ?? "—"}`}
            </CardDescription>
          </CardHeader>
          <CardContent>
            <fieldset disabled={!editable} className="space-y-4">
              {!editable && (
                <p className="text-sm text-muted-foreground">
                  {roles.find((role) => role.id === user.roleId)?.isSystem
                    ? "Only the Super Admin can change the Super Admin's account."
                    : "You can only change the users in the roles under your own role, so this user is read-only for you."}
                </p>
              )}
              <FormField
                control={form.control}
                name="name"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Full name</FormLabel>
                    <FormControl>
                      <Input placeholder="Jane Doe" {...field} />
                    </FormControl>
                    <FormDescription>Username: {toUsername(field.value) || "—"}</FormDescription>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="email"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Email</FormLabel>
                    <FormControl>
                      <Input type="email" placeholder="jane@example.com" {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="password"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>New password</FormLabel>
                    <FormControl>
                      <Input type="password" autoComplete="new-password" {...field} />
                    </FormControl>
                    <FormDescription>
                      Leave blank to keep the current password. A new one signs the user out everywhere else.
                    </FormDescription>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="roleId"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Role</FormLabel>
                    <Select value={field.value} onValueChange={field.onChange} disabled={!user.canManage}>
                      <FormControl>
                        <SelectTrigger className="w-full">
                          <SelectValue placeholder="Select a role" />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent>
                        {roleOptions.map((role) => (
                          <SelectItem key={role.id} value={role.id}>
                            {role.name}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <FormDescription>
                      {isSelf ? "You can't change your own role." : "The user gets the permissions of this role."}
                    </FormDescription>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="branchId"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Branch</FormLabel>
                    <Select value={field.value} onValueChange={field.onChange} disabled={!user.canManage}>
                      <FormControl>
                        <SelectTrigger className="w-full">
                          <SelectValue placeholder="Select a branch" />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent>
                        {branchOptions.map((branch) => (
                          <SelectItem key={branch.id} value={String(branch.id)}>
                            {branch.code} {branch.name}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <FormDescription>
                      {isSelf ? "You can't change your own branch." : "Where they work. The documents they make get this branch."}
                    </FormDescription>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="status"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Status</FormLabel>
                    <Select value={field.value} onValueChange={field.onChange} disabled={!user.canManage}>
                      <FormControl>
                        <SelectTrigger className="w-full capitalize">
                          <SelectValue />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent>
                        {statuses.map((status) => (
                          <SelectItem key={status} value={status} className="capitalize">
                            {status}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </fieldset>
          </CardContent>
          {editable && (
            <CardFooter className="mt-4 justify-end">
              <Button type="submit" disabled={!form.formState.isDirty || updateUser.isPending}>
                {updateUser.isPending ? "Saving…" : "Save profile"}
              </Button>
            </CardFooter>
          )}
        </Card>
      </form>
    </Form>
  )
}
