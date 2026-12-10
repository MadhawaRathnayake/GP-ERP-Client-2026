import { useForm, useWatch } from "react-hook-form"

import { useCan } from "@/app/auth"
import { Button } from "@/components/ui/button"
import { Form } from "@/components/ui/form"
import { cn } from "@/lib/utils"

import { useApprovalRules, useSaveApprovalRules } from "./api"
import type { ApprovalRule } from "./types"

// Screen code → whether its documents need approval.
type ApprovalValues = Record<string, boolean>

const toValues = (rules: ApprovalRule[]): ApprovalValues => Object.fromEntries(rules.map((rule) => [rule.screen, rule.isRequired]))

const choices = [
  { value: true, label: "Needs approval" },
  { value: false, label: "Approved on save" },
]

// Shown on the admin screen with APPROVALS.VIEW; saving needs APPROVALS.EDIT.
export function ApprovalsCard() {
  const rules = useApprovalRules()

  if (rules.isError) return <p className="text-sm text-destructive">Could not load the approval settings: {rules.error.message}</p>
  if (rules.isPending) return <p className="text-sm text-muted-foreground">Loading approval settings…</p>
  return <ApprovalsForm rules={rules.data} />
}

// Mounts once the rules have loaded, so the form starts with the saved values.
function ApprovalsForm({ rules }: { rules: ApprovalRule[] }) {
  const can = useCan()
  const canEdit = can("APPROVALS.EDIT")
  const saveRules = useSaveApprovalRules()
  const form = useForm<ApprovalValues>({ defaultValues: toValues(rules) })
  const values = useWatch({ control: form.control })

  const onSubmit = (values: ApprovalValues) => {
    const changes = rules
      .filter((rule) => values[rule.screen] !== rule.isRequired)
      .map((rule) => ({ screen: rule.screen, isRequired: values[rule.screen] === true }))
    saveRules.mutate(changes, { onSuccess: () => form.reset(values) })
  }

  return (
    <Form {...form}>
      <form onSubmit={form.handleSubmit(onSubmit)} className="max-w-3xl space-y-4">
        <p className="text-sm text-muted-foreground">
          {canEdit
            ? "Choose which documents wait for a decision before they can go on."
            : "Which documents wait for a decision. Changing this needs Approvals → Edit, which only the Super Admin gives."}
        </p>
        <fieldset disabled={!canEdit} className="divide-y rounded-xl border bg-card">
          {rules.map((rule) => {
            const required = values[rule.screen] === true
            return (
              <div key={rule.screen} className="flex flex-wrap items-center justify-between gap-3 px-5 py-4">
                <div className="min-w-0">
                  <p className="font-medium">{rule.label}</p>
                  <p className="text-sm text-muted-foreground">
                    {required
                      ? "Someone with the Approve permission for this screen decides, even on their own."
                      : "Ready to go on as soon as they're saved."}
                  </p>
                </div>
                <div role="radiogroup" aria-label={`${rule.label} approval`} className="inline-flex rounded-lg border bg-muted/60 p-0.5">
                  {choices.map((choice) => (
                    <button
                      key={choice.label}
                      type="button"
                      role="radio"
                      aria-checked={required === choice.value}
                      onClick={() => form.setValue(rule.screen, choice.value, { shouldDirty: true })}
                      className={cn(
                        "h-7 rounded-md px-3 text-sm transition-colors",
                        required === choice.value
                          ? "bg-card font-medium text-foreground shadow-sm"
                          : "text-muted-foreground hover:text-foreground",
                      )}
                    >
                      {choice.label}
                    </button>
                  ))}
                </div>
              </div>
            )
          })}
        </fieldset>

        {canEdit && form.formState.isDirty && (
          <div className="sticky bottom-4 flex items-center justify-between gap-3 rounded-xl border bg-card px-4 py-3 shadow-card">
            <p className="text-sm">You have changes that aren&apos;t saved yet.</p>
            <div className="flex gap-2">
              <Button type="button" variant="ghost" onClick={() => form.reset()} disabled={saveRules.isPending}>
                Discard
              </Button>
              <Button
                type="submit"
                variant="strong"
                disabled={saveRules.isPending}
              >
                {saveRules.isPending ? "Saving…" : "Save changes"}
              </Button>
            </div>
          </div>
        )}
      </form>
    </Form>
  )
}
