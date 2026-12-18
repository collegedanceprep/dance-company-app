import { CdpLoader } from "@/components/CdpLoader"
import { useRoleGate } from "@/lib/use-role-gate"
import { AppTabs } from "@/components/AppTabs"
import { AdminProvider } from "@/lib/admin-context"

export default function AdminLayout() {
  const allowed = useRoleGate(["admin"])

  if (!allowed) return <CdpLoader />

  return (
    <AdminProvider>
      <AppTabs tabs={[
        { name: "index", festive: "home", label: "Overview", sf: { default: "square.grid.2x2", selected: "square.grid.2x2.fill" }, md: "dashboard" },
        { name: "members", festive: "members", label: "Members", sf: { default: "person.2", selected: "person.2.fill" }, md: "group" },
        { name: "prep-masters", festive: "star", label: "PrepMasters", sf: { default: "star", selected: "star.fill" }, md: "star" },
        { name: "approvals", festive: "wreath", label: "Approvals", sf: { default: "checkmark.circle", selected: "checkmark.circle.fill" }, md: "fact_check" },
        { name: "profile", festive: "profile", label: "Profile", sf: { default: "person.crop.circle", selected: "person.crop.circle.fill" }, md: "account_circle" },
      ]} />
    </AdminProvider>
  )
}
