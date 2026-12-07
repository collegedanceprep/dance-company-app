import { redirect } from "next/navigation"
import { getSessionUserWithRole, isOpsManagementEmail } from "@/lib/roles"
import { SendEmailForm } from "@/components/send-email-form"

export default async function SendEmailPage() {
  const user = await getSessionUserWithRole()
  if (!user) redirect("/")
  if (user.role !== "admin" && !isOpsManagementEmail(user.email)) redirect("/portal")
  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="font-heading text-3xl font-bold tracking-tight">Send email</h1>
        <p className="mt-1 text-sm text-muted-foreground">Write one message and send it to every dancer and parent, or every PrepMaster.</p>
      </div>
      <SendEmailForm />
    </div>
  )
}
