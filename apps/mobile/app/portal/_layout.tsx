import React, { useEffect, useState } from "react"
import { API_BASE } from "@/lib/config"
import { usePathname } from "expo-router"
import { CdpLoader } from "@/components/CdpLoader"
import { useRoleGate } from "@/lib/use-role-gate"
import { AppTabs } from "@/components/AppTabs"
import { authClient } from "@/lib/auth-client"
import { WhatsNewHost } from "@/components/WhatsNewTour"


export default function PortalLayout() {
  const [unread, setUnread] = useState(0)
  const pathname = usePathname()

  const allowed = useRoleGate(["prep_master", "admin"])

  useEffect(() => {
    authClient.$fetch(`${API_BASE}/api/notifications`).then(({ data }: any) => {
      if (data?.notifications) {
        setUnread(data.notifications.filter((n: any) => !n.read).length)
      }
    }).catch(() => {})
  }, [pathname])

  if (!allowed) return <CdpLoader />

  return (
    <>
      <AppTabs tabs={[
        { name: "index", festive: "home", label: "Dashboard", sf: { default: "house", selected: "house.fill" }, md: "home" },
        { name: "schedule", festive: "clock", label: "Availability", sf: { default: "clock", selected: "clock.fill" }, md: "schedule" },
        { name: "inbox", festive: "inbox", label: "Inbox", sf: { default: "tray", selected: "tray.fill" }, md: "inbox", badge: unread },
        { name: "profile", festive: "profile", label: "Profile", sf: { default: "person", selected: "person.fill" }, md: "person" },
      ]} />
      <WhatsNewHost role="portal" />
    </>
  )
}
