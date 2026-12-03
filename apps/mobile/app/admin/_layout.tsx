import { useEffect, useState } from "react"
import { API_BASE } from "@/lib/config"
import { usePathname } from "expo-router"
import { CdpLoader } from "@/components/CdpLoader"
import { useRoleGate } from "@/lib/use-role-gate"
import { AppTabs } from "@/components/AppTabs"
import { AdminProvider } from "@/lib/admin-context"
import { authClient } from "@/lib/auth-client"


export default function AdminLayout() {
  const pathname = usePathname()
  const [pendingCount, setPendingCount] = useState(0)

  const allowed = useRoleGate(["admin"])

  useEffect(() => {
    authClient.$fetch(`${API_BASE}/api/admin/pending-users`).then(({ data }: any) => {
      if (Array.isArray(data)) {
        const active = data.filter((u: any) => u.status === "pending").length
        setPendingCount(active)
      }
    }).catch(() => {})
  }, [pathname])

  if (!allowed) return <CdpLoader />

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
