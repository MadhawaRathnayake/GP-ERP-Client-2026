import { zodResolver } from "@hookform/resolvers/zod"
import { MailIcon, PaperclipIcon, SendIcon, TriangleAlertIcon } from "lucide-react"
import { useForm } from "react-hook-form"
import { useNavigate, useParams } from "react-router-dom"
import { z } from "zod"
import { useCan } from "@/app/auth"
import { FormSection, RequiredMark } from "@/components/FormSection"
import { PageLoader } from "@/components/PageLoader"
import { QueryError } from "@/components/StatusView"
import { TopBarActions } from "@/components/TopBarActions"
import { BackButton, TopBarButton } from "@/components/TopBarButton"
import { Card } from "@/components/ui/card"
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import { useEmailDraft, useSendEmail, useTroubleshoot } from "./api"
import { allows, isEmail, splitEmails, type EmailDraft, type Troubleshoot } from "./types"

// What the server takes (sendEmailBody in troubleshoots.schema.ts).
const MAX_CC = 30

const schema = z.object({
  to: z.string().trim().min(1, "Type the customer's email address").pipe(z.email("Not an email address")),
  // Typed as a list; each address is checked so the wrong one can be named.
  cc: z.string().superRefine((text, ctx) => {
    const addresses = splitEmails(text)
    const wrong = addresses.filter((address) => !isEmail(address))
    if (wrong.length > 0) ctx.addIssue({ code: "custom", message: `Not an email address: ${wrong.join(", ")}` })
    else if (addresses.length > MAX_CC) ctx.addIssue({ code: "custom", message: `Up to ${MAX_CC} addresses` })
  }),
  subject: z.string().trim().min(1, "Type the subject").max(300, "Up to 300 characters"),
  body: z.string().trim().min(1, "Type the message").max(20_000, "Up to 20,000 characters"),
})

type EmailValues = z.infer<typeof schema>

interface EmailFormProps {
  troubleshoot: Troubleshoot
  draft: EmailDraft
  back: { to: string; label: string }
}

// The Send Email page (old replacementEmailPage.js): the replacement email to the customer, as the server would send
// it, to check and change before sending. The acceptance letter and the After Sales signature are added by the server.
export function TroubleshootEmailPage() {
  const { id = "" } = useParams()
  const can = useCan()
  const troubleshoot = useTroubleshoot(id)

  const allowed = troubleshoot.data !== undefined && allows("sendEmail", troubleshoot.data.status)

  // Sent once; again only by someone who may resend it (plan D28).
  const alreadySent = troubleshoot.data?.emailSentAt != null && !can("TROUBLESHOOTS.RESEND_EMAIL")

  const canSend = allowed && !alreadySent

  const draft = useEmailDraft(id, canSend)

  const back = { to: `/troubleshoots/${id}`, label: "Troubleshoot" }

  if (troubleshoot.isPending || troubleshoot.isError || !canSend || draft.isPending || draft.isError) {
    return (
      <div className="space-y-4">
        <TopBarActions>
          <BackButton to={back.to} label={back.label} />
        </TopBarActions>
        {troubleshoot.isError ? (
          <QueryError error={troubleshoot.error} />
        ) : troubleshoot.data && !allowed ? (
          <p className="text-sm text-muted-foreground">The replacement email can be sent once the replacement is confirmed, until the claim is cancelled.</p>
        ) : troubleshoot.data?.emailSentAt && alreadySent ? (
          <p className="text-sm text-muted-foreground">
            The replacement email was already sent to {troubleshoot.data.emailTo}. It is sent once: to send it again (e.g. to another address), ask
            someone who may resend it.
          </p>
        ) : draft.isError ? (
          <QueryError error={draft.error} />
        ) : (
          <PageLoader />
        )}
      </div>
    )
  }

  return <EmailForm troubleshoot={troubleshoot.data} draft={draft.data} back={back} />
}

