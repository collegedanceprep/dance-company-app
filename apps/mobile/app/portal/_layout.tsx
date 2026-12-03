import React, { useEffect, useRef, useState } from "react"
import { API_BASE } from "@/lib/config"
import { usePathname, useRouter } from "expo-router"
import { AppTabs } from "@/components/AppTabs"
import { authClient } from "@/lib/auth-client"
import { WhatsNewHost } from "@/components/WhatsNewTour"


export default function PortalLayout() {
  const router = useRouter()
  const [unread, setUnread] = useState(0)
  const pathname = usePathname()
  const roleChecked = useRef(false)

  // Role guard — only non-staff users are redirected; admins pass through freely
  useEffect(() => {
    if (roleChecked.current) return
    roleChecked.current = true
    authClient.$fetch(`${API_BASE}/api/me`).then(({ data }: any) => {
      const role = data?.role
      if (role && role !== "prep_master" && role !== "admin") router.replace("/")
    }).catch(() => { /* network error — do not redirect, let the page load */ })
  }, [])

  useEffect(() => {
    authClient.$fetch(`${API_BASE}/api/notifications`).then(({ data }: any) => {
      if (data?.notifications) {
        setUnread(data.notifications.filter((n: any) => !n.read).length)
      }
    }).catch(() => {})
  }, [pathname])

  return (
    <>
      <AppTabs tabs={[
        { name: "index", label: "Dashboard", sf: { default: "house", selected: "house.fill" }, md: "home" },
        { name: "schedule", label: "Availability", sf: { default: "clock", selected: "clock.fill" }, md: "schedule" },
        { name: "inbox", label: "Inbox", sf: { default: "tray", selected: "tray.fill" }, md: "inbox", badge: unread },
        { name: "profile", label: "Profile", sf: { default: "person", selected: "person.fill" }, md: "person" },
      ]} />
      <WhatsNewHost role="portal" />
    </>
  )
}
