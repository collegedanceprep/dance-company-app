import type { ReactNode } from "react"
import { redirect } from "next/navigation"
import { Suspense } from "react"
import { AdminShell } from "@/components/admin-nav"
import { Toaster } from "@/components/ui/sonner"
import { getSessionUserWithRole, homePathForRole } from "@/lib/roles"
import { getUnreadCount } from "@/app/actions/notifications"

export default async function AdminLayout({
  children,
}: {
  children: ReactNode
}) {
  const user = await getSessionUserWithRole()
  if (!user) redirect("/")
  if (user.role !== "admin") redirect(homePathForRole(user.role))

  const unreadCount = await getUnreadCount(user.id)

  return (
    <>
      {/* AdminShell reads the ?tab= search param. */}
      <Suspense>
        <AdminShell
          user={{ name: user.name, email: user.email, image: user.image }}
          homeHref="/admin"
          isAdmin
          unreadCount={unreadCount}
        >
          <main className="mx-auto max-w-5xl px-5 py-8">{children}</main>
        </AdminShell>
      </Suspense>
      <Toaster position="top-center" />
    </>
  )
}
