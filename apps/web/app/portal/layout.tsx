import type { ReactNode } from "react"
import { redirect } from "next/navigation"
import { PortalShell } from "@/components/portal-nav"
import { Toaster } from "@/components/ui/sonner"
import {
  getSessionUserWithRole,
  homePathForRole,
  markInviteAccepted,
  isOpsManagementEmail,
  isSchedulerEmail,
  isApproverEmail,
} from "@/lib/roles"
import { getPrepMasterByEmail, isAirtableConfigured } from "@/lib/airtable"
import { getUnreadCount } from "@/app/actions/notifications"

export default async function PortalLayout({ children }: { children: ReactNode }) {
  const user = await getSessionUserWithRole()
  if (!user) redirect("/")

  const isAdmin = user.role === "admin"
  const isOps = isOpsManagementEmail(user.email)
  const isScheduler = isSchedulerEmail(user.email)
  const isApprover = isApproverEmail(user.email)

  if (!isAdmin && user.role !== "prep_master" && !isOps && !isScheduler && !isApprover) redirect(homePathForRole(user.role))

  if (user.role === "prep_master") {
    await markInviteAccepted(user.email)
  }

  // Check if this user is a Regional Director or admin to show the My PrepMasters tab
  let showMyPrepMasters = isAdmin
  if (!showMyPrepMasters && isAirtableConfigured()) {
    const worker = await getPrepMasterByEmail(user.email)
    showMyPrepMasters = worker?.workerRole === "Regional Director"
  }

  const navAccess = {
    isRD: showMyPrepMasters,
    isOps: isAdmin || isOps,
    isScheduler: isAdmin || isScheduler,
    isApprover,
    opsOnly: !isAdmin && user.role !== "prep_master",
  }
  const unreadCount = await getUnreadCount(user.id)

  return (
    <>
      <PortalShell
        unreadCount={unreadCount}
        access={navAccess}
        user={{ name: user.name, email: user.email, image: user.image }}
        roleLabel={isAdmin || user.role === "prep_master" ? undefined : isScheduler ? "Scheduler" : "Ops"}
        homeHref="/portal"
        isAdmin={isAdmin}
      >
        <main className="mx-auto max-w-5xl px-5 py-8">{children}</main>
      </PortalShell>
      <Toaster position="top-center" />
    </>
  )
}
