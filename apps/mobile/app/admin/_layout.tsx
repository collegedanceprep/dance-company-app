import { useEffect, useState } from "react"
import { API_BASE } from "@/lib/config"
import { usePathname, useRouter } from "expo-router"
import { AppTabs } from "@/components/AppTabs"
import { AdminProvider } from "@/lib/admin-context"
import { authClient } from "@/lib/auth-client"


export default function AdminLayout() {
  const pathname = usePathname()
  const router = useRouter()
  const [pendingCount, setPendingCount] = useState(0)

  // Server-side role guard — redirect if the session user is not an admin
  useEffect(() => {
    authClient.$fetch(`${API_BASE}/api/me`).then(({ data }: any) => {
      if (!data || data.role !== "admin") router.replace("/")
    }).catch(() => router.replace("/"))
  }, [])

  useEffect(() => {
    authClient.$fetch(`${API_BASE}/api/admin/pending-users`).then(({ data }: any) => {
      if (Array.isArray(data)) {
        const active = data.filter((u: any) => u.status === "pending").length
        setPendingCount(active)
      }
    }).catch(() => {})
  }, [pathname])

  return (
    <AdminProvider>
      <AppTabs tabs={[
        { name: "index", label: "Overview", sf: { default: "square.grid.2x2", selected: "square.grid.2x2.fill" }, md: "dashboard" },
        { name: "members", label: "Members", sf: { default: "person.2", selected: "person.2.fill" }, md: "group" },
        { name: "prep-masters", label: "PrepMasters", sf: { default: "star", selected: "star.fill" }, md: "star" },
        { name: "approvals", label: "Approvals", sf: { default: "checkmark.circle", selected: "checkmark.circle.fill" }, md: "fact_check", badge: pendingCount },
        { name: "profile", label: "Profile", sf: { default: "person.crop.circle", selected: "person.crop.circle.fill" }, md: "account_circle" },
      ]} />
    </AdminProvider>
  )
}
