import type { ReactNode } from "react"
import { redirect } from "next/navigation"
import { MemberShell } from "@/components/dashboard-nav"
import { ChildSwitcher } from "@/components/child-switcher"
import { Toaster } from "@/components/ui/sonner"
import { getSessionUserWithRole, homePathForRole } from "@/lib/roles"
import { getUnreadCount } from "@/app/actions/notifications"
import { getLinkedChildren, getOrCreateProfile } from "@/app/actions/profile"
import { Clock } from "lucide-react"

export default async function DashboardLayout({ children }: { children: ReactNode }) {
  const t0 = Date.now()
  const user = await getSessionUserWithRole()
  if (!user) redirect("/")

  const isAdmin = user.role === "admin"

  if (!isAdmin && user.role !== "dancer") redirect(homePathForRole(user.role))

  const [unreadCount, linkedChildren, profile] = await Promise.all([
    getUnreadCount(user.id),
    isAdmin ? Promise.resolve([]) : getLinkedChildren(),
    isAdmin ? Promise.resolve(null) : getOrCreateProfile({ noCreate: true }),
  ])
  const activeChildUserId = profile?.effectiveUserId ?? ""
  const activeChild = linkedChildren.find((c) => c.userId === activeChildUserId)

  if (isAdmin) {
    return (
      <>
        <MemberShell user={{ name: user.name, email: user.email, image: user.image }} isAdmin unreadCount={unreadCount}>
          <main className="mx-auto max-w-6xl px-5 py-8">{children}</main>
        </MemberShell>
        <Toaster position="top-center" />
      </>
    )
  }

  return (
    <>
      {/* Prefer the Airtable-derived profile name over the Postgres signup
          name — a parent who signed up using their own name/email but the
          account represents their dancer can rename just the Airtable
          record (via Profile settings) and have it reflected here too,
          instead of the nav staying stuck on their original signup name. */}
      <MemberShell user={{ name: profile?.name || user.name, email: user.email, image: user.image }} unreadCount={unreadCount}>
        {linkedChildren.length >= 2 && (
          <ChildSwitcher children={linkedChildren} activeChildUserId={activeChildUserId} />
        )}
        {activeChild?.status === "pending" ? (
          <main className="mx-auto max-w-6xl px-5 py-16 flex flex-col items-center text-center gap-4">
            <div className="rounded-full bg-amber-100 dark:bg-amber-900/30 p-4">
              <Clock className="size-8 text-amber-500" />
            </div>
            <h2 className="text-xl font-semibold">{activeChild.name.split(" ")[0]}&apos;s account is pending approval</h2>
            <p className="max-w-sm text-muted-foreground">
              An admin will review and approve this account shortly. You&apos;ll receive an email at your parent address once it&apos;s approved.
            </p>
          </main>
        ) : (
          <main className="mx-auto max-w-6xl px-5 py-8">{children}</main>
        )}
      </MemberShell>
      <Toaster position="top-center" />
    </>
  )
}