// Mounts once the draft has loaded, so the form starts with it.
function EmailForm({ troubleshoot, draft, back }: EmailFormProps) {
  const navigate = useNavigate()
  const send = useSendEmail()

  const form = useForm<EmailValues>({
    resolver: zodResolver(schema),
    defaultValues: { to: draft.to ?? "", cc: draft.cc.join("\n"), subject: draft.subject, body: draft.body },
  })

  const submit = (values: EmailValues) =>
    send.mutate(
      { id: troubleshoot.id, to: values.to.toLowerCase(), cc: splitEmails(values.cc), subject: values.subject, body: values.body },
      { onSuccess: () => navigate(back.to, { replace: true }) },
    )

  return (
    <Form {...form}>
      <TopBarActions>
        <BackButton to={back.to} label={back.label} />
        <TopBarButton
          tone="main"
          type="submit"
          form="troubleshoot-email-form"
          icon={SendIcon}
          label={send.isPending ? "Sending…" : "Send email"}
          disabled={send.isPending || !draft.configured}
        />
      </TopBarActions>
      <form id="troubleshoot-email-form" onSubmit={form.handleSubmit(submit)} className="mx-auto max-w-6xl space-y-4">
        <h1 className="text-2xl font-semibold tracking-tight">Replacement email for {troubleshoot.troubleshootNumber}</h1>
        {!draft.configured && (
          <div role="alert" className="flex gap-3 rounded-lg border border-chart-3/40 bg-chart-3/10 p-4 text-sm">
            <TriangleAlertIcon className="mt-0.5 size-4 shrink-0 text-chart-3" />
            <div className="space-y-1">
              <p className="font-medium">You can't send this email yet</p>
              <p>The server isn't set up to send email. Please ask your administrator to set up its mail settings.</p>
            </div>
          </div>
        )}
        {troubleshoot.emailSentAt && (
          <p className="text-sm text-muted-foreground">
            Already sent to {troubleshoot.emailTo}. Sending it again doesn't change the claim; every one sent is in its history.
          </p>
        )}
        <Card className="gap-0 divide-y py-0 shadow-card">
          <FormSection title="Recipients" description="The customer, and the people copied: Admin → Company settings' after-sales list and the sales manager." icon={MailIcon} tone="blue">
            <FormItem>
              <FormLabel>From</FormLabel>
              <p className="flex h-9 items-center text-sm">{draft.from}</p>
            </FormItem>
            <FormField
              control={form.control}
              name="to"
              render={({ field }) => (
                <FormItem className="lg:col-span-2">
                  <FormLabel>
                    To
                    <RequiredMark />
                  </FormLabel>
                  <FormControl>
                    <Input inputMode="email" placeholder="e.g. customer@example.com" {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="cc"
              render={({ field }) => (
                <FormItem className="sm:col-span-2 lg:col-span-3">
                  <FormLabel>Copy to</FormLabel>
                  <FormControl>
                    <Textarea rows={3} inputMode="email" placeholder="One address per line" {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
          </FormSection>
          <FormSection title="Message" description="Plain text: a blank line starts a new paragraph. The After Sales signature is added when it is sent." icon={SendIcon} tone="violet">
            <FormField
              control={form.control}
              name="subject"
              render={({ field }) => (
                <FormItem className="sm:col-span-2 lg:col-span-3">
                  <FormLabel>
                    Subject
                    <RequiredMark />
                  </FormLabel>
                  <FormControl>
                    <Input {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="body"
              render={({ field }) => (
                <FormItem className="sm:col-span-2 lg:col-span-3">
                  <FormLabel>
                    Message
                    <RequiredMark />
                  </FormLabel>
                  <FormControl>
                    <Textarea rows={18} {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <p className="flex items-center gap-2 text-sm text-muted-foreground sm:col-span-2 lg:col-span-3">
              <PaperclipIcon className="size-4" />
              Attached: {draft.attachmentName}
            </p>
          </FormSection>
        </Card>
      </form>
    </Form>
  )
}
